import { describe, expect, it } from 'vitest';
import { InputBuffer } from '../../src/input/InputBuffer';
import { InputManager } from '../../src/input/InputManager';
import { KeyboardInputAdapter } from '../../src/input/KeyboardInputAdapter';

class FakeWindow extends EventTarget {}
class FakeKeyboardEvent extends Event {
  constructor(
    type: string,
    readonly code: string,
  ) {
    super(type, { cancelable: true });
  }
}

describe('KeyboardInputAdapter', () => {
  it('queues ordered keyboard input and timestamps presses using simulation time', () => {
    const target = new FakeWindow();
    const manager = new InputManager();
    const buffer = new InputBuffer();
    let simulationTime = 40;
    const adapter = new KeyboardInputAdapter(
      target as Window,
      manager,
      buffer,
      () => simulationTime,
    );
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'KeyJ'));
    simulationTime = 60;
    target.dispatchEvent(new FakeKeyboardEvent('keyup', 'KeyJ'));
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'KeyJ'));

    adapter.applyQueuedEvents();

    expect(buffer.consume('attack', 60, 0)?.pressedAtMs).toBe(60);
    expect(manager.isDown('attack')).toBe(true);
    expect(manager.wasReleased('attack')).toBe(true);
    adapter.destroy();
  });

  it('releases held keys when the window blurs and removes listeners on destroy', () => {    const target = new FakeWindow();
    const manager = new InputManager();
    const buffer = new InputBuffer();
    const adapter = new KeyboardInputAdapter(target as Window, manager, buffer, () => 0);
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'KeyJ'));
    adapter.applyQueuedEvents();
    target.dispatchEvent(new Event('blur'));
    adapter.applyQueuedEvents();
    expect(manager.isDown('attack')).toBe(false);

    adapter.destroy();
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'KeyJ'));
    adapter.applyQueuedEvents();
    expect(manager.isDown('attack')).toBe(false);
  });

  it('captures the next raw key for remapping without firing a game action', async () => {
    const target = new FakeWindow();
    const manager = new InputManager();
    const buffer = new InputBuffer();
    const adapter = new KeyboardInputAdapter(target as Window, manager, buffer, () => 0);

    const capture = adapter.captureNextKey();
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'KeyQ'));
    await expect(capture).resolves.toBe('KeyQ');

    adapter.applyQueuedEvents();
    expect(manager.isDown('attack')).toBe(false);

    // An unbound key still resolves, so any physical key can be assigned.
    const second = adapter.captureNextKey();
    target.dispatchEvent(new FakeKeyboardEvent('keydown', 'F7'));
    await expect(second).resolves.toBe('F7');
    adapter.destroy();
  });
});
