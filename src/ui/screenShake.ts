export interface ScreenShakeOffset {
  x: number;
  y: number;
}

const ZERO: ScreenShakeOffset = { x: 0, y: 0 };

/**
 * Deterministic decaying shake. The offset is a pure function of simulation
 * time so feedback and tests do not depend on frame timing. When reduced motion
 * is requested the caller passes `amplitude * 0.25` instead of zero so combat
 * still has a hint of impact without moving the screen far.
 */
export function screenShakeOffset(
  nowMs: number,
  startedAtMs: number,
  durationMs: number,
  amplitudePx: number,
): ScreenShakeOffset {
  if (
    !Number.isFinite(nowMs) ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(durationMs) ||
    !Number.isFinite(amplitudePx) ||
    durationMs <= 0 ||
    amplitudePx <= 0
  ) {
    return ZERO;
  }
  const elapsed = nowMs - startedAtMs;
  if (elapsed < 0 || elapsed >= durationMs) return ZERO;
  const remaining = 1 - elapsed / durationMs;
  const decay = remaining * remaining;
  // Two incommensurate frequencies read as a shake rather than a sway.
  return {
    x: Math.round(Math.sin(elapsed * 0.11) * amplitudePx * decay),
    y: Math.round(Math.cos(elapsed * 0.17) * amplitudePx * 0.6 * decay),
  };
}

export const REDUCED_SHAKE_FACTOR = 0.25;
