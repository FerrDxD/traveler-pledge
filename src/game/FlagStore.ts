// FlagStore: penyimpan flag cerita/quest sederhana.
export type FlagValue = boolean | number | string;

export class FlagStore {
  private data: Record<string, FlagValue> = {};

  get(key: string): FlagValue | undefined {
    return this.data[key];
  }
  isSet(key: string): boolean {
    const v = this.data[key];
    return v === true || (typeof v === 'string' && v.length > 0) || (typeof v === 'number' && v !== 0);
  }
  set(key: string, value: FlagValue = true): void {
    this.data[key] = value;
  }
  delete(key: string): void {
    delete this.data[key];
  }
  all(): Record<string, FlagValue> {
    return { ...this.data };
  }
  load(data: Record<string, FlagValue>): void {
    this.data = { ...data };
  }
  clear(): void {
    this.data = {};
  }
}
