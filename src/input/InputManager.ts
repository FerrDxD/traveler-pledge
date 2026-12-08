import { actionForKey, DEFAULT_BINDINGS, type InputAction } from './bindings';

export class InputManager {
  private currentBindings: Record<InputAction, string[]> = Object.fromEntries(
    Object.entries(DEFAULT_BINDINGS).map(([action, keys]) => [action, [...keys]]),
  ) as Record<InputAction, string[]>;
  private readonly downCodes = new Set<string>();
  private readonly pressed = new Set<InputAction>();
  private readonly released = new Set<InputAction>();

  get bindings(): Readonly<Record<InputAction, readonly string[]>> {
    return this.currentBindings;
  }

  hasBinding(code: string): boolean {
    return actionForKey(this.currentBindings, code) !== undefined;
  }

  isCodeDown(code: string): boolean {
    return this.downCodes.has(code);
  }

  releaseAll(): void {
    for (const code of [...this.downCodes]) this.release(code);
  }

  press(code: string): void {
    if (this.downCodes.has(code)) return;
    this.downCodes.add(code);
    const action = actionForKey(this.currentBindings, code);
    if (action) this.pressed.add(action);
  }

  release(code: string): void {
    if (!this.downCodes.delete(code)) return;
    const action = actionForKey(this.currentBindings, code);
    if (action) this.released.add(action);
  }

  isDown(action: InputAction): boolean {
    return this.currentBindings[action].some((code) => this.downCodes.has(code));
  }

  wasPressed(action: InputAction): boolean {
    return this.pressed.has(action);
  }

  wasReleased(action: InputAction): boolean {
    return this.released.has(action);
  }

  remap(action: InputAction, codes: readonly string[]): void {
    const normalized = [...new Set(codes)];
    const conflict = normalized.find((code) =>
      Object.entries(this.currentBindings).some(
        ([otherAction, otherCodes]) => otherAction !== action && otherCodes.includes(code),
      ),
    );
    if (conflict) throw new Error(`Key ${conflict} is already bound to another action.`);
    this.currentBindings[action] = normalized;
  }

  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
  }
}
