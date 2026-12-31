// Model HUD murni (tanpa PixiJS) agar bisa diuji headless.
import type { BagSlot } from '@/game/Bag';
import type { DayPhase } from '@/core/GameClock';

export type VitalLabel = '' | 'KURANG' | 'KRITIS' | 'HABIS';

export interface VitalModel {
  value: number;
  max: number;
  ratio: number;
  label: VitalLabel;
}

export interface HudBagSlot {
  index: number;
  empty: boolean;
  itemId: string | null;
  name: string;
  icon: string | null;
  qty: number;
  stackMax: number;
  qtyText: string;
  full: boolean;
}

export interface HudClock {
  phase: DayPhase;
  glyph: string;
  text: string;
  /** teks pendek untuk chip: "Malam · Hari 1 · 21:00" */
  chip: string;
}

export interface HudDodge {
  text: string;
  ready: boolean;
  cooldownMs: number;
  justUsed: boolean;
}

export interface HudBoss {
  name: string;
  hp: number;
  maxHp: number;
  ratio: number;
  text: string;
}

export interface HudLifesteal {
  /** true bila senjata yang dipakai punya pasif lifesteal. */
  active: boolean;
  percent: number;
  maxPerSecond: number | null;
  /** true saat heal lifesteal baru saja terjadi; dipakai untuk kilau di HUD. */
  justHealed: boolean;
  text: string;
}

export interface HudSkillModel {
  /** ID skill yang terpasang, null jika tidak ada. */
  skillId: string | null;
  /** Nama singkat skill (untuk label Q). */
  shortName: string | null;
  /** Nama file ikon SVG (dari skillIcons.ts). */
  icon: string | null;
  /** Warna token untuk ikon/border. */
  colorToken: string | null;
  /** Kooldown tersisa dalam ms. */
  cooldownMs: number;
  /** True bila skill siap dipakai (kooldown 0 dan stamina cukup). */
  ready: boolean;
  /** True bila skill baru saja dipakai (untuk efek visual). */
  justUsed: boolean;
}

export interface HudBannerModel {
  /** Teks banner (mis. "Terbuka: Tebas Gema"). */
  text: string;
  /** Warna token untuk banner. */
  colorToken: string;
  /** Waktu tersisa dalam ms sebelum banner hilang. */
  remainingMs: number;
}

export interface HudModel {
  hp: VitalModel;
  stamina: VitalModel;
  clock: HudClock;
  dodge: HudDodge;
  lifesteal: HudLifesteal;
  bag: [HudBagSlot, HudBagSlot, HudBagSlot];
  boss: HudBoss | null;
  prompt: string | null;
  toast: string | null;
  /** Model skill aktif (T10). */
  skill: HudSkillModel;
  /** Banner unlock skill (T10). */
  banner: HudBannerModel | null;
}

export interface HudItemInfo {
  name: string;
  icon: string;
  stackMax: number;
}

export interface HudInput {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  clock: { day: number; minute: number };
  perfectDodgeCooldownRemainingMs: number;
  perfectDodgeJustUsedMs: number;
  bag: readonly BagSlot[];
  itemInfo: (itemId: string) => HudItemInfo | undefined;
  boss?: { name: string; hp: number; maxHp: number } | null;
  prompt?: string | null;
  toast?: string | null;
  lifesteal?: { fraction: number; maxPerSecond?: number; justHealed?: boolean } | null;
  /** Skill aktif untuk HUD (T10). */
  skill?: {
    skillId: string | null;
    shortName: string | null;
    icon: string | null;
    colorToken: string | null;
    cooldownMs: number;
    ready: boolean;
    justUsed: boolean;
  } | null;
  /** Banner unlock (T10). */
  banner?: { text: string; colorToken: string; remainingMs: number } | null;
}

export function vitalModel(value: number, max: number): VitalModel {
  const safeMax = Math.max(0, max);
  const v = Math.max(0, Math.min(safeMax, value));
  const ratio = safeMax > 0 ? v / safeMax : 0;
  let label: VitalLabel = '';
  if (safeMax <= 0 || v <= 0) label = 'HABIS';
  else if (ratio <= 0.25) label = 'KRITIS';
  else if (ratio <= 0.5) label = 'KURANG';
  return { value: Math.round(v), max: Math.round(safeMax), ratio, label };
}

export function clockModel(day: number, minute: number): HudClock {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  const hour = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  let phase: DayPhase = 'night';
  if (m >= 360 && m < 1080) phase = 'day';
  else if (m >= 1080 && m < 1260) phase = 'evening';
  const label = phase === 'day' ? 'Siang' : phase === 'evening' ? 'Sore' : 'Malam';
  const glyph = phase === 'day' ? '☀' : phase === 'evening' ? '◐' : '☾';
  const d = Math.max(1, Math.floor(day));
  return { phase, glyph, text: `${label} · Hari ${d} · ${hh}:${mm}`, chip: `${glyph} ${label} · Hari ${d} · ${hh}:${mm}` };
}

