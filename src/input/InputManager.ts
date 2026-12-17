// Input keyboard dengan aksi yang bisa di-remap, plus capture tombol mentah untuk pengaturan.
import { defaultBindings, type Bindings, type InputAction } from './bindings';

export type KeyDownHandler = (code: string) => void;
export type KeyUpHandler = (code: string) => void;

export class KeyboardInputAdapter {
  private down = new Set<string>();
  private capture: ((code: string) => void) | null = null;
  private onDown: KeyDownHandler | null = null;
  private onUp: KeyUpHandler | null = null;
  private isBound: (code: string) => boolean = () => false;
  private keydown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.capture) {
      e.preventDefault();
      const cb = this.capture;
      this.capture = null;
      cb(code === 'Escape' ? '' : code);
      return;
    }
    if (this.isBound(code) || code === 'Tab' || code.startsWith('Arrow') || code === 'Space') {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.down.add(code);
    this.onDown?.(code);
  };
  private keyup = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
    this.onUp?.(e.code);
  };
  private blur = (): void => {
    this.down.clear();
  };

  attach(onDown: KeyDownHandler, onUp: KeyUpHandler, isBound: (code: string) => boolean): void {
    this.onDown = onDown;
    this.onUp = onUp;
    this.isBound = isBound;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.keydown);
      window.addEventListener('keyup', this.keyup);
      window.addEventListener('blur', this.blur);
    }
  }

  detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.keydown);
      window.removeEventListener('keyup', this.keyup);
      window.removeEventListener('blur', this.blur);
    }
  }

  /** Tangkap tombol mentah berikutnya. Tombol yang ditangkap tidak memicu aksi game. Escape = batal (''). */
  captureNextKey(): Promise<string> {
    return new Promise((resolve) => {
      this.capture = resolve;
    });
  }

  get capturing(): boolean {
    return this.capture !== null;
  }
}

export type InputSource = 'keyboard' | 'gamepad';

export class InputManager {
  bindings: Bindings = defaultBindings();
  private pressedCodes = new Set<string>();
  private downActions = new Set<InputAction>();
  private justPressedActions = new Set<InputAction>();

  constructor(private adapter: KeyboardInputAdapter) {
    this.adapter.attach(
      (code) => this.handleDown(code),
      (code) => this.handleUp(code),
      (code) => this.isBound(code),
    );
  }

  setBindings(bindings: Bindings): void {
    this.bindings = bindings;
  }

  private isBound(code: string): boolean {
    for (const keys of Object.values(this.bindings)) {
      if (keys.includes(code)) return true;
    }
    return false;
  }

  private actionsFor(code: string): InputAction[] {
    const out: InputAction[] = [];
    for (const action of Object.keys(this.bindings) as InputAction[]) {
      if (this.bindings[action].includes(code)) out.push(action);
    }
    return out;
  }

  private handleDown(code: string): void {
    this.pressedCodes.add(code);
    for (const a of this.actionsFor(code)) {
      this.downActions.add(a);
      this.justPressedActions.add(a);
    }
  }

  private handleUp(code: string): void {
    this.pressedCodes.delete(code);
    for (const a of this.actionsFor(code)) {
      // tombol aksi masih ditekan bila ada tombol lain untuk aksi yang sama
      const stillDown = this.bindings[a].some((k) => this.pressedCodes.has(k));
      if (!stillDown) this.downActions.delete(a);
    }
  }

  down(action: InputAction): boolean {
    return this.downActions.has(action);
  }

  /** true sekali per penekanan; mengonsumsi event. */
  wasPressed(action: InputAction): boolean {
    if (this.justPressedActions.has(action)) {
      this.justPressedActions.delete(action);
      return true;
    }
    return false;
  }

  /** Bersihkan event tekan di akhir tiap langkah simulasi. */
  endFrame(): void {
    this.justPressedActions.clear();
  }

  captureNextKey(): Promise<string> {
    return this.adapter.captureNextKey();
  }

  get capturing(): boolean {
    return this.adapter.capturing;
  }

  clearAll(): void {
    this.pressedCodes.clear();
    this.downActions.clear();
    this.justPressedActions.clear();
  }

  /** Untuk gamepad opsional: suntik aksi tekan dari sumber lain. */
  injectPress(action: InputAction): void {
    this.downActions.add(action);
    this.justPressedActions.add(action);
  }

  release(action: InputAction): void {
    this.downActions.delete(action);
  }
}
