// GameClock: jam dalam game dan fase siang/sore/malam. 1 menit nyata = 10 menit game.
import { clamp } from '@/utils/math';

export type DayPhase = 'day' | 'evening' | 'night';

export interface ClockSnapshot {
  day: number;
  minute: number;
}

export interface ClockOverlay {
  color: number;
  alpha: number;
}

export const MINUTES_PER_REAL_SECOND = 10;
export const MINUTES_PER_DAY = 1440;
export const START_MINUTE = 8 * 60;

export class GameClock {
  day = 1;
  /** menit dalam hari, 0..1440 (boleh pecahan saat berjalan) */
  minute: number = START_MINUTE;

  advance(dtSec: number): void {
    if (dtSec <= 0) return;
    this.minute += dtSec * MINUTES_PER_REAL_SECOND;
    while (this.minute >= MINUTES_PER_DAY) {
      this.minute -= MINUTES_PER_DAY;
      this.day += 1;
    }
  }

  get hour(): number {
    return Math.floor(this.minute / 60) % 24;
  }
  get minuteOfHour(): number {
    return Math.floor(this.minute % 60);
  }
  get dayMinutes(): number {
    return Math.floor(this.minute);
  }

  phase(): DayPhase {
    const m = this.dayMinutes;
    if (m >= 6 * 60 && m < 18 * 60) return 'day';
    if (m >= 18 * 60 && m < 21 * 60) return 'evening';
    return 'night';
  }

  phaseLabel(): string {
    const p = this.phase();
    return p === 'day' ? 'Siang' : p === 'evening' ? 'Sore' : 'Malam';
  }

  phaseGlyph(): string {
    const p = this.phase();
    return p === 'day' ? '☀' : p === 'evening' ? '◐' : '☾';
  }

  timeText(): string {
    const hh = String(this.hour).padStart(2, '0');
    const mm = String(this.minuteOfHour).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  /** Overlay warna layar. Siang transparan, sore hangat, malam biru gelap. */
  overlay(): ClockOverlay {
    const m = this.dayMinutes;
    if (m >= 6 * 60 + 30 && m < 17 * 60 + 30) return { color: 0x000000, alpha: 0 };
    if (m >= 17 * 60 + 30 && m < 18 * 60) {
      const t = (m - (17 * 60 + 30)) / 30;
      return { color: 0xff7a3a, alpha: 0.16 * t };
    }
    if (m >= 18 * 60 && m < 21 * 60) {
      const t = (m - 18 * 60) / 180;
      return { color: 0x2a2455, alpha: 0.14 + 0.22 * t };
    }
    if (m >= 21 * 60 || m < 5 * 60) return { color: 0x101030, alpha: 0.4 };
    const t = (m - 5 * 60) / 90;
    return { color: 0x101030, alpha: 0.4 * (1 - clamp(t, 0, 1)) };
  }

  /** Pengali jarak aggro musuh: malam sedikit lebih waspada. */
  enemyAggroMult(): number {
    return this.phase() === 'night' ? 1.25 : 1;
  }

  toJSON(): ClockSnapshot {
    return { day: this.day, minute: this.minute };
  }

  load(data: ClockSnapshot): void {
    this.day = Math.max(1, Math.floor(data.day));
    this.minute = ((data.minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  }

  reset(): void {
    this.day = 1;
    this.minute = START_MINUTE;
  }
}
