/** Story/progress flags shared by dialogs, quests, notes, and campfires. */
export class FlagStore {
  private readonly flags = new Set<string>();

  set(flag: string): void {
    if (!flag) throw new Error('Flag must be non-empty.');
    this.flags.add(flag);
  }

  has(flag: string): boolean {
    return this.flags.has(flag);
  }

  delete(flag: string): boolean {
    return this.flags.delete(flag);
  }

  snapshot(): string[] {
    return [...this.flags];
  }

  restore(flags: readonly string[]): void {
    this.flags.clear();
    for (const flag of flags) this.flags.add(flag);
  }
}
