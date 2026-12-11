import type { StatusEffectDef } from '../content/schema';
import type { ActiveStatus } from '../ecs/components/StatusEffects';

export type { ActiveStatus };

export interface StatusTick {
  defId: string;
  damage: number;
}

function validateDef(def: StatusEffectDef): void {
  if (!Number.isFinite(def.durationMs) || def.durationMs <= 0) {
    throw new RangeError(`Status "${def.id}" durationMs must be finite and positive.`);
  }
  if (def.kind === 'dot') {
    if (!def.tickMs || !Number.isFinite(def.tickMs) || def.tickMs <= 0) {
      throw new RangeError(`Status "${def.id}" tickMs must be finite and positive.`);
    }
    if (def.tickDamage === undefined || !Number.isFinite(def.tickDamage) || def.tickDamage < 0) {
      throw new RangeError(`Status "${def.id}" tickDamage must be finite and non-negative.`);
    }
  }
  if (
    def.kind === 'modifier' &&
    def.speedMult !== undefined &&
    (!Number.isFinite(def.speedMult) || def.speedMult < 0)
  ) {
    throw new RangeError(`Status "${def.id}" speedMult must be finite and non-negative.`);
  }
}

/**
 * Apply a status following its data stack rule. `ignore` leaves an existing
 * instance untouched (returns false); `refresh` extends expiry and resets
 * the tick schedule. Returns whether the status was applied.
 */
export function applyStatus(
  active: ActiveStatus[],
  def: StatusEffectDef,
  nowMs: number,
  durationOverrideMs?: number,
): boolean {
  validateDef(def);
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError('Status application time must be finite and non-negative.');
  }
  const durationMs = durationOverrideMs ?? def.durationMs;
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new RangeError('Status duration override must be finite and positive.');
  }
  const existing = active.find((status) => status.defId === def.id);
  if (existing) {
    if (def.stack === 'ignore') return false;
    existing.endsAtMs = nowMs + durationMs;
    existing.nextTickAtMs = def.kind === 'dot' ? nowMs + def.tickMs! : existing.endsAtMs;
    return true;
  }
  active.push({
    defId: def.id,
    endsAtMs: nowMs + durationMs,
    nextTickAtMs: def.kind === 'dot' ? nowMs + def.tickMs! : nowMs + durationMs,
  });
  return true;
}

export function hasStatus(active: readonly ActiveStatus[], defId: string, nowMs: number): boolean {
  return active.some((status) => status.defId === defId && nowMs < status.endsAtMs);
}

/** Product of active modifier speed multipliers at `nowMs` (1 when none). */
export function getSpeedMultiplier(
  active: readonly ActiveStatus[],
  defsById: ReadonlyMap<string, StatusEffectDef>,
  nowMs: number,
): number {
  let multiplier = 1;
  for (const status of active) {
    if (nowMs >= status.endsAtMs) continue;
    const def = defsById.get(status.defId);
    if (def?.kind === 'modifier' && def.speedMult !== undefined) multiplier *= def.speedMult;
  }
  return multiplier;
}

export function pruneExpiredStatuses(active: ActiveStatus[], nowMs: number): number {
  let removed = 0;
  for (let i = active.length - 1; i >= 0; i -= 1) {
    if (nowMs >= active[i]!.endsAtMs) {
      active.splice(i, 1);
      removed += 1;
    }
  }
  return removed;
}

/** Collect DoT ticks due at `nowMs`, advancing each schedule. No tick fires at/after expiry. */
export function collectDueTicks(
  active: ActiveStatus[],
  defsById: ReadonlyMap<string, StatusEffectDef>,
  nowMs: number,
): StatusTick[] {
  const ticks: StatusTick[] = [];
  for (const status of active) {
    const def = defsById.get(status.defId);
    if (def?.kind !== 'dot') continue;
    while (status.nextTickAtMs <= nowMs && status.nextTickAtMs < status.endsAtMs) {
      ticks.push({ defId: status.defId, damage: def.tickDamage! });
      status.nextTickAtMs += def.tickMs!;
    }
  }
  return ticks;
}
