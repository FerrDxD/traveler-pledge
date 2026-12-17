// Penilaian jendela dodge sempurna dan parry. Fungsi murni, tanpa PixiJS.
import type { AttackInstance, Team } from './AttackInstance';
import { intersects, type Rect } from '@/utils/math';

export interface Threat {
  attack: AttackInstance;
  msUntilHit: number;
}

/**
 * Cari serangan musuh yang akan mengenai target dalam windowMs setelah tombol ditekan.
 * Waktu dinilai dari timestamp tekan (pressedAtMs), bukan waktu eksekusi.
 */
export function queryThreats(
  attacks: Iterable<AttackInstance>,
  targetHurtbox: Rect,
  targetTeam: Team,
  pressedAtMs: number,
  windowMs: number,
): Threat[] {
  const out: Threat[] = [];
  for (const a of attacks) {
    if (a.phase !== 'windup' || a.ownerTeam === targetTeam) continue;
    const msUntilHit = a.hitAtMs - pressedAtMs;
    if (msUntilHit < 0 || msUntilHit > windowMs) continue;
    if (!intersects(a.hitbox, targetHurtbox)) continue;
    out.push({ attack: a, msUntilHit });
  }
  return out;
}
