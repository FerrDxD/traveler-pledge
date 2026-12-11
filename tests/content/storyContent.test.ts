import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';

describe('prologue story content', () => {
  it('writes full text for all four journal notes, each gated on cave_found', () => {
    const content = loadContent();
    const notes = content.notes();
    expect(notes).toHaveLength(4);
    for (const note of notes) {
      expect(note.text.length).toBeGreaterThan(200);
      expect(note.requires).toEqual(['cave_found']);
    }
    expect(new Set(notes.map((n) => n.text)).size).toBe(4);
  });

  it('writes a complete registration-to-acceptance arc in the guild dialog', () => {
    const content = loadContent();
    const dialog = content.dialog('dlg_guild_intro');
    const nodeIds = dialog.nodes.map((n) => n.id);
    expect(nodeIds).toEqual(['welcome', 'hesitant', 'name_confirmed', 'accepted']);
    for (const node of dialog.nodes) {
      expect(node.lines.length).toBeGreaterThan(0);
      for (const line of node.lines) expect(line.trim().length).toBeGreaterThan(0);
    }
    expect(dialog.nodes.flatMap((n) => n.effects ?? [])).toEqual(
      expect.arrayContaining([
        { type: 'setFlag', flag: 'guild_open' },
        { type: 'setFlag', flag: 'quest_started' },
      ]),
    );
  });

  it('every dialog referenced by a map trigger exists in content', async () => {
    const content = loadContent();
    const dialogIds = new Set(content.dialogs().map((d) => d.id));
    const referenced = new Set<string>();
    for (const area of content.areas()) {
      const raw = JSON.parse(await readFile(join(process.cwd(), 'public', area.map), 'utf8')) as {
        layers: Array<{
          type: string;
          objects?: Array<{ properties?: Array<{ name: string; value: unknown }> }>;
        }>;
      };
      for (const layer of raw.layers) {
        if (layer.type !== 'objectgroup') continue;
        for (const object of layer.objects ?? []) {
          const event = object.properties?.find((p) => p.name === 'event')?.value;
          if (typeof event === 'string' && event.startsWith('dialog:')) {
            referenced.add(event.slice('dialog:'.length));
          }
        }
      }
    }
    expect([...referenced].sort()).toEqual(
      ['dlg_cave_monologue', 'dlg_demon_arrival', 'dlg_guild_intro', 'dlg_regara_monologue'].sort(),
    );
    for (const id of referenced) expect(dialogIds.has(id)).toBe(true);
  });

  it('describes the main quests in story terms without placeholder wording', () => {
    const content = loadContent();
    for (const questId of ['quest_first_hunt', 'quest_find_safe_place']) {
      const quest = content.quest(questId);
      expect(quest.description).not.toContain('provisional');
      expect(quest.description.length).toBeGreaterThan(40);
    }
  });
});
