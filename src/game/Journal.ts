import type { NoteDef } from '../content/schema';
import type { FlagStore } from './FlagStore';

/** Collected notes/journal entries, in collection order. */
export class Journal {
  private readonly collected = new Set<string>();

  get count(): number {
    return this.collected.size;
  }

  has(noteId: string): boolean {
    return this.collected.has(noteId);
  }

  canCollect(note: NoteDef, flags: FlagStore): boolean {
    return !this.collected.has(note.id) && note.requires.every((flag) => flags.has(flag));
  }

  missingFlags(note: NoteDef, flags: FlagStore): string[] {
    return note.requires.filter((flag) => !flags.has(flag));
  }

  /** Returns true only when the note is newly collected (prerequisites met, not already owned). */
  collect(note: NoteDef, flags: FlagStore): boolean {
    if (!this.canCollect(note, flags)) return false;
    this.collected.add(note.id);
    return true;
  }

  collectedIds(): string[] {
    return [...this.collected];
  }

  remainingCount(allNotes: readonly NoteDef[]): number {
    return allNotes.filter((note) => !this.collected.has(note.id)).length;
  }

  summary(allNotes: readonly NoteDef[]): { collected: number; total: number; remaining: number } {
    return {
      collected: this.count,
      total: allNotes.length,
      remaining: this.remainingCount(allNotes),
    };
  }

  restore(noteIds: readonly string[]): void {
    this.collected.clear();
    for (const noteId of noteIds) this.collected.add(noteId);
  }
}
