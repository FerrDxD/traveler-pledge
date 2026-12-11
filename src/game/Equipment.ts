import type { EquipmentDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Combatant } from '../ecs/components/Combatant';
import type { World } from '../ecs/World';

export type EquipmentSlot = 'weapon' | 'armor';

export interface PlayerBaseStats {
  atk: number;
  def: number;
}

/**
 * Dedicated weapon/armor slots — equipment never occupies bag slots
 * (ARCHITECT §12.2). Final player stats = base + equipment bonuses; level
 * bonuses fold into the base stats supplied by the caller.
 */
export class Equipment {
  private weaponId: string | null = null;
  private armorId: string | null = null;

  equip(def: EquipmentDef): string | null {
    if (def.slot !== 'weapon' && def.slot !== 'armor') {
      throw new Error(`Equipment "${def.id}" has invalid slot "${String(def.slot)}".`);
    }
    if (def.slot === 'weapon') {
      const previous = this.weaponId;
      this.weaponId = def.id;
      return previous;
    }
    const previous = this.armorId;
    this.armorId = def.id;
    return previous;
  }

  unequip(slot: EquipmentSlot): string | null {
    if (slot === 'weapon') {
      const previous = this.weaponId;
      this.weaponId = null;
      return previous;
    }
    const previous = this.armorId;
    this.armorId = null;
    return previous;
  }

  equippedId(slot: EquipmentSlot): string | null {
    return slot === 'weapon' ? this.weaponId : this.armorId;
  }

  bonuses(defsById: ReadonlyMap<string, EquipmentDef>): { atk: number; def: number } {
    let atk = 0;
    let def = 0;
    for (const id of [this.weaponId, this.armorId]) {
      if (!id) continue;
      const equipped = defsById.get(id);
      if (!equipped)
        throw new Error(`Equipped item "${id}" is missing from the equipment registry.`);
      atk += equipped.atk ?? 0;
      def += equipped.def ?? 0;
    }
    return { atk, def };
  }

  attackId(defsById: ReadonlyMap<string, EquipmentDef>): string | undefined {
    if (!this.weaponId) return undefined;
    const weapon = defsById.get(this.weaponId);
    if (!weapon)
      throw new Error(`Equipped weapon "${this.weaponId}" is missing from the equipment registry.`);
    return weapon.attackId;
  }
}

export function computePlayerStats(
  base: PlayerBaseStats,
  equipment: Equipment,
  defsById: ReadonlyMap<string, EquipmentDef>,
): { atk: number; def: number } {
  const bonus = equipment.bonuses(defsById);
  return { atk: base.atk + bonus.atk, def: base.def + bonus.def };
}

/** Write computed stats onto the player's combatant component. Returns the applied stats. */
export function syncPlayerCombatant(
  world: World,
  playerId: EntityId,
  equipment: Equipment,
  defsById: ReadonlyMap<string, EquipmentDef>,
  base: PlayerBaseStats,
): { atk: number; def: number } {
  const combatant = world.get<Combatant>(playerId, 'combatant');
  if (!combatant)
    throw new Error(`Entity ${playerId} has no combatant component to sync equipment stats onto.`);
  const stats = computePlayerStats(base, equipment, defsById);
  combatant.atk = stats.atk;
  combatant.def = stats.def;
  return stats;
}
