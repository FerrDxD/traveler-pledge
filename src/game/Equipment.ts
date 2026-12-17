// Equipment: senjata dan armor punya slot khusus, bukan item tas.
export interface Equipment {
  weapon: string | null;
  armor: string | null;
}

export function createEquipment(weapon: string | null = null, armor: string | null = null): Equipment {
  return { weapon, armor };
}

export function equipItem(eq: Equipment, slot: 'weapon' | 'armor', id: string): string | null {
  const previous = eq[slot];
  eq[slot] = id;
  return previous ?? null;
}

export function cloneEquipment(eq: Equipment): Equipment {
  return { weapon: eq.weapon, armor: eq.armor };
}
