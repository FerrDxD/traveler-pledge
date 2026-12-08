import { describe, expect, it } from 'vitest';
import { InputManager } from '../../src/input/InputManager';

describe('InputManager', () => {
  it('tracks press, down and release states without duplicate key-repeat presses', () => {
    const input = new InputManager();
    input.press('KeyJ');
    input.press('KeyJ');

    expect(input.wasPressed('attack')).toBe(true);
    expect(input.isDown('attack')).toBe(true);
    input.endFrame();
    expect(input.wasPressed('attack')).toBe(false);

    input.release('KeyJ');
    expect(input.wasReleased('attack')).toBe(true);
    expect(input.isDown('attack')).toBe(false);
  });

  it('supports remapping and rejects conflicting key bindings', () => {
    const input = new InputManager();
    input.remap('attack', ['KeyF']);
    input.press('KeyF');
    expect(input.wasPressed('attack')).toBe(true);
    expect(() => input.remap('dash', ['KeyF'])).toThrow(/already bound/i);
  });
});
