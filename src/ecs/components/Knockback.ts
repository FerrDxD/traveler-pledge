/** Temporary decaying push applied after a hit; velocity is in px/s until `endsAtMs`. */
export interface Knockback {
  velocityX: number;
  velocityY: number;
  endsAtMs: number;
}
