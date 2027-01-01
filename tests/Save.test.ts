import { describe, it, expect } from 'vitest';
import { KeyValueStore } from '@/save/KeyValueStore';
import { LocalSaveRepository } from '@/save/LocalSaveRepository';
import { SaveValidationError, SaveVersionError, migrateSave, validateSave } from '@/save/migrations';
import { CURRENT_SAVE_VERSION, type SaveData } from '@/save/schema';
import { createNewSave } from '@/save/newSave';
import { applySave, createTransient, createWorldProgress, resetTransient, type SaveContext } from '@/save/applySave';
import { Bag } from '@/game/Bag';
import { createDefaultPlayer } from '@/game/PlayerState';
import { FlagStore } from '@/game/FlagStore';
import { Journal } from '@/game/Journal';
import { QuestLog } from '@/game/QuestLog';
import { GameClock } from '@/core/GameClock';
import { loadContent } from '@/content/ContentRepository';
import { SkillProgression } from '@/game/skills/SkillProgression';
import { createEquipment } from '@/game/Equipment';

function sample(): SaveData {
  const s = createNewSave('cave', 160, 96);
  s.player.hp = 42;
  s.player.level = 2;
  s.player.xp = 15;
  s.bag = [{ itemId: 'item_strange_meat', qty: 5 }, { itemId: 'item_strange_meat_cooked', qty: 2 }, null];
  s.equipment.weapon = 'equip_rusty_sword';
  s.equipment.armor = 'equip_leather_armor';
  s.flags = { cave_found: true };
  s.quests = { quest_find_safe_place: { state: 'active', progress: [1, 0, 0] } };
  s.journal = { collected: ['note_cave_01'] };
  s.world = { openedChests: ['chest_a'], defeatedBosses: ['boss_d2'], takenPickups: [], litCampfires: ['cave'] };
  s.time = { day: 2, minute: 780 };
  return s;
}

describe('Save validation & migrasi', () => {
  it('game baru belum punya senjata sampai misi guild diterima', () => {
    const s = createNewSave();
    expect(s.equipment.weapon).toBeNull();
    expect(s.equipment.armor).toBeNull();
  });

  it('save valid lolos', () => {
    expect(validateSave(sample()).player.level).toBe(2);
  });
  it('path error menyebut lokasi', () => {
    const bad = sample() as unknown as { bag: { qty: number }[] };
    bad.bag[0]!.qty = 0;
    try {
      validateSave(bad);
      expect.unreachable('harusnya gagal');
    } catch (e) {
      expect(e).toBeInstanceOf(SaveValidationError);
      expect((e as SaveValidationError).issues.join(' ')).toContain('bag.0.qty');
    }
  });
  it('save versi lebih baru ditolak', () => {
    const s = sample() as unknown as { version: number };
    s.version = CURRENT_SAVE_VERSION + 1;
    expect(() => validateSave(s)).toThrow(SaveVersionError);
  });
  it('versi tidak dikenal ditolak', () => {
    expect(() => migrateSave({ version: 0 })).toThrow(SaveValidationError);
    expect(() => migrateSave('bukan objek')).toThrow(SaveValidationError);
  });
  it('bag harus 3 slot', () => {
    const s = sample() as unknown as { bag: unknown[] };
    s.bag = [null, null];
    expect(() => validateSave(s)).toThrow(SaveValidationError);
  });
  it('rantai migrasi berurutan dipakai', () => {
    // migrateSave versi sama mengembalikan objek apa adanya.
    const s = sample();
    expect(migrateSave(s)).toBe(s);
  });

  it('save v1 (tanpa skills & dimensionalStorage) dimigrasi ke v3 dengan default', () => {
    const v1 = sample() as unknown as Record<string, unknown>;
    v1.version = 1;
    delete v1.skills;
    delete v1.dimensionalStorage;
    const migrated = migrateSave(v1) as Record<string, unknown>;
    expect(migrated.version).toBe(3);
    expect(migrated.skills).toEqual({ counts: {}, equipped: null });
    expect(migrated.dimensionalStorage).toEqual(Array.from({ length: 12 }, () => null));
    const validated = validateSave(v1);
    expect(validated.skills).toEqual({ counts: {}, equipped: null });
    expect(validated.dimensionalStorage).toEqual(Array.from({ length: 12 }, () => null));
  });

  it('save v2 (tanpa dimensionalStorage) dimigrasi ke v3 dengan storage kosong', () => {
    const v2 = sample() as unknown as Record<string, unknown>;
    v2.version = 2;
    delete v2.dimensionalStorage;
    const validated = validateSave(v2);
    expect(validated.version).toBe(3);
    expect(validated.dimensionalStorage).toEqual(Array.from({ length: 12 }, () => null));
  });

  it('dimensionalStorage harus 12 slot dan qty maksimal 72', () => {
    const kurang = sample();
    kurang.dimensionalStorage = Array.from({ length: 11 }, () => null);
    expect(() => validateSave(kurang)).toThrow(SaveValidationError);
    const kelebihan = sample();
    kelebihan.dimensionalStorage[0] = { itemId: 'item_strange_meat', qty: 73 };
    expect(() => validateSave(kelebihan)).toThrow(SaveValidationError);
  });

  it('skills: counts negatif/non-integer dan equipped bukan string ditolak', () => {
    const negatif = sample();
    negatif.skills = { counts: { skill_acid_gut: -1 }, equipped: null };
    expect(() => validateSave(negatif)).toThrow(SaveValidationError);
    const pecahan = sample();
    pecahan.skills = { counts: { skill_acid_gut: 1.5 }, equipped: null };
    expect(() => validateSave(pecahan)).toThrow(SaveValidationError);
    const equippedSalah = sample();
    equippedSalah.skills = { counts: {}, equipped: 42 as unknown as string | null };
    expect(() => validateSave(equippedSalah)).toThrow(SaveValidationError);
  });
});