export function lifestealModel(
  fraction: number,
  maxPerSecond?: number,
  justHealed = false,
): HudLifesteal {
  const percent = Math.round(Math.max(0, fraction) * 100);
  if (percent <= 0) {
    return { active: false, percent: 0, maxPerSecond: null, justHealed: false, text: '' };
  }
  const cap = maxPerSecond !== undefined && maxPerSecond > 0 ? Math.round(maxPerSecond) : null;
  const capText = cap !== null ? ` · ${cap}/dtk` : '';
  return {
    active: true,
    percent,
    maxPerSecond: cap,
    justHealed,
    text: `♥ LIFESTEAL ${percent}%${capText}`,
  };
}

export function dodgeModel(cooldownRemainingMs: number, justUsedMs: number): HudDodge {
  const remaining = Math.max(0, cooldownRemainingMs);
  const justUsed = justUsedMs >= 0 && justUsedMs < 2000;
  let text: string;
  if (justUsed) text = 'BARU TERPAKAI';
  else if (remaining > 0) text = `DODGE ${Math.ceil(remaining / 1000)}s`;
  else text = 'DODGE SIAP';
  return { text, ready: remaining <= 0, cooldownMs: remaining, justUsed };
}

export function skillModel(
  skillId: string | null,
  shortName: string | null,
  icon: string | null,
  colorToken: string | null,
  cooldownMs: number,
  ready: boolean,
  justUsed: boolean,
): HudSkillModel {
  return { skillId, shortName, icon, colorToken, cooldownMs, ready, justUsed };
}

export function bannerModel(text: string, colorToken: string, remainingMs: number): HudBannerModel {
  return { text, colorToken, remainingMs: Math.max(0, remainingMs) };
}

export function bagSlotModel(
  index: number,
  slot: BagSlot,
  itemInfo: (itemId: string) => HudItemInfo | undefined,
): HudBagSlot {
  if (!slot) {
    return { index, empty: true, itemId: null, name: 'Kosong', icon: null, qty: 0, stackMax: 12, qtyText: '0/12', full: false };
  }
  const info = itemInfo(slot.itemId);
  const stackMax = info?.stackMax ?? 12;
  return {
    index,
    empty: false,
    itemId: slot.itemId,
    name: info?.name ?? slot.itemId,
    icon: info?.icon ?? null,
    qty: slot.qty,
    stackMax,
    qtyText: `${slot.qty}/${stackMax}`,
    full: slot.qty >= stackMax,
  };
}

export function buildHudModel(input: HudInput): HudModel {
  const bag: [HudBagSlot, HudBagSlot, HudBagSlot] = [
    bagSlotModel(0, input.bag[0] ?? null, input.itemInfo),
    bagSlotModel(1, input.bag[1] ?? null, input.itemInfo),
    bagSlotModel(2, input.bag[2] ?? null, input.itemInfo),
  ];
  let boss: HudBoss | null = null;
  if (input.boss && input.boss.maxHp > 0) {
    const hp = Math.max(0, Math.min(input.boss.maxHp, input.boss.hp));
    boss = {
      name: input.boss.name,
      hp,
      maxHp: input.boss.maxHp,
      ratio: hp / input.boss.maxHp,
      text: `${Math.ceil(hp)}/${input.boss.maxHp}`,
    };
  }
  const skill = input.skill
    ? skillModel(
        input.skill.skillId,
        input.skill.shortName,
        input.skill.icon,
        input.skill.colorToken,
        input.skill.cooldownMs,
        input.skill.ready,
        input.skill.justUsed,
      )
    : skillModel(null, null, null, null, 0, false, false);
  const banner = input.banner ? bannerModel(input.banner.text, input.banner.colorToken, input.banner.remainingMs) : null;
  return {
    hp: vitalModel(input.hp, input.maxHp),
    stamina: vitalModel(input.stamina, input.maxStamina),
    clock: clockModel(input.clock.day, input.clock.minute),
    dodge: dodgeModel(input.perfectDodgeCooldownRemainingMs, input.perfectDodgeJustUsedMs),
    lifesteal: lifestealModel(
      input.lifesteal?.fraction ?? 0,
      input.lifesteal?.maxPerSecond,
      input.lifesteal?.justHealed ?? false,
    ),
    bag,
    boss,
    prompt: input.prompt ?? null,
    toast: input.toast ?? null,
    skill,
    banner,
  };
}

export type InteractKind = 'npc' | 'door' | 'sign' | 'note' | 'chest' | 'campfire' | 'pickup' | 'locked_gate';

export function promptFor(kind: InteractKind, locked = false): string {
  if (locked) return '⊘ Pintu terkunci — butuh kunci';
  switch (kind) {
    case 'npc':
      return 'Bicara';
    case 'door':
      return 'Pintu';
    case 'sign':
      return 'Periksa';
    case 'note':
      return 'Baca catatan';
    case 'chest':
      return 'Buka peti';
    case 'campfire':
      return 'Api Unggun';
    case 'pickup':
      return 'Ambil';
    case 'locked_gate':
      return '⊘ Pintu terkunci — butuh kunci';
  }
}
