// Audio manager memakai Howler.js. Playback menunggu interaksi pengguna pertama.
import { Howl, Howler } from 'howler';

const MUSIC_FILES: Record<string, string> = {
  guild: 'assets/audio/music/guild.wav',
  forest: 'assets/audio/music/forest.wav',
  demon: 'assets/audio/music/demon.wav',
  cave: 'assets/audio/music/cave.wav',
};

const SFX_NAMES = [
  'sfx_attack',
  'sfx_slash_iron',
  'sfx_slash_warden',
  'sfx_boss_defeat',
  'sfx_hit',
  'sfx_parry',
  'sfx_dodge',
  'sfx_hurt',
  'sfx_enemy_die',
  'sfx_pickup',
  'sfx_ui',
  'sfx_confirm',
  'sfx_error',
  'sfx_door',
  'sfx_cook',
  'sfx_eat',
  'sfx_levelup',
  'sfx_what',
];

function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel}`;
}

export class AudioManager {
  private unlocked = false;
  private desiredMusic: string | null = null;
  private currentMusicName: string | null = null;
  private musicHowl: Howl | null = null;
  private sfxHowls = new Map<string, Howl>();
  private musicVolume = 0.7;
  private sfxVolume = 0.8;
  private musicTracks = new Map<string, Howl>();
  private available = true;

  constructor() {
    try {
      if (typeof window === 'undefined') this.available = false;
    } catch {
      this.available = false;
    }
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }
  get isAvailable(): boolean {
    return this.available;
  }
  get currentMusic(): string | null {
    return this.currentMusicName;
  }
  get hasAudioContext(): boolean {
    try {
      return typeof Howler.ctx !== 'undefined' && Howler.ctx !== null;
    } catch {
      return false;
    }
  }

  setMusicVolume(volume0to100: number): void {
    this.musicVolume = Math.max(0, Math.min(100, volume0to100)) / 100;
    if (this.musicHowl) this.musicHowl.volume(this.musicVolume * 0.6);
  }

  setSfxVolume(volume0to100: number): void {
    this.sfxVolume = Math.max(0, Math.min(100, volume0to100)) / 100;
    for (const h of this.sfxHowls.values()) h.volume(this.sfxVolume);
  }

  /** Dipanggil setelah gesture pengguna pertama (klik/tombol/ketukan). */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      if (typeof Howler.ctx !== 'undefined' && Howler.ctx?.state === 'suspended') void Howler.ctx.resume();
    } catch {
      // abaikan
    }
    if (this.desiredMusic) this.startMusic(this.desiredMusic);
  }

  playMusic(name: string): void {
    this.desiredMusic = name;
    if (!this.unlocked || !this.available) return;
    this.startMusic(name);
  }

  stopMusic(): void {
    this.desiredMusic = null;
    if (this.musicHowl) {
      try {
        this.musicHowl.stop();
      } catch {
        // abaikan
      }
    }
    this.musicHowl = null;
    this.currentMusicName = null;
  }

  private getTrack(name: string): Howl | null {
    let howl = this.musicTracks.get(name);
    if (!howl) {
      try {
        howl = new Howl({ src: [assetUrl(MUSIC_FILES[name] ?? '')], loop: true, volume: this.musicVolume * 0.6, preload: true });
        this.musicTracks.set(name, howl);
      } catch {
        return null;
      }
    }
    return howl;
  }

  private startMusic(name: string): void {
    if (!MUSIC_FILES[name]) return;
    if (this.currentMusicName === name && this.musicHowl?.playing()) return;
    if (this.musicHowl) {
      try {
        this.musicHowl.stop();
      } catch {
        // abaikan
      }
    }
    const howl = this.getTrack(name);
    if (!howl) return;
    this.musicHowl = howl;
    this.currentMusicName = name;
    try {
      howl.volume(this.musicVolume * 0.6);
      howl.play();
    } catch {
      // audio tidak tersedia: permainan tetap berjalan tanpa suara
      this.available = false;
    }
  }

  playSfx(name: string): void {
    if (!this.unlocked || !this.available || this.sfxVolume <= 0) return;
    if (!SFX_NAMES.includes(name)) return;
    let howl = this.sfxHowls.get(name);
    if (!howl) {
      try {
        howl = new Howl({ src: [assetUrl(`assets/audio/sfx/${name}.wav`)], volume: this.sfxVolume, preload: true });
        this.sfxHowls.set(name, howl);
      } catch {
        return;
      }
    }
    try {
      howl.volume(this.sfxVolume);
      howl.play();
    } catch {
      // abaikan
    }
  }

  destroy(): void {
    this.stopMusic();
    for (const h of this.musicTracks.values()) {
      try {
        h.unload();
      } catch {
        // abaikan
      }
    }
    for (const h of this.sfxHowls.values()) {
      try {
        h.unload();
      } catch {
        // abaikan
      }
    }
    this.musicTracks.clear();
    this.sfxHowls.clear();
  }
}
