import { describe, it, expect } from 'vitest';
import { buildHudModel, clockModel, dodgeModel, lifestealModel, promptFor, vitalModel } from '@/ui/hudModel';
import { REDUCED_SHAKE_FACTOR, screenShakeOffset } from '@/ui/screenShake';
import { InputBuffer } from '@/input/InputBuffer';
import { PlayerState } from '@/game/PlayerState';
import { loadContent } from '@/content/ContentRepository';

const itemInfo = (id: string) => {
  if (id === 'item_strange_meat') return { name: 'Daging Aneh', icon: 'icon_meat_raw', stackMax: 12 };
  if (id === 'item_dungeon_key') return { name: 'Kunci', icon: 'icon_key', stackMax: 1 };
  return undefined;
};

describe('hudModel', () => {
  it('label vital KRITIS/KURANG/HABIS', () => {
    expect(vitalModel(60, 60).label).toBe('');
    expect(vitalModel(30, 60).label).toBe('KURANG');
    expect(vitalModel(15, 60).label).toBe('KRITIS');
    expect(vitalModel(0, 60).label).toBe('HABIS');
    expect(vitalModel(0, 60).ratio).toBe(0);
  });
  it('format jam & fase', () => {
    const c = clockModel(1, 21 * 60);
    expect(c.text).toBe('Malam · Hari 1 · 21:00');
    expect(c.glyph).toBe('☾');
    expect(clockModel(2, 12 * 60).text).toBe('Siang · Hari 2 · 12:00');
    expect(clockModel(1, 19 * 60).text).toBe('Sore · Hari 1 · 19:00');
    expect(clockModel(3, 5 * 60 + 7).text).toBe('Malam · Hari 3 · 05:07');
  });
  it('status indikator dodge', () => {
    expect(dodgeModel(0, 99999).text).toBe('DODGE SIAP');
    expect(dodgeModel(0, 99999).ready).toBe(true);
    expect(dodgeModel(15000, 0).text).toBe('BARU TERPAKAI');
    expect(dodgeModel(15000, 0).ready).toBe(false);
    expect(dodgeModel(14000, 2500).text).toBe('DODGE 14s');
    expect(dodgeModel(1, 2500).text).toBe('DODGE 1s');
  });
  it('model slot tas dan badge qty', () => {
    const m = buildHudModel({
      hp: 60, maxHp: 60, stamina: 20, maxStamina: 60,
      clock: { day: 1, minute: 480 },
      perfectDodgeCooldownRemainingMs: 0, perfectDodgeJustUsedMs: 99999,
      bag: [{ itemId: 'item_strange_meat', qty: 12 }, { itemId: 'item_dungeon_key', qty: 1 }, null],
      itemInfo,
    });
    expect(m.bag[0].name).toBe('Daging Aneh');
    expect(m.bag[0].qtyText).toBe('12/12');
    expect(m.bag[0].full).toBe(true);
    expect(m.bag[1].full).toBe(true);
    expect(m.bag[2].empty).toBe(true);
    expect(m.bag[2].name).toBe('Kosong');
  });
  it('indikator pasif lifesteal muncul hanya saat senjata punya lifesteal', () => {
    expect(lifestealModel(0).active).toBe(false);
    expect(lifestealModel(0).text).toBe('');
    const active = lifestealModel(0.2, 4, true);
    expect(active.active).toBe(true);
    expect(active.text).toBe('♥ LIFESTEAL 20% · 4/dtk');
    expect(active.justHealed).toBe(true);
    expect(lifestealModel(0.2).text).toBe('♥ LIFESTEAL 20%');
    const m = buildHudModel({
      hp: 40, maxHp: 60, stamina: 20, maxStamina: 60,
      clock: { day: 1, minute: 480 },
      perfectDodgeCooldownRemainingMs: 0, perfectDodgeJustUsedMs: 99999,
      bag: [null, null, null], itemInfo,
      lifesteal: { fraction: 0.2, maxPerSecond: 4, justHealed: true },
    });
    expect(m.lifesteal.active).toBe(true);
    expect(m.lifesteal.maxPerSecond).toBe(4);
    expect(m.lifesteal.justHealed).toBe(true);
    expect(m.lifesteal.text).toBe('♥ LIFESTEAL 20% · 4/dtk');
  });
  it('peringatan boss tersedia saat data boss ada', () => {
    const m = buildHudModel({
      hp: 10, maxHp: 60, stamina: 0, maxStamina: 60, clock: { day: 1, minute: 0 },
      perfectDodgeCooldownRemainingMs: 0, perfectDodgeJustUsedMs: 99999,
      bag: [null, null, null], itemInfo, boss: { name: 'Penjaga', hp: 75, maxHp: 150 },
    });
    expect(m.boss?.name).toBe('Penjaga');
    expect(m.boss?.ratio).toBe(0.5);
  });
  it('prompt interaksi sesuai jenis dan kasus terkunci', () => {
    expect(promptFor('npc')).toBe('Bicara');
    expect(promptFor('door')).toBe('Pintu');
    expect(promptFor('sign')).toBe('Periksa');
    expect(promptFor('note')).toBe('Baca catatan');
    expect(promptFor('chest')).toBe('Buka peti');
    expect(promptFor('campfire')).toBe('Api Unggun');
    expect(promptFor('pickup')).toBe('Ambil');
    expect(promptFor('locked_gate')).toBe('⊘ Pintu terkunci — butuh kunci');
    expect(promptFor('door', true)).toBe('⊘ Pintu terkunci — butuh kunci');
  });
});

