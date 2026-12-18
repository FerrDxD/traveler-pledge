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
