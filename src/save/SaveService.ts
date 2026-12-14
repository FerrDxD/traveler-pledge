import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/Events';
import { summarizeSave } from './LocalSaveRepository';
import { downloadTextFile, pickTextFile, saveFileName } from './saveTransfer';
import type { SaveData } from './schema';
import type { SaveRepository, SaveSummary } from './SaveRepository';

export interface SaveServiceOptions {
  repository: SaveRepository;
  bus: EventBus<GameEvents>;
}

/**
 * Save/load flows used by the game: three slots, summaries for the UI, and
 * result events. Every operation reports back through the event bus
 * (`save:written`, `save:deleted`, `save:failed`, `save:loaded`) so menus,
 * toasts, and telemetry all hear the same outcome instead of guessing.
 */
export class SaveService {
  private readonly repository: SaveRepository;
  private readonly bus: EventBus<GameEvents>;

  constructor(options: SaveServiceOptions) {
    this.repository = options.repository;
    this.bus = options.bus;
  }

  get repositoryRef(): SaveRepository {
    return this.repository;
  }

  async list(): Promise<(SaveSummary | null)[]> {
    return this.repository.list();
  }

  async hasAnySave(): Promise<boolean> {
    const slots = await this.repository.list();
    return slots.some((summary) => summary !== null);
  }

  /** Writes a slot; a failed write never counts as saved progress. */
  async write(slot: number, data: SaveData): Promise<SaveSummary | null> {
    try {
      await this.repository.write(slot, data);
      this.bus.emit('save:written', { slot });
      const stored = await this.repository.read(slot);
      return stored ? summarizeSave(stored, slot) : null;
    } catch (error) {
      this.bus.emit('save:failed', { slot, reason: describe(error) });
      return null;
    }
  }

  async read(slot: number): Promise<SaveData | null> {
    try {
      return await this.repository.read(slot);
    } catch (error) {
      this.bus.emit('save:failed', { slot, reason: describe(error) });
      return null;
    }
  }

  /** Reads a save and emits `save:loaded`; returns null when unusable. */
  async load(slot: number): Promise<SaveData | null> {
    const data = await this.read(slot);
    if (!data) return null;
    this.bus.emit('save:loaded', { slot });
    return data;
  }

  async remove(slot: number): Promise<boolean> {
    try {
      await this.repository.delete(slot);
      this.bus.emit('save:deleted', { slot });
      return true;
    } catch (error) {
      this.bus.emit('save:failed', { slot, reason: describe(error) });
      return false;
    }
  }

  async exportJson(slot: number): Promise<string | null> {
    try {
      return await this.repository.exportJson(slot);
    } catch (error) {
      this.bus.emit('save:failed', { slot, reason: describe(error) });
      return null;
    }
  }

  /** Downloads one slot's save as a JSON file. */
  async exportToFile(slot: number): Promise<boolean> {
    const text = await this.exportJson(slot);
    if (text === null) return false;
    const data = await this.read(slot);
    if (!data) return false;
    return downloadTextFile(saveFileName(data), text);
  }

  /** Reads a JSON file into a slot; the payload is validated before storing. */
  async importFromFile(slot: number): Promise<SaveData | null> {
    const picked = await pickTextFile();
    if (!picked) return null;
    const imported = await this.importJson(slot, picked.text);
    if (!imported) {
      this.bus.emit('save:failed', { slot, reason: `Berkas "${picked.name}" bukan save yang valid.` });
    }
    return imported;
  }

  async importJson(slot: number, json: string): Promise<SaveData | null> {
    try {
      const data = await this.repository.importJson(slot, json);
      this.bus.emit('save:written', { slot });
      return data;
    } catch (error) {
      this.bus.emit('save:failed', { slot, reason: describe(error) });
      return null;
    }
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}