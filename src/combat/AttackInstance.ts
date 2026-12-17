// Model serangan bersama untuk pemain dan musuh: windup -> active -> recovery.
import type { Rect } from '@/utils/math';

export type EntityId = number;
export type AttackPhase = 'windup' | 'active' | 'recovery' | 'cancelled';
export type Team = 'player' | 'demon' | 'human';

export interface AttackInstance {
  id: number;
  ownerId: EntityId;
  ownerTeam: Team;
  defId: string;
  phase: AttackPhase;
  startedAtMs: number;
  /** saat serangan mulai aktif (startedAtMs + windupMs) */
  hitAtMs: number;
  /** saat fase aktif berakhir */
  activeUntilMs: number;
  /** saat pemulihan selesai */
  recoveryUntilMs: number;
  /** kotak serangan di koordinat dunia, dikunci di awal windup */
  hitbox: Rect;
  alreadyHit: Set<EntityId>;
  power: number;
  knockbackPx: number;
  /** arah serangan (untuk efek visual) */
  dirX: number;
  dirY: number;
}

export type Facing = 'down' | 'up' | 'left' | 'right';

export function facingVector(facing: Facing): { x: number; y: number } {
  switch (facing) {
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
  }
}

/** Hitbox persegi di depan pemilik. Titik (x,y) adalah kaki pemilik. */
export function computeHitbox(
  ownerX: number,
  ownerY: number,
  dirX: number,
  dirY: number,
  w: number,
  h: number,
  reach: number,
): Rect {
  const cy = ownerY - 8;
  const cx = ownerX + dirX * (reach + w / 2);
  const yy = cy + dirY * (reach + h / 2);
  return { x: Math.round(cx - w / 2), y: Math.round(yy - h / 2), w, h };
}
