import type { QuestDef } from '../content/schema';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/Events';
import type { Bag } from '../game/Bag';
import type { FlagStore } from '../game/FlagStore';
import { QuestLog, type ObjectiveProgressEvent } from '../game/QuestLog';

export interface QuestSystemDeps {
  defsById: ReadonlyMap<string, QuestDef>;
  log: QuestLog;
  bus: EventBus<GameEvents>;
  flags?: FlagStore;
  bag?: Bag;
  onReward?: (def: QuestDef) => void;
}

/**
 * Event-driven quest progression (ARCHITECT system order #10). A quest whose
 * `giver` dialog ends is accepted automatically; kill/reach/talk/note/collect
 * objectives advance from bus events, and deliver objectives complete when a
 * dialog ends while carrying the item (consuming it).
 */
export class QuestSystem {
  private unsubscribes: Array<() => void> = [];

  constructor(private readonly deps: QuestSystemDeps) {}

  attach(): void {
    if (this.unsubscribes.length > 0) return;
    const { bus } = this.deps;
    this.unsubscribes.push(
      bus.on('enemy:killed', (payload) => this.process(this.deps.log.recordKill(payload.defId))),
      bus.on('area:entered', (payload) => {
        if (payload.areaId === 'area_cave' && payload.first) this.deps.flags?.set('cave_found');
        this.process(this.deps.log.recordReach(payload.areaId));
      }),
      bus.on('dialog:ended', (payload) => this.handleDialogEnded(payload.dialogId)),
      bus.on('note:collected', (payload) => this.process(this.deps.log.recordNote(payload.noteId))),
      bus.on('item:picked', (payload) =>
        this.process(this.deps.log.recordCollect(payload.itemId, payload.qty)),
      ),
    );
  }

  detach(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
    this.unsubscribes = [];
  }

  acceptQuest(questId: string): boolean {
    const def = this.deps.defsById.get(questId);
    if (!def) throw new Error(`Unknown quest "${questId}".`);
    const entry = this.deps.log.accept(def);
    if (!entry) return false;
    this.deps.bus.emit('quest:accepted', { questId });
    return true;
  }

  private handleDialogEnded(dialogId: string): void {
    for (const def of this.deps.defsById.values()) {
      if (def.giver === dialogId) this.acceptQuest(def.id);
    }
    this.process(this.deps.log.recordTalk(dialogId));
    this.processDeliveries();
  }

  private processDeliveries(): void {
    const bag = this.deps.bag;
    if (!bag) return;
    for (const entry of this.deps.log.entriesList()) {
      if (entry.completed) continue;
      for (const objective of entry.objectives) {
        if (objective.type !== 'deliver' || objective.completed) continue;
        const carried = bag.countOf(objective.targetId);
        if (carried <= 0) continue;
        const needed = objective.requiredCount - objective.progress;
        const delivered = Math.min(carried, needed);
        bag.removeByItemId(objective.targetId, delivered);
        this.process(this.deps.log.recordDeliver(objective.targetId, delivered));
      }
    }
  }

  private process(events: ObjectiveProgressEvent[]): void {
    for (const event of events) {
      this.deps.bus.emit('quest:progress', {
        questId: event.questId,
        objectiveIndex: event.objectiveIndex,
        progress: event.progress,
        required: event.required,
      });
      if (event.completedQuest) {
        this.deps.bus.emit('quest:completed', { questId: event.questId });
        const def = this.deps.defsById.get(event.questId);
        if (def) this.deps.onReward?.(def);
      }
    }
  }
}
