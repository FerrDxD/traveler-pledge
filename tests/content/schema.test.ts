import { describe, expect, it } from 'vitest';
import {
  AreaSchema,
  AttackSchema,
  CombatConfigSchema,
  DialogSchema,
  EnemySchema,
  EquipmentSchema,
  ItemSchema,
  NoteSchema,
  QuestSchema,
  RecipeSchema,
  StatusEffectSchema,
} from '../../src/content/schema';

describe('content schemas', () => {
  it('accepts the documented content shapes and MVP data-only variants', () => {
    expect(
      ItemSchema.safeParse({
        id: 'item_raw_meat',
        name: 'Daging aneh',
        description: 'Provisional',
        type: 'ingredient',
        stackMax: 12,
        icon: 'raw_meat',
        use: [{ type: 'status', id: 'poison' }],
      }).success,
    ).toBe(true);
    expect(
      EquipmentSchema.safeParse({
        id: 'equip_starter_sword',
        name: 'Pedang',
        description: 'Provisional',
        slot: 'weapon',
        atk: 1,
        attackId: 'attack_player_slash',
        icon: 'sword',
      }).success,
    ).toBe(true);
    expect(
      EnemySchema.safeParse({
        id: 'enemy_slime',
        name: 'Slime',
        hp: 12,
        atk: 3,
        def: 0,
        speed: 40,
        aggroRadius: 80,
        attackRange: 18,
        attacks: ['attack_slime_bump'],
        drops: [],
        xp: 5,
        sprite: 'slime',
      }).success,
    ).toBe(true);
    expect(
      AttackSchema.safeParse({
        id: 'attack_slime_bump',
        windupMs: 450,
        activeMs: 120,
        recoveryMs: 400,
        power: 2,
        knockbackPx: 24,
        hitbox: { w: 28, h: 20, reach: 16 },
        telegraph: 'flash',
      }).success,
    ).toBe(true);
    expect(
      StatusEffectSchema.safeParse({
        id: 'slow',
        kind: 'modifier',
        stack: 'ignore',
        durationMs: 2000,
        speedMult: 0.2,
        affectsAttackTiming: false,
      }).success,
    ).toBe(true);
    expect(
      StatusEffectSchema.safeParse({
        id: 'poison',
        kind: 'dot',
        stack: 'refresh',
        durationMs: 8000,
        tickMs: 1000,
        tickDamage: 2,
      }).success,
    ).toBe(true);
    expect(
      RecipeSchema.safeParse({
        id: 'recipe_roast_meat',
        station: 'campfire',
        input: { itemId: 'item_raw_meat', qty: 1 },
        output: { itemId: 'item_cooked_meat', qty: 1 },
        timeMs: 1000,
      }).success,
    ).toBe(true);
    expect(
      QuestSchema.safeParse({
        id: 'quest_collect',
        title: 'Cari',
        description: 'Provisional',
        objectives: [
          { type: 'collect', itemId: 'item_raw_meat', count: 1 },
          { type: 'deliver', itemId: 'item_raw_meat', count: 1 },
        ],
        rewards: {},
      }).success,
    ).toBe(true);
    expect(
      NoteSchema.safeParse({
        id: 'note_cave_01',
        title: 'Catatan',
        requires: ['cave_found'],
        areaId: 'area_cave',
        theme: 'Provisional',
        text: '',
      }).success,
    ).toBe(true);
    expect(
      DialogSchema.safeParse({
        id: 'dlg_intro',
        start: 'start',
        nodes: [
          {
            id: 'start',
            lines: ['Halo'],
            choices: [
              {
                text: 'Lanjut',
                next: 'end',
                if: [
                  { type: 'flag', flag: 'quest_started' },
                  { type: 'item', itemId: 'item_raw_meat', qty: 1 },
                  { type: 'time', afterMs: 100, beforeMs: 200 },
                ],
              },
            ],
          },
          { id: 'end', lines: ['Selesai'] },
        ],
      }).success,
    ).toBe(true);
    expect(
      AreaSchema.safeParse({
        id: 'area_cave',
        name: 'Gua',
        map: 'assets/maps/cave.tmj',
        bundle: 'area:area_cave',
        safe: true,
      }).success,
    ).toBe(true);
    expect(
      CombatConfigSchema.safeParse({
        dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
        perfectDodge: {
          windowMs: 160,
          iframesMs: 350,
          cooldownMs: 15000,
          slow: { statusId: 'slow', durationMs: 2000 },
        },
        parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
        damage: { variance: 0.1 },
        inputBufferMs: 100,
      }).success,
    ).toBe(true);
  });

  it('rejects empty IDs and invalid enum values', () => {
    const result = ItemSchema.safeParse({
      id: '',
      name: 'A',
      description: 'B',
      type: 'weapon',
      stackMax: 1,
      icon: 'x',
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((issue) => issue.path)).toEqual(
        expect.arrayContaining([['id'], ['type']]),
      );
  });

  it.each([
    [
      'durationMs',
      { id: 'slow', kind: 'modifier', stack: 'ignore', durationMs: 0, speedMult: 0.2 },
    ],
    ['speedMult', { id: 'slow', kind: 'modifier', stack: 'ignore', durationMs: 100, speedMult: 0 }],
    [
      'tickMs',
      { id: 'poison', kind: 'dot', stack: 'refresh', durationMs: 1000, tickMs: 0, tickDamage: 1 },
    ],
  ])('rejects invalid status field %s with its path', (field, value) => {
    const result = StatusEffectSchema.safeParse(value);
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.some((issue) => issue.path.includes(field))).toBe(true);
  });

  it('rejects invalid probabilities and reversed drop quantity ranges with paths', () => {
    const result = EnemySchema.safeParse({
      id: 'enemy_x',
      name: 'X',
      hp: 1,
      atk: 1,
      def: 0,
      speed: 1,
      aggroRadius: 1,
      attackRange: 1,
      attacks: [],
      drops: [{ itemId: 'item_x', chance: 1.1, qty: [3, 1] }],
      xp: 1,
      sprite: 'x',
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.some((issue) => issue.path.join('.') === 'drops.0.chance')).toBe(
        true,
      );
  });

  it('rejects malformed nested unions and invalid combat durations with paths', () => {
    const itemResult = ItemSchema.safeParse({
      id: 'item_x',
      name: 'X',
      description: '',
      type: 'food',
      stackMax: 1,
      icon: 'x',
      use: [{ type: 'heal', amount: 0 }],
    });
    expect(itemResult.success).toBe(false);
    if (!itemResult.success)
      expect(itemResult.error.issues.some((issue) => issue.path.includes('amount'))).toBe(true);

    const combatResult = CombatConfigSchema.safeParse({
      dash: { distancePx: 0, durationMs: 1, staminaCost: 1, cooldownMs: 1 },
      perfectDodge: {
        windowMs: 1,
        iframesMs: 1,
        cooldownMs: 1,
        slow: { statusId: 'slow', durationMs: 1 },
      },
      parry: { windowMs: 1, knockbackPx: 1, enemyStaggerMs: 1 },
      damage: { variance: 0.1 },
      inputBufferMs: 1,
    });
    expect(combatResult.success).toBe(false);
    if (!combatResult.success)
      expect(
        combatResult.error.issues.some((issue) => issue.path.join('.') === 'dash.distancePx'),
      ).toBe(true);
  });
});
