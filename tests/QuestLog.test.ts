import { describe, it, expect } from 'vitest';
import { QuestLog } from '@/game/QuestLog';
import { loadContent } from '@/content/ContentRepository';

const content = loadContent();

describe('QuestLog', () => {
  it('quest kill selesai setelah jumlah tercapai', () => {
    const log = QuestLog.fromContent(content.quests);
    expect(log.start('quest_first_hunt')).toBe(true);
    expect(log.start('quest_first_hunt')).toBe(false);
    expect(log.handleKill('enemy_slime')).toEqual([]);
    expect(log.handleKill('enemy_slime')).toEqual([]);
    expect(log.isActive('quest_first_hunt')).toBe(true);
    expect(log.handleKill('enemy_demon_grunt')).toEqual([]);
    expect(log.handleKill('enemy_slime')).toEqual(['quest_first_hunt']);
    expect(log.isDone('quest_first_hunt')).toBe(true);
  });

  it('quest tempat aman butuh 3 tahap', () => {
    const log = QuestLog.fromContent(content.quests);
    log.start('quest_find_safe_place');
    expect(log.handleReach('cave')).toEqual([]);
    expect(log.handleCampfire()).toEqual([]);
    expect(log.handleNote('note_cave_01')).toEqual(['quest_find_safe_place']);
  });

  it('collect_note pada quest arsip', () => {
    const log = QuestLog.fromContent(content.quests);
    log.start('quest_archivist');
    expect(log.handleNote('note_cave_01')).toEqual([]);
    log.handleNote('note_demon1_02');
    log.handleNote('note_demon2_03');
    expect(log.handleNote('note_dungeon_04')).toEqual(['quest_archivist']);
  });

  it('startAuto memulai quest autoStart saja', () => {
    const log = QuestLog.fromContent(content.quests);
    const started = log.startAuto();
    expect(started).toContain('quest_archivist');
    expect(started).toContain('quest_boss');
    expect(started).toContain('quest_demon_hunter');
    expect(log.has('quest_first_hunt')).toBe(false);
    expect(log.has('quest_find_safe_place')).toBe(false);
    expect(log.startAuto()).toEqual([]);
  });

  it('toJSON/load mempertahankan progres', () => {
    const log = QuestLog.fromContent(content.quests);
    log.start('quest_first_hunt');
    log.handleKill('enemy_slime');
    const copy = QuestLog.fromContent(content.quests);
    copy.load(JSON.parse(JSON.stringify(log.toJSON())));
    expect(copy.isActive('quest_first_hunt')).toBe(true);
    expect(copy.get('quest_first_hunt')?.progress).toEqual([1]);
    expect(copy.activeViews()).toHaveLength(1);
  });
});
