import { parseSaveData, SaveValidationError, type SaveData } from './schema';
import { safeParseSaveText } from './saveTransfer';
import {
  createMigrator,
  type Migrate,
} from './migrations';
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
    day: data.time.day,
  };
}

/**
 * Local implementation of `SaveRepository`: three slots under
 * `atp:save:<slot>`, stored through a `KeyValueStore` (IndexedDB with a
 * localStorage/memory fallback).
 *
 * Reads never partially apply: invalid payloads throw instead of being
 * repaired, so a corrupt save cannot be mistaken for progress.
 */
export interface LocalSaveRepositoryOptions {
  /** Overrides the shipped migration chain (used by tests and future builds). */
  migrator?: Migrate;
}

export class LocalSaveRepository implements SaveRepository {
  private readonly migrate: Migrate;

  constructor(
    private readonly store: KeyValueStore,
    options: LocalSaveRepositoryOptions = {},
  ) {
    this.migrate = options.migrator ?? createMigrator();
  }

  /** Parses stored text through the version chain; both failure modes throw. */
  private parseStored(raw: string): SaveData {
    const parsed = safeParseSaveText(raw);
    if (parsed.ok) return parsed.data;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new SaveValidationError('Invalid JSON.', '');
    }
    return this.migrate(json);
  }

  /** Non-throwing twin for summary listings: unusable payloads read as empty. */
  private tryParseStored(raw: string): SaveData | null {
    const parsed = safeParseSaveText(raw);
    if (parsed.ok) return parsed.data;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return null;
    }
    try {
      return this.migrate(json);
    } catch {
      return null;
    }
  }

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
    return this.parseStored(raw);
  }

  async readSummary(slot: number): Promise<SaveSummary | null> {
    assertSlot(slot);
    const raw = await this.store.get(saveSlotKey(slot));
    if (raw === null) return null;
    const parsed = this.tryParseStored(raw);
    return parsed === null ? null : summarizeSave(parsed, slot);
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
      // Import runs the same chain as loading: migrate older versions,
      // reject newer ones, and never accept broken payloads.
      parsed = this.parseStored(json);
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