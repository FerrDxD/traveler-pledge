import type { QuestDef } from '../content/schema';

type Objective = QuestDef['objectives'][number];

export interface QuestObjectiveProgress {
  type: Objective['type'];
  targetId: string;
  requiredCount: number;
  progress: number;
  completed: boolean;
}

export interface QuestEntry {
  defId: string;
  objectives: QuestObjectiveProgress[];
  completed: boolean;
}

export interface ObjectiveProgressEvent {
  questId: string;
  objectiveIndex: number;
  progress: number;
  required: number;
  completedQuest: boolean;
}

function objectiveTarget(objective: Objective): { targetId: string; requiredCount: number } {
  switch (objective.type) {
    case 'kill':
      return { targetId: objective.enemyId, requiredCount: objective.count };
    case 'reach':
      return { targetId: objective.areaId, requiredCount: 1 };
    case 'talk':
      return { targetId: objective.dialogId, requiredCount: 1 };
    case 'collect_note':
      return { targetId: objective.noteId, requiredCount: 1 };
    case 'collect':
      return { targetId: objective.itemId, requiredCount: objective.count };
    case 'deliver':
      return { targetId: objective.itemId, requiredCount: objective.count };
  }
}

/** Accepted quest state and objective counters. Pure data; QuestSystem drives it from events. */
export class QuestLog {
  private readonly entries = new Map<string, QuestEntry>();

  accept(def: QuestDef): QuestEntry | null {
    if (this.entries.has(def.id)) return null;
    const entry: QuestEntry = {
      defId: def.id,
      objectives: def.objectives.map((objective) => ({
        type: objective.type,
        ...objectiveTarget(objective),
        progress: 0,
        completed: false,
      })),
      completed: false,
    };
    this.entries.set(def.id, entry);
    return entry;
  }

  has(questId: string): boolean {
    return this.entries.has(questId);
  }

  isCompleted(questId: string): boolean {
    return this.entries.get(questId)?.completed ?? false;
  }

  entry(questId: string): QuestEntry | undefined {
    return this.entries.get(questId);
  }

  entriesList(): QuestEntry[] {
    return [...this.entries.values()];
  }

  recordKill(enemyDefId: string): ObjectiveProgressEvent[] {
    return this.record('kill', enemyDefId, 1);
  }

  recordReach(areaId: string): ObjectiveProgressEvent[] {
    return this.record('reach', areaId, 1);
  }

  recordTalk(dialogId: string): ObjectiveProgressEvent[] {
    return this.record('talk', dialogId, 1);
  }

  recordNote(noteId: string): ObjectiveProgressEvent[] {
    return this.record('collect_note', noteId, 1);
  }

  recordCollect(itemId: string, qty: number): ObjectiveProgressEvent[] {
    return this.record('collect', itemId, qty);
  }

  recordDeliver(itemId: string, qty: number): ObjectiveProgressEvent[] {
    return this.record('deliver', itemId, qty);
  }

  private record(
    type: Objective['type'],
    targetId: string,
    amount: number,
  ): ObjectiveProgressEvent[] {
    const events: ObjectiveProgressEvent[] = [];
    for (const entry of this.entries.values()) {
      if (entry.completed) continue;
      entry.objectives.forEach((objective, objectiveIndex) => {
        if (objective.type !== type || objective.targetId !== targetId || objective.completed)
          return;
        objective.progress += amount;
        if (objective.progress >= objective.requiredCount) {
          objective.progress = objective.requiredCount;
          objective.completed = true;
        }
        const completedQuest = entry.objectives.every((candidate) => candidate.completed);
        entry.completed = completedQuest;
        events.push({
          questId: entry.defId,
          objectiveIndex,
          progress: objective.progress,
          required: objective.requiredCount,
          completedQuest,
        });
      });
    }
    return events;
  }
}
