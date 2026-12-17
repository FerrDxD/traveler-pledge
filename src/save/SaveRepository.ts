// Antarmuka tunggal akses state permanen (lokal sekarang, remote nanti).
import type { SaveData, SaveSummary } from './schema';

export interface SaveRepository {
  list(): Promise<SaveSummary[]>;
  read(slot: number): Promise<SaveData | null>;
  write(slot: number, data: SaveData): Promise<void>;
  delete(slot: number): Promise<void>;
  exportJson(slot: number): Promise<string>;
  importJson(slot: number, json: string): Promise<SaveData>;
}
