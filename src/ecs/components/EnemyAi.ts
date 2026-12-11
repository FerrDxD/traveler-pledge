import type { EntityId } from '../Entity';

export type EnemyAiState =
  'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dead';

export interface EnemyAi {
  state: EnemyAiState;
  defId?: string;
  targetId?: EntityId;
  homeX: number;
  homeY: number;
  patrolPointIndex: number;
  /** Sim time at which windup/attack/recover/stagger/idle-pause finishes. */
  stateEndsAtMs: number;
}

export function createEnemyAiState(homeX: number, homeY: number): EnemyAi {
  return { state: 'idle', homeX, homeY, patrolPointIndex: 0, stateEndsAtMs: 0 };
}
