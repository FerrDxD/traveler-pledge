import type { BagSlot } from '../game/Bag';
import type { BarModel } from './primitives';

export const LOW_RATIO = 0.25;

export function clampRatio(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(1, value / max));
}

export function hpBarModel(hp: number, maxHp: number): BarModel {
  const ratio = clampRatio(hp, maxHp);
  const empty = !(hp > 0);
  const low = !empty && ratio <= LOW_RATIO;
  let extra: string | undefined;
  if (empty) extra = 'HABIS';
  else if (low) extra = 'KRITIS';
  return {
    label: `HP ${Math.max(0, Math.round(hp))}/${Math.max(0, Math.round(maxHp))}`,
    ratio,
    tone: 'hp',
    extra,
    extraTone: extra ? 'danger' : undefined,
  };
}

export function staminaBarModel(value: number, max: number): BarModel {
  const ratio = clampRatio(value, max);
  const low = ratio <= LOW_RATIO;
  return {
    label: `STAMINA ${Math.max(0, Math.round(value))}/${Math.max(0, Math.round(max))}`,
    ratio,
    tone: 'stamina',
    extra: low ? 'KURANG' : undefined,
    extraTone: low ? 'metadata' : undefined,
  };
}

export interface DodgeIndicatorModel {
  glyph: string;
  label: string;
  tone: 'metadata' | 'accent' | 'danger';
}

/**
 * Perfect-dodge cooldown readout. `justUsed` covers the first second of the
 * cooldown so the HUD states plainly that the dodge was just spent instead of
 * relying on a colour change.
 */
export function dodgeIndicatorModel(
  nowMs: number,
  perfectDodgeReadyAtMs: number,
  cooldownMs: number,
): DodgeIndicatorModel {
  if (!Number.isFinite(nowMs) || !Number.isFinite(perfectDodgeReadyAtMs)) {
    return { glyph: '»', label: 'DODGE SIAP', tone: 'metadata' };
  }
  const remaining = perfectDodgeReadyAtMs - nowMs;
  if (remaining <= 0) return { glyph: '»', label: 'DODGE SIAP', tone: 'metadata' };
  const remainingSec = remaining / 1000;
  const justUsed = Number.isFinite(cooldownMs) && cooldownMs > 0 && cooldownMs - remaining < 1000;
  if (justUsed) return { glyph: '✓', label: 'BARU TERPAKAI', tone: 'metadata' };
  return {
    glyph: `${Math.max(1, Math.ceil(remainingSec))}s`,
    label: `DODGE ${remainingSec.toFixed(1)}s`,
    tone: 'metadata',
  };
}

export type DayPhase = 'Siang' | 'Sore' | 'Malam';

export interface ClockModel {
  phase: DayPhase;
  day: number;
  hour: number;
  minute: number;
  glyph: string;
  label: string;
  shortLabel: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function dayPhase(hour: number): DayPhase {
  if (hour >= 6 && hour < 17) return 'Siang';
  if (hour >= 17 && hour < 20) return 'Sore';
  return 'Malam';
}

export function clockModel(timeOfDayMs: number, dayNumber = 1): ClockModel {
  const normalized =
    Number.isFinite(timeOfDayMs) && timeOfDayMs >= 0 ? timeOfDayMs % DAY_MS : 0;
  const totalMinutes = Math.floor(normalized / 60000);
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  const phase = dayPhase(hour);
  const glyph = phase === 'Siang' ? '☀' : phase === 'Sore' ? '◐' : '☾';
  const day = Number.isFinite(dayNumber) && dayNumber > 0 ? Math.floor(dayNumber) : 1;
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return {
    phase,
    day,
    hour,
    minute,
    glyph,
    label: `${phase} · Hari ${day} · ${time}`,
    shortLabel: `${phase} · ${time}`,
  };
}

export interface BagSlotHudModel {
  empty: boolean;
  qty: number;
  max: number;
}

export function bagSlotHudModel(slot: BagSlot, stackMax: number): BagSlotHudModel {
  if (!slot) return { empty: true, qty: 0, max: Math.max(1, stackMax) };
  return { empty: false, qty: slot.qty, max: Math.max(1, stackMax) };
}

export interface BossHudModel {
  name: string;
  ratio: number;
  low: boolean;
  warning?: string;
}

export function bossHudModel(name: string, hp: number, maxHp: number): BossHudModel {
  const ratio = clampRatio(hp, maxHp);
  const low = hp > 0 && ratio <= LOW_RATIO;
  return {
    name,
    ratio,
    low,
    warning: low ? '⚠ HP RENDAH' : undefined,
  };
}

export function interactionPromptLabel(
  key: string,
  target: string,
  locked = false,
  reason = 'butuh kunci',
): string {
  return locked ? `⊘ ${target} terkunci — ${reason}` : `${key} — ${target}`;
}
