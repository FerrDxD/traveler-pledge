// State pemain murni: level, XP, HP, stamina, dan stat turunan.
import type { CombatConfig } from '@/content/schema';
import type { Equipment } from './Equipment';

export interface PlayerBaseStats {
  hp: number;
  stamina: number;
  atk: number;
  def: number;
  speed: number;
}

export const BASE_STATS: PlayerBaseStats = { hp: 60, stamina: 60, atk: 4, def: 0, speed: 84 };

export class PlayerState {
  level = 1;
  xp = 0;
  hp = BASE_STATS.hp;
  stamina = BASE_STATS.stamina;
  /** posisi dunia (kaki) */
  x = 0;
  y = 0;
  areaId = 'guild';
  facing: 'down' | 'up' | 'left' | 'right' = 'down';

  constructor(private leveling: CombatConfig['leveling']) {}

  xpToNext(level = this.level): number {
    return Math.round(this.leveling.xpBase * Math.pow(this.leveling.xpGrowth, Math.max(0, level - 1)));
  }

  maxHp(level = this.level): number {
    return BASE_STATS.hp + (level - 1) * this.leveling.hpPerLevel;
  }

  maxStamina(level = this.level): number {
    return BASE_STATS.stamina + (level - 1) * this.leveling.staminaPerLevel;
  }

  baseAtk(level = this.level): number {
    return BASE_STATS.atk + (level - 1) * this.leveling.atkPerLevel;
  }

  atk(equipment: Equipment, equipmentAtk: (id: string) => number): number {
    const bonus = equipment.weapon ? equipmentAtk(equipment.weapon) : 0;
    return this.baseAtk() + bonus;
  }

  def(equipment: Equipment, equipmentDef: (id: string) => number): number {
    const bonus = equipment.armor ? equipmentDef(equipment.armor) : 0;
    return BASE_STATS.def + bonus;
  }

  speed(): number {
    return BASE_STATS.speed;
  }

  /** Tambah XP. @returns jumlah level yang naik. */
  addXp(amount: number): number {
    if (amount <= 0) return 0;
    this.xp += amount;
    let gained = 0;
    for (let guard = 0; guard < 100; guard++) {
      const need = this.xpToNext();
      if (this.xp < need) break;
      this.xp -= need;
      this.level += 1;
      gained += 1;
      this.hp = this.maxHp();
      this.stamina = this.maxStamina();
    }
    return gained;
  }

  heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.maxHp(), this.hp + Math.max(0, amount));
    return this.hp - before;
  }

  damage(amount: number): number {
    const dmg = Math.max(0, Math.floor(amount));
    const before = this.hp;
    this.hp = Math.max(0, this.hp - dmg);
    return before - this.hp;
  }

  restoreStamina(amount: number): void {
    this.stamina = Math.min(this.maxStamina(), this.stamina + Math.max(0, amount));
  }

  spendStamina(amount: number): boolean {
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    return true;
  }

  refill(): void {
    this.hp = this.maxHp();
    this.stamina = this.maxStamina();
  }

  resetForLevel(): void {
    this.hp = Math.min(this.hp, this.maxHp());
    this.stamina = Math.min(this.stamina, this.maxStamina());
  }
}

export function createDefaultPlayer(leveling: CombatConfig['leveling']): PlayerState {
  const p = new PlayerState(leveling);
  p.hp = p.maxHp();
  p.stamina = p.maxStamina();
  return p;
}
