import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';

describe('Journal', () => {
  it('gates all four content notes behind cave_found', () => {
    const content = loadContent();
    const flags = new FlagStore();
    const journal = new Journal();
    const notes = content.notes();
    expect(notes).toHaveLength(4);
    for (const note of notes) {
      expect(note.requires).toContain('cave_found');
      expect(journal.canCollect(note, flags)).toBe(false);
      expect(journal.missingFlags(note, flags)).toEqual(['cave_found']);
    }
  });

  it('collects in order and reports remaining entries', () => {
    const content = loadContent();
    const flags = new FlagStore();
    flags.set('cave_found');
    const journal = new Journal();
    const [first, second] = content.notes();

    expect(journal.collect(first!, flags)).toBe(true);
    expect(journal.summary(content.notes())).toEqual({ collected: 1, total: 4, remaining: 3 });
    expect(journal.collect(first!, flags)).toBe(false);
    expect(journal.collect(second!, flags)).toBe(true);
    expect(journal.collectedIds()).toEqual([first!.id, second!.id]);
    expect(journal.remainingCount(content.notes())).toBe(2);
  });

  it('restores collected ids for later save loading', () => {
    const journal = new Journal();
    journal.restore(['note_cave_01', 'note_demon1_02']);
    expect(journal.has('note_cave_01')).toBe(true);
    expect(journal.count).toBe(2);
  });
});
