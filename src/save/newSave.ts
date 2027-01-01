// Pembuat SaveData awal untuk game baru.
import { CURRENT_SAVE_VERSION, type SaveData } from './schema';
import type { ClockSnapshot } from '@/core/GameClock';
import { START_MINUTE } from '@/core/GameClock';

export function createNewSave(areaId = 'guild', x = 0, y = 0): SaveData {
  const time: ClockSnapshot = { day: 1, minute: START_MINUTE };
  return {
    version: CURRENT_SAVE_VERSION,
    meta: { savedAt: new Date().toISOString(), playTimeSec: 0, build: '0.1.0' },
    player: { areaId, x, y, hp: 60, stamina: 60, level: 1, xp: 0 },
    equipment: { weapon: null, armor: null },
    bag: [null, null, null],
    dimensionalStorage: Array.from({ length: 12 }, () => null),
    flags: {},
    quests: {},
    journal: { collected: [] },
    skills: { counts: {}, equipped: null },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time,
  };
}
