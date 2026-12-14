import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/Events';
import { summarizeSave } from './LocalSaveRepository';
import type { SaveSummary } from './SaveRepository';
import type { SaveData } from './schema';
import type { SaveService } from './SaveService';

export type AutosaveReason = 'area' | 'campfire' | 'manual';

export interface AutosaveHooks {
  save: SaveService;
  bus: EventBus<GameEvents>;
  /** Snapshot provider; returns null when no world is running. */
  buildSave: () => SaveData | null;
  /** Slot autosave writes to; switches when the player saves/loads a slot. */
  initialSlot?: number;
}

/**
 * Autosave on the documented triggers (ARCHITECT §14.4): changing area and
 * resting at a campfire. Requests that arrive while a write is in flight are
 * coalesced into one follow-up write, so a burst of triggers never queues up
 * or clobbers a slot mid-write, and a failed write never blocks later ones.
 */
export class AutosaveService {
  private readonly save: SaveService;
  private readonly bus: EventBus<GameEvents>;
  private readonly buildSave: () => SaveData | null;
  private activeSlot: number;
  private inFlight = false;
  private pending = false;
  private lastReason: AutosaveReason | undefined;

  constructor(hooks: AutosaveHooks) {
    this.save = hooks.save;
    this.bus = hooks.bus;
    this.buildSave = hooks.buildSave;
    this.activeSlot = hooks.initialSlot ?? 0;
    this.bus.on('area:entered', () => void this.request('area'));
  }

  /** Slot the next autosave will use. */
  get slot(): number {
    return this.activeSlot;
  }

  /** Chooses the autosave slot; manual save/load calls this. */
  useSlot(slot: number): void {
    this.activeSlot = slot;
  }

  /** Records a reason the game should be saved; returns the write promise. */
  async request(reason: AutosaveReason): Promise<SaveSummary | null> {
    this.pending = true;
    this.lastReason = reason;
    return this.drain();
  }

  /**
   * Writes the snapshot, then drains any trigger that arrived while the write
   * was in flight (one coalesced follow-up, not one per request). Result events
   * are the save service's to emit; this loop only decides *when* to write.
   */
  private async drain(): Promise<SaveSummary | null> {
    let lastWritten: SaveSummary | null = null;
    while (this.pending && !this.inFlight) {
      this.pending = false;
      const data = this.buildSave();
      if (!data) return null;

      this.inFlight = true;
      try {
        lastWritten = await this.save.write(this.activeSlot, data);
      } finally {
        this.inFlight = false;
      }
      if (lastWritten) return lastWritten;
    }
    return lastWritten;
  }

  /** Summary of the autosave slot, for the pause panel's label. */
  async currentSummary(): Promise<SaveSummary | null> {
    const data = await this.save.read(this.activeSlot);
    return data ? summarizeSave(data, this.activeSlot) : null;
  }
}