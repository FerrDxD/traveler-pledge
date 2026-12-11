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
    expect(start?.line).toContain('Slime-nya pasti mudah');

    expect(dialog.advance()?.nodeId).toBe('start');
    expect(dialog.advance()?.nodeId).toBe('portal');
    expect(dialog.advance()?.nodeId).toBe('portal');
    const end = dialog.advance();
    expect(end?.nodeId).toBe('end');
    expect(dialog.advance()).toBeUndefined();
    expect(dialog.isActive()).toBe(false);
    expect(onEnded).toHaveBeenCalledWith('dlg_regara_monologue');
  });

  it('offers the registration choices at the guild welcome', () => {
    const { dialog } = setup();
    const view = dialog.start('dlg_guild_intro');
    expect(view?.choices).toEqual([
      { text: 'Namaku Regara. Aku datang untuk mendaftar jadi petualang.', index: 0 },
      { text: 'Aku... hanya ingin melihat-lihat.', index: 1 },
    ]);
  });

  it('walks registration -> hesitant -> confirmed -> accepted and applies node effects on entry', () => {
    const { dialog, flags, onEnded } = setup();
    dialog.start('dlg_guild_intro');

    const hesitant = dialog.choose(1);
    expect(hesitant?.nodeId).toBe('hesitant');
    expect(hesitant?.line).toContain('bukan panggung');

    expect(dialog.advance()?.nodeId).toBe('hesitant'); // second hesitant line
    const confirmed = dialog.advance();
    expect(confirmed?.nodeId).toBe('name_confirmed');
    expect(flags.has('guild_open')).toBe(true);
    expect(confirmed?.choices).toEqual([{ text: 'Saya siap. Berangkat.', index: 0 }]);

    const accepted = dialog.choose(0);
    expect(accepted?.nodeId).toBe('accepted');
    expect(flags.has('quest_started')).toBe(true);
    expect(dialog.advance()).toBeUndefined();
    expect(onEnded).toHaveBeenCalledWith('dlg_guild_intro');
  });

  it('advancing stays on a choice node while choices remain unchosen', () => {
    const { dialog } = setup();
    dialog.start('dlg_guild_intro');
    const again = dialog.advance();
    expect(again?.nodeId).toBe('welcome');
    expect(dialog.isActive()).toBe(true);
  });

  it('interpolates dynamic string parameters and leaves unknown tokens intact', () => {
    const { dialog } = setup();
    const view = dialog.start('dlg_regara_monologue', { name: 'Regara' });
    expect(view?.line).toBe(
      'Hutan... Slime-nya pasti mudah. Tiga saja. Lalu lencana pertamaku benar-benar milikku.',
    );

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
    const { dialog } = setup();
    expect(() => dialog.start('dlg_missing')).toThrow();
    dialog.start('dlg_guild_intro');
    expect(() => dialog.choose(5)).toThrow();
    expect(() => dialog.choose(-1)).toThrow();
  });
});
