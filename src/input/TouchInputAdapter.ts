// Input sentuh: overlay tombol virtual tetap (joystick, dash, serang) yang menyuntik aksi ke InputManager.
import type { InputAction } from './bindings';
import type { InputManager } from './InputManager';
import { iconSvg, type IconName } from '@/ui/skillIcons';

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

type TouchAction = 'attack' | 'dash' | 'interact' | 'use_item_1' | 'use_item_2' | 'use_item_3' | 'bag' | 'pause' | 'skill';
type TouchManager = Pick<InputManager, 'injectPress' | 'release'>;

/** State skill button untuk setSkillState. */
export interface SkillState {
  visible: boolean;
  icon: IconName | null;
  name: string;
  cooldownRemainingMs: number;
  cooldownMs: number;
  ready: boolean;
}

/** Sumber jumlah item untuk tombol cepat Item 1–3 di overlay sentuh. */
export interface TouchQuickSlots {
  setQuickSlots(slots: readonly ({ qty: number } | null)[]): void;
}

/** Overlay sentuh lengkap: jumlah item cepat, status tombol serang, dan skill state. */
export interface TouchOverlay extends TouchQuickSlots {
  setAttackEnabled(enabled: boolean): void;
  setSkillState(state: SkillState): void;
  setInteraction(available: boolean): void;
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
  private attackIconWrapper: HTMLElement | null = null;
  private skillBtn: HTMLElement | null = null;
  private skillIconWrapper: HTMLElement | null = null;
  private attackEnabled = true;
  private interactionAvailable = false;
  private currentIcon: IconName = 'sword';
  private quickSig = '';
  private skillSig = '';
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
    const dash = this.makeButton('dash', 'Dash', 'touch-btn-dash');
    const attack = this.makeAttackButton('attack', 'Serang', 'touch-btn-attack');
    this.attackBtn = attack;
    // interact dihapus — attack menjadi tombol kontekstual (sword ↔ chat)
    // skill button created lazily in setSkillState
    actions.append(dash, attack);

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
    (this.attackBtn as HTMLButtonElement).disabled = !enabled && !this.interactionAvailable;
    this.attackBtn.classList.toggle('is-disabled', !enabled && !this.interactionAvailable);
    this.attackBtn.setAttribute('aria-label', this.interactionAvailable
      ? 'Interaksi'
      : enabled ? 'Serang' : 'Serang (butuh pedang)');
    this.attackBtn.setAttribute('aria-disabled', String(!enabled && !this.interactionAvailable));
    if (!enabled && !this.interactionAvailable) {
      this.attackBtn.classList.remove('is-pressed');
      this.manager.release('attack');
    }
  }

  /** Atur state tombol skill: keterlihatan, ikon, cooldown. */
  setSkillState(state: SkillState): void {
    if (this.disposed) return;
    const sig = JSON.stringify(state);
    if (sig === this.skillSig) return;
    this.skillSig = sig;

    // Lazy-create skill button on first visible=true
    if (state.visible && !this.skillBtn) {
      this.createSkillButton();
    }
    if (!this.skillBtn) return;

    const cdOverlay = this.skillBtn.querySelector('.touch-cd-overlay') as HTMLElement | null;
    const cdText = this.skillBtn.querySelector('.touch-cd-text') as HTMLElement | null;

    if (state.visible) {
      this.skillBtn.style.display = 'flex';
      if (this.skillIconWrapper) {
        this.skillIconWrapper.innerHTML = iconSvg(state.icon!);
      }
      this.skillBtn.setAttribute('aria-label', state.name);
    } else {
      this.skillBtn.style.display = 'none';
    }
    if (cdOverlay && cdText) {
      if (!state.ready && state.cooldownMs > 0) {
        const pct = Math.max(0, 1 - state.cooldownRemainingMs / state.cooldownMs);
        const bg = `conic-gradient(transparent 0deg,rgba(0,0,0,0.5) ${pct * 360}deg,rgba(0,0,0,0.5) ${pct * 360}deg)`;
        cdOverlay.setAttribute('style', `position:absolute;inset:-4px;border-radius:50%;background:${bg};display:block;`);
        cdText.textContent = String(Math.ceil(state.cooldownRemainingMs / 1000));
      } else {
        cdOverlay.setAttribute('style', 'position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(transparent 0deg,rgba(0,0,0,0.5) 0deg,rgba(0,0,0,0.5) 360deg);display:none;');
        cdText.textContent = '';
      }
    }
  }

  private createSkillButton(): void {
    const btn = this.doc.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = 'touch-btn touch-btn-skill';
    btn.style.display = 'flex';
    btn.setAttribute('aria-label', 'Kemampuan');

    // Wrapper for icon so innerHTML doesn't wipe cooldown children
    const iconWrapper = this.doc.createElement('div');
    iconWrapper.className = 'touch-icon';
    iconWrapper.innerHTML = iconSvg('sword');
    btn.appendChild(iconWrapper);
    this.skillIconWrapper = iconWrapper;

    const cdOverlay = this.doc.createElement('div');
    cdOverlay.className = 'touch-cd-overlay';
    cdOverlay.style.cssText = 'position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(transparent 0deg,rgba(0,0,0,0.5) 0deg,rgba(0,0,0,0.5) 360deg);display:none;';
    const cdText = this.doc.createElement('div');
    cdText.className = 'touch-cd-text';
    cdText.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font:12px/1 monospace;color:#e6f2ea;';
    cdText.textContent = '';
    btn.append(cdOverlay, cdText);

    btn.addEventListener('pointerdown', (e) => this.onButtonDown(e, 'skill', btn));
    btn.addEventListener('pointerup', (e) => this.onButtonEnd(e));
    btn.addEventListener('pointercancel', (e) => this.onButtonEnd(e));
    btn.addEventListener('lostpointercapture', (e) => this.onButtonEnd(e));

    // Insert before dash in actions grid
    const actions = this.root.querySelector('.touch-actions') as HTMLElement;
    const dashBtn = actions?.querySelector('.touch-btn-dash') as HTMLElement;
    if (actions && dashBtn) {
      actions.insertBefore(btn, dashBtn);
    } else if (actions) {
      actions.prepend(btn);
    }
    this.skillBtn = btn;
  }

  /** Atur apakah interaksi tersedia; mengubah ikon tombol serang ke chat. */
  setInteraction(available: boolean): void {
    if (this.disposed) return;
    const sig = String(available);
    // periksa perubahan
    if (available === this.interactionAvailable) return;
    this.interactionAvailable = available;

    const swordIcon = iconSvg('sword');
    const chatIcon = iconSvg('chat');

    if (available) {
      this.currentIcon = 'chat';
      this.attackBtn.textContent = 'Interaksi';
      if (this.attackIconWrapper) {
        this.attackIconWrapper.innerHTML = chatIcon;
        this.attackBtn.appendChild(this.attackIconWrapper);
      }
      this.attackBtn.setAttribute('aria-label', 'Interaksi');
    } else {
      this.currentIcon = 'sword';
      this.attackBtn.textContent = this.attackEnabled ? 'Serang' : 'Serang (butuh pedang)';
      if (this.attackIconWrapper) {
        this.attackIconWrapper.innerHTML = swordIcon;
        this.attackBtn.appendChild(this.attackIconWrapper);
      }
      this.attackBtn.setAttribute('aria-label', this.attackEnabled ? 'Serang' : 'Serang (butuh pedang)');
    }

    // update disabled state
    const disabled = !this.attackEnabled && !available;
    (this.attackBtn as HTMLButtonElement).disabled = disabled;
    this.attackBtn.classList.toggle('is-disabled', disabled);
    this.attackBtn.setAttribute('aria-disabled', String(disabled));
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

  private makeAttackButton(action: TouchAction, label: string, extraClass: string): HTMLElement {
    const btn = this.doc.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = `touch-btn ${extraClass}`;
    btn.textContent = label;
    btn.setAttribute('aria-label', label);

    // Wrapper for icon so innerHTML doesn't wipe children
    const iconWrapper = this.doc.createElement('div');
    iconWrapper.className = 'touch-icon';
    iconWrapper.innerHTML = iconSvg('sword');
    btn.appendChild(iconWrapper);
    this.attackIconWrapper = iconWrapper;

    btn.addEventListener('pointerdown', (e) => this.onButtonDown(e, action, btn));
    btn.addEventListener('pointerup', (e) => this.onButtonEnd(e));
    btn.addEventListener('pointercancel', (e) => this.onButtonEnd(e));
    btn.addEventListener('lostpointercapture', (e) => this.onButtonEnd(e));
    return btn;
  }

  private makeSkillButton(action: TouchAction, label: string, extraClass: string): HTMLElement {
    const btn = this.doc.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.className = `touch-btn ${extraClass}`;
    btn.style.display = 'none'; // tersembunyi sampai setSkillState(true)
    btn.setAttribute('aria-label', label);
    btn.innerHTML = iconSvg('sword');
    const cdOverlay = this.doc.createElement('div');
    cdOverlay.className = 'touch-cd-overlay';
    cdOverlay.style.cssText = 'position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(transparent 0deg,rgba(0,0,0,0.5) 0deg,rgba(0,0,0,0.5) 360deg);display:none;';
    const cdText = this.doc.createElement('div');
    cdText.className = 'touch-cd-text';
    cdText.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font:12px/1 monospace;color:#e6f2ea;';
    cdText.textContent = '';
    btn.append(cdOverlay, cdText);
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
    if (action === 'attack' && !this.attackEnabled && !this.interactionAvailable) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    // attack button context-switches to interact when available
    const effectiveAction: InputAction = action === 'attack' && this.interactionAvailable ? 'interact' : action;
    this.buttonPointers.set(e.pointerId, { action: effectiveAction as TouchAction, el });
    el.classList.add('is-pressed');
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture opsional
    }
    this.manager.injectPress(effectiveAction);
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
