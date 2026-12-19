// Input sentuh: overlay tombol virtual tetap (joystick, dash, serang) yang menyuntik aksi ke InputManager.
import type { InputAction } from './bindings';
import type { InputManager } from './InputManager';

export const JOYSTICK_DEADZONE_PX = 10;

/**
 * Perangkat mobile: pointer utama kasar (sentuh) — jadi HUD virtual hanya
 * muncul di hp/tablet. Desktop dengan layar sentuh tetap bernilai false
 * (pointer utama tetap mouse), sehingga overlay virtual disembunyikan di sana.
 */
export function isMobileTouch(view: Window | null = typeof window !== 'undefined' ? window : null): boolean {
  if (!view) return false;
  const coarse = view.matchMedia?.('(pointer: coarse)');
  if (coarse) return coarse.matches;
  // fallback hanya bila media query pointer tidak didukung browser
  return (view.navigator?.maxTouchPoints ?? 0) > 0;
}

type TouchAction = 'attack' | 'dash' | 'interact' | 'use_item_1' | 'use_item_2' | 'use_item_3' | 'bag' | 'pause';
type TouchManager = Pick<InputManager, 'injectPress' | 'release'>;

/** Sumber jumlah item untuk tombol cepat Item 1–3 di overlay sentuh. */
export interface TouchQuickSlots {
  setQuickSlots(slots: readonly ({ qty: number } | null)[]): void;
}

/** Overlay sentuh lengkap: jumlah item cepat dan status tombol serang. */
export interface TouchOverlay extends TouchQuickSlots {
  setAttackEnabled(enabled: boolean): void;
}

/** Arah joystick menjadi aksi gerak; mendukung 8 arah (diagonal). */
export function joystickActions(dx: number, dy: number, deadzone = JOYSTICK_DEADZONE_PX): InputAction[] {
  const actions: InputAction[] = [];
  if (dx <= -deadzone) actions.push('move_left');
  else if (dx >= deadzone) actions.push('move_right');
  if (dy <= -deadzone) actions.push('move_up');
  else if (dy >= deadzone) actions.push('move_down');
  return actions;
}

export class TouchInputAdapter {
  private root: HTMLElement;
  private joyBase: HTMLElement;
  private joyKnob: HTMLElement;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private held = new Set<InputAction>();
  private buttonPointers = new Map<number, { action: TouchAction; el: HTMLElement }>();
  private quickButtons: { el: HTMLElement; label: string }[] = [];
  private attackBtn: HTMLElement;
  private attackEnabled = true;
  private quickSig = '';
  private disposed = false;

  constructor(
    private manager: TouchManager,
    private doc: Document = document,
  ) {
    this.root = this.doc.createElement('div');
    this.root.id = 'touch-controls';
    this.root.className = 'touch-controls';
    this.root.setAttribute('aria-hidden', 'true');

    this.joyBase = this.doc.createElement('div');
    this.joyBase.className = 'touch-joystick';
    this.joyBase.setAttribute('aria-label', 'Joystick gerak');
    const ring = this.doc.createElement('div');
    ring.className = 'touch-joystick-ring';
    this.joyKnob = this.doc.createElement('div');
    this.joyKnob.className = 'touch-joystick-knob';
    this.joyBase.append(ring, this.joyKnob);

    const menu = this.doc.createElement('div');
    menu.className = 'touch-menu';
    const bag = this.makeButton('bag', 'Tas', 'touch-btn-menu touch-btn-bag');
    const pause = this.makeButton('pause', 'Jeda', 'touch-btn-menu touch-btn-pause');
    menu.append(bag, pause);

    const quick = this.doc.createElement('div');
    quick.className = 'touch-quick';
    this.quickButtons = [
      { el: this.makeButton('use_item_1', 'Item 1', 'touch-btn-quick'), label: 'Item 1' },
      { el: this.makeButton('use_item_2', 'Item 2', 'touch-btn-quick'), label: 'Item 2' },
      { el: this.makeButton('use_item_3', 'Item 3', 'touch-btn-quick'), label: 'Item 3' },
    ];
    quick.append(...this.quickButtons.map((b) => b.el));

    const actions = this.doc.createElement('div');
    actions.className = 'touch-actions';
    const interact = this.makeButton('interact', 'Interaksi', 'touch-btn-interact');
    const dash = this.makeButton('dash', 'Dash', 'touch-btn-dash');
    const attack = this.makeButton('attack', 'Serang', 'touch-btn-attack');
    this.attackBtn = attack;
    actions.append(interact, dash, attack);

    this.root.append(menu, quick, this.joyBase, actions);
    this.doc.body.appendChild(this.root);

    this.joyBase.addEventListener('pointerdown', this.onJoyDown);
    this.joyBase.addEventListener('pointermove', this.onJoyMove);
    this.joyBase.addEventListener('pointerup', this.onJoyEnd);
    this.joyBase.addEventListener('pointercancel', this.onJoyEnd);
    this.joyBase.addEventListener('lostpointercapture', this.onJoyEnd);
    this.doc.defaultView?.addEventListener('blur', this.resetAll);
    this.doc.addEventListener('visibilitychange', this.onVisibility);

    this.setQuickSlots([]);
    if (isMobileTouch(this.doc.defaultView)) this.show();
  }

