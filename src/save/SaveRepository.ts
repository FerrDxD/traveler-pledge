import type { SaveData } from './schema';

export interface SaveSummary {
  slot: number;
  savedAt: string;
  areaId: string;
  level: number;
  playTimeSec: number;
  /** In-game day the save was taken on, for UI labels. */
  day: number;
}

/**
 * The single door to persistent progress (ARCHITECT §14.2). Keeping one
 * interface means a local implementation can be swapped for a remote one
 * without any game code changing.
 */
export interface SaveRepository {
  /** One summary per slot, in slot order; `null` for an empty slot. */
  list(): Promise<(SaveSummary | null)[]>;
  read(slot: number): Promise<SaveData | null>;
  write(slot: number, data: SaveData): Promise<void>;
  delete(slot: number): Promise<void>;
  /** Serializes a stored save as export text. */
  exportJson(slot: number): Promise<string>;
  /** Parses and stores imported text; throws when the payload is invalid. */
  importJson(slot: number, json: string): Promise<SaveData>;
}