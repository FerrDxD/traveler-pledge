// Migrasi save berurutan per versi. MVP mulai versi 1.
import { CURRENT_SAVE_VERSION, SaveDataSchema, type SaveData } from './schema';

export class SaveValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: string[] = [],
  ) {
    super(message);
    this.name = 'SaveValidationError';
  }
}

export class SaveVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveVersionError';
  }
}

/** Tabel hop migrasi: kunci = versi asal, nilai = fungsi ke versi berikutnya. */
export const migrations: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {
  1: (s) => ({ ...s, version: 2, skills: { counts: {}, equipped: null } }),
  2: (s) => ({ ...s, version: 3, dimensionalStorage: Array.from({ length: 12 }, () => null) }),
};

export function migrateSave(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new SaveValidationError('Save bukan objek JSON', ['(root): harus objek']);
  }
  let cur = raw as Record<string, unknown>;
  const version = cur.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new SaveValidationError('Versi save tidak dikenal', ['version: versi tidak valid']);
  }
  if (version > CURRENT_SAVE_VERSION) {
    throw new SaveVersionError(`Save berasal dari versi lebih baru (${version})`);
  }
  let v = version;
  let guard = 0;
  while (v < CURRENT_SAVE_VERSION) {
    const hop = migrations[v];
    if (!hop) throw new SaveValidationError(`Tidak ada migrasi dari versi ${v}`, [`version: tidak ada migrasi ${v}`]);
    cur = hop(cur);
    const nextV = cur.version;
    if (typeof nextV !== 'number' || nextV <= v) {
      throw new SaveValidationError('Migrasi tidak menaikkan versi', [`version: migrasi ${v} rusak`]);
    }
    v = nextV;
    guard++;
    if (guard > 100) throw new SaveValidationError('Rantai migrasi terlalu panjang');
  }
  return cur;
}

export function validateSave(raw: unknown): SaveData {
  const migrated = migrateSave(raw);
  const parsed = SaveDataSchema.safeParse(migrated);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new SaveValidationError(`Save tidak valid: ${issues[0] ?? 'unknown'}`, issues);
  }
  return parsed.data;
}
