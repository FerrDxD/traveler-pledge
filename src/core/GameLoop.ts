// Game loop fixed timestep: logika 60 update/detik, render mengikuti refresh rate.
export const STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 250;

export class GameLoop {
  private acc = 0;
  /** Waktu simulasi dalam milidetik. */
  simTimeMs = 0;
  private steps = 0;

  constructor(
    private update: (dtSec: number, simTimeMs: number) => void,
    private render: (alpha: number) => void,
  ) {}

  tick(deltaMs: number): void {
    // lindungi dari nilai negatif / NaN
    const delta = Number.isFinite(deltaMs) ? Math.max(0, Math.min(deltaMs, MAX_FRAME_MS)) : 0;
    this.acc += delta;
    let guard = 0;
    while (this.acc >= STEP_MS && guard < 20) {
      this.simTimeMs += STEP_MS;
      this.steps += 1;
      this.update(STEP_MS / 1000, this.simTimeMs);
      this.acc -= STEP_MS;
      guard++;
    }
    if (guard >= 20) this.acc = 0;
    this.render(this.acc / STEP_MS);
  }

  reset(): void {
    this.acc = 0;
    this.simTimeMs = 0;
    this.steps = 0;
  }
}
