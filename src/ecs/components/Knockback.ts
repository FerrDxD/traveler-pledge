/** Knockback pushes decay over this window (ARCHITECT §11.7, provisional). */
export const KNOCKBACK_DURATION_MS = 150;

/** Temporary decaying push applied after a hit; velocity is in px/s until `endsAtMs`. */
export interface Knockback {
  velocityX: number;
  velocityY: number;
  endsAtMs: number;
}
