import { actionForKey } from './bindings';
import { InputManager } from './InputManager';
import { InputBuffer } from './InputBuffer';

interface QueuedKeyEvent {
  readonly code: string;
  readonly down: boolean;
}

/**
 * Hands the next raw key code to a UI flow (settings remapping). While a
 * capture is pending, bound-key handling is suspended so the new key cannot
 * also trigger a game action.
 */
export interface KeyCapture {
  captureNextKey(): Promise<string>;
  cancelKeyCapture(): void;
}

export class KeyboardInputAdapter implements KeyCapture {
  private readonly queue: QueuedKeyEvent[] = [];
  private captured: ((code: string) => void) | undefined;
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.captured) {
      event.preventDefault();
      const resolve = this.captured;
      this.captured = undefined;
      resolve(event.code);
      return;
    }
    if (this.inputManager.hasBinding(event.code)) {
      event.preventDefault();
      this.queue.push({ code: event.code, down: true });
    }
  };
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (this.captured) {
      event.preventDefault();
      return;
    }
    if (this.inputManager.hasBinding(event.code)) {
      event.preventDefault();
      this.queue.push({ code: event.code, down: false });
    }
  };
  private readonly onBlur = (): void => {
    this.queue.push({ code: '*', down: false });
  };

  constructor(
    private readonly target: Window,
    private readonly inputManager: InputManager,
    private readonly inputBuffer: InputBuffer,
    private readonly getSimulationTimeMs: () => number,
  ) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  applyQueuedEvents(simulationTimeMs = this.getSimulationTimeMs()): void {    const simTimeMs = simulationTimeMs;
    const queue = this.queue.splice(0);
    for (const event of queue) {
      if (event.code === '*') {
        this.inputManager.releaseAll();
        continue;
      }
      const action = actionForKey(this.inputManager.bindings, event.code);
      if (event.down) {
        const wasDown = this.inputManager.isCodeDown(event.code);
        this.inputManager.press(event.code);
        if (!wasDown && action) this.inputBuffer.push(action, simTimeMs);
      } else {
        this.inputManager.release(event.code);
      }
    }
  }

  captureNextKey(): Promise<string> {
    this.cancelKeyCapture();
    return new Promise<string>((resolve) => {
      this.captured = resolve;
    });
  }

  cancelKeyCapture(): void {
    this.captured = undefined;
  }

  destroy(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.queue.length = 0;
    this.inputManager.releaseAll();
  }
}
