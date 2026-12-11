import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { Bag } from '../../src/game/Bag';
import { FlagStore } from '../../src/game/FlagStore';
import { QuestLog } from '../../src/game/QuestLog';
import { QuestSystem } from '../../src/systems/QuestSystem';
import type { QuestDef } from '../../src/content/schema';

function setup(extraQuests: QuestDef[] = []) {
  const content = loadContent();
  const bus = new EventBus<GameEvents>();
  const flags = new FlagStore();
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const log = new QuestLog();
  const onReward = vi.fn();
  const defs = new Map<string, QuestDef>([
    ...content.quests().map((q) => [q.id, q] as [string, QuestDef]),
    ...extraQuests.map((q) => [q.id, q] as [string, QuestDef]),
  ]);
  const system = new QuestSystem({ defsById: defs, log, bus, flags, bag, onReward });
  system.attach();
  const accepted: string[] = [];
  const completed: string[] = [];
  const progress: Array<{ questId: string; progress: number; required: number }> = [];
  bus.on('quest:accepted', (p) => accepted.push(p.questId));
  bus.on('quest:completed', (p) => completed.push(p.questId));
  bus.on('quest:progress', (p) => progress.push(p));
  return { content, bus, flags, bag, log, onReward, system, accepted, completed, progress };
}

describe('QuestSystem quest acceptance', () => {
  it('accepts the giver quest when its dialog ends', () => {
    const { bus, log, accepted } = setup();
    bus.emit('dialog:ended', { dialogId: 'dlg_guild_intro' });
    expect(accepted).toEqual(['quest_first_hunt']);
    expect(log.has('quest_first_hunt')).toBe(true);
    expect(log.isCompleted('quest_first_hunt')).toBe(false);
  });

  it('does not accept twice', () => {
    const { bus, accepted, system } = setup();
    bus.emit('dialog:ended', { dialogId: 'dlg_guild_intro' });
    expect(system.acceptQuest('quest_first_hunt')).toBe(false);
    bus.emit('dialog:ended', { dialogId: 'dlg_guild_intro' });
    expect(accepted).toEqual(['quest_first_hunt']);
  });

  it('rejects unknown quest ids on manual accept', () => {
    const { system } = setup();
    expect(() => system.acceptQuest('quest_missing')).toThrow();
  });
});

describe('QuestSystem objective progress', () => {
  it('tracks kill objectives and completes with rewards at the required count', () => {
    const { bus, log, onReward, completed, progress } = setup();
    bus.emit('dialog:ended', { dialogId: 'dlg_guild_intro' });

    bus.emit('enemy:killed', { enemyId: '101', defId: 'enemy_slime' });
    bus.emit('enemy:killed', { enemyId: '102', defId: 'enemy_demon_grunt' });
    bus.emit('enemy:killed', { enemyId: '103', defId: 'enemy_slime' });
    expect(progress.map((p) => [p.progress, p.required])).toEqual([
      [1, 3],
      [2, 3],
    ]);
    expect(completed).toEqual([]);

    bus.emit('enemy:killed', { enemyId: '104', defId: 'enemy_slime' });
    expect(completed).toEqual(['quest_first_hunt']);
    expect(log.isCompleted('quest_first_hunt')).toBe(true);
    expect(onReward).toHaveBeenCalledWith(expect.objectContaining({ id: 'quest_first_hunt' }));

    bus.emit('enemy:killed', { enemyId: '105', defId: 'enemy_slime' });
    expect(progress).toHaveLength(3); // no progress after completion
    expect(onReward).toHaveBeenCalledTimes(1);
  });

  it('completes reach objectives and sets cave_found on first cave entry', () => {
    const { bus, flags, system, completed } = setup();
    system.acceptQuest('quest_find_safe_place');
    bus.emit('area:entered', { areaId: 'area_forest', first: true });
    expect(completed).toEqual([]);
    expect(flags.has('cave_found')).toBe(false);

    bus.emit('area:entered', { areaId: 'area_cave', first: true });
    expect(completed).toEqual(['quest_find_safe_place']);
    expect(flags.has('cave_found')).toBe(true);
  });

  it('completes talk objectives when the dialog ends', () => {
    const talkQuest: QuestDef = {
      id: 'quest_talk_test',
      title: 'Talk test',
      description: '',
      objectives: [{ type: 'talk', dialogId: 'dlg_regara_monologue' }],
      rewards: {},
    };
    const { bus, system, completed } = setup([talkQuest]);
    system.acceptQuest('quest_talk_test');
    bus.emit('dialog:ended', { dialogId: 'dlg_regara_monologue' });
    expect(completed).toEqual(['quest_talk_test']);
  });

  it('completes collect_note objectives when a note is collected', () => {
    const noteQuest: QuestDef = {
      id: 'quest_note_test',
      title: 'Note test',
      description: '',
      objectives: [{ type: 'collect_note', noteId: 'note_cave_01' }],
      rewards: {},
    };
    const { bus, system, completed } = setup([noteQuest]);
    system.acceptQuest('quest_note_test');
    bus.emit('note:collected', { noteId: 'note_demon1_02' });
    expect(completed).toEqual([]);
    bus.emit('note:collected', { noteId: 'note_cave_01' });
    expect(completed).toEqual(['quest_note_test']);
  });

  it('tracks collect objectives from item pickups', () => {
    const { bus, system, completed, progress } = setup();
    system.acceptQuest('quest_collect_meat');
    bus.emit('item:picked', { itemId: 'item_strange_meat', qty: 1 });
    expect(progress).toEqual([
      { questId: 'quest_collect_meat', objectiveIndex: 0, progress: 1, required: 2 },
    ]);
    bus.emit('item:picked', { itemId: 'item_cooked_meat', qty: 5 });
    bus.emit('item:picked', { itemId: 'item_strange_meat', qty: 1 });
    expect(completed).toEqual(['quest_collect_meat']);
  });

  it('completes deliver objectives when a dialog ends while carrying the item', () => {
    const { bus, bag, system, completed } = setup();
    system.acceptQuest('quest_deliver_letter');
    bus.emit('dialog:ended', { dialogId: 'dlg_regara_monologue' });
    expect(completed).toEqual([]);
    bag.add('item_guild_letter', 1);
    bus.emit('dialog:ended', { dialogId: 'dlg_regara_monologue' });
    expect(completed).toEqual(['quest_deliver_letter']);
    expect(bag.countOf('item_guild_letter')).toBe(0);
  });

  it('stops reacting after detach', () => {
    const { bus, system, log } = setup();
    system.detach();
    bus.emit('dialog:ended', { dialogId: 'dlg_guild_intro' });
    expect(log.has('quest_first_hunt')).toBe(false);
  });
});
