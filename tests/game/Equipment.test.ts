import { describe, expect, it } from 'vitest';
import type { EquipmentDef } from '../../src/content/schema';
import { loadContent } from '../../src/content/loadContent';
import { Equipment, computePlayerStats, syncPlayerCombatant } from '../../src/game/Equipment';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import type { Combatant } from '../../src/ecs/components/Combatant';

const SWORD: EquipmentDef = {
  id: 'equip_test_sword',
  name: 'Sword',
  description: '',
  slot: 'weapon',
  atk: 5,
  attackId: 'attack_player_slash',
  icon: 'sword',
};
const ARMOR: EquipmentDef = {
  id: 'equip_test_armor',
  name: 'Armor',
  description: '',
  slot: 'armor',
  def: 2,
  icon: 'armor',
};
const DEFS = new Map<string, EquipmentDef>([
  [SWORD.id, SWORD],
  [ARMOR.id, ARMOR],
]);

describe('Equipment slots', () => {
  it('equips into dedicated slots and returns the replaced id', () => {
    const equipment = new Equipment();
    expect(equipment.equip(SWORD)).toBeNull();
    expect(equipment.equippedId('weapon')).toBe(SWORD.id);
    expect(equipment.equip(ARMOR)).toBeNull();
    expect(equipment.equippedId('armor')).toBe(ARMOR.id);

    const otherSword: EquipmentDef = { ...SWORD, id: 'equip_other_sword', atk: 7 };
    expect(equipment.equip(otherSword)).toBe(SWORD.id);
    expect(equipment.equippedId('weapon')).toBe(otherSword.id);
    expect(equipment.equippedId('armor')).toBe(ARMOR.id);
  });

  it('unequips by slot and returns the removed id', () => {
    const equipment = new Equipment();
    equipment.equip(SWORD);
    expect(equipment.unequip('weapon')).toBe(SWORD.id);
    expect(equipment.equippedId('weapon')).toBeNull();
    expect(equipment.unequip('weapon')).toBeNull();
  });

  it('rejects defs without a valid slot', () => {
    const equipment = new Equipment();
    expect(() => equipment.equip({ ...SWORD, slot: 'ring' as never })).toThrow();
  });
});

describe('player stat calculation', () => {
  it('adds weapon atk and armor def bonuses to base stats', () => {
    const equipment = new Equipment();
    equipment.equip(SWORD);
    equipment.equip(ARMOR);
    expect(computePlayerStats({ atk: 3, def: 1 }, equipment, DEFS)).toEqual({ atk: 8, def: 3 });
    expect(equipment.attackId(DEFS)).toBe('attack_player_slash');
    expect(equipment.bonuses(DEFS)).toEqual({ atk: 5, def: 2 });
  });

  it('uses the shipped starter equipment against the content base in the scene factory', () => {
    const content = loadContent();
    const defs = new Map(content.equipmentList().map((e) => [e.id, e]));
    const equipment = new Equipment();
    for (const def of content.equipmentList()) equipment.equip(def);
    const stats = computePlayerStats({ atk: 3, def: 0 }, equipment, defs);
    expect(stats.atk).toBe(4); // base 3 + starter sword 1
    expect(stats.def).toBe(0); // starter armor def 0
    expect(equipment.attackId(defs)).toBe('attack_player_slash');
  });

  it('throws when an equipped id is missing from the registry', () => {
    const equipment = new Equipment();
    equipment.equip(SWORD);
    expect(() => equipment.bonuses(new Map())).toThrow();
  });

  it('syncs computed stats onto the player combatant', () => {
    const world = new World();
    const playerId = createPlayer(world, 0, 0);
    const equipment = new Equipment();
    equipment.equip(SWORD);
    equipment.equip(ARMOR);

    const stats = syncPlayerCombatant(world, playerId, equipment, DEFS, { atk: 3, def: 0 });
    expect(stats).toEqual({ atk: 8, def: 2 });
    expect(world.get<Combatant>(playerId, 'combatant')).toMatchObject({
      atk: 8,
      def: 2,
      team: 'player',
    });

    equipment.unequip('weapon');
    syncPlayerCombatant(world, playerId, equipment, DEFS, { atk: 3, def: 0 });
    expect(world.get<Combatant>(playerId, 'combatant')!.atk).toBe(3);
  });
});
