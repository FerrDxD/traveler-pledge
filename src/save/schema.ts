// Skema save berversi. JSON murni, siap diekspor/diimpor dan disinkronkan ke cloud nanti.
import { z } from 'zod';

export const CURRENT_SAVE_VERSION = 3;

export const BagSlotSchema = z
  .object({
    itemId: z.string().min(1),
    qty: z.number().int().min(1).max(12),
  })
  .nullable();

// Slot Kantong Dimensi: tumpukan lebih besar (maks 72 per slot).
export const PouchSlotSchema = z
  .object({
    itemId: z.string().min(1),
    qty: z.number().int().min(1).max(72),
  })
  .nullable();

export const SaveDataSchema = z.object({
  version: z.literal(CURRENT_SAVE_VERSION),
  meta: z.object({
    savedAt: z.string(),
    playTimeSec: z.number().min(0),
    build: z.string(),
  }),
  player: z.object({
    areaId: z.string().min(1),
    x: z.number().finite(),
    y: z.number().finite(),
    hp: z.number().min(0),
    stamina: z.number().min(0),
    level: z.number().int().min(1),
    xp: z.number().min(0),
  }),
  equipment: z.object({
    weapon: z.string().nullable(),
    armor: z.string().nullable(),
  }),
  bag: z.array(BagSlotSchema).length(3),
  dimensionalStorage: z.array(PouchSlotSchema).length(12),
  flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
  quests: z.record(
    z.string(),
    z.object({
      state: z.enum(['active', 'done']),
      progress: z.array(z.number().int().min(0)),
    }),
  ),
  journal: z.object({ collected: z.array(z.string()) }),
  skills: z.object({
    counts: z.record(z.string(), z.number().int().min(0)),
    equipped: z.string().nullable(),
  }),
  world: z.object({
    openedChests: z.array(z.string()),
    defeatedBosses: z.array(z.string()),
    takenPickups: z.array(z.string()),
    litCampfires: z.array(z.string()),
  }),
  time: z.object({
    day: z.number().int().min(1),
    minute: z.number().min(0).max(1440),
  }),
});

export type SaveData = z.infer<typeof SaveDataSchema>;

export interface SaveSummary {
  slot: number;
  savedAt: string;
  areaId: string;
  level: number;
  playTimeSec: number;
}
