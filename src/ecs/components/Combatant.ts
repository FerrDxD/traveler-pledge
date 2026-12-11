import type { AttackerTeam } from '../../combat/AttackInstance';

export interface Combatant {
  atk: number;
  def: number;
  team: AttackerTeam;
  /** Simulation time until which this combatant ignores damage (perfect-dodge iframes). */
  invulnerableUntilMs: number;
}
