import { describe, expect, it } from 'vitest';
import { applySaveToState, type RestoreTarget } from '../../src/save/applySave';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { createStatusEffects } from '../../src/ecs/components/StatusEffects';
import { GameClock } from '../../src/core/GameClock';
import { InputBuffer } from '../../src/input/InputBuffer';
import { Bag } from '../../src/game/Bag';
import { Equipment } from '../../src/game/Equipment';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';
import { QuestLog } from '../../src/game/QuestLog';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';
import { loadContent } from '../../src/content/loadContent';
import { parseSaveData, type SaveData } from '../../src/save/schema';
import type { Combatant } from '../../src/ecs/components/Combatant';
import type { Health } from '../../src/ecs/components/Health';
import type { Progression } from '../../src/ecs/components/Progression';
import type { Stamina } from '../../src/ecs/components/Stamina';
import type { Transform } from '../../src/ecs/components/Transform';
import type { PlayerControl } from '../../src/ecs/components/PlayerControl';

const content = loadContent();
const questDefsById = new Map(content.quests().map((def) => [def.id, def]));
const equipmentDefsById = new Map(content.equipmentList().map((def) => [def.id, def]));

const save = (): SaveData =>
  parseSaveData({
    version: 1,
    meta: { savedAt: '2026-12-08T10:00:00.000Z', playTimeSec: 420, build: '0.1.0' },
    player: {
      areaId: 'area_guild',
      x: 96,
      y: 112,
      hp: 42,
      stamina: 60,
      level: 4,
      xp: 55,
    },
    equipment: { weapon: 'equip_iron_sword', armor: 'equip_leather_armor' },
    bag: [{ itemId: 'item_strange_meat', qty: 3 }, { itemId: 'item_cooked_meat', qty: 2 }, null],
    flags: { cave_found: true, guild_open: true },
    quests: { quest_first_hunt: { state: 'active', progress: [2] } },
    journal: { collected: [] },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time: { day: 3, minute: 1260 },
  });

function harness(): {
  target: RestoreTarget;
  world: World;
  playerId: number;
  health: Health;
  stamina: Stamina;
  control: PlayerControl;
  bag: Bag;
  flags: FlagStore;
  clock: GameClock;
  buffer: InputBuffer;
  questLog: QuestLog;
  cleared: () => number;
} {
  const world = new World();
  const playerId = createPlayer(world, 0, 0);
  let clearCount = 0;

  const target: RestoreTarget = {
    world,
    playerId,
    equipment: new Equipment(),
    bag: new Bag((itemId) => content.item(itemId).stackMax),
    flags: new FlagStore(),
    journal: new Journal(),
    questLog: new QuestLog(),
    clock: new GameClock({ startTimeMs: 0, dayLengthMs: 24 * 60 * 60 * 1000 }),
    questDefsById,
    equipmentDefsById,
    baseStats: { atk: 10, def: 5 },
    inputBuffer: new InputBuffer(),
    clearAttacks: () => {
      clearCount += 1;
    },
  };

  return {
    target,
    world,
    playerId,
    health: world.get<Health>(playerId, 'health')!,
    stamina: world.get<Stamina>(playerId, 'stamina')!,
    control: world.get<PlayerControl>(playerId, 'playerControl')!,
    bag: target.bag,
    flags: target.flags,
    clock: target.clock,
    buffer: target.inputBuffer!,
    questLog: target.questLog,
    cleared: () => clearCount,
  };
}

describe('applySaveToState', () => {
  it('restores vitals, progression, position, and clock', () => {
    const state = harness();

    applySaveToState(state.target, save(), 3000);

    expect(state.world.get<Transform>(state.playerId, 'transform')).toMatchObject({ x: 96, y: 112 });
    expect(state.health.hp).toBe(42);
    expect(state.stamina.value).toBe(60);
    expect(state.world.get<Progression>(state.playerId, 'progression')).toMatchObject({
      level: 4,
      xp: 55,
    });
    expect(state.clock.day).toBe(3);
    // `minute` in a save is minutes since midnight: 1260 = 21:00.
    expect(state.clock.timeOfDayMs).toBe(1260 * 60_000);
  });

  it('clamps vitals to the current maximum instead of writing impossible values', () => {
    const state = harness();
    const maxHp = state.health.maxHp;
    const maxStamina = state.stamina.max;

    applySaveToState(state.target, save(), 0);

    // The save holds playable values, so nothing is clamped here.
    expect(state.health.hp).toBe(42);
    expect(state.stamina.value).toBe(60);

    applySaveToState(
      state.target,
      { ...save(), player: { ...save().player, hp: 9999, stamina: 9999 } },
      0,
    );

    expect(state.health.hp).toBe(maxHp);
    expect(state.stamina.value).toBe(maxStamina);
  });

  it('restores the bag layout, flags, journal, and quest progress', () => {
    const state = harness();

    applySaveToState(state.target, save(), 0);

    expect(state.bag.slots).toEqual([
      { itemId: 'item_strange_meat', qty: 3 },
      { itemId: 'item_cooked_meat', qty: 2 },
      null,
    ]);
    expect(state.flags.has('cave_found')).toBe(true);
    expect(state.flags.has('guild_open')).toBe(true);
    expect(state.questLog.entry('quest_first_hunt')?.objectives[0]?.progress).toBe(2);
    expect(state.questLog.entry('quest_first_hunt')?.completed).toBe(false);
  });

  it('re-equips saved equipment and syncs combatant stats', () => {
    const state = harness();
    const saved: SaveData = {
      ...save(),
      equipment: { weapon: 'equip_starter_sword', armor: 'equip_starter_armor' },
    };

    applySaveToState(state.target, saved, 0);

    expect(state.target.equipment.equippedId('weapon')).toBe('equip_starter_sword');
    expect(state.target.equipment.equippedId('armor')).toBe('equip_starter_armor');
    const combatant = state.world.get<Combatant>(state.playerId, 'combatant')!;
    const weapon = equipmentDefsById.get('equip_starter_sword')!;
    const armor = equipmentDefsById.get('equip_starter_armor')!;
    expect(combatant.atk).toBe(10 + (weapon.atk ?? 0));
    expect(combatant.def).toBe(5 + (armor.def ?? 0));
  });

  it('ignores equipment that no longer exists in content', () => {
    const state = harness();
    const unknown = { ...save(), equipment: { weapon: 'equip_removed', armor: null } };

    applySaveToState(state.target, unknown, 0);

    expect(state.target.equipment.equippedId('weapon')).toBeNull();
  });

  it('resets transient state and clears in-flight attacks and buffered presses', () => {
    const state = harness();
    state.control.mode = 'dash';
    state.control.perfect = true;
    state.control.dashReadyAtMs = 9000;
    state.buffer.push('attack', 100);
    const statuses = createStatusEffects();
    state.world.add(state.playerId, 'statusEffects', statuses);
    new StatusEffectSystem(new Map(content.statuses().map((s) => [s.id, s]))).apply(
      state.world,
      state.playerId,
      'poison',
      200,
    );
    expect(statuses.active.length).toBeGreaterThan(0);

    applySaveToState(state.target, save(), 3000);

    expect(state.control.mode).toBe('idle');
    expect(state.control.perfect).toBe(false);
    expect(state.control.dashReadyAtMs).toBe(3000);
    expect(statuses.active).toEqual([]);
    expect(state.buffer.consume('attack', 130, 100)).toBeUndefined();
    expect(state.cleared()).toBe(1);
  });
});