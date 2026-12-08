import { describe, expect, it } from 'vitest';
import { InputBuffer } from '../../src/input/InputBuffer';

describe('InputBuffer', () => {
  it('consumes each buffered press once in timestamp order', () => {
    const buffer = new InputBuffer();
    buffer.push('attack', 20);
    buffer.push('attack', 10);

    expect(buffer.consume('attack', 20, 100)?.pressedAtMs).toBe(10);
    expect(buffer.consume('attack', 20, 100)?.pressedAtMs).toBe(20);
    expect(buffer.consume('attack', 20, 100)).toBeUndefined();
  });

  it('includes presses at the expiry boundary and expires older presses', () => {
    const buffer = new InputBuffer();
    buffer.push('dash', 100);
    buffer.push('dash', 99);

    expect(buffer.consume('dash', 200, 100)?.pressedAtMs).toBe(100);
    expect(buffer.consume('dash', 200, 100)).toBeUndefined();
  });

  it('rejects invalid timestamps and buffer windows', () => {
    const buffer = new InputBuffer();
    expect(() => buffer.push('attack', Number.NaN)).toThrow(RangeError);
    expect(() => buffer.consume('attack', 1, -1)).toThrow(RangeError);
  });
});
