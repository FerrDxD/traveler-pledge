// Guncangan layar: fungsi murni berdasarkan waktu simulasi. Hanya dunia yang bergeser.
export const REDUCED_SHAKE_FACTOR = 0.25;

export interface ShakeOffset {
  x: number;
  y: number;
}

export function screenShakeOffset(
  simTimeMs: number,
  startMs: number,
  durationMs: number,
  amplitude: number,
  reduce: boolean,
): ShakeOffset {
  if (durationMs <= 0 || amplitude <= 0) return { x: 0, y: 0 };
  if (simTimeMs < startMs || simTimeMs >= startMs + durationMs) return { x: 0, y: 0 };
  const elapsed = simTimeMs - startMs;
  const t = elapsed / durationMs;
  const decay = (1 - t) * (1 - t);
  const factor = (reduce ? REDUCED_SHAKE_FACTOR : 1) * amplitude * decay;
  const x = Math.round(Math.sin(elapsed * 0.09 + 1.3) * factor);
  const y = Math.round(Math.cos(elapsed * 0.113) * factor * 0.6);
  return { x, y };
}
