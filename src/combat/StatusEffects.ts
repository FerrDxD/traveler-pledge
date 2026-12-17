// Status effect: slow (modifier, tidak ditumpuk) dan poison (dot, refresh).
import type { StatusEffectDef } from '@/content/schema';

export interface ActiveStatus {
  id: string;
  remainingMs: number;
  tickTimerMs: number;
}

export class StatusStore {
  private list: ActiveStatus[] = [];

  constructor(private defOf: (id: string) => StatusEffectDef | undefined) {}

  /**
   * Terapkan status. stack "ignore": jika sudah ada, abaikan (tidak menumpuk).
   * stack "refresh": perbarui durasi.
   * @returns true jika status baru ditambahkan atau diperbarui.
   */
  apply(id: string, durationMs?: number): boolean {
    const def = this.defOf(id);
    if (!def) return false;
    const dur = durationMs ?? def.durationMs;
    const existing = this.list.find((s) => s.id === id);
    if (existing) {
      if (def.stack === 'ignore') return false;
      existing.remainingMs = dur;
      return true;
    }
    this.list.push({ id, remainingMs: dur, tickTimerMs: 0 });
    return true;
  }

  /** Majukan waktu status. @returns total damage dot yang harus diterapkan pada langkah ini. */
  update(dtMs: number): number {
    let dot = 0;
    if (dtMs <= 0) return 0;
    for (const s of this.list) {
      const def = this.defOf(s.id);
      s.remainingMs -= dtMs;
      if (def && def.kind === 'dot' && def.tickMs && def.tickDamage) {
        s.tickTimerMs += dtMs;
        while (s.tickTimerMs >= def.tickMs) {
          s.tickTimerMs -= def.tickMs;
          dot += def.tickDamage;
        }
      }
    }
    this.list = this.list.filter((s) => s.remainingMs > 0);
    return dot;
  }

  /** Pengali kecepatan gerak (hasil kali modifier aktif). */
  speedMult(): number {
    let mult = 1;
    for (const s of this.list) {
      const def = this.defOf(s.id);
      if (def && def.kind === 'modifier' && def.speedMult !== undefined) mult *= def.speedMult;
    }
    return mult;
  }

  has(id: string): boolean {
    return this.list.some((s) => s.id === id);
  }
  remaining(id: string): number {
    return this.list.find((s) => s.id === id)?.remainingMs ?? 0;
  }
  entries(): readonly ActiveStatus[] {
    return this.list;
  }
  clear(): void {
    this.list = [];
  }
  load(entries: readonly ActiveStatus[]): void {
    this.list = entries.map((e) => ({ id: e.id, remainingMs: e.remainingMs, tickTimerMs: e.tickTimerMs }));
  }
}
