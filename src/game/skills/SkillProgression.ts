// SkillProgression: state dan aturan belajar skill aktif (domain murni, tanpa Pixi).
import type { SkillDef, SkillTrigger } from '@/content/schema';

export class SkillProgression {
  readonly defs: readonly SkillDef[];
  counts: Record<string, number>;
  equipped: string | null;

  constructor(
    defs: readonly SkillDef[],
    initial?: { counts?: Record<string, number>; equipped?: string | null },
  ) {
    this.defs = defs;
    this.counts = {};
    this.equipped = null;
    if (initial) this.load({ counts: initial.counts ?? {}, equipped: initial.equipped ?? null });
  }

  private findDef(id: string): SkillDef | undefined {
    return this.defs.find((d) => d.id === id);
  }

  countOf(id: string): number {
    return this.counts[id] ?? 0;
  }

  private levelFromCount(count: number, def: SkillDef): 0 | 1 | 2 | 3 {
    const t = def.thresholds;
    if (count >= (t[2] ?? Infinity)) return 3;
    if (count >= (t[1] ?? Infinity)) return 2;
    if (count >= (t[0] ?? Infinity)) return 1;
    return 0;
  }

  levelOf(id: string): 0 | 1 | 2 | 3 {
    const def = this.findDef(id);
    if (!def) throw new Error(`Skill tidak dikenal: ${id}`);
    return this.levelFromCount(this.countOf(id), def);
  }

  isUnlocked(id: string): boolean {
    const def = this.findDef(id);
    if (!def) return false;
    return this.levelFromCount(this.countOf(id), def) > 0;
  }

  record(trigger: SkillTrigger, amount = 1): SkillDef[] {
    const newly: SkillDef[] = [];
    for (const def of this.defs) {
      if (def.trigger !== trigger) continue;
      const next = this.countOf(def.id) + amount;
      this.counts[def.id] = next;
      const before = next - amount;
      if (this.levelFromCount(next, def) > this.levelFromCount(before, def)) newly.push(def);
    }
    return newly;
  }

  equip(id: string | null): { ok: true } | { ok: false; reason: 'locked' | 'unknown' } {
    if (id === null) {
      this.equipped = null;
      return { ok: true };
    }
    const def = this.findDef(id);
    if (!def) return { ok: false, reason: 'unknown' };
    if (this.levelOf(id) < 1) return { ok: false, reason: 'locked' };
    this.equipped = id;
    return { ok: true };
  }

  snapshot(): { counts: Record<string, number>; equipped: string | null } {
    return { counts: { ...this.counts }, equipped: this.equipped };
  }

  load(data: { counts: Record<string, number>; equipped: string | null }): void {
    this.counts = { ...data.counts };
    this.equipped = data.equipped;
  }
}
