// Autosave: saat ganti area dan istirahat di api unggun. Burst trigger digabung menjadi satu write.
import type { SaveRepository } from './SaveRepository';
import type { SaveData } from './schema';

export type AutosaveReason = 'area' | 'rest' | 'manual';

export interface AutosaveHost {
  buildSave(): SaveData;
  onSaved?(slot: number): void;
  onFailed?(slot: number, error: unknown): void;
}

export class AutosaveService {
  private pending = new Set<AutosaveReason>();
  private scheduled = false;
  private flushing: Promise<void> | null = null;

  constructor(
    private repo: SaveRepository,
    private host: AutosaveHost,
    private activeSlot: () => number | null,
  ) {}

  /** Jadwalkan autosave. Panggilan beruntun dalam tick yang sama digabung jadi satu write. */
  trigger(reason: AutosaveReason): void {
    this.pending.add(reason);
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.flushing = this.flush();
    });
  }

  /** Tulis sekarang (dipakai manual save dan menunggu hasil). */
  async flush(): Promise<void> {
    if (this.scheduled) {
      this.scheduled = false;
    }
    const slot = this.activeSlot();
    this.pending.clear();
    if (slot === null) return;
    try {
      const data = this.host.buildSave();
      await this.repo.write(slot, data);
      this.host.onSaved?.(slot);
    } catch (error) {
      this.host.onFailed?.(slot, error);
    }
  }

  /** Tunggu sampai penulisan yang sedang berjalan selesai. */
  async idle(): Promise<void> {
    while (this.flushing) {
      const f = this.flushing;
      this.flushing = null;
      await f;
    }
    while (this.scheduled) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
}