describe('screenShakeOffset', () => {
  it('nol sebelum dan sesudah jendela', () => {
    expect(screenShakeOffset(999, 1000, 200, 4, false)).toEqual({ x: 0, y: 0 });
    expect(screenShakeOffset(1200, 1000, 200, 4, false)).toEqual({ x: 0, y: 0 });
  });
  it('deterministik dan tidak nol di dalam jendela', () => {
    const a = screenShakeOffset(1050, 1000, 200, 6, false);
    const b = screenShakeOffset(1050, 1000, 200, 6, false);
    expect(a).toEqual(b);
    expect(Math.abs(a.x) + Math.abs(a.y)).toBeGreaterThan(0);
  });
  it('meredup seiring waktu', () => {
    let early = 0;
    let late = 0;
    for (const t of [1010, 1020, 1030, 1040]) early = Math.max(early, Math.abs(screenShakeOffset(t, 1000, 200, 10, false).x));
    for (const t of [1170, 1180, 1190]) late = Math.max(late, Math.abs(screenShakeOffset(t, 1000, 200, 10, false).x));
    expect(early).toBeGreaterThan(late);
  });
  it('mode kurangi guncangan menyisakan 0.25 amplitudo', () => {
    const full = screenShakeOffset(1030, 1000, 200, 8, false);
    const reduced = screenShakeOffset(1030, 1000, 200, 8, true);
    expect(REDUCED_SHAKE_FACTOR).toBe(0.25);
    expect(Math.abs(reduced.x)).toBeLessThanOrEqual(Math.abs(full.x));
    expect(Math.abs(reduced.y)).toBeLessThanOrEqual(Math.abs(full.y));
  });
});

describe('InputBuffer', () => {
  it('buffer pendek menyimpan lalu kedaluwarsa', () => {
    const b = new InputBuffer(100);
    b.push('attack', 1000);
    expect(b.has('attack', 1050)).toBe(true);
    expect(b.has('attack', 1101)).toBe(false);
  });
  it('consume mengambil yang tertua dengan timestamp tekan', () => {
    const b = new InputBuffer(100);
    b.push('dash', 1000);
    b.push('dash', 1020);
    const p = b.consume('dash', 1030);
    expect(p?.pressedAtMs).toBe(1000);
    expect(b.consume('dash', 1030)?.pressedAtMs).toBe(1020);
    expect(b.consume('dash', 1030)).toBeNull();
  });
});

describe('PlayerState leveling', () => {
  const cfg = loadContent().combat.leveling;
  it('XP menaikkan level dan memulihkan vital', () => {
    const p = new PlayerState(cfg);
    p.hp = 10;
    p.addXp(p.xpToNext());
    expect(p.level).toBe(2);
    expect(p.hp).toBe(p.maxHp());
    expect(p.maxHp()).toBe(60 + cfg.hpPerLevel);
  });
  it('XP besar menaikkan beberapa level', () => {
    const p = new PlayerState(cfg);
    const gained = p.addXp(500);
    expect(gained).toBeGreaterThanOrEqual(2);
  });
  it('stat akhir = dasar + level + equipment', () => {
    const p = new PlayerState(cfg);
    const eq = { weapon: 'equip_iron_sword', armor: 'equip_leather_armor' };
    expect(p.atk(eq, (id) => (id === 'equip_iron_sword' ? 6 : 0))).toBe(4 + 6);
    expect(p.def(eq, (id) => (id === 'equip_leather_armor' ? 2 : 0))).toBe(2);
    expect(p.atk({ weapon: null, armor: null }, () => 0)).toBe(4);
  });
  it('stamina tidak bisa minus', () => {
    const p = new PlayerState(cfg);
    p.stamina = 10;
    expect(p.spendStamina(20)).toBe(false);
    expect(p.stamina).toBe(10);
  });
});
