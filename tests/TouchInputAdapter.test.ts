import { describe, it, expect } from 'vitest';
import { JOYSTICK_DEADZONE_PX, TouchInputAdapter, isMobileTouch, joystickActions } from '@/input/TouchInputAdapter';
import { InputManager, KeyboardInputAdapter } from '@/input/InputManager';
import { Bag } from '@/game/Bag';
import { FakeDocument, makePointerEvent, type FakeElement } from './helpers/fakeDom';

const JOY_CENTER = { clientX: 80, clientY: 260 };

function setup(touch = true) {
  const doc = new FakeDocument(touch);
  const input = new InputManager(new KeyboardInputAdapter());
  const adapter = new TouchInputAdapter(input, doc as unknown as Document);
  const joystick = doc.findByClass('touch-joystick');
  const knob = doc.findByClass('touch-joystick-knob');
  const root = doc.getElementById('touch-controls');
  if (!joystick || !knob || !root) throw new Error('overlay sentuh tidak lengkap');
  joystick.rect = { left: 20, top: 200, width: 120, height: 120 };
  joystick.clientWidth = 120;
  const button = (label: string): FakeElement => {
    const el = doc.findByText(label);
    if (!el) throw new Error(`tombol ${label} tidak ditemukan`);
    return el;
  };
  const joyDown = (pointerId = 1): void => {
    joystick.dispatchEvent(makePointerEvent('pointerdown', { pointerId, ...JOY_CENTER }));
  };
  const joyMove = (clientX: number, clientY: number, pointerId = 1): void => {
    joystick.dispatchEvent(makePointerEvent('pointermove', { pointerId, clientX, clientY }));
  };
  const joyEnd = (type = 'pointerup', pointerId = 1): void => {
    joystick.dispatchEvent(makePointerEvent(type, { pointerId }));
  };
  return { doc, input, adapter, root, joystick, knob, button, joyDown, joyMove, joyEnd };
}

describe('TouchInputAdapter joystickActions', () => {
  it('tidak menghasilkan aksi di dalam deadzone', () => {
    expect(joystickActions(0, 0)).toEqual([]);
    expect(joystickActions(JOYSTICK_DEADZONE_PX - 1, -(JOYSTICK_DEADZONE_PX - 1))).toEqual([]);
  });

  it('mendukung empat arah utama', () => {
    expect(joystickActions(-20, 0)).toEqual(['move_left']);
    expect(joystickActions(20, 0)).toEqual(['move_right']);
    expect(joystickActions(0, -20)).toEqual(['move_up']);
    expect(joystickActions(0, 20)).toEqual(['move_down']);
  });

  it('mendukung diagonal', () => {
    expect(joystickActions(-20, -20)).toEqual(['move_left', 'move_up']);
    expect(joystickActions(20, 20)).toEqual(['move_right', 'move_down']);
    expect(joystickActions(-20, 20)).toEqual(['move_left', 'move_down']);
    expect(joystickActions(20, -20)).toEqual(['move_right', 'move_up']);
  });
});

describe('isMobileTouch', () => {
  it('false tanpa window', () => {
    expect(isMobileTouch(null)).toBe(false);
  });

  it('true hanya untuk pointer kasar (hp/tablet)', () => {
    const coarse = new FakeDocument({ coarse: true }).defaultView as unknown as Window;
    expect(isMobileTouch(coarse)).toBe(true);
  });

  it('false di desktop, termasuk desktop dengan layar sentuh', () => {
    const desktop = new FakeDocument(false).defaultView as unknown as Window;
    const maxPoints = new FakeDocument({ maxTouchPoints: 5 }).defaultView as unknown as Window;
    const onTouch = new FakeDocument({ ontouchstart: true }).defaultView as unknown as Window;
    expect(isMobileTouch(desktop)).toBe(false);
    expect(isMobileTouch(maxPoints)).toBe(false);
    expect(isMobileTouch(onTouch)).toBe(false);
  });
});

