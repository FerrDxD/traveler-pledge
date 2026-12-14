import {
  actionForKey,
  DEFAULT_BINDINGS,
  INPUT_ACTIONS,
  type InputAction,
} from './bindings';

export class InputManager {
  private currentBindings: Record<InputAction, string[]> = Object.fromEntries(
    Object.entries(DEFAULT_BINDINGS).map(([action, keys]) => [action, [...keys]]),
  ) as Record<InputAction, string[]>;
  private readonly downCodes = new Set<string>();
  private readonly pressed = new Set<InputAction>();
  private readonly released = new Set<InputAction>();

  constructor(initialBindings?: Partial<Record<InputAction, readonly string[]>>) {
    if (initialBindings) this.replaceBindings(initialBindings);
  }

  get bindings(): Readonly<Record<InputAction, readonly string[]>> {
    return this.currentBindings;
  }

  hasBinding(code: string): boolean {
    return actionForKey(this.currentBindings, code) !== undefined;
  }

  /**
   * Applies a full binding set (for example persisted settings). Missing or
   * invalid entries fall back to their defaults; conflicting keys are rejected
   * before any action changes so controls can never become unusable.
   */
  replaceBindings(bindings: Partial<Record<InputAction, readonly string[]>>): void {
    const next = {} as Record<InputAction, string[]>;
    const seen = new Map<string, InputAction>();
    for (const action of INPUT_ACTIONS) {
      const provided = bindings[action];
      const normalized =
        provided && provided.length > 0
          ? [...new Set(provided.filter((code) => code.length > 0))]
          : [...DEFAULT_BINDINGS[action]];
      if (normalized.length === 0) throw new Error(`Action ${action} needs at least one key.`);
      for (const code of normalized) {
        const owner = seen.get(code);
        if (owner)
          throw new Error(`Key ${code} is already bound to another action (${owner}).`);
        seen.set(code, action);
      }
      next[action] = normalized;
    }
    this.currentBindings = next;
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
