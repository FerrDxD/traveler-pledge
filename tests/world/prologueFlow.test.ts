import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import type { Health } from '../../src/ecs/components/Health';
import type { Progression } from '../../src/ecs/components/Progression';
import { Bag } from '../../src/game/Bag';
import { DialogSystem } from '../../src/game/DialogSystem';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';
import { QuestLog } from '../../src/game/QuestLog';
import { CampfireSystem } from '../../src/systems/CampfireSystem';
import { CookingSystem } from '../../src/systems/CookingSystem';
import { FoodSystem } from '../../src/systems/FoodSystem';
import { QuestSystem } from '../../src/systems/QuestSystem';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';

/**
 * Systems-level prologue: talk to the guildmaster, hunt slimes, find the safe
 * cave, collect its note, then cook and eat at the campfire. Wired exactly as
 * WorldScene wires these pieces (same bus events and system instances).
 */
describe('prologue flow', () => {
  it('plays guild dialog -> slime hunt -> cave discovery -> note -> cooking end to end', () => {
    const content = loadContent();
    const bus = new EventBus<GameEvents>();
    const flags = new FlagStore();
    const bag = new Bag((itemId) => content.item(itemId).stackMax);
    const journal = new Journal();
    const world = new World();
    const playerId = createPlayer(world, 0, 0);
    const progression = world.get<Progression>(playerId, 'progression')!;

    const questLog = new QuestLog();
    const quests = new QuestSystem({
      defsById: new Map(content.quests().map((q) => [q.id, q])),
      log: questLog,
      bus,
      flags,
      bag,
      onReward: (def) => {
        if (def.rewards.xp) progression.xp += def.rewards.xp;
        for (const item of def.rewards.items ?? []) bag.add(item.itemId, item.qty);
      },
    });
    quests.attach();

    // 1. Guild registration dialog: register the name, accept the slime hunt.
    const dialog = new DialogSystem(new Map(content.dialogs().map((d) => [d.id, d])), flags, {
      bag,
      onEnded: (dialogId) => bus.emit('dialog:ended', { dialogId }),
    });
    dialog.start('dlg_guild_intro');
    dialog.choose(0); // register the name -> guild_open
    dialog.advance(); // second line of the assignment
    dialog.choose(0); // "Saya siap. Berangkat." -> accepted node
    expect(flags.has('quest_started')).toBe(true);
    dialog.advance(); // ends -> bus -> quest accepted via giver
    expect(questLog.has('quest_first_hunt')).toBe(true);

    // 2. Hunt three slimes in the forest.
    for (let i = 0; i < 3; i += 1) {
      bus.emit('enemy:killed', { enemyId: `slime-${i}`, defId: 'enemy_slime' });
    }
    expect(progression.xp).toBe(20);
    expect(questLog.isCompleted('quest_first_hunt')).toBe(true);

    // 3. Find the safe cave (main quest accepted from journal discovery, then completed by entry).
    quests.acceptQuest('quest_find_safe_place');
    bus.emit('area:entered', { areaId: 'area_cave', first: true });
    expect(flags.has('cave_found')).toBe(true);

    // 4. Collect the cave note; the other notes unlock with the same flag.
    const caveNote = content.note('note_cave_01');
    expect(journal.collect(caveNote, flags)).toBe(true);
    bus.emit('note:collected', { noteId: caveNote.id });
    expect(journal.summary(content.notes())).toEqual({ collected: 1, total: 4, remaining: 3 });

    // 5. Cook the strange meat at the lit campfire and eat it to heal.
    const cooking = new CookingSystem();
    const statuses = new StatusEffectSystem(new Map(content.statuses().map((s) => [s.id, s])));
    const campfire = new CampfireSystem({ flags, cooking, food: new FoodSystem(statuses) });
    expect(campfire.interact(content.area('area_cave'))).toEqual({
      kind: 'lit',
      areaId: 'area_cave',
    });

    bag.add('item_strange_meat', 1); // looted from a demon grunt en route
    expect(campfire.startCooking(content.recipe('recipe_roast_meat'), bag, 1000)).toBe(true);
    expect(campfire.updateCooking(bag, 4000)).toMatchObject({ completed: true, addedQty: 1 });
    expect(bag.countOf('item_cooked_meat')).toBe(1);

    const health = world.get<Health>(playerId, 'health')!;
    health.hp = 30;
    const eaten = campfire.eat(world, playerId, bag, content.item('item_cooked_meat'), 4000);
    expect(eaten.used).toBe(true);
    expect(health.hp).toBe(38);
  });

  it('keeps demon notes locked before the cave is found, even mid-prologue', () => {
    const content = loadContent();
    const flags = new FlagStore();
    const journal = new Journal();
    expect(journal.collect(content.note('note_demon1_02'), flags)).toBe(false);
    expect(journal.count).toBe(0);
  });
});
