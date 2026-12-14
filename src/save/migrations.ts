import {
  SaveValidationError,
  CURRENT_SAVE_VERSION,
  type SaveData,
} from './schema';
import { parseSaveText, safeParseSaveText } from './saveTransfer';

export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;

/**
 * Version-ordered migration chain (ARCHITECT §14.3). Each entry upgrades a
 * payload *from* the key version *to* the next one, so a save moves forward
 * step by step and is never reinterpreted in a single leap.
 *
 * The MVP ships only version 1 and the table is therefore empty: there is
 * nothing to migrate yet, and claiming a hop that does not exist would be a
 * lie. This file is where 1 -> 2 (and later) lands.
 */
export const migrations: Record<number, Migration> = {};

export class SaveVersionError extends Error {
  constructor(
    message: string,
    readonly foundVersion: number,
    readonly supportedVersion: number = CURRENT_SAVE_VERSION,
  ) {
    super(message);
    this.name = 'SaveVersionError';
  }
}

/** Validated, migrated save data. */
export type Migrate = (raw: unknown) => SaveData;

function readVersion(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object' || !('version' in raw)) return null;
  const value = (raw as { version: unknown }).version;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Walks a payload forward one hop at a time and returns the reshaped object
 * (not yet validated), so callers can inspect the chain result.
 */
export function migratePayload(
  table: Record<number, Migration>,
  target: number,
  raw: unknown,
): Record<string, unknown> {
  const version = readVersion(raw);
  if (version === null) {
    throw new SaveValidationError('Save has no numeric version.', 'version');
  }
  if (!Number.isInteger(version) || version < 1) {
    throw new SaveValidationError('Save version must be a positive integer.', 'version');
  }
  if (version > target) {
    throw new SaveVersionError(
      `Save version ${version} is newer than this build (${target}).`,
      version,
      target,
    );
  }

  let payload: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  let current = version;
  while (current < target) {
    const migration = table[current];
    if (!migration) {
      throw new SaveVersionError(
        `No migration from version ${current} to ${current + 1}.`,
        current,
        target,
      );
    }
    payload = { ...migration(payload), version: current + 1 };
    current += 1;
  }
  return payload;
}

/**
 * Builds a migrator that walks a payload up to the current version and then
 * validates it, so only a save this build understands is ever returned.
 */
export function createMigrator(
  table: Record<number, Migration> = migrations,
  target: number = CURRENT_SAVE_VERSION,
): Migrate {
  return (raw) => parseSaveText(JSON.stringify(migratePayload(table, target, raw)));
}

/** Brings a raw payload up to date with the shipped chain. */
export const migrateRaw: Migrate = createMigrator();

/** Non-throwing variant for listings, previews, and import checks. */
export function migrateRawSafe(
  raw: unknown,
): { ok: true; data: SaveData } | { ok: false; error: Error } {
  try {
    return { ok: true, data: migrateRaw(raw) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/** Parses export text through the chain; broken JSON still fails as such. */
export function parseMigratedSaveText(
  text: string,
  migrate: Migrate = migrateRaw,
): SaveData {
  const parsed = safeParseSaveText(text);
  if (parsed.ok) return parsed.data;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SaveValidationError('Invalid JSON.', '');
  }
  return migrate(raw);
}