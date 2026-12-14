import { z } from 'zod';

/**
 * Save schema (ARCHITECT §14.1). A save is pure JSON: no functions, `Map`,
 * `Set`, or class instances, so it can be exported, imported, and migrated as
 * plain text. The version is part of the payload, so a save written by a newer
 * build is rejected instead of being silently reinterpreted.
 */
export const CURRENT_SAVE_VERSION = 1;

const id = z.string().min(1);
const nonNegative = z.number().nonnegative();
const nonNegativeInt = z.number().int().nonnegative();
const positiveInt = z.number().int().positive();
const idList = z.array(id);

const FlagValueSchema = z.union([z.boolean(), z.number(), z.string()]);

const BagSlotSchema = z.strictObject({
  itemId: id,
  qty: positiveInt,
});

const QuestProgressSchema = z.strictObject({
  state: z.enum(['active', 'done']),
  progress: z.array(nonNegativeInt),
});

export const SaveDataSchema = z.strictObject({
  version: z.literal(CURRENT_SAVE_VERSION),
  meta: z.strictObject({
    savedAt: z.string().min(1),
    playTimeSec: nonNegativeInt,
    build: z.string().min(1),
  }),
  player: z.strictObject({
    areaId: id,
    x: z.number(),
    y: z.number(),
    hp: nonNegative,
    stamina: nonNegative,
    level: positiveInt,
    xp: nonNegative,
  }),
  equipment: z.strictObject({
    weapon: id.nullable(),
    armor: id.nullable(),
  }),
  bag: z.array(BagSlotSchema.nullable()).length(3),
  flags: z.record(id, FlagValueSchema),
  quests: z.record(id, QuestProgressSchema),
  journal: z.strictObject({ collected: idList }),
  world: z.strictObject({
    openedChests: idList,
    defeatedBosses: idList,
    takenPickups: idList,
    litCampfires: idList,
  }),
  time: z.strictObject({
    day: positiveInt,
    minute: nonNegativeInt.max(1439),
  }),
});

export type SaveData = z.infer<typeof SaveDataSchema>;
export type BagSlotSave = z.infer<typeof BagSlotSchema>;
export type QuestProgressSave = z.infer<typeof QuestProgressSchema>;

export class SaveValidationError extends Error {
  constructor(
    message: string,
    readonly path: string,
  ) {
    super(`${path ? `${path}: ` : ''}${message}`);
    this.name = 'SaveValidationError';
  }
}

/** Zod issue path rendered as a readable dotted key (`bag.0.qty`). */
export function formatIssuePath(path: PropertyKey[]): string {
  return path.map((segment) => String(segment)).join('.');
}

/**
 * Parses unknown input into a validated `SaveData`, throwing
 * `SaveValidationError` with the offending path. Callers decide what to do with
 * a rejected save (never overwrite, offer an export of the raw text, etc.).
 */
export function parseSaveData(input: unknown): SaveData {
  const parsed = SaveDataSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new SaveValidationError(
      issue?.message ?? 'Invalid save data.',
      formatIssuePath(issue?.path ?? []),
    );
  }
  return parsed.data;
}

/** Non-throwing variant for callers that branch on validity. */
export function safeParseSaveData(
  input: unknown,
): { ok: true; data: SaveData } | { ok: false; error: SaveValidationError } {
  try {
    return { ok: true, data: parseSaveData(input) };
  } catch (error) {
    if (error instanceof SaveValidationError) return { ok: false, error };
    throw error;
  }
}