describe('TouchInputAdapter overlay', () => {
  it('tampil otomatis di perangkat mobile', () => {
    const { root } = setup(true);
    expect(root.classList.contains('visible')).toBe(true);
    expect(root.getAttribute('aria-hidden')).toBe('false');
  });

  it('tetap tersembunyi di desktop walaupun disentuh', () => {
    const { doc, root } = setup(false);
    expect(root.classList.contains('visible')).toBe(false);
    expect(root.getAttribute('aria-hidden')).toBe('true');
    doc.body.dispatchEvent(makePointerEvent('pointerdown', { pointerType: 'touch' }));
    expect(root.classList.contains('visible')).toBe(false);
    doc.body.dispatchEvent(makePointerEvent('pointerdown', { pointerType: 'mouse' }));
    expect(root.classList.contains('visible')).toBe(false);
  });

  it('membangun joystick dan tombol utama (attack menjadi kontekstual)', () => {
    const { doc } = setup(true);
    expect(doc.findByClass('touch-joystick')).not.toBeNull();
    // Default: attack = 'Serang' (sword), skill hidden, no separate Interaksi button
    const attackBtn = doc.findByText('Serang');
    expect(attackBtn).not.toBeNull();
    expect(attackBtn?.getAttribute('aria-label')).toBe('Serang');
    expect(doc.findByText('Dash')).not.toBeNull();
    expect(doc.findByText('Tas')).not.toBeNull();
    expect(doc.findByText('Jeda')).not.toBeNull();
    // skill button not in DOM by default
    expect(doc.findByClass('touch-btn-skill')).toBeNull();
    for (let slot = 1; slot <= 3; slot++) {
      const el = doc.findByText(`Item ${slot}`);
      expect(el?.tagName).toBe('button');
      expect(el?.getAttribute('aria-label')).toBe(`Pakai item slot ${slot} (kosong)`);
      expect(el?.classList.contains('is-empty')).toBe(true);
    }
  });
});

describe('TouchInputAdapter jumlah item cepat', () => {
  it('menampilkan jumlah item dan meredupkan slot kosong', () => {
    const { doc, adapter } = setup(true);
    adapter.setQuickSlots([{ qty: 3 }, null, { qty: 12 }]);
    const item1 = doc.findByText('Item 1 ×3');
    const item2 = doc.findByText('Item 2');
    const item3 = doc.findByText('Item 3 ×12');
    expect(item1).not.toBeNull();
    expect(item2).not.toBeNull();
    expect(item3).not.toBeNull();
    expect(item1!.classList.contains('is-empty')).toBe(false);
    expect(item2!.classList.contains('is-empty')).toBe(true);
    expect(item3!.classList.contains('is-empty')).toBe(false);
    expect(item1!.getAttribute('aria-label')).toBe('Pakai item slot 1 (3)');
    expect(item2!.getAttribute('aria-label')).toBe('Pakai item slot 2 (kosong)');
    expect(item3!.getAttribute('aria-label')).toBe('Pakai item slot 3 (12)');
  });

  it('memperbarui tampilan saat isi slot berubah atau menjadi kosong', () => {
    const { doc, adapter } = setup(true);
    adapter.setQuickSlots([{ qty: 1 }, { qty: 2 }, null]);
    expect(doc.findByText('Item 1 ×1')).not.toBeNull();
    expect(doc.findByText('Item 2 ×2')).not.toBeNull();
    // jumlah 0, negatif, atau data hilang dianggap kosong
    adapter.setQuickSlots([{ qty: 0 }, { qty: -4 }, null]);
    const item1 = doc.findByText('Item 1');
    const item2 = doc.findByText('Item 2');
    expect(item1?.classList.contains('is-empty')).toBe(true);
    expect(item2?.classList.contains('is-empty')).toBe(true);
    expect(doc.findByText('Item 2 ×2')).toBeNull();
    // slot terisi lagi
    adapter.setQuickSlots([{ qty: 2 }, { qty: 1 }, { qty: 5 }]);
    expect(doc.findByText('Item 1 ×2')).not.toBeNull();
    expect(doc.findByText('Item 3 ×5')).not.toBeNull();
  });

  it('mengikuti isi Bag saat pickup lalu item dipakai habis', () => {
    const { doc, adapter } = setup(true);
    const bag = new Bag();
    adapter.setQuickSlots(bag.slots);
    expect(doc.findByText('Item 1')?.classList.contains('is-empty')).toBe(true);
    bag.add('item_strange_meat', 3);
    bag.add('item_strange_meat_cooked', 1);
    adapter.setQuickSlots(bag.slots);
    expect(doc.findByText('Item 1 ×3')).not.toBeNull();
    expect(doc.findByText('Item 2 ×1')).not.toBeNull();
    expect(doc.findByText('Item 3')?.classList.contains('is-empty')).toBe(true);
    bag.remove(0, 3);
    adapter.setQuickSlots(bag.slots);
    expect(doc.findByText('Item 1')?.classList.contains('is-empty')).toBe(true);
    expect(doc.findByText('Item 2 ×1')).not.toBeNull();
  });
});

