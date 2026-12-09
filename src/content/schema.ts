import { z } from 'zod';

const id = z.string().min(1);
const nonEmpty = z.string().min(1);
const positive = z.number().positive();
const nonNegative = z.number().nonnegative();

export const UseEffectSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('heal'), amount: positive }),
  z.strictObject({ type: z.literal('status'), id }),
]);

export const ItemSchema = z.strictObject({
  id,
  name: nonEmpty,
  description: z.string(),
  type: z.enum(['ingredient', 'food', 'quest']),
  stackMax: positive,
  icon: nonEmpty,
  use: z.array(UseEffectSchema).optional(),
});

export const EquipmentSchema = z.strictObject({
  id,
  name: nonEmpty,
  description: z.string(),
  slot: z.enum(['weapon', 'armor']),
  atk: nonNegative.optional(),
  def: nonNegative.optional(),
  attackId: id.optional(),
  icon: nonEmpty,
});

export const AttackSchema = z.strictObject({
  id,
  windupMs: nonNegative,
  activeMs: positive,
  recoveryMs: nonNegative,
  power: nonNegative,
  knockbackPx: nonNegative,
  hitbox: z.strictObject({ w: positive, h: positive, reach: nonNegative }),
  telegraph: z.enum(['flash', 'line']),
});

const DropSchema = z.strictObject({
  itemId: id,
  chance: z.number().min(0).max(1),
  qty: z.tuple([positive, positive]).refine(([min, max]) => min <= max, {
    message: 'Minimum quantity must not exceed maximum quantity',
  }),
});

export const EnemySchema = z.strictObject({
  id,
  name: nonEmpty,
  hp: positive,
  atk: nonNegative,
  def: nonNegative,
  speed: nonNegative,
  aggroRadius: nonNegative,
  attackRange: nonNegative,
  attacks: z.array(id),
  drops: z.array(DropSchema),
  xp: nonNegative,
  sprite: nonEmpty,
});

export const StatusEffectSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    id,
    kind: z.literal('modifier'),
    stack: z.enum(['ignore', 'refresh']),
    durationMs: positive,
    speedMult: positive,
    affectsAttackTiming: z.boolean().optional(),
  }),
  z.strictObject({
    id,
    kind: z.literal('dot'),
    stack: z.enum(['ignore', 'refresh']),
    durationMs: positive,
    tickMs: positive,
    tickDamage: positive,
  }),
]);

export const RecipeSchema = z.strictObject({
  id,
  station: z.literal('campfire'),
  input: z.strictObject({ itemId: id, qty: positive }),
  output: z.strictObject({ itemId: id, qty: positive }),
  timeMs: positive,
});

const ObjectiveSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('kill'), enemyId: id, count: positive }),
  z.strictObject({ type: z.literal('reach'), areaId: id }),
  z.strictObject({ type: z.literal('talk'), dialogId: id }),
  z.strictObject({ type: z.literal('collect_note'), noteId: id }),
  z.strictObject({ type: z.literal('collect'), itemId: id, count: positive }),
  z.strictObject({ type: z.literal('deliver'), itemId: id, count: positive }),
]);

export const QuestSchema = z.strictObject({
  id,
  title: nonEmpty,
  description: z.string(),
  giver: id.optional(),
  objectives: z.array(ObjectiveSchema),
  rewards: z.strictObject({
    xp: nonNegative.optional(),
    items: z.array(z.strictObject({ itemId: id, qty: positive })).optional(),
  }),
});

export const NoteSchema = z.strictObject({
  id,
  title: nonEmpty,
  requires: z.array(nonEmpty),
  areaId: id,
  theme: z.string(),
  text: z.string(),
});

const DialogConditionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('flag'), flag: nonEmpty }),
  z.strictObject({ type: z.literal('item'), itemId: id, qty: positive.optional() }),
  z
    .strictObject({
      type: z.literal('time'),
      afterMs: nonNegative.optional(),
      beforeMs: nonNegative.optional(),
    })
    .refine((condition) => condition.afterMs !== undefined || condition.beforeMs !== undefined, {
      message: 'Time condition requires afterMs or beforeMs',
    })
    .refine(
      (condition) =>
        condition.afterMs === undefined ||
        condition.beforeMs === undefined ||
        condition.afterMs <= condition.beforeMs,
      { message: 'afterMs must not exceed beforeMs' },
    ),
]);

const DialogEffectSchema = z.strictObject({ type: z.literal('setFlag'), flag: nonEmpty });

const DialogNodeSchema = z.strictObject({
  id,
  speaker: nonEmpty.optional(),
  lines: z.array(z.string()).min(1),
  choices: z
    .array(
      z.strictObject({ text: nonEmpty, next: id, if: z.array(DialogConditionSchema).optional() }),
    )
    .optional(),
  next: id.optional(),
  effects: z.array(DialogEffectSchema).optional(),
});

export const DialogSchema = z.strictObject({
  id,
  nodes: z.array(DialogNodeSchema).min(1),
  start: id,
});

export const AreaSchema = z.strictObject({
  id,
  name: nonEmpty,
  map: nonEmpty,
  bundle: nonEmpty,
  safe: z.boolean(),
  music: nonEmpty.optional(),
});

export const CombatConfigSchema = z.strictObject({
  dash: z.strictObject({
    distancePx: positive,
    durationMs: positive,
    staminaCost: nonNegative,
    cooldownMs: nonNegative,
  }),
  perfectDodge: z.strictObject({
    windowMs: positive,
    iframesMs: positive,
    cooldownMs: positive,
    slow: z.strictObject({ statusId: id, durationMs: positive }),
  }),
  parry: z.strictObject({ windowMs: positive, knockbackPx: nonNegative, enemyStaggerMs: positive }),
  damage: z.strictObject({ variance: z.number().min(0).max(1) }),
  inputBufferMs: nonNegative,
});

export type UseEffect = z.infer<typeof UseEffectSchema>;
export type ItemDef = z.infer<typeof ItemSchema>;
export type EquipmentDef = z.infer<typeof EquipmentSchema>;
export type AttackDef = z.infer<typeof AttackSchema>;
export type EnemyDef = z.infer<typeof EnemySchema>;
export type StatusEffectDef = z.infer<typeof StatusEffectSchema>;
export type RecipeDef = z.infer<typeof RecipeSchema>;
export type QuestDef = z.infer<typeof QuestSchema>;
export type NoteDef = z.infer<typeof NoteSchema>;
export type DialogDef = z.infer<typeof DialogSchema>;
export type AreaDef = z.infer<typeof AreaSchema>;
export type CombatConfig = z.infer<typeof CombatConfigSchema>;
