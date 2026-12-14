import {
  SaveValidationError,
  parseSaveData,
  safeParseSaveData,
  type SaveData,
} from './schema';
import type { KeyValueStore } from './KeyValueStore';
import type { SaveRepository, SaveSummary } from './SaveRepository';

export const SAVE_SLOT_COUNT = 3;

export function saveSlotKey(slot: number): string {
  return `atp:save:${slot}`;
}

export class SaveSlotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveSlotError';
  }
}

function assertSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SAVE_SLOT_COUNT) {
    throw new SaveSlotError(`Slot must be an integer between 0 and ${SAVE_SLOT_COUNT - 1}.`);
  }
}

/** Builds the UI summary for a stored save; shared with `SaveService`. */
export function summarizeSave(data: SaveData, slot: number): SaveSummary {
  return {
    slot,
    savedAt: data.meta.savedAt,
    areaId: data.player.areaId,
    level: data.player.level,
    playTimeSec: data.meta.playTimeSec,
  };
}

function summarize(data: SaveData, slot: number): SaveSummary {
  return summarizeSave(data, slot);
}

/** Parses stored text into a validated save; both failure modes throw. */
function parseStored(raw: string): SaveData {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new SaveValidationError('Invalid JSON.', '');
  }
  return parseSaveData(json);
}

/** Non-throwing twin of `parseStored` for summary listings. */
function tryParseStored(raw: string): SaveData | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = safeParseSaveData(json);
  return parsed.ok ? parsed.data : null;
}

/**
 * Local implementation of `SaveRepository`: three slots under
 * `atp:save:<slot>`, stored through a `KeyValueStore` (IndexedDB with a
 * localStorage/memory fallback).
 *
 * Reads never partially apply: invalid payloads throw instead of being
 * repaired, so a corrupt save cannot be mistaken for progress.
 */
export class LocalSaveRepository implements SaveRepository {
  constructor(private readonly store: KeyValueStore) {}

  async list(): Promise<(SaveSummary | null)[]> {
    const results: (SaveSummary | null)[] = [];
    for (let slot = 0; slot < SAVE_SLOT_COUNT; slot += 1) {
      results.push(await this.readSummary(slot));
    }
    return results;
  }

  async read(slot: number): Promise<SaveData | null> {
    assertSlot(slot);
    const raw = await this.store.get(saveSlotKey(slot));
    if (raw === null) return null;
    return parseStored(raw);
  }

  async readSummary(slot: number): Promise<SaveSummary | null> {
    assertSlot(slot);
    const raw = await this.store.get(saveSlotKey(slot));
    if (raw === null) return null;
    const parsed = tryParseStored(raw);
    return parsed === null ? null : summarize(parsed, slot);
  }

  async write(slot: number, data: SaveData): Promise<void> {
    assertSlot(slot);
    // Validate before touching storage so a bad payload cannot become a save.
    parseSaveData(data);
    await this.store.set(saveSlotKey(slot), JSON.stringify(data));
  }

  async delete(slot: number): Promise<void> {
    assertSlot(slot);
    await this.store.remove(saveSlotKey(slot));
  }

  async exportJson(slot: number): Promise<string> {
    const data = await this.read(slot);
    if (!data) throw new SaveSlotError(`Slot ${slot} is empty.`);
    return JSON.stringify(data, null, 2);
  }

  async importJson(slot: number, json: string): Promise<SaveData> {
    assertSlot(slot);
    let parsed: SaveData;
    try {
      parsed = parseSaveData(JSON.parse(json));
    } catch (error) {
      // Invalid JSON and invalid saves must read the same way to a player.
      throw new SaveSlotError(
        `Import gagal: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    await this.write(slot, parsed);
    return parsed;
  }
}