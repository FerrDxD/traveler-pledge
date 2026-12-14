import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository } from '../../src/save/LocalSaveRepository';
import { SaveService } from '../../src/save/SaveService';
import {
  exportSaveText,
  parseSaveText,
  safeParseSaveText,
  saveFileName,
} from '../../src/save/saveTransfer';
import { SaveValidationError } from '../../src/save/schema';
import { parseSaveData, type SaveData } from '../../src/save/schema';

const save = (): SaveData =>
  parseSaveData({
    version: 1,
    meta: { savedAt: '2026-12-08T10:00:00.000Z', playTimeSec: 60, build: '0.1.0' },
    player: {
      areaId: 'area_guild',
      x: 32,
      y: 48,
      hp: 70,
      stamina: 100,
      level: 2,
      xp: 10,
    },
    equipment: { weapon: null, armor: null },
    bag: [null, null, null],
    flags: {},
    quests: {},
    journal: { collected: [] },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time: { day: 1, minute: 60 },
  });

const newService = () =>
  new SaveService({
    repository: new LocalSaveRepository(inMemoryStore()),
    bus: new EventBus<GameEvents>(),
  });

describe('save text format', () => {
  it('exports pretty JSON that parses back to the same save', () => {
    const text = exportSaveText(save());
    expect(text).toBe(JSON.stringify(save(), null, 2));
    expect(parseSaveText(text)).toEqual(save());
  });

  it('names the file after area day and save time', () => {
    expect(saveFileName(save())).toBe('atp-save-area_guild-day1-2026-12-08-10-00-00.json');
  });

  it('rejects broken JSON and unknown save shapes before any apply', () => {
    expect(() => parseSaveText('{not json')).toThrow(SaveValidationError);
    expect(() => parseSaveText(JSON.stringify({ version: 2 }))).toThrow(SaveValidationError);
    expect(safeParseSaveText('nope').ok).toBe(false);
  });
});

describe('import before apply', () => {
  it('imports a valid export into a slot and leaves a bad import alone', async () => {
    const service = newService();
    const original = save();
    await service.write(0, original);
    const text = exportSaveText(original);

    const imported = await service.importJson(1, text);
    expect(imported?.player.areaId).toBe('area_guild');
    expect(await service.read(1)).toEqual(original);

    // The service reports rather than throws; the repository always rejects.
    expect(await service.importJson(0, '{broken')).toBeNull();
    await expect(
      new LocalSaveRepository(inMemoryStore()).importJson(0, '{broken'),
    ).rejects.toThrow();
    expect(await service.read(0)).toEqual(original);
  });

  it('reports an invalid file as a failed save and keeps the slot intact', async () => {
    const bus = new EventBus<GameEvents>();
    const failures: string[] = [];
    bus.on('save:failed', (event) => failures.push(event.reason));
    const service = new SaveService({
      repository: new LocalSaveRepository(inMemoryStore()),
      bus,
    });
    const original = save();
    await service.write(0, original);

    const result = await service.importJson(0, JSON.stringify({ ...original, version: 9 }));

    expect(result).toBeNull();
    expect(await service.read(0)).toEqual(original);
    expect(failures).toHaveLength(1);
  });
});