// Input sentuh: overlay tombol virtual tetap (joystick, dash, serang) yang menyuntik aksi ke InputManager.
import type { InputAction } from './bindings';
import type { InputManager } from './InputManager';

export const JOYSTICK_DEADZONE_PX = 10;

/** Perangkat sentuh: pointer kasar atau punya dukungan sentuh. */
export function isTouchDevice(view: Window | null = typeof window !== 'undefined' ? window : null): boolean {
  if (!view) return false;
  const coarse = view.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in view || (view.navigator?.maxTouchPoints ?? 0) > 0;
  return coarse || hasTouch;
}

type TouchAction = 'attack' | 'dash' | 'interact' | 'use_item_1' | 'use_item_2' | 'use_item_3' | 'bag' | 'pause';
type TouchManager = Pick<InputManager, 'injectPress' | 'release'>;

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
    const item1 = this.makeButton('use_item_1', 'Item 1', 'touch-btn-quick');
    const item2 = this.makeButton('use_item_2', 'Item 2', 'touch-btn-quick');
    const item3 = this.makeButton('use_item_3', 'Item 3', 'touch-btn-quick');
    item1.setAttribute('aria-label', 'Pakai item slot 1');
    item2.setAttribute('aria-label', 'Pakai item slot 2');
    item3.setAttribute('aria-label', 'Pakai item slot 3');
    quick.append(item1, item2, item3);

    const actions = this.doc.createElement('div');
    actions.className = 'touch-actions';
    const interact = this.makeButton('interact', 'Interaksi', 'touch-btn-interact');
    const dash = this.makeButton('dash', 'Dash', 'touch-btn-dash');
    const attack = this.makeButton('attack', 'Serang', 'touch-btn-attack');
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
    this.doc.defaultView?.addEventListener('pointerdown', this.onAnyPointerDown, true);

    if (isTouchDevice(this.doc.defaultView)) this.show();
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
    this.doc.defaultView?.removeEventListener('pointerdown', this.onAnyPointerDown, true);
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

  private onAnyPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') this.show();
  };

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