  /** Perbarui jumlah item di tombol cepat Item 1–3; slot kosong diredupkan. */
  setQuickSlots(slots: readonly ({ qty: number } | null)[]): void {
    if (this.disposed) return;
    const counts = [0, 1, 2].map((i) => {
      const qty = slots[i]?.qty ?? 0;
      return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0;
    });
    const sig = counts.join(',');
    if (sig === this.quickSig) return;
    this.quickSig = sig;
    counts.forEach((qty, i) => {
      const entry = this.quickButtons[i]!;
      const empty = qty <= 0;
      entry.el.textContent = empty ? entry.label : `${entry.label} ×${qty}`;
      if (empty) entry.el.classList.add('is-empty');
      else entry.el.classList.remove('is-empty');
      entry.el.setAttribute('aria-label', `Pakai item slot ${i + 1}${empty ? ' (kosong)' : ` (${qty})`}`);
    });
  }

  /** Aktif/nonaktifkan tombol Serang (mis. nonaktif sebelum Regara punya pedang). */
  setAttackEnabled(enabled: boolean): void {
    if (this.disposed || this.attackEnabled === enabled) return;
    this.attackEnabled = enabled;
    (this.attackBtn as HTMLButtonElement).disabled = !enabled;
    this.attackBtn.classList.toggle('is-disabled', !enabled);
    this.attackBtn.setAttribute('aria-label', enabled ? 'Serang' : 'Serang (butuh pedang)');
    this.attackBtn.setAttribute('aria-disabled', String(!enabled));
    if (!enabled) {
      this.attackBtn.classList.remove('is-pressed');
      this.manager.release('attack');
    }
  }

  /** Lepas semua elemen dan listener; aman dipanggil sekali. */
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetAll();
    this.joyBase.removeEventListener('pointerdown', this.onJoyDown);
    this.joyBase.removeEventListener('pointermove', this.onJoyMove);
    this.joyBase.removeEventListener('pointerup', this.onJoyEnd);
    this.joyBase.removeEventListener('pointercancel', this.onJoyEnd);
    this.joyBase.removeEventListener('lostpointercapture', this.onJoyEnd);
    this.doc.defaultView?.removeEventListener('blur', this.resetAll);
    this.doc.removeEventListener('visibilitychange', this.onVisibility);
    this.root.remove();
  }

  private makeButton(action: TouchAction, label: string, extraClass: string): HTMLElement {
    const btn = this.doc.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = `touch-btn ${extraClass}`;
    btn.textContent = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('pointerdown', (e) => this.onButtonDown(e, action, btn));
    btn.addEventListener('pointerup', (e) => this.onButtonEnd(e));
    btn.addEventListener('pointercancel', (e) => this.onButtonEnd(e));
    btn.addEventListener('lostpointercapture', (e) => this.onButtonEnd(e));
    return btn;
  }

  private show(): void {
    this.root.classList.add('visible');
    this.root.setAttribute('aria-hidden', 'false');
  }

  private onVisibility = (): void => {
    if (this.doc.visibilityState === 'hidden') this.resetAll();
  };

  private setHeld(next: InputAction[]): void {
    const nextSet = new Set(next);
    for (const action of [...this.held]) {
      if (!nextSet.has(action)) {
        this.manager.release(action);
        this.held.delete(action);
      }
    }
    for (const action of nextSet) {
      if (!this.held.has(action)) {
        this.manager.injectPress(action);
        this.held.add(action);
      }
    }
  }

  private onJoyDown = (e: PointerEvent): void => {
    if (this.joyPointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.joyPointerId = e.pointerId;
    const rect = this.joyBase.getBoundingClientRect();
    this.joyCenterX = rect.left + rect.width / 2;
    this.joyCenterY = rect.top + rect.height / 2;
    try {
      this.joyBase.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture opsional
    }
    this.joyBase.classList.add('is-active');
    this.updateJoystick(e.clientX, e.clientY);
  };

  private onJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    e.preventDefault();
    this.updateJoystick(e.clientX, e.clientY);
  };

  private onJoyEnd = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    this.joyPointerId = null;
    this.joyBase.classList.remove('is-active');
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.setHeld([]);
  };

  private updateJoystick(clientX: number, clientY: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const maxDist = Math.max(1, this.joyBase.clientWidth * 0.3);
    const len = Math.hypot(dx, dy);
    const scale = len > maxDist ? maxDist / len : 1;
    this.joyKnob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    this.setHeld(joystickActions(dx, dy));
  }

  private onButtonDown = (e: PointerEvent, action: TouchAction, el: HTMLElement): void => {
    if (this.buttonPointers.has(e.pointerId)) return;
    if (action === 'attack' && !this.attackEnabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.buttonPointers.set(e.pointerId, { action, el });
    el.classList.add('is-pressed');
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture opsional
    }
    this.manager.injectPress(action);
  };

  private onButtonEnd = (e: PointerEvent): void => {
    const entry = this.buttonPointers.get(e.pointerId);
    if (!entry) return;
    this.buttonPointers.delete(e.pointerId);
    // jari lain mungkin masih menahan tombol atau aksi yang sama
    let stillOnElement = false;
    let stillHeld = false;
    for (const other of this.buttonPointers.values()) {
      if (other.el === entry.el) stillOnElement = true;
      if (other.action === entry.action) stillHeld = true;
    }
    if (!stillOnElement) entry.el.classList.remove('is-pressed');
    if (!stillHeld) this.manager.release(entry.action);
  };

  private resetAll = (): void => {
    this.joyPointerId = null;
    this.joyBase.classList.remove('is-active');
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.setHeld([]);
    for (const [, entry] of this.buttonPointers) {
      entry.el.classList.remove('is-pressed');
      this.manager.release(entry.action);
    }
    this.buttonPointers.clear();
  };
}
