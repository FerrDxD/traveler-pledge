export type Facing = 'up' | 'down' | 'left' | 'right';

export interface Transform {
  x: number;
  y: number;
  facing: Facing;
}
