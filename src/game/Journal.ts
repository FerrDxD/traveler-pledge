// Journal: catatan dan jurnal yang sudah dikumpulkan.
export class Journal {
  private items: string[] = [];

  has(noteId: string): boolean {
    return this.items.includes(noteId);
  }
  collect(noteId: string): boolean {
    if (this.items.includes(noteId)) return false;
    this.items.push(noteId);
    return true;
  }
  get collected(): readonly string[] {
    return this.items;
  }
  get count(): number {
    return this.items.length;
  }
  load(ids: readonly string[]): void {
    this.items = [...new Set(ids)];
  }
  clear(): void {
    this.items = [];
  }
}
