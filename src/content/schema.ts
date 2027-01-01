// Skema Zod untuk semua data konten. Data divalidasi saat boot.
import { z } from 'zod';

export const UseEffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('heal'), amount: z.number().positive() }),
  z.object({ type: z.literal('status'), id: z.string() }),
]);
export type UseEffect = z.infer<typeof UseEffectSchema>;

export const ItemDefSchema = z.object({
  id: z.string().startsWith('item_'),
  name: z.string().min(1),
  type: z.enum(['ingredient', 'food', 'quest']),
  stackMax: z.number().int().min(1).max(12),
  description: z.string(),
  icon: z.string(),
  use: z.array(UseEffectSchema).optional(),
});
export type ItemDef = z.infer<typeof ItemDefSchema>;

export const EquipmentDefSchema = z.object({
  id: z.string().startsWith('equip_'),
  name: z.string().min(1),
  description: z.string(),
  slot: z.enum(['weapon', 'armor']),
  atk: z.number().optional(),
  def: z.number().optional(),
  /** Fraksi damage yang dikembalikan menjadi HP saat menyerang (0..1). */
  lifesteal: z.number().min(0).max(1).optional(),
  /** Batas laju total HP yang dipulihkan lifesteal dalam HP per detik (opsional). */
  lifestealMaxPerSecond: z.number().positive().optional(),
  attackId: z.string().optional(),
  /** SFX tebasan khusus senjata; default sfx_attack untuk pedang pinjaman guild. */
  attackSfx: z.string().startsWith('sfx_').optional(),
  /** Warna efek tebasan khusus senjata (#rrggbb); default warna teks utama. */
  slashColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  icon: z.string(),
});
export type EquipmentDef = z.infer<typeof EquipmentDefSchema>;

export const AttackDefSchema = z.object({
  id: z.string().startsWith('attack_'),
  windupMs: z.number().positive(),
  activeMs: z.number().positive(),
  recoveryMs: z.number().min(0),
  power: z.number(),
  knockbackPx: z.number().min(0),
  hitbox: z.object({ w: z.number().positive(), h: z.number().positive(), reach: z.number().min(0) }),
  telegraph: z.enum(['flash', 'line']),
  /** Gaya visual telegraf; basic = kotak merah generik untuk musuh biasa. */
  telegraphStyle: z.enum(['basic', 'sweep', 'slam', 'lunge', 'nova', 'eruption']).optional(),
  /** forward: kotak di depan pemilik; ring: kotak di sekitar pemilik; targeted: kotak di posisi target saat windup. */
  shape: z.enum(['forward', 'ring', 'targeted']).optional(),
  /** Jarak maksimum pemicu serangan; default memakai attackRange musuh. */
  range: z.number().positive().optional(),
  /** Status yang diterapkan target saat serangan mengenai (mis. lumpuh dari boss). */
  statusOnHit: z
    .object({
      id: z.string().min(1),
      chance: z.number().min(0).max(1).optional(),
      durationMs: z.number().positive().optional(),
    })
    .optional(),
});
export type AttackDef = z.infer<typeof AttackDefSchema>;

export const EnemyDefSchema = z.object({
  id: z.string().startsWith('enemy_'),
  name: z.string().min(1),
  hp: z.number().int().positive(),
  atk: z.number().min(0),
  def: z.number().min(0),
  speed: z.number().positive(),
  aggroRadius: z.number().positive(),
  attackRange: z.number().positive(),
  attacks: z.array(z.string()).min(1),
  drops: z.array(
    z.object({
      itemId: z.string(),
      chance: z.number().min(0).max(1),
      qty: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
    }),
  ),
  equipmentDrops: z
    .array(z.object({ equipmentId: z.string(), chance: z.number().min(0).max(1) }))
    .optional(),
  xp: z.number().int().min(0),
  sprite: z.string(),
  /** Dialog penutup cutscene saat boss ini dikalahkan (hanya untuk boss). */
  defeatDialog: z.string().optional(),
  /** Fase enrage opsional: aktif di bawah `hpThreshold` fraksi HP maksimum. */
  enrage: z
    .object({
      hpThreshold: z.number().gt(0).max(1),
      attackSpeedMult: z.number().min(1),
      gapMs: z.number().min(0),
    })
    .optional(),
});
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

export const AreaDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  map: z.string(),
  bundle: z.string(),
  safe: z.boolean(),
  music: z.string().optional(),
  theme: z.string().optional(),
});
export type AreaDef = z.infer<typeof AreaDefSchema>;

export const ObjectiveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('kill'), enemyId: z.string(), count: z.number().int().positive(), label: z.string().optional() }),
  z.object({ type: z.literal('reach'), areaId: z.string(), label: z.string().optional() }),
  z.object({ type: z.literal('talk'), dialogId: z.string(), label: z.string().optional() }),
  z.object({ type: z.literal('collect_note'), noteId: z.string(), label: z.string().optional() }),
  z.object({ type: z.literal('collect'), itemId: z.string(), count: z.number().int().positive(), label: z.string().optional() }),
  z.object({ type: z.literal('light_campfire'), label: z.string().optional() }),
]);
export type Objective = z.infer<typeof ObjectiveSchema>;

export const QuestDefSchema = z.object({
  id: z.string().startsWith('quest_'),
  title: z.string().min(1),
  description: z.string(),
  giver: z.string().optional(),
  autoStart: z.boolean().optional(),
  objectives: z.array(ObjectiveSchema).min(1),
  rewards: z.object({
    xp: z.number().int().min(0).optional(),
    items: z.array(z.object({ itemId: z.string(), qty: z.number().int().positive() })).optional(),
  }),
});
export type QuestDef = z.infer<typeof QuestDefSchema>;

export const NoteDefSchema = z.object({
  id: z.string().startsWith('note_'),
  title: z.string().min(1),
  requires: z.array(z.string()),
  areaId: z.string(),
  theme: z.string(),
  text: z.string(),
});
export type NoteDef = z.infer<typeof NoteDefSchema>;

export const DialogEffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('setFlag'), flag: z.string() }),
  z.object({ type: z.literal('startQuest'), questId: z.string() }),
  z.object({ type: z.literal('giveItem'), itemId: z.string(), qty: z.number().int().positive() }),
  z.object({ type: z.literal('giveEquipment'), equipmentId: z.string() }),
]);
export type DialogEffect = z.infer<typeof DialogEffectSchema>;

export const DialogChoiceSchema = z.object({
  text: z.string(),
  next: z.string(),
  if: z.array(z.string()).optional(),
  ifNot: z.array(z.string()).optional(),
});
export type DialogChoice = z.infer<typeof DialogChoiceSchema>;

export const DialogNodeSchema = z.object({
  id: z.string(),
  speaker: z.string().optional(),
  lines: z.array(z.string()),
  choices: z.array(DialogChoiceSchema).optional(),
  next: z.string().optional(),
  effects: z.array(DialogEffectSchema).optional(),
  if: z.array(z.string()).optional(),
  ifNot: z.array(z.string()).optional(),
});
export type DialogNode = z.infer<typeof DialogNodeSchema>;

export const DialogDefSchema = z.object({
  id: z.string().startsWith('dlg_'),
  start: z.string(),
  nodes: z.array(DialogNodeSchema).min(1),
});
export type DialogDef = z.infer<typeof DialogDefSchema>;

export const RecipeDefSchema = z.object({
  id: z.string().startsWith('recipe_'),
  station: z.literal('campfire'),
  input: z.object({ itemId: z.string(), qty: z.number().int().positive() }),
  output: z.object({ itemId: z.string(), qty: z.number().int().positive() }),
  timeMs: z.number().positive(),
});
export type RecipeDef = z.infer<typeof RecipeDefSchema>;

export const StatusEffectDefSchema = z.object({
  id: z.string(),
  kind: z.enum(['modifier', 'dot']),
  stack: z.enum(['ignore', 'refresh']),
  durationMs: z.number().positive(),
  /** Pengali kecepatan gerak; 0 = berhenti total (mis. lumpuh). */
  speedMult: z.number().min(0).optional(),
  /** Pengali damage yang diterima target saat status aktif (mis. vuln). */
  vulnMul: z.number().min(1).optional(),
  tickMs: z.number().positive().optional(),
  tickDamage: z.number().positive().optional(),
  affectsAttackTiming: z.boolean().optional(),
});
export type StatusEffectDef = z.infer<typeof StatusEffectDefSchema>;

export const CombatConfigSchema = z.object({
  dash: z.object({
    distancePx: z.number().positive(),
    durationMs: z.number().positive(),
    staminaCost: z.number().min(0),
    cooldownMs: z.number().min(0),
  }),
  perfectDodge: z.object({
    windowMs: z.number().positive(),
    iframesMs: z.number().min(0),
    cooldownMs: z.number().min(0),
    slow: z.object({ statusId: z.string(), durationMs: z.number().positive() }),
  }),
  parry: z.object({
    windowMs: z.number().positive(),
    knockbackPx: z.number().min(0),
    enemyStaggerMs: z.number().min(0),
    damageBonus: z.number().min(0).default(0.3),
  }),
  damage: z.object({ variance: z.number().min(0).max(1) }),
  inputBufferMs: z.number().min(0),
  leveling: z.object({
    xpBase: z.number().positive(),
    xpGrowth: z.number().min(1),
    hpPerLevel: z.number().int().min(0),
    staminaPerLevel: z.number().int().min(0),
    atkPerLevel: z.number().int().min(0),
  }),
});
export type CombatConfig = z.infer<typeof CombatConfigSchema>;

export const SkillTriggerSchema = z.enum(['raw_meat', 'damage_taken', 'parry', 'perfect_dodge', 'kill']);
export type SkillTrigger = z.infer<typeof SkillTriggerSchema>;

