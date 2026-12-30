import { describe, it, expect } from 'vitest';
import { ContentRepository, loadContent, ContentValidationError } from '@/content/ContentRepository';
import items from '@/data/items.json';
import equipment from '@/data/equipment.json';
import enemies from '@/data/enemies.json';
import attacks from '@/data/attacks.json';
import statuses from '@/data/status-effects.json';
import skills from '@/data/skills.json';
import recipes from '@/data/recipes.json';
import quests from '@/data/quests.json';
import notes from '@/data/notes.json';
import areas from '@/data/areas.json';
import combat from '@/data/combat.json';
import guildDialogs from '@/data/dialogs/guild.json';
import worldDialogs from '@/data/dialogs/world.json';

function raw() {
  return {
    items: JSON.parse(JSON.stringify(items)),
    equipment: JSON.parse(JSON.stringify(equipment)),
    enemies: JSON.parse(JSON.stringify(enemies)),
    attacks: JSON.parse(JSON.stringify(attacks)),
    statuses: JSON.parse(JSON.stringify(statuses)),
    skills: JSON.parse(JSON.stringify(skills)),
    recipes: JSON.parse(JSON.stringify(recipes)),
    quests: JSON.parse(JSON.stringify(quests)),
    notes: JSON.parse(JSON.stringify(notes)),
    areas: JSON.parse(JSON.stringify(areas)),
    combat: JSON.parse(JSON.stringify(combat)),
    dialogs: [JSON.parse(JSON.stringify(guildDialogs)), JSON.parse(JSON.stringify(worldDialogs))],
  };
}

describe('ContentRepository', () => {
  it('konten proyek valid dan lengkap', () => {
    const c = loadContent();
    expect(c.areas).toHaveLength(5);
    expect(c.notes).toHaveLength(4);
    expect(c.item('item_strange_meat').use?.[0]).toEqual({ type: 'status', id: 'poison' });
    expect(c.item('item_strange_meat_cooked').use?.[0]).toEqual({ type: 'heal', amount: 30 });
    expect(c.dialog('dlg_guildmaster').nodes.length).toBeGreaterThan(3);
    expect(c.cookRecipe('item_strange_meat')?.output.itemId).toBe('item_strange_meat_cooked');
    expect(c.combat.perfectDodge.cooldownMs).toBe(15000);
    expect(c.combat.perfectDodge.slow.durationMs).toBe(2000);
    expect(c.area('cave').safe).toBe(true);
  });

  it('referensi hilang terdeteksi', () => {
    const r = raw();
    r.enemies[0].attacks = ['attack_tidak_ada'];
    expect(() => new ContentRepository(r)).toThrow(ContentValidationError);
  });

  it('referensi drop item hilang terdeteksi', () => {
    const r = raw();
    r.enemies[1].drops[0].itemId = 'item_hantu';
    expect(() => new ContentRepository(r)).toThrow(/item_hantu/);
  });

  it('skema tidak valid terdeteksi', () => {
    const r = raw();
    r.items[0].stackMax = 99;
    expect(() => new ContentRepository(r)).toThrow(ContentValidationError);
  });

  it('node dialog yang hilang terdeteksi', () => {
    const r = raw();
    r.dialogs[0][0].start = 'node_hilang';
    expect(() => new ContentRepository(r)).toThrow(/node_hilang/);
  });

  it('ID duplikat terdeteksi', () => {
    const r = raw();
    r.items.push(JSON.parse(JSON.stringify(r.items[0])));
    expect(() => new ContentRepository(r)).toThrow(/duplikat/);
  });

  it('id yang tidak dikenal melempar error', () => {
    const c = loadContent();
    expect(() => c.item('item_zzz')).toThrow(ContentValidationError);
  });
});
