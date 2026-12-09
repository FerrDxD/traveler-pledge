import { describe, expect, it } from 'vitest';
import { ContentRepository } from '../../src/content/ContentRepository';

const validInput = {
  items: [
    {
      id: 'item_a',
      name: 'A',
      description: '',
      type: 'ingredient',
      stackMax: 1,
      icon: 'a',
      use: [{ type: 'status', id: 'poison' }],
    },
  ],
  equipment: [
    { id: 'equip_a', name: 'A', description: '', slot: 'weapon', attackId: 'attack_a', icon: 'a' },
  ],
  enemies: [
    {
      id: 'enemy_a',
      name: 'A',
      hp: 1,
      atk: 0,
      def: 0,
      speed: 1,
      aggroRadius: 1,
      attackRange: 1,
      attacks: ['attack_a'],
      drops: [{ itemId: 'item_a', chance: 1, qty: [1, 2] }],
      xp: 1,
      sprite: 'a',
    },
  ],
  attacks: [
    {
      id: 'attack_a',
      windupMs: 0,
      activeMs: 1,
      recoveryMs: 0,
      power: 1,
      knockbackPx: 0,
      hitbox: { w: 1, h: 1, reach: 0 },
      telegraph: 'flash',
    },
  ],
  statuses: [
    { id: 'poison', kind: 'dot', stack: 'refresh', durationMs: 10, tickMs: 1, tickDamage: 1 },
  ],
  recipes: [
    {
      id: 'recipe_a',
      station: 'campfire',
      input: { itemId: 'item_a', qty: 1 },
      output: { itemId: 'item_a', qty: 1 },
      timeMs: 1,
    },
  ],
  quests: [
    {
      id: 'quest_a',
      title: 'A',
      description: '',
      objectives: [{ type: 'kill', enemyId: 'enemy_a', count: 1 }],
      rewards: { items: [{ itemId: 'item_a', qty: 1 }] },
    },
  ],
  notes: [{ id: 'note_a', title: 'A', requires: [], areaId: 'area_a', theme: '', text: '' }],
  dialogs: [
    {
      id: 'dlg_a',
      start: 'start',
      nodes: [
        { id: 'start', lines: ['A'], next: 'end' },
        { id: 'end', lines: ['B'] },
      ],
    },
  ],
  areas: [{ id: 'area_a', name: 'A', map: 'map.tmj', bundle: 'area:area_a', safe: true }],
  combat: {
    dash: { distancePx: 1, durationMs: 1, staminaCost: 0, cooldownMs: 0 },
    perfectDodge: {
      windowMs: 1,
      iframesMs: 1,
      cooldownMs: 1,
      slow: { statusId: 'poison', durationMs: 1 },
    },
    parry: { windowMs: 1, knockbackPx: 0, enemyStaggerMs: 1 },
    damage: { variance: 0 },
    inputBufferMs: 0,
  },
};

describe('ContentRepository', () => {
  it('creates immutable indexed data and reports missing lookups', () => {
    const content = ContentRepository.create(validInput);
    expect(content.item('item_a').name).toBe('A');
    expect(content.items()).toHaveLength(1);
    expect(() => content.item('item_missing')).toThrow(/item_missing/);
    expect(() => {
      content.item('item_a').use?.push({ type: 'status', id: 'x' });
    }).toThrow();
  });

  it('rejects duplicate IDs and reports record source paths', () => {
    expect(() =>
      ContentRepository.create({
        ...validInput,
        items: [...validInput.items, validInput.items[0]],
      }),
    ).toThrow(/items.*item_a.*duplicate/i);
  });

  it('rejects duplicate node IDs within a dialog', () => {
    const duplicate = {
      ...validInput,
      dialogs: [
        {
          id: 'dlg_a',
          start: 'start',
          nodes: [
            { id: 'start', lines: ['A'] },
            { id: 'start', lines: ['B'] },
          ],
        },
      ],
    };
    expect(() => ContentRepository.create(duplicate)).toThrow(
      /dialogs\.json.*dlg_a.*nodes\.1\.id.*duplicate/i,
    );
  });

  it.each([
    [
      'equipment attack',
      { ...validInput, equipment: [{ ...validInput.equipment[0], attackId: 'attack_missing' }] },
    ],
    [
      'item status',
      {
        ...validInput,
        items: [{ ...validInput.items[0], use: [{ type: 'status', id: 'status_missing' }] }],
      },
    ],
    [
      'enemy attack',
      { ...validInput, enemies: [{ ...validInput.enemies[0], attacks: ['attack_missing'] }] },
    ],
    [
      'enemy drop',
      {
        ...validInput,
        enemies: [
          { ...validInput.enemies[0], drops: [{ itemId: 'item_missing', chance: 1, qty: [1, 1] }] },
        ],
      },
    ],
    [
      'combat status',
      {
        ...validInput,
        combat: {
          ...validInput.combat,
          perfectDodge: {
            ...validInput.combat.perfectDodge,
            slow: { statusId: 'status_missing', durationMs: 1 },
          },
        },
      },
    ],
    [
      'recipe input',
      {
        ...validInput,
        recipes: [{ ...validInput.recipes[0], input: { itemId: 'item_missing', qty: 1 } }],
      },
    ],
    [
      'quest kill',
      {
        ...validInput,
        quests: [
          {
            ...validInput.quests[0],
            objectives: [{ type: 'kill', enemyId: 'enemy_missing', count: 1 }],
          },
        ],
      },
    ],
    [
      'quest reach',
      {
        ...validInput,
        quests: [
          { ...validInput.quests[0], objectives: [{ type: 'reach', areaId: 'area_missing' }] },
        ],
      },
    ],
    [
      'quest talk',
      {
        ...validInput,
        quests: [
          { ...validInput.quests[0], objectives: [{ type: 'talk', dialogId: 'dlg_missing' }] },
        ],
      },
    ],
    [
      'quest note',
      {
        ...validInput,
        quests: [
          {
            ...validInput.quests[0],
            objectives: [{ type: 'collect_note', noteId: 'note_missing' }],
          },
        ],
      },
    ],
    [
      'quest reward',
      {
        ...validInput,
        quests: [
          { ...validInput.quests[0], rewards: { items: [{ itemId: 'item_missing', qty: 1 }] } },
        ],
      },
    ],
    ['note area', { ...validInput, notes: [{ ...validInput.notes[0], areaId: 'area_missing' }] }],
    ['dialog start', { ...validInput, dialogs: [{ ...validInput.dialogs[0], start: 'missing' }] }],
    [
      'dialog next',
      {
        ...validInput,
        dialogs: [
          { ...validInput.dialogs[0], nodes: [{ id: 'start', lines: ['A'], next: 'missing' }] },
        ],
      },
    ],
    ['area bundle', { ...validInput, areas: [{ ...validInput.areas[0], bundle: 'area:missing' }] }],
  ])('rejects broken %s reference', (_label, input) => {
    expect(() => ContentRepository.create(input)).toThrow(/ref|not found|missing|bundle must/i);
  });
});
