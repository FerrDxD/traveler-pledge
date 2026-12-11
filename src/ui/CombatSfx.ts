export const COMBAT_SFX_KINDS = ['swing', 'hit', 'parry', 'perfectDodge', 'hurt'] as const;
export type CombatSfxKind = (typeof COMBAT_SFX_KINDS)[number];

const FREQUENCIES: Record<CombatSfxKind, number> = {
  swing: 520,
  hit: 180,
  parry: 880,
  perfectDodge: 660,
  hurt: 140,
};

const DURATIONS: Record<CombatSfxKind, number> = {
  swing: 0.08,
  hit: 0.1,
  parry: 0.18,
  perfectDodge: 0.16,
  hurt: 0.14,
};

/**
 * Tiny synthesized combat blips (no audio assets exist yet). Created lazily
 * on first play so no AudioContext exists before a user gesture; silently
 * no-ops where WebAudio is unavailable.
 */
export class CombatSfx {
  private context: AudioContext | undefined;

  constructor(
    private readonly createContext: () => AudioContext | undefined = defaultAudioContext,
  ) {}

  play(kind: CombatSfxKind): void {
    try {
      const ctx = (this.context ??= this.createContext());
      if (!ctx) return;
      void ctx.resume?.().catch(() => undefined);
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = kind === 'parry' ? 'square' : 'triangle';
      oscillator.frequency.value = FREQUENCIES[kind];
      const startAt = ctx.currentTime;
      gain.gain.setValueAtTime(0.06, startAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + DURATIONS[kind]);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + DURATIONS[kind]);
    } catch {
      // Audio feedback must never break gameplay.
    }
  }
}

function defaultAudioContext(): AudioContext | undefined {
  return typeof AudioContext !== 'undefined' ? new AudioContext() : undefined;
}
