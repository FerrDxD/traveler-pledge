export type PlayerMode = 'idle' | 'move' | 'attack' | 'dash' | 'hurt' | 'dead';

/**
 * Player action state. Perfect dodge is a flagged dash and parry is a flagged
 * attack (ARCHITECT §11.9), not separate modes.
 */
export interface PlayerControl {
  mode: PlayerMode;
  /** Sim time at which attack/dash/hurt finishes; unused in idle/move/dead. */
  modeEndsAtMs: number;
  dashReadyAtMs: number;
  perfectDodgeReadyAtMs: number;
  /** True while the current dash is a perfect dodge (iframes active). */
  perfect: boolean;
  /** True while the current attack began as a parry attempt. */
  parry: boolean;
  attackDefId?: string;
  /** Locked dash velocity in px/s for the current dash. */
  dashVelocityX: number;
  dashVelocityY: number;
}

export function createPlayerControlState(): PlayerControl {
  return {
    mode: 'idle',
    modeEndsAtMs: 0,
    dashReadyAtMs: 0,
    perfectDodgeReadyAtMs: 0,
    perfect: false,
    parry: false,
    dashVelocityX: 0,
    dashVelocityY: 0,
  };
}
