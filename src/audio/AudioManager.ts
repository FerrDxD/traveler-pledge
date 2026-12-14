export const MUSIC_TRACK_IDS = ['guild', 'forest', 'demon', 'cave'] as const;
export type MusicTrackId = (typeof MUSIC_TRACK_IDS)[number];

interface MusicTrackDef {
  /** Placeholder motif, in Hz. Replaced when collaborator-composed music lands. */
  notes: readonly number[];
  tempoMs: number;
}

/**
 * Placeholder area motifs. These are synthesized in code, so no third-party
 * audio licence applies yet (see CREDITS.md). Real tracks replace these notes
 * one for one without changing the audio manager API.
 */
export const MUSIC_TRACKS: Readonly<Record<MusicTrackId, MusicTrackDef>> = {
  guild: { notes: [220, 277.18, 329.63, 277.18, 246.94, 293.66], tempoMs: 900 },
  forest: { notes: [196, 246.94, 293.66, 392, 293.66, 246.94], tempoMs: 820 },
  demon: { notes: [146.83, 174.61, 207.65, 174.61, 155.56, 130.81], tempoMs: 760 },
  cave: { notes: [164.81, 196, 220, 196, 174.61, 146.83], tempoMs: 1100 },
};

/** Maps an area id to one of the four MVP area moods. */
export function trackForArea(areaId: string): MusicTrackId {
  if (areaId.startsWith('area_guild')) return 'guild';
  if (areaId.startsWith('area_forest')) return 'forest';
  if (areaId.startsWith('area_cave')) return 'cave';
  return 'demon';
}

export const AUDIO_SFX_KINDS = [
  'swing',
  'hit',
  'parry',
  'perfectDodge',
  'hurt',
  'pickup',
  'uiMove',
  'uiConfirm',
  'save',
] as const;
export type AudioSfxKind = (typeof AUDIO_SFX_KINDS)[number];

interface SfxDef {
  frequency: number;
  durationSec: number;
  wave: OscillatorType;
  gain: number;
}

const SFX: Readonly<Record<AudioSfxKind, SfxDef>> = {
  swing: { frequency: 520, durationSec: 0.08, wave: 'triangle', gain: 0.06 },
  hit: { frequency: 180, durationSec: 0.1, wave: 'triangle', gain: 0.06 },
  parry: { frequency: 880, durationSec: 0.18, wave: 'square', gain: 0.05 },
  perfectDodge: { frequency: 660, durationSec: 0.16, wave: 'triangle', gain: 0.06 },
  hurt: { frequency: 140, durationSec: 0.14, wave: 'triangle', gain: 0.07 },
  pickup: { frequency: 740, durationSec: 0.1, wave: 'triangle', gain: 0.05 },
  uiMove: { frequency: 440, durationSec: 0.04, wave: 'square', gain: 0.025 },
  uiConfirm: { frequency: 620, durationSec: 0.07, wave: 'square', gain: 0.03 },
  save: { frequency: 980, durationSec: 0.2, wave: 'triangle', gain: 0.05 },
};

export interface AudioManagerOptions {
  createContext?: () => AudioContext | undefined;
  schedule?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  cancel?: (handle: ReturnType<typeof setTimeout>) => void;
}

function defaultAudioContext(): AudioContext | undefined {
  return typeof AudioContext !== 'undefined' ? new AudioContext() : undefined;
}

/**
 * Owns every audio context in the game. Nothing is created or resumed before
 * `unlock()` runs from the first user gesture (browser autoplay policy), and
 * music requested before then is remembered and starts on unlock.
 */
export class AudioManager {
  private context: AudioContext | undefined;
  private unlocked = false;
  private musicVolume = 70;
  private sfxVolume = 80;
  private desiredTrack: MusicTrackId | undefined;
  private activeTrack: MusicTrackId | undefined;
  private noteIndex = 0;
  private musicTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly createContext: () => AudioContext | undefined;
  private readonly schedule: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  private readonly cancel: (handle: ReturnType<typeof setTimeout>) => void;

  constructor(options: AudioManagerOptions = {}) {
    this.createContext = options.createContext ?? defaultAudioContext;
    this.schedule =
      options.schedule ?? ((callback, delayMs) => setTimeout(callback, delayMs));
    this.cancel = options.cancel ?? ((handle) => clearTimeout(handle));
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  get currentTrack(): MusicTrackId | undefined {
    return this.activeTrack;
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = clampVolume(volume);
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clampVolume(volume);
  }

  /** Call from a real pointer/key event; safe to call repeatedly. */
  unlock(): void {
    if (this.unlocked) return;
    const context = (this.context ??= this.createContext());
    if (!context) return;
    this.unlocked = true;
    void context.resume?.().catch(() => undefined);
    if (this.desiredTrack && !this.activeTrack) this.beginTrack(this.desiredTrack);
  }

  /** Requests an area track. Playback waits for unlock when needed. */
  playMusic(track: MusicTrackId): void {
    this.desiredTrack = track;
    if (!this.unlocked) return;
    if (this.activeTrack === track) return;
    this.stopMusic();
    this.desiredTrack = track;
    this.beginTrack(track);
  }

  stopMusic(): void {
    this.desiredTrack = undefined;
    this.activeTrack = undefined;
    this.noteIndex = 0;
    if (this.musicTimer !== undefined) {
      this.cancel(this.musicTimer);
      this.musicTimer = undefined;
    }
  }

  playSfx(kind: AudioSfxKind): void {
    if (!this.unlocked || this.sfxVolume <= 0) return;
    const context = this.context;
    if (!context) return;
    const def = SFX[kind];
    this.tone(context, def.frequency, def.durationSec, def.wave, (this.sfxVolume / 100) * def.gain);
  }

  destroy(): void {
    this.stopMusic();
    if (this.unlocked) void this.context?.close?.().catch(() => undefined);
    this.context = undefined;
    this.unlocked = false;
  }

  private beginTrack(track: MusicTrackId): void {
    this.activeTrack = track;
    this.noteIndex = 0;
    this.scheduleNextNote();
  }

  private scheduleNextNote(): void {
    const context = this.context;
    const track = this.activeTrack;
    if (!context || !track) return;
    const def = MUSIC_TRACKS[track];
    if (this.musicVolume > 0) {
      const note = def.notes[this.noteIndex % def.notes.length]!;
      this.tone(context, note, (def.tempoMs / 1000) * 0.9, 'triangle', (this.musicVolume / 100) * 0.045);
    }
    this.noteIndex += 1;
    this.musicTimer = this.schedule(() => this.scheduleNextNote(), def.tempoMs);
  }

  private tone(
    context: AudioContext,
    frequency: number,
    durationSec: number,
    wave: OscillatorType,
    gainValue: number,
  ): void {
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = wave;
      oscillator.frequency.value = frequency;
      const startAt = context.currentTime;
      gain.gain.setValueAtTime(Math.max(0.0001, gainValue), startAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + durationSec);
    } catch {
      // Audio is feedback only; failure must never break gameplay.
    }
  }
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
