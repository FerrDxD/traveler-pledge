export const STEP_MS = 1000 / 60;
export const MAX_FRAME_MS = 250;

export class GameLoop {
  private accumulatorMs = 0;
  private simulationTimeMs = 0;

  constructor(
    private readonly update: (dtSec: number, simTimeMs: number) => void,
    private readonly render: (alpha: number) => void,
  ) {}

  get simTimeMs(): number {
    return this.simulationTimeMs;
  }

  tick(deltaMs: number): void {
    const safeDeltaMs = Number.isFinite(deltaMs) ? Math.max(0, Math.min(deltaMs, MAX_FRAME_MS)) : 0;
    this.accumulatorMs += safeDeltaMs;

    while (this.accumulatorMs >= STEP_MS) {
      this.simulationTimeMs += STEP_MS;
      this.update(STEP_MS / 1000, this.simulationTimeMs);
      this.accumulatorMs -= STEP_MS;
    }

    this.render(this.accumulatorMs / STEP_MS);
  }
}