describe('TouchInputAdapter tombol', () => {
  it('memetakan setiap tombol ke aksi InputManager dan melepas saat jari diangkat', () => {
    const { input, button } = setup(true);
    // Default: attack button maps to 'attack'
    const cases: [string, 'attack' | 'dash' | 'use_item_1' | 'use_item_2' | 'use_item_3' | 'bag' | 'pause'][] = [
      ['Serang', 'attack'],
      ['Dash', 'dash'],
      ['Item 1', 'use_item_1'],
      ['Item 2', 'use_item_2'],
      ['Item 3', 'use_item_3'],
      ['Tas', 'bag'],
      ['Jeda', 'pause'],
    ];
    for (const [label, action] of cases) {
      const el = button(label);
      el.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 1 }));
      expect(el.classList.contains('is-pressed')).toBe(true);
      expect(input.down(action)).toBe(true);
      expect(input.wasPressed(action)).toBe(true);
      input.endFrame();
      expect(input.wasPressed(action)).toBe(false);
      expect(input.down(action)).toBe(true);
      el.dispatchEvent(makePointerEvent('pointerup', { pointerId: 1 }));
      expect(el.classList.contains('is-pressed')).toBe(false);
      expect(input.down(action)).toBe(false);
      expect(input.wasPressed(action)).toBe(false);
    }
  });

  it('attack button menginjeksikan interact saat interaksi tersedia', () => {
    const { doc, input, adapter, button } = setup(true);
    // Enable interaction
    adapter.setInteraction(true);
    // Button now shows 'Interaksi' and should inject 'interact'
    const atk = button('Interaksi');
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 1 }));
    expect(input.down('interact')).toBe(true);
    expect(input.down('attack')).toBe(false);
    atk.dispatchEvent(makePointerEvent('pointerup', { pointerId: 1 }));
    expect(input.down('interact')).toBe(false);
  });

  it('menahan aksi selama jari lain masih menekan tombol yang sama', () => {
    const { input, button } = setup(true);
    const atk = button('Serang');
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 1 }));
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    expect(input.down('attack')).toBe(true);
    atk.dispatchEvent(makePointerEvent('pointerup', { pointerId: 1 }));
    expect(input.down('attack')).toBe(true);
    expect(atk.classList.contains('is-pressed')).toBe(true);
    atk.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2 }));
    expect(input.down('attack')).toBe(false);
    expect(atk.classList.contains('is-pressed')).toBe(false);
  });

  it('mengabaikan klik mouse selain tombol kiri', () => {
    const { input, button } = setup(true);
    const atk = button('Serang');
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerType: 'mouse', button: 2 }));
    expect(input.down('attack')).toBe(false);
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerType: 'mouse', button: 0 }));
    expect(input.down('attack')).toBe(true);
  });

  it('melepas aksi pada pointercancel dan lostpointercapture', () => {
    const { input, button, adapter } = setup(true);
    for (const type of ['pointercancel', 'lostpointercapture']) {
      // Enable interaction so attack button becomes Interaksi
      adapter.setInteraction(true);
      const el = button('Interaksi');
      el.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 3 }));
      expect(input.down('interact')).toBe(true);
      el.dispatchEvent(makePointerEvent(type, { pointerId: 3 }));
      expect(input.down('interact')).toBe(false);
      expect(el.classList.contains('is-pressed')).toBe(false);
    }
  });
});

