import type { InputAction } from './bindings';

export interface BufferedPress {
  readonly action: InputAction;
  readonly pressedAtMs: number;
}

export class InputBuffer {
  private readonly presses: BufferedPress[] = [];

  push(action: InputAction, pressedAtMs: number): void {
    if (!Number.isFinite(pressedAtMs) || pressedAtMs < 0) {
      throw new RangeError('Input timestamp must be finite and non-negative.');
    }
    this.presses.push({ action, pressedAtMs });
    this.presses.sort((a, b) => a.pressedAtMs - b.pressedAtMs);
  }

  consume(action: InputAction, nowMs: number, bufferWindowMs: number): BufferedPress | undefined {
    this.validateWindow(nowMs, bufferWindowMs);
    this.clearExpired(nowMs, bufferWindowMs);
    const index = this.presses.findIndex((press) => press.action === action);
    if (index < 0) return undefined;
    return this.presses.splice(index, 1)[0];
  }

  clearExpired(nowMs: number, bufferWindowMs: number): void {
    this.validateWindow(nowMs, bufferWindowMs);
    for (let i = this.presses.length - 1; i >= 0; i--) {
      const press = this.presses[i];
      if (press && nowMs - press.pressedAtMs > bufferWindowMs) this.presses.splice(i, 1);
    }
  }

  /** Drops every buffered press, for example when a save is loaded. */
  clear(): void {
    this.presses.length = 0;
  }

  private validateWindow(nowMs: number, bufferWindowMs: number): void {
    if (
      !Number.isFinite(nowMs) ||
      nowMs < 0 ||
      !Number.isFinite(bufferWindowMs) ||
      bufferWindowMs < 0
    ) {
      throw new RangeError('Input time and buffer window must be finite and non-negative.');
    }
  }
}
