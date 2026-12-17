// Implementasi SaveRepository lokal: IndexedDB via idb-keyval dengan cadangan localStorage/memori.
import { KeyValueStore } from './KeyValueStore';
import { SaveValidationError, validateSave } from './migrations';
import type { SaveRepository } from './SaveRepository';
import type { SaveData, SaveSummary } from './schema';

export const SAVE_SLOT_COUNT = 3;

export class LocalSaveRepository implements SaveRepository {
  constructor(private store: KeyValueStore = new KeyValueStore()) {}

  static key(slot: number): string {
    return `atp:save:${slot}`;
  }

  get backend(): string {
    return this.store.backend;
  }

  async list(): Promise<SaveSummary[]> {
    const out: SaveSummary[] = [];
    for (let slot = 0; slot < SAVE_SLOT_COUNT; slot++) {
      try {
        const data = await this.read(slot);
        if (!data) continue;
        out.push({
          slot,
          savedAt: data.meta.savedAt,
          areaId: data.player.areaId,
          level: data.player.level,
          playTimeSec: data.meta.playTimeSec,
        });
      } catch {
        // slot yang tidak terbaca diperlakukan sebagai kosong
      }
    }
    return out;
  }

  async read(slot: number): Promise<SaveData | null> {
    const raw = await this.store.get<unknown>(LocalSaveRepository.key(slot));
    if (raw === undefined || raw === null) return null;
    return validateSave(raw);
  }

  async write(slot: number, data: SaveData): Promise<void> {
    // Validasi lebih dulu: payload rusak tidak pernah jadi save.
    const clean = validateSave(data);
    const ok = await this.store.set(LocalSaveRepository.key(slot), clean);
    if (!ok) throw new SaveValidationError('Gagal menulis save ke penyimpanan');
  }

  async delete(slot: number): Promise<void> {
    await this.store.del(LocalSaveRepository.key(slot));
  }

  async exportJson(slot: number): Promise<string> {
    const data = await this.read(slot);
    if (!data) throw new SaveValidationError(`Slot ${slot} kosong`);
    return JSON.stringify(data, null, 2);
  }

  async importJson(slot: number, json: string): Promise<SaveData> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new SaveValidationError('Berkas bukan JSON yang valid', ['(root): JSON tidak dapat dibaca']);
    }
    // Validasi sebelum menyentuh slot: slot lama tetap utuh bila impor gagal.
    const data = validateSave(parsed);
    const ok = await this.store.set(LocalSaveRepository.key(slot), data);
    if (!ok) throw new SaveValidationError('Gagal menulis save impor ke penyimpanan');
    return data;
  }
}
