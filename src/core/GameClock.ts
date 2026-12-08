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

  advance(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError('Game clock delta must be a finite non-negative number.');
    }

    this.elapsed += deltaMs;
    this.timeOfDay = (this.timeOfDay + deltaMs) % this.dayLength;
  }
}
