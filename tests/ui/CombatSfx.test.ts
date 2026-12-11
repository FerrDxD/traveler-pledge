import { describe, expect, it, vi } from 'vitest';
import { CombatSfx, COMBAT_SFX_KINDS } from '../../src/ui/CombatSfx';

interface FakeOscillator {
  frequency: { value: number };
  type: string;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

function fakeAudioContext() {
  const oscillators: FakeOscillator[] = [];
  class FakeGain {
    gain = { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    connect = vi.fn();
  }
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator: vi.fn(() => {
      const osc: FakeOscillator = {
        frequency: { value: 0 },
        type: '',
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => new FakeGain()),
    resume: vi.fn(async () => undefined),
  };
  return { ctx, oscillators };
}

describe('CombatSfx', () => {
  it('plays distinct synth blips for each combat feedback kind', () => {
    const { ctx, oscillators } = fakeAudioContext();
    const sfx = new CombatSfx(() => ctx as unknown as AudioContext);

    for (const kind of COMBAT_SFX_KINDS) sfx.play(kind);

    expect(oscillators).toHaveLength(COMBAT_SFX_KINDS.length);
    const frequencies = oscillators.map((o) => o.frequency.value);
    expect(new Set(frequencies).size).toBe(frequencies.length);
    for (const osc of oscillators) {
      expect(osc.start).toHaveBeenCalledTimes(1);
      expect(osc.stop).toHaveBeenCalledTimes(1);
    }
  });

  it('is a no-op when WebAudio is unavailable', () => {
    const sfx = new CombatSfx(() => undefined);
    expect(() => sfx.play('parry')).not.toThrow();
  });
});
