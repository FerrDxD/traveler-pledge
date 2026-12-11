export interface ActiveStatus {
  defId: string;
  endsAtMs: number;
  /** Next DoT tick time; for modifiers this mirrors the expiry and is unused. */
  nextTickAtMs: number;
}

export interface StatusEffects {
  active: ActiveStatus[];
}

export function createStatusEffects(): StatusEffects {
  return { active: [] };
}
