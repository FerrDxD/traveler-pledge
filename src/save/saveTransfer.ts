import {
  SaveValidationError,
  parseSaveData,
  type SaveData,
} from './schema';

/** Pretty-printed export text for a stored save. */
export function exportSaveText(data: SaveData): string {
  return JSON.stringify(data, null, 2);
}

/**
 * Human-meaningful file name: area, in-game day, and save time, so a player can
 * tell two exports apart without opening them.
 */
export function saveFileName(data: SaveData): string {
  const stamp = new Date(data.meta.savedAt);
  const safeStamp = Number.isNaN(stamp.getTime())
    ? 'unknown'
    : stamp.toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `atp-save-${data.player.areaId}-day${data.time.day}-${safeStamp}.json`;
}

/**
 * Parses export text into a validated save, before anything is applied to a
 * slot. Broken JSON and schema failures both throw `SaveValidationError`, so a
 * bad import can never overwrite a good slot.
 */
export function parseSaveText(text: string): SaveData {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new SaveValidationError('Invalid JSON.', '');
  }
  return parseSaveData(json);
}

/** Non-throwing variant of `parseSaveText`, for listings and previews. */
export function safeParseSaveText(
  text: string,
): { ok: true; data: SaveData } | { ok: false; error: SaveValidationError } {
  try {
    return { ok: true, data: parseSaveText(text) };
  } catch (error) {
    if (error instanceof SaveValidationError) return { ok: false, error };
    throw error;
  }
}

/** Triggers a browser download for export text; no-op without a DOM. */
export function downloadTextFile(fileName: string, text: string): boolean {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}

export interface PickedFile {
  name: string;
  text: string;
}

/** Opens the OS file picker and reads one JSON file; null when cancelled. */
export function pickTextFile(): Promise<PickedFile | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) {
        resolve(null);
        return;
      }
      file
        .text()
        .then((text) => resolve({ name: file.name, text }))
        .catch(() => resolve(null));
    });
    document.body.appendChild(input);
    input.click();
  });
}