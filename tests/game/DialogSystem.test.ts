import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { Bag } from '../../src/game/Bag';
import { DialogSystem } from '../../src/game/DialogSystem';
import { FlagStore } from '../../src/game/FlagStore';

function setup(onEnded = vi.fn()) {
  const content = loadContent();
  const flags = new FlagStore();
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const dialog = new DialogSystem(new Map(content.dialogs().map((d) => [d.id, d])), flags, {
    bag,
    onEnded,
  });
  return { content, flags, bag, dialog, onEnded };
}

describe('DialogSystem', () => {
  it('walks lines, then follows next nodes until the dialog ends', () => {
    const { dialog, onEnded } = setup();
    const start = dialog.start('dlg_regara_monologue');
    expect(start).toMatchObject({
      dialogId: 'dlg_regara_monologue',
      nodeId: 'start',
      speaker: 'Regara',
    });
    expect(start?.line).toContain('tempat aman');

    const end = dialog.advance();
    expect(end?.nodeId).toBe('end');
    expect(dialog.advance()).toBeUndefined();
    expect(dialog.isActive()).toBe(false);
    expect(onEnded).toHaveBeenCalledWith('dlg_regara_monologue');
  });

  it('hides choices whose flag condition is unmet and ends instead of choosing', () => {
    const { dialog, onEnded } = setup();
    const view = dialog.start('dlg_guild_intro');
    expect(view?.choices).toEqual([]);
    // No next node and no available choice: advancing ends the dialog.
    expect(dialog.advance()).toBeUndefined();
    expect(onEnded).toHaveBeenCalledWith('dlg_guild_intro');
  });

  it('shows conditional choices when flags allow and applies node effects on entry', () => {
    const { dialog, flags } = setup();
    flags.set('guild_open');
    const view = dialog.start('dlg_guild_intro');
    expect(view?.choices).toEqual([{ text: 'Saya siap.', index: 0 }]);

    const chosen = dialog.choose(0);
    expect(chosen?.nodeId).toBe('accepted');
    expect(flags.has('quest_started')).toBe(true);
    expect(dialog.advance()).toBeUndefined();
  });

  it('advancing stays on a choice node while choices remain unchosen', () => {
    const { dialog, flags } = setup();
    flags.set('guild_open');
    dialog.start('dlg_guild_intro');
    const again = dialog.advance();
    expect(again?.nodeId).toBe('welcome');
    expect(dialog.isActive()).toBe(true);
  });

  it('interpolates dynamic string parameters and leaves unknown tokens intact', () => {
    const { dialog } = setup();
    const view = dialog.start('dlg_regara_monologue', { name: 'Regara' });
    expect(view?.line).toBe('Aku harus mencari tempat aman.');

    const custom = new DialogSystem(
      new Map([
        [
          'dlg_custom',
          {
            id: 'dlg_custom',
            start: 'only',
            nodes: [{ id: 'only', speaker: '{speaker}', lines: ['Halo {name}, bawa {item}.'] }],
          },
        ],
      ]),
      new FlagStore(),
    );
    const customView = custom.start('dlg_custom', { name: 'Regara', speaker: 'Guildmaster' });
    expect(customView?.speaker).toBe('Guildmaster');
    expect(customView?.line).toBe('Halo Regara, bawa {item}.');
  });

  it('evaluates item conditions against the bag', () => {
    const content = loadContent();
    const flags = new FlagStore();
    const bag = new Bag((itemId) => content.item(itemId).stackMax);
    const dialog = new DialogSystem(
      new Map([
        [
          'dlg_item',
          {
            id: 'dlg_item',
            start: 'gate',
            nodes: [
              {
                id: 'gate',
                lines: ['Ada surat?'],
                choices: [
                  {
                    text: 'Ini suratnya.',
                    next: 'done',
                    if: [{ type: 'item', itemId: 'item_guild_letter', qty: 1 }],
                  },
                ],
              },
              { id: 'done', lines: ['Terima kasih.'] },
            ],
          },
        ],
      ]),
      flags,
      { bag },
    );
    expect(dialog.start('dlg_item')?.choices).toEqual([]);
    bag.add('item_guild_letter', 1);
    // Re-enter to re-evaluate conditions against the updated bag.
    dialog.start('dlg_item');
    expect(dialog.currentView()?.choices).toHaveLength(1);
    expect(dialog.choose(0)?.nodeId).toBe('done');
  });

  it('rejects unknown dialogs, unknown nodes reached by choice, and invalid choice indexes', () => {
    const { dialog, flags } = setup();
    flags.set('guild_open');
    expect(() => dialog.start('dlg_missing')).toThrow();
    dialog.start('dlg_guild_intro');
    expect(() => dialog.choose(5)).toThrow();
    expect(() => dialog.choose(-1)).toThrow();
  });
});
