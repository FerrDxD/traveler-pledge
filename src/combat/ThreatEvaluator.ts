import { getAttackPhase, type AttackInstance, type AttackerTeam } from './AttackInstance';
import { intersects, type Rect } from '../utils/Rect';

export interface Threat {
  attack: AttackInstance;
  msUntilHit: number;
}

/**
 * Pure dodge/parry window query (ARCHITECT §11.4): does any opposing windup
 * attack land on the target hurtbox within `windowMs` after the press
 * timestamp? Press time — not execution time — drives the judgement, so
 * input buffering can neither help nor hurt the window.
 */
export function queryThreats(
  attacks: Iterable<AttackInstance>,
  targetHurtbox: Rect,
  targetTeam: AttackerTeam,
  pressedAtMs: number,
  windowMs: number,
): Threat[] {
  if (!Number.isFinite(windowMs) || windowMs < 0) {
    throw new RangeError('Threat window must be finite and non-negative.');
  }
  if (!Number.isFinite(pressedAtMs)) return [];
  const threats: Threat[] = [];
  for (const attack of attacks) {
    if (attack.ownerTeam === targetTeam) continue;
    if (getAttackPhase(attack, pressedAtMs) !== 'windup') continue;
    const msUntilHit = attack.hitAtMs - pressedAtMs;
    if (msUntilHit < 0 || msUntilHit > windowMs) continue;
    if (!intersects(attack.hitbox, targetHurtbox)) continue;
    threats.push({ attack, msUntilHit });
  }
  threats.sort((a, b) => a.msUntilHit - b.msUntilHit || a.attack.id - b.attack.id);
  return threats;
}