const SkillCommonFields = {
  id: z.string().startsWith('skill_'),
  name: z.string().min(1),
  shortName: z.string().min(1),
  icon: z.string().min(1),
  colorToken: z.enum(['ok', 'accent', 'stamina', 'fg', 'danger']),
  trigger: SkillTriggerSchema,
  description: z.string().min(1),
};

const thresholdsSchema = z
  .array(z.number().int())
  .min(3)
  .max(3)
  .refine((v) => v.every((x, i) => i === 0 || x > (v[i - 1] as number)), 'thresholds harus naik');

const SkillLevelBase = z.object({
  cooldownMs: z.number().int().positive(),
  staminaCost: z.number().int().min(0),
});

const AcidLevelSchema = SkillLevelBase.extend({
  damageMul: z.number().positive(),
  rangePx: z.number().positive(),
  halfAngleDeg: z.number().min(0).max(360),
  poisonDps: z.number().int().min(1),
  poisonDurationMs: z.number().positive(),
  puddleDurationMs: z.number().positive().optional(),
});

const IronStandLevelSchema = SkillLevelBase.extend({
  holdMs: z.number().positive(),
  damageTakenMul: z.number().min(0).max(1),
  burstBase: z.number().int().min(0),
  storedDamageMul: z.number().positive(),
  radiusPx: z.number().positive(),
  staggerMs: z.number().min(0),
  knockbackPx: z.number().min(0),
  healStoredMul: z.number().min(0).max(1).optional(),
});

const EchoSlashLevelSchema = SkillLevelBase.extend({
  damageMul: z.number().positive(),
  rangePx: z.number().positive(),
  widthPx: z.number().positive(),
  staggerMs: z.number().min(0),
  perfectWindowMs: z.number().positive(),
  perfectDamageMul: z.number().positive(),
  perfectWidthPx: z.number().positive(),
  perfectStaminaCost: z.number().int().min(0).optional(),
});

const ShadowStepLevelSchema = SkillLevelBase.extend({
  distancePx: z.number().positive(),
  iframesMs: z.number().min(0),
  nextDamageMul: z.number().min(1),
  buffDurationMs: z.number().positive(),
  afterimageBlastPx: z.number().min(0).optional(),
  afterimageBlastMs: z.number().positive().optional(),
  perfectWindowMs: z.number().positive().optional(),
  perfectCooldownMs: z.number().positive().optional(),
});

const WarCryLevelSchema = SkillLevelBase.extend({
  radiusPx: z.number().positive(),
  staggerMs: z.number().min(0),
  atkBuffMul: z.number().min(1),
  buffDurationMs: z.number().positive(),
  vulnMul: z.number().min(1).optional(),
  vulnDurationMs: z.number().positive().optional(),
});

const AcidSkillDefSchema = z.object({
  ...SkillCommonFields,
  kind: z.literal('acid_spray'),
  thresholds: thresholdsSchema,
  levels: z.array(AcidLevelSchema).min(3).max(3),
  active: z.object({ kind: z.literal('acid_spray') }),
});

const IronStandSkillDefSchema = z.object({
  ...SkillCommonFields,
  kind: z.literal('iron_stand'),
  thresholds: thresholdsSchema,
  levels: z.array(IronStandLevelSchema).min(3).max(3),
  active: z.object({ kind: z.literal('iron_stand') }),
});

const EchoSlashSkillDefSchema = z.object({
  ...SkillCommonFields,
  kind: z.literal('echo_slash'),
  thresholds: thresholdsSchema,
  levels: z.array(EchoSlashLevelSchema).min(3).max(3),
  active: z.object({ kind: z.literal('echo_slash') }),
});

const ShadowStepSkillDefSchema = z.object({
  ...SkillCommonFields,
  kind: z.literal('shadow_step'),
  thresholds: thresholdsSchema,
  levels: z.array(ShadowStepLevelSchema).min(3).max(3),
  active: z.object({ kind: z.literal('shadow_step') }),
});

const WarCrySkillDefSchema = z.object({
  ...SkillCommonFields,
  kind: z.literal('war_cry'),
  thresholds: thresholdsSchema,
  levels: z.array(WarCryLevelSchema).min(3).max(3),
  active: z.object({ kind: z.literal('war_cry') }),
});

const SkillDefUnion = z.discriminatedUnion('kind', [
  AcidSkillDefSchema,
  IronStandSkillDefSchema,
  EchoSlashSkillDefSchema,
  ShadowStepSkillDefSchema,
  WarCrySkillDefSchema,
]);

// Data JSON menyimpan kind di `active.kind`; dihoist ke top-level agar
// discriminatedUnion (zod versi ini tidak mendukung path discriminator).
export const SkillDefSchema = z.preprocess((v) => {
  if (v && typeof v === 'object' && 'active' in v) {
    const rec = v as Record<string, unknown>;
    const active = rec.active;
    if (active && typeof active === 'object' && 'kind' in active) {
      return { ...rec, kind: (active as { kind: string }).kind };
    }
  }
  return v;
}, SkillDefUnion);
export type SkillDef = z.infer<typeof SkillDefSchema>;
