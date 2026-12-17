// QuestLog: status quest, progres tujuan, berbasis data. Murni tanpa PixiJS.
import type { Objective, QuestDef } from '@/content/schema';

export type QuestState = 'active' | 'done';
export interface QuestEntry {
  state: QuestState;
  progress: number[];
}
export interface QuestView {
  def: QuestDef;
  state: QuestState;
  progress: number[];
  required: number[];
  label: string;
  done: boolean;
}

export function objectiveRequired(obj: Objective): number {
  if (obj.type === 'kill' || obj.type === 'collect') return obj.count;
  return 1;
}

export function objectiveLabel(obj: Objective): string {
  if (obj.label) return obj.label;
  switch (obj.type) {
    case 'kill':
      return `Kalahkan ${obj.enemyId} (${obj.count})`;
    case 'reach':
      return `Capai area ${obj.areaId}`;
    case 'talk':
      return `Bicara dengan ${obj.dialogId}`;
    case 'collect_note':
      return `Temukan catatan ${obj.noteId}`;
    case 'collect':
      return `Kumpulkan ${obj.itemId} (${obj.count})`;
    case 'light_campfire':
      return 'Nyalakan api unggun';
  }
}

export class QuestLog {
  private entries: Record<string, QuestEntry> = {};

  constructor(private defs: Map<string, QuestDef>) {}

  static fromContent(quests: readonly QuestDef[]): QuestLog {
    return new QuestLog(new Map(quests.map((q) => [q.id, q])));
  }

  has(questId: string): boolean {
    return !!this.entries[questId];
  }
  isActive(questId: string): boolean {
    return this.entries[questId]?.state === 'active';
  }
  isDone(questId: string): boolean {
    return this.entries[questId]?.state === 'done';
  }
  get(questId: string): QuestEntry | undefined {
    const e = this.entries[questId];
    return e ? { state: e.state, progress: [...e.progress] } : undefined;
  }

  start(questId: string): boolean {
    const def = this.defs.get(questId);
    if (!def || this.entries[questId]) return false;
    this.entries[questId] = { state: 'active', progress: def.objectives.map(() => 0) };
    return true;
  }

  /** Mulai semua quest autoStart yang belum tercatat. */
  startAuto(): string[] {
    const started: string[] = [];
    for (const [id, def] of this.defs) {
      if (def.autoStart && !this.entries[id]) {
        if (this.start(id)) started.push(id);
      }
    }
    return started;
  }

  private bump(): string[] {
    const completed: string[] = [];
    for (const [id, entry] of Object.entries(this.entries)) {
      if (entry.state !== 'active') continue;
      const def = this.defs.get(id);
      if (!def) continue;
      const done = def.objectives.every((o, i) => (entry.progress[i] ?? 0) >= objectiveRequired(o));
      if (done) {
        entry.state = 'done';
        completed.push(id);
      }
    }
    return completed;
  }

  private match(fn: (obj: Objective, def: QuestDef) => number): string[] {
    let changed = false;
    for (const [id, entry] of Object.entries(this.entries)) {
      if (entry.state !== 'active') continue;
      const def = this.defs.get(id);
      if (!def) continue;
      def.objectives.forEach((obj, i) => {
        const need = objectiveRequired(obj);
        const cur = entry.progress[i] ?? 0;
        if (cur >= need) return;
        const inc = fn(obj, def);
        if (inc > 0) {
          entry.progress[i] = Math.min(need, cur + inc);
          changed = true;
        }
      });
    }
    return changed ? this.bump() : [];
  }

  handleKill(enemyId: string): string[] {
    return this.match((o) => (o.type === 'kill' && o.enemyId === enemyId ? 1 : 0));
  }
  handleReach(areaId: string): string[] {
    return this.match((o) => (o.type === 'reach' && o.areaId === areaId ? 1 : 0));
  }
  handleTalk(dialogId: string): string[] {
    return this.match((o) => (o.type === 'talk' && o.dialogId === dialogId ? 1 : 0));
  }
  handleNote(noteId: string): string[] {
    return this.match((o) => (o.type === 'collect_note' && o.noteId === noteId ? 1 : 0));
  }
  handleItem(itemId: string, qty: number): string[] {
    return this.match((o) => (o.type === 'collect' && o.itemId === itemId ? qty : 0));
  }
  handleCampfire(): string[] {
    return this.match((o) => (o.type === 'light_campfire' ? 1 : 0));
  }

  activeViews(): QuestView[] {
    const out: QuestView[] = [];
    for (const [id, entry] of Object.entries(this.entries)) {
      if (entry.state !== 'active') continue;
      const def = this.defs.get(id);
      if (!def) continue;
      out.push(this.view(def, entry));
    }
    return out;
  }

  doneViews(): QuestView[] {
    const out: QuestView[] = [];
    for (const [id, entry] of Object.entries(this.entries)) {
      if (entry.state !== 'done') continue;
      const def = this.defs.get(id);
      if (!def) continue;
      out.push(this.view(def, entry));
    }
    return out;
  }

  private view(def: QuestDef, entry: QuestEntry): QuestView {
    return {
      def,
      state: entry.state,
      progress: [...entry.progress],
      required: def.objectives.map(objectiveRequired),
      label: def.title,
      done: entry.state === 'done',
    };
  }

  toJSON(): Record<string, QuestEntry> {
    const out: Record<string, QuestEntry> = {};
    for (const [id, e] of Object.entries(this.entries)) {
      out[id] = { state: e.state, progress: [...e.progress] };
    }
    return out;
  }

  load(data: Record<string, QuestEntry>): void {
    this.entries = {};
    for (const [id, e] of Object.entries(data)) {
      const def = this.defs.get(id);
      if (!def) continue;
      this.entries[id] = {
        state: e.state === 'done' ? 'done' : 'active',
        progress: def.objectives.map((_, i) => Number(e.progress[i] ?? 0)),
      };
    }
  }

  clear(): void {
    this.entries = {};
  }
}