describe('LocalSaveRepository', () => {
  it('write/read/list/delete pada 3 slot', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    expect(await repo.read(0)).toBeNull();
    const s = sample();
    await repo.write(0, s);
    await repo.write(2, { ...s, player: { ...s.player, level: 5 } });
    const got = await repo.read(0);
    expect(got?.player.x).toBe(160);
    const list = await repo.list();
    expect(list).toHaveLength(2);
    expect(list.map((l) => l.slot)).toEqual([0, 2]);
    await repo.delete(0);
    expect(await repo.read(0)).toBeNull();
  });

  it('tulis memvalidasi lebih dulu: payload rusak tidak pernah jadi save', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    const bad = sample() as unknown as { player: { hp: number } };
    bad.player.hp = -5;
    await expect(repo.write(1, bad as unknown as SaveData)).rejects.toThrow(SaveValidationError);
    expect(await repo.read(1)).toBeNull();
  });

  it('baca tidak pernah memperbaiki: payload rusak melempar error', async () => {
    const store = new KeyValueStore();
    await store.set('atp:save:0', { version: 1, rusak: true });
    const repo = new LocalSaveRepository(store);
    await expect(repo.read(0)).rejects.toThrow(SaveValidationError);
    expect(await repo.list()).toEqual([]);
  });

  it('ekspor dan impor JSON', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    await repo.write(0, sample());
    const json = await repo.exportJson(0);
    expect(JSON.parse(json).version).toBe(3);
    const imported = await repo.importJson(1, json);
    expect(imported.player.areaId).toBe('cave');
    expect((await repo.read(1))?.bag[0]).toEqual({ itemId: 'item_strange_meat', qty: 5 });
  });

  it('impor tidak valid tidak menyentuh slot lama', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    await repo.write(0, sample());
    await expect(repo.importJson(0, '{bukan json')).rejects.toThrow(SaveValidationError);
    await expect(repo.importJson(0, JSON.stringify({ version: 99 }))).rejects.toThrow(SaveVersionError);
    await expect(repo.importJson(0, JSON.stringify({ version: 1 }))).rejects.toThrow(SaveValidationError);
    expect((await repo.read(0))?.player.areaId).toBe('cave');
  });

  it('ekspor slot kosong melempar error', async () => {
    const repo = new LocalSaveRepository(new KeyValueStore());
    await expect(repo.exportJson(2)).rejects.toThrow(SaveValidationError);
  });
});