describe('TouchInputAdapter joystick', () => {
  it('menggerakkan pemain selama ditahan dan tidak mengulang tekan untuk menu', () => {
    const { input, joystick, knob, joyDown, joyMove, joyEnd } = setup(true);
    joyDown();
    expect(joystick.classList.contains('is-active')).toBe(true);
    expect(input.down('move_up')).toBe(false);
    joyMove(80, 220);
    expect(input.down('move_up')).toBe(true);
    expect(input.wasPressed('move_up')).toBe(true);
    input.endFrame();
    // masih ditahan: down tetap true, tetapi bukan tekan baru (menu tidak repeat)
    joyMove(80, 210);
    expect(input.down('move_up')).toBe(true);
    expect(input.wasPressed('move_up')).toBe(false);
    // diagonal mengganti arah
    joyMove(120, 300);
    expect(input.down('move_up')).toBe(false);
    expect(input.down('move_right')).toBe(true);
    expect(input.down('move_down')).toBe(true);
    expect(input.wasPressed('move_right')).toBe(true);
    input.endFrame();
    // kembali ke deadzone melepas arah
    joyMove(84, 264);
    expect(input.down('move_right')).toBe(false);
    expect(input.down('move_down')).toBe(false);
    // tuas dibatasi jarak maksimum 30% lebar joystick (36 px)
    joyMove(80, 20);
    expect(knob.style.transform).toBe('translate(0px, -36px)');
    expect(input.down('move_up')).toBe(true);
    joyEnd();
    expect(joystick.classList.contains('is-active')).toBe(false);
    expect(knob.style.transform).toBe('translate(0px, 0px)');
    expect(input.down('move_up')).toBe(false);
  });

  it('mendukung multi-sentuh: joystick ditahan saat tombol Dash ditekan', () => {
    const { input, button, joyDown, joyMove, joyEnd } = setup(true);
    joyDown(1);
    joyMove(120, 260, 1);
    expect(input.down('move_right')).toBe(true);
    const dash = button('Dash');
    dash.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    expect(input.down('dash')).toBe(true);
    expect(input.wasPressed('dash')).toBe(true);
    expect(input.down('move_right')).toBe(true);
    input.endFrame();
    dash.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2 }));
    expect(input.down('dash')).toBe(false);
    expect(input.down('move_right')).toBe(true);
    joyEnd('pointerup', 1);
    expect(input.down('move_right')).toBe(false);
  });

  it('melepas arah pada pointercancel dan tuas kembali ke tengah', () => {
    const { input, joystick, knob, joyDown, joyMove, joyEnd } = setup(true);
    joyDown();
    joyMove(40, 260);
    expect(input.down('move_left')).toBe(true);
    joyEnd('pointercancel');
    expect(input.down('move_left')).toBe(false);
    expect(joystick.classList.contains('is-active')).toBe(false);
    expect(knob.style.transform).toBe('translate(0px, 0px)');
  });
});

describe('TouchInputAdapter reset dan pembersihan', () => {
  it('melepas semua aksi saat window kehilangan fokus', () => {
    const { doc, input, button, joystick, joyDown, joyMove } = setup(true);
    joyDown(1);
    joyMove(80, 220, 1);
    const atk = button('Serang');
    atk.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    expect(input.down('move_up')).toBe(true);
    expect(input.down('attack')).toBe(true);
    doc.defaultView.dispatchEvent(makePointerEvent('blur', { pointerType: '' }));
    expect(input.down('move_up')).toBe(false);
    expect(input.down('attack')).toBe(false);
    expect(joystick.classList.contains('is-active')).toBe(false);
    expect(atk.classList.contains('is-pressed')).toBe(false);
  });

  it('melepas semua aksi saat halaman disembunyikan', () => {
    const { doc, input, button, joyDown, joyMove } = setup(true);
    joyDown(1);
    joyMove(120, 260, 1);
    const bag = button('Tas');
    bag.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(makePointerEvent('visibilitychange', { pointerType: '' }));
    expect(input.down('move_right')).toBe(false);
    expect(input.down('bag')).toBe(false);
  });

  it('destroy melepas aksi, elemen, dan listener; aman dipanggil dua kali', () => {
    const { doc, input, adapter, root, joystick, knob, joyDown, joyMove } = setup(true);
    joyDown(1);
    joyMove(80, 220, 1);
    expect(input.down('move_up')).toBe(true);
    adapter.destroy();
    expect(input.down('move_up')).toBe(false);
    expect(joystick.classList.contains('is-active')).toBe(false);
    expect(knob.style.transform).toBe('translate(0px, 0px)');
    expect(root.parent).toBeNull();
    expect(doc.getElementById('touch-controls')).toBeNull();
    expect(doc.defaultView.listenerCount('blur')).toBe(0);
    expect(doc.defaultView.listenerCount('pointerdown')).toBe(0);
    expect(doc.listenerCount('visibilitychange')).toBe(0);
    expect(() => adapter.destroy()).not.toThrow();
  });
});

import { iconSvg, type IconName } from '@/ui/skillIcons';

describe('TouchInputAdapter skill button (T7)', () => {
  it('skill button tersembunyi secara default', () => {
    const { doc } = setup(true);
    const skillBtn = doc.findByClass('touch-btn-skill');
    expect(skillBtn).toBeNull();
  });

  it('setSkillState membuat tombol skill terliar dengan SVG dan aria-label', () => {
    const { doc, adapter } = setup(true);
    adapter.setSkillState({
      visible: true,
      icon: 'sword',
      name: 'Serang',
      cooldownRemainingMs: 0,
      cooldownMs: 1000,
      ready: true,
    });
    const skillBtn = doc.findByClass('touch-btn-skill');
    expect(skillBtn).not.toBeNull();
    expect(skillBtn?.getAttribute('aria-label')).toBe('Serang');
    expect(skillBtn?.innerHTML).toContain('<svg');
  });

  it('setSkillState mengisi overlay cooldown dengan detik', () => {
    const { doc, adapter } = setup(true);
    adapter.setSkillState({
      visible: true,
      icon: 'sword',
      name: 'Serang',
      cooldownRemainingMs: 500,
      cooldownMs: 1000,
      ready: false,
    });
    const overlay = doc.findByClass('touch-cd-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute('style') ?? '').toContain('background');
    const cdText = doc.findByClass('touch-cd-text');
    expect(cdText?.textContent).toBe('1'); // 500ms/1000ms = 0.5s, rounded up
  });

  it('skill button menyuntik aksi skill saat ditap', () => {
    const { doc, input, adapter } = setup(true);
    adapter.setSkillState({
      visible: true,
      icon: 'sword',
      name: 'Serang',
      cooldownRemainingMs: 0,
      cooldownMs: 1000,
      ready: true,
    });
    const skillBtn = doc.findByClass('touch-btn-skill')!;
    skillBtn.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 1 }));
    expect(input.down('skill')).toBe(true);
  });

  it('setInteraction mengubah attack button ke ikon chat saat interaksi tersedia', () => {
    const { doc, button, adapter } = setup(true);
    const atk = button('Serang');
    const defaultIcon = atk.innerHTML;
    expect(defaultIcon).toContain('<svg');
    const chatIcon = iconSvg('chat');
    adapter.setInteraction(true);
    expect(atk.innerHTML).toContain(chatIcon);
    expect(atk.getAttribute('aria-label')).toBe('Interaksi');
    adapter.setInteraction(false);
    expect(atk.innerHTML).toContain(defaultIcon);
    expect(atk.getAttribute('aria-label')).toBe('Serang');
  });

  it('setAttackEnabled false tidak mematikan button saat interaksi tersedia', () => {
    const { doc, button, adapter } = setup(true);
    adapter.setInteraction(true);
    const atk = button('Interaksi');
    adapter.setAttackEnabled(false);
    expect(atk.classList.contains('is-disabled')).toBe(false);
    expect(atk.getAttribute('disabled')).toBe(null);
  });

  it('setSkillState hanya memperbarui saat state berubah', () => {
    const { doc, adapter } = setup(true);
    adapter.setSkillState({
      visible: true,
      icon: 'sword',
      name: 'Serang',
      cooldownRemainingMs: 0,
      cooldownMs: 1000,
      ready: true,
    });
    const skill1 = doc.findByClass('touch-btn-skill');
    // panggil lagi dengan nilai sama — tidak harus menulis ulang DOM
    adapter.setSkillState({
      visible: true,
      icon: 'sword',
      name: 'Serang',
      cooldownRemainingMs: 0,
      cooldownMs: 1000,
      ready: true,
    });
    // button tetap sama (referensi DOM sama)
    const skill2 = doc.findByClass('touch-btn-skill');
    expect(skill1).toBe(skill2);
  });
});

