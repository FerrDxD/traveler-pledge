import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { createInteractable } from '../../src/entities/createInteractable';
import { createPickup } from '../../src/entities/createPickup';
import { Bag } from '../../src/game/Bag';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { InteractionSystem } from '../../src/systems/InteractionSystem';
import { PickupSystem } from '../../src/systems/PickupSystem';

function setup() {
  const world = new World();
  const content = loadContent();
  const playerId = createPlayer(world, 100, 100);
  const flags = new FlagStore();
  const journal = new Journal();
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const hooks = {
    openDialog: vi.fn(),
    trigger: vi.fn(),
    campfire: vi.fn(),
    chestLoot: vi.fn(() => [{ itemId: 'item_strange_meat', qty: 2 }]),
  };
  const system = new InteractionSystem({
    flags,
    journal,
    bag,
    pickups: new PickupSystem(),
    notesById: new Map(content.notes().map((n) => [n.id, n])),
    hooks,
  });
  return { world, content, playerId, flags, journal, bag, hooks, system };
}

describe('InteractionSystem.findNearby', () => {
  it('finds the nearest unconsumed interactable within range', () => {
    const { world, playerId, system } = setup();
    createInteractable(world, 'trigger', 'evt_far', 300, 300);
    const near = createInteractable(world, 'trigger', 'evt_near', 116, 108);
    expect(system.findNearby(world, playerId)?.entityId).toBe(near);
  });

  it('returns undefined when nothing is in range', () => {
    const { world, playerId, system } = setup();
    createInteractable(world, 'trigger', 'evt_far', 300, 300);
    expect(system.findNearby(world, playerId)).toBeUndefined();
  });
});

describe('InteractionSystem.interact', () => {
  it('collects a note only when its required flags are set', () => {
    const { world, playerId, flags, journal, system } = setup();
    const noteId = createInteractable(world, 'note', 'note_cave_01', 108, 104);

    const locked = system.interact(world, playerId);
    expect(locked).toEqual({
      kind: 'note',
      noteId: 'note_cave_01',
      collected: false,
      missingFlags: ['cave_found'],
    });
    expect(journal.has('note_cave_01')).toBe(false);
    expect(world.getEntity(noteId)).toBeDefined();

    flags.set('cave_found');
    const collected = system.interact(world, playerId);
    expect(collected).toEqual({
      kind: 'note',
      noteId: 'note_cave_01',
      collected: true,
      missingFlags: [],
    });
    expect(journal.has('note_cave_01')).toBe(true);
    expect(world.getEntity(noteId)).toBeUndefined();
  });

  it('opens a chest once, granting loot to the bag and leaving overflow as a world pickup', () => {
    const { world, playerId, bag, hooks, system } = setup();
    bag.add('item_strange_meat', 35); // one unit of space left
    const chestId = createInteractable(world, 'chest', 'placeholder:guild_chest', 108, 104);

    const result = system.interact(world, playerId);
    expect(result).toEqual({
      kind: 'chest',
      lootTable: 'placeholder:guild_chest',
      opened: true,
      grants: [{ itemId: 'item_strange_meat', requestedQty: 2, addedQty: 1 }],
    });
    expect(bag.countOf('item_strange_meat')).toBe(36);
    expect(hooks.chestLoot).toHaveBeenCalledWith('placeholder:guild_chest');
    // Overflow of 1 remains as a pickup beside the chest.
    const leftovers = world.query(['pickup'], ['pickup']);
    expect(leftovers).toHaveLength(1);
    expect(leftovers[0]!.components.get('pickup')).toMatchObject({
      itemId: 'item_strange_meat',
      qty: 1,
    });

    // The chest is consumed; the leftover pickup beside it is now the nearby target (bag full: picks 0).
    const again = system.interact(world, playerId);
    expect(again).toMatchObject({ kind: 'pickup', pickedQty: 0, remainingQty: 1 });
    expect(chestId).toBeGreaterThan(0);
  });

  it('routes NPC dialog, trigger events, and campfire interactions to hooks', () => {
    const { world, playerId, hooks, system } = setup();
    createInteractable(world, 'npc', 'dlg_guild_intro', 108, 104);
    expect(system.interact(world, playerId)).toEqual({ kind: 'npc', dialogId: 'dlg_guild_intro' });
    expect(hooks.openDialog).toHaveBeenCalledWith('dlg_guild_intro');

    const { world: world2, playerId: player2, hooks: hooks2, system: system2 } = setup();
    createInteractable(world2, 'trigger', 'placeholder:demon_dungeon_enter', 108, 104);
    expect(system2.interact(world2, player2)).toEqual({
      kind: 'trigger',
      event: 'placeholder:demon_dungeon_enter',
    });
    expect(hooks2.trigger).toHaveBeenCalledWith('placeholder:demon_dungeon_enter');

    const { world: world3, playerId: player3, hooks: hooks3, system: system3 } = setup();
    createInteractable(world3, 'campfire', 'area_cave', 108, 104);
    expect(system3.interact(world3, player3)).toEqual({ kind: 'campfire', areaId: 'area_cave' });
    expect(hooks3.campfire).toHaveBeenCalledWith('area_cave');
  });

  it('picks up a nearby pickup through interact', () => {
    const { world, playerId, bag, system } = setup();
    const pickupId = createPickup(world, 'item_strange_meat', 2, 108, 112);
    const result = system.interact(world, playerId);
    expect(result).toEqual({
      kind: 'pickup',
      pickupId,
      itemId: 'item_strange_meat',
      pickedQty: 2,
      remainingQty: 0,
    });
    expect(bag.countOf('item_strange_meat')).toBe(2);
  });

  it('reports door targets for door interactables', () => {
    const { world, playerId, system } = setup();
    createInteractable(world, 'door', 'area_guild->area_forest', 108, 104, {
      toArea: 'area_guild',
      toSpawn: 'from_forest',
    });
    expect(system.interact(world, playerId)).toEqual({
      kind: 'door',
      toArea: 'area_guild',
      toSpawn: 'from_forest',
    });
  });

  it('returns none when nothing is nearby', () => {
    const { world, playerId, system } = setup();
    expect(system.interact(world, playerId)).toEqual({ kind: 'none' });
  });
});

describe('FlagStore and Journal', () => {
  it('stores flags and gates journal collection on required flags', () => {
    const flags = new FlagStore();
    const journal = new Journal();
    const content = loadContent();
    const caveNote = content.note('note_cave_01');
    expect(journal.canCollect(caveNote, flags)).toBe(false);
    expect(journal.collect(caveNote, flags)).toBe(false);

    flags.set('cave_found');
    expect(journal.canCollect(caveNote, flags)).toBe(true);
    expect(journal.collect(caveNote, flags)).toBe(true);
    expect(journal.collect(caveNote, flags)).toBe(false); // already collected
    expect(journal.count).toBe(1);
    expect(journal.remainingCount(content.notes())).toBe(3);
    expect(flags.snapshot()).toContain('cave_found');
  });
});