describe('applySave + resetTransient', () => {
  it('memulihkan semua state domain dan mereset state sementara', () => {
    const content = loadContent();
    const player = createDefaultPlayer(content.combat.leveling);
    const bag = new Bag((id) => content.item(id).stackMax);
    const equipment = createEquipment(null, null);
    const flags = new FlagStore();
    const questLog = QuestLog.fromContent(content.quests);
    const journal = new Journal();
    const clock = new GameClock();
    const world = createWorldProgress();
    const transient = createTransient();
    transient.dashReadyAtMs = 5000;
    transient.iframesUntilMs = 6000;
    transient.attacks.push({
      id: 9, ownerId: 1, ownerTeam: 'player', defId: 'x', phase: 'active', startedAtMs: 0, hitAtMs: 0,
      activeUntilMs: 100, recoveryUntilMs: 200, hitbox: { x: 0, y: 0, w: 1, h: 1 }, alreadyHit: new Set(),
      power: 0, knockbackPx: 0, dirX: 0, dirY: 1,
    });
    transient.statuses.push({ id: 'slow', remainingMs: 500, tickTimerMs: 0 });
    transient.bufferedPresses.push({ action: 'attack', pressedAtMs: 100, consumed: false });
    const dimensionalStorage: ({ itemId: string; qty: number } | null)[] = Array.from({ length: 12 }, () => null);
    const ctx: SaveContext = { player, bag, dimensionalStorage, equipment, flags, questLog, journal, clock, world, skills: new SkillProgression(loadContent().skills), transient };
    const s = sample();
    s.dimensionalStorage[0] = { itemId: 'item_strange_meat', qty: 40 };
    applySave(s, ctx);

    expect(player.areaId).toBe('cave');
    expect(player.x).toBe(160);
    expect(player.hp).toBe(42);
    expect(player.level).toBe(2);
    expect(player.xp).toBe(15);
    expect(equipment.weapon).toBe('equip_rusty_sword');
    expect(equipment.armor).toBe('equip_leather_armor');
    expect(bag.count('item_strange_meat')).toBe(5);
    expect(dimensionalStorage[0]).toEqual({ itemId: 'item_strange_meat', qty: 40 });
    expect(dimensionalStorage[1]).toBeNull();
    expect(flags.isSet('cave_found')).toBe(true);
    expect(questLog.isActive('quest_find_safe_place')).toBe(true);
    expect(questLog.get('quest_find_safe_place')?.progress).toEqual([1, 0, 0]);
    expect(journal.has('note_cave_01')).toBe(true);
    expect(world.openedChests).toEqual(['chest_a']);
    expect(world.defeatedBosses).toEqual(['boss_d2']);
    expect(world.litCampfires).toEqual(['cave']);
    expect(clock.day).toBe(2);
    expect(clock.minute).toBe(780);

    // state sementara direset
    expect(transient.dashReadyAtMs).toBe(0);
    expect(transient.iframesUntilMs).toBe(0);
    expect(transient.attacks).toHaveLength(0);
    expect(transient.statuses).toHaveLength(0);
    expect(transient.bufferedPresses).toHaveLength(0);
    expect(transient.lastPerfectDodgeAtMs).toBeLessThan(0);
  });

  it('round-trip save v2 mempertahankan counts + equipped skill', () => {
    const content = loadContent();
    const s = sample();
    s.skills = { counts: { skill_acid_gut: 60 }, equipped: 'skill_acid_gut' };
    const progression = new SkillProgression(content.skills);
    const player = createDefaultPlayer(content.combat.leveling);
    applySave(s, {
      player, bag: new Bag(() => 12), dimensionalStorage: Array.from({ length: 12 }, () => null), equipment: createEquipment(), flags: new FlagStore(),
      questLog: QuestLog.fromContent(content.quests), journal: new Journal(), clock: new GameClock(),
      world: createWorldProgress(), skills: progression, transient: createTransient(),
    });
    expect(progression.snapshot()).toEqual({ counts: { skill_acid_gut: 60 }, equipped: 'skill_acid_gut' });
  });

  it('HP di atas maksimum dijepit saat load', () => {
    const content = loadContent();
    const s = sample();
    s.player.hp = 9999;
    const transient = createTransient();
    const player = createDefaultPlayer(content.combat.leveling);
    applySave(s, {
      player, bag: new Bag(() => 12), dimensionalStorage: Array.from({ length: 12 }, () => null), equipment: createEquipment(), flags: new FlagStore(),
      questLog: QuestLog.fromContent(content.quests), journal: new Journal(), clock: new GameClock(),
      world: createWorldProgress(), skills: new SkillProgression(content.skills), transient,
    });
    expect(player.hp).toBe(player.maxHp());
  });

  it('resetTransient mengosongkan array dan menyetel ulang cooldown', () => {
    const t = createTransient();
    t.dashReadyAtMs = 123;
    t.statuses.push({ id: 'poison', remainingMs: 100, tickTimerMs: 0 });
    resetTransient(t);
    expect(t.dashReadyAtMs).toBe(0);
    expect(t.statuses).toEqual([]);
  });
});
