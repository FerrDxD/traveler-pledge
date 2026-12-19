// Perhitungan damage: damage = max(1, attack - defense) dengan variasi kecil.
export interface RngLike {
  next(): number;
}

export function calcDamage(atk: number, def: number, rng: RngLike, variance: number): number {
  const base = Math.max(1, atk - def);
  const factor = 1 + (rng.next() * 2 - 1) * variance;
  return Math.max(1, Math.round(base * factor));
}

// Riposte parry: damage normal + bonus (bonus 0.3 = +30% dari damage normal).
export function parryRiposte(baseDamage: number, bonus: number): number {
  return Math.max(1, Math.round(baseDamage * (1 + bonus)));
}

// Lifesteal: minimal 1 HP bila damage > 0 dan fraksi > 0.
export function lifestealHeal(damage: number, fraction: number): number {
  if (damage <= 0 || fraction <= 0) return 0;
  return Math.max(1, Math.round(damage * fraction));
}

export interface LifestealCapState {
  lastMs: number | null;
  available: number;
}

export function createLifestealCapState(): LifestealCapState {
  return { lastMs: null, available: 0 };
}

// Lifesteal dengan batas laju heal: maksimal maxPerSecond HP per detik.
// Isi ulang bertahap (maks tersimpan = maxPerSecond), jadi heal tetap utuh
// selama pemain tidak menyerang terus-menerus. Tanpa maxPerSecond, sama dengan lifestealHeal.
export function lifestealHealCapped(
  state: LifestealCapState,
  nowMs: number,
  damage: number,
  fraction: number,
  maxPerSecond?: number,
): { heal: number; state: LifestealCapState } {
  const raw = lifestealHeal(damage, fraction);
  if (raw <= 0) return { heal: 0, state };
  const rate = maxPerSecond === undefined ? 0 : Math.max(0, maxPerSecond);
  if (rate === 0) return { heal: raw, state };
  const elapsedMs = state.lastMs === null ? 0 : Math.max(0, nowMs - state.lastMs);
  const available = state.lastMs === null
    ? rate
    : Math.min(rate, state.available + (rate * elapsedMs) / 1000);
  const heal = Math.min(raw, Math.floor(available + 1e-9));
  return {
    heal,
    state: { lastMs: nowMs, available: Math.max(0, available - heal) },
  };
}