describe('alur sentuh dengan InputManager', () => {
  it('alur menu: joystick memindah fokus satu langkah per tekan, attack/Interaksi mengonfirmasi', () => {
    const { input, button, adapter, joyDown, joyMove, joyEnd } = setup(true);
    let focus = 0;
    let confirmed = 0;
    const frame = (): void => {
      if (input.wasPressed('move_down')) focus = (focus + 1) % 3;
      if (input.wasPressed('move_up')) focus = (focus + 2) % 3;
      if (input.wasPressed('interact')) confirmed += 1;
      input.endFrame();
    };
    joyDown(1);
    joyMove(80, 300, 1);
    for (let i = 0; i < 4; i++) frame();
    expect(focus).toBe(1);
    joyEnd('pointerup', 1);
    joyDown(1);
    joyMove(80, 300, 1);
    frame();
    expect(focus).toBe(2);
    joyEnd('pointerup', 1);
    // Enable interaction so attack button becomes Interaksi
    adapter.setInteraction(true);
    const interact = button('Interaksi');
    interact.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    frame();
    frame();
    interact.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2 }));
    expect(confirmed).toBe(1);
  });

  it('alur dunia: gerak berlanjut selama joystick ditahan, Dash sekali meski ditahan', () => {
    const { input, button, joyDown, joyMove, joyEnd } = setup(true);
    let x = 0;
    let dashes = 0;
    const frame = (): void => {
      if (input.down('move_right')) x += 1;
      if (input.wasPressed('dash')) dashes += 1;
      input.endFrame();
    };
    joyDown(1);
    joyMove(120, 260, 1);
    for (let i = 0; i < 4; i++) frame();
    expect(x).toBe(4);
    const dash = button('Dash');
    dash.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
    frame();
    frame();
    expect(dashes).toBe(1);
    expect(x).toBe(6);
    dash.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2 }));
    joyEnd('pointerup', 1);
    frame();
    frame();
    expect(x).toBe(6);
    expect(dashes).toBe(1);
  });

  it('alur dunia: tombol item cepat memakai slot 1-3 sekali per tekan sambil bergerak', () => {
    const { input, button, joyDown, joyMove, joyEnd } = setup(true);
    const used: number[] = [];
    const hotkeys = [
      ['use_item_1', 0],
      ['use_item_2', 1],
      ['use_item_3', 2],
    ] as const;
    const frame = (): void => {
      for (const [action, slot] of hotkeys) {
        if (input.wasPressed(action)) used.push(slot);
      }
      input.endFrame();
    };
    for (let slot = 1; slot <= 3; slot++) {
      const el = button(`Item ${slot}`);
      el.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 2 }));
      frame();
      frame();
      el.dispatchEvent(makePointerEvent('pointerup', { pointerId: 2 }));
    }
    expect(used).toEqual([0, 1, 2]);
    // joystick tetap menahan gerak saat item cepat dipakai
    joyDown(1);
    joyMove(120, 260, 1);
    const item2 = button('Item 2');
    item2.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 3 }));
    frame();
    expect(used).toEqual([0, 1, 2, 1]);
    expect(input.down('move_right')).toBe(true);
    item2.dispatchEvent(makePointerEvent('pointerup', { pointerId: 3 }));
    joyEnd('pointerup', 1);
    expect(input.down('move_right')).toBe(false);
  });
});
