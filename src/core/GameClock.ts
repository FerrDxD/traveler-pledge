export interface GameClockOptions {
  startTimeMs: number;
  dayLengthMs: number;
}

export class GameClock {
  private elapsed = 0;
  private timeOfDay: number;
  private readonly dayLength: number;

  constructor({ startTimeMs, dayLengthMs }: GameClockOptions) {
    if (!Number.isFinite(startTimeMs) || !Number.isFinite(dayLengthMs) || dayLengthMs <= 0) {
      throw new RangeError('Game clock times must be finite and dayLengthMs must be positive.');
    }

    this.dayLength = dayLengthMs;
    this.timeOfDay = ((startTimeMs % dayLengthMs) + dayLengthMs) % dayLengthMs;
  }

  get elapsedMs(): number {
    return this.elapsed;
  }

  get timeOfDayMs(): number {
    return this.timeOfDay;
  }

  get dayLengthMs(): number {
    return this.dayLength;
  }

  /** 1-based in-game day counter used by the HUD clock. */
  get day(): number {
    return Math.floor(this.elapsed / this.dayLength) + 1;
  }

  /**
   * Restores the clock from a save: sets the in-game day and time of day.
   * Used on load; a day of 1 with a time of day is the state after a save.
   */
  restore(options: { day: number; timeOfDayMs: number }): void {
    const day = Math.max(1, Math.floor(options.day));
    const timeOfDay = ((options.timeOfDayMs % this.dayLength) + this.dayLength) % this.dayLength;
    this.elapsed = (day - 1) * this.dayLength + timeOfDay;
    this.timeOfDay = timeOfDay;
  }

  advance(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError('Game clock delta must be a finite non-negative number.');
    }

    this.elapsed += deltaMs;
    this.timeOfDay = (this.timeOfDay + deltaMs) % this.dayLength;
  }
}
