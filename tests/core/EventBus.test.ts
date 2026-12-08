import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';

interface TestEvents {
  signal: { value: number };
}

describe('EventBus', () => {
  it('delivers payloads synchronously in subscription order', () => {
    const bus = new EventBus<TestEvents>();
    const calls: number[] = [];
    bus.on('signal', ({ value }) => calls.push(value));
    bus.on('signal', ({ value }) => calls.push(value + 1));

    bus.emit('signal', { value: 3 });

    expect(calls).toEqual([3, 4]);
  });

  it('unsubscribes idempotently', () => {
    const bus = new EventBus<TestEvents>();
    let calls = 0;
    const unsubscribe = bus.on('signal', () => calls++);

    unsubscribe();
    unsubscribe();
    bus.emit('signal', { value: 1 });

    expect(calls).toBe(0);
  });

  it('uses a stable listener snapshot when listeners change during emission', () => {
    const bus = new EventBus<TestEvents>();
    const calls: string[] = [];
    let unsubscribeSecond = (): void => {};
    bus.on('signal', () => {
      calls.push('first');
      unsubscribeSecond();
      bus.on('signal', () => calls.push('late'));
    });
    unsubscribeSecond = bus.on('signal', () => calls.push('second'));

    bus.emit('signal', { value: 1 });
    expect(calls).toEqual(['first', 'second']);

    calls.length = 0;
    bus.emit('signal', { value: 1 });
    expect(calls).toEqual(['first', 'late']);
  });

  it('supports nested synchronous emissions', () => {
    const bus = new EventBus<TestEvents>();
    const calls: number[] = [];
    bus.on('signal', ({ value }) => {
      calls.push(value);
      if (value === 1) bus.emit('signal', { value: 2 });
    });

    bus.emit('signal', { value: 1 });

    expect(calls).toEqual([1, 2]);
  });
});
