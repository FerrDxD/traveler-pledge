import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Container, Text } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { DialogSystem } from '../../src/game/DialogSystem';
import { FlagStore } from '../../src/game/FlagStore';
import { BootScene } from '../../src/scenes/BootScene';
import { DialogScene } from '../../src/scenes/DialogScene';
import { MenuScene } from '../../src/scenes/MenuScene';
import { PauseScene } from '../../src/scenes/PauseScene';
import { WorldScene } from '../../src/scenes/WorldScene';
import type { Services } from '../../src/core/Services';
import { EventBus } from '../../src/core/EventBus';
import { GameClock } from '../../src/core/GameClock';
import { InputManager } from '../../src/input/InputManager';
import { interpretWorldMap } from '../../src/world/interpretWorldMap';
import { parseTiledMap } from '../../src/world/parseTiledMap';

const loadTestAreaMap = async (area: { map: string }) =>
  interpretWorldMap(
    parseTiledMap(
      JSON.parse(await readFile(join(process.cwd(), 'public', area.map), 'utf8')) as unknown,
    ),
  );

/** Depth-first search for a Text child containing `needle`. */
function containsText(root: Container, needle: string): boolean {
  const stack: Container[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node instanceof Text && node.text.includes(needle)) return true;
    for (const child of node.children) stack.push(child as Container);
  }
  return false;
}

describe('scene scaffolds', () => {
  it('exposes five minimal scenes and disposes their view on exit', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scenes = [
      new BootScene(services, async () => {}),
      new MenuScene(services),
      new WorldScene(services),
      new PauseScene(services),
      new DialogScene(services),
    ];

    for (const scene of scenes) {
      expect(scene.view).toBeInstanceOf(Container);
      expect(scene.blocksUpdate).toBeTypeOf('boolean');
      expect(scene.blocksRender).toBeTypeOf('boolean');
      await scene.enter();
      scene.exit();
      expect(scene.view.destroyed).toBe(true);
    }
  });

  it('shows the provisional world tile and character renderer', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scene = new WorldScene(services, undefined, undefined, undefined, loadTestAreaMap);
    await vi.waitFor(
      () => {
        expect(scene.view.children.some((child) => child.label === 'world-view')).toBe(true);
      },
      { timeout: 15000 },
    );
    const labels = scene.view.children
      .filter((child): child is Text => child instanceof Text)
      .map((child) => child.text);

    expect(labels).not.toContain('PROTOTIPE — TILE/CHARACTER PLACEHOLDER');
    expect(scene.view.children.some((child) => child.label === 'hud')).toBe(true);
  }, 30000);

  it('moves the player into the placeholder door and transitions to the forest spawn', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scene = new WorldScene(services, undefined, undefined, undefined, loadTestAreaMap);
    await vi.waitFor(
      () => {
        expect(scene.view.children.some((child) => child.label === 'world-view')).toBe(true);
      },
      { timeout: 15000 },
    );
    const findEntityView = (root: Container): Container | undefined => {
      if (root.label?.startsWith('entity:')) return root;
      for (const child of root.children) {
        const found = findEntityView(child as Container);
        if (found) return found;
      }
      return undefined;
    };

    services.input?.press('KeyD');
    for (let frame = 0; frame < 300; frame += 1) scene.update(1 / 60);
    services.input?.release('KeyD');
    // Forest `from_guild` spawn is tile (2, 9).
    await vi.waitFor(
      () => {
        scene.update(1 / 60);
        expect(findEntityView(scene.view)?.position.x).toBe(32);
        expect(findEntityView(scene.view)?.position.y).toBe(144);
      },
      { timeout: 15000 },
    );
    services.input?.endFrame();
  }, 30000);

  it('closes dialog and pause overlays using an action that is reachable from each overlay', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    let dialogClosed = false;
    let pauseClosed = false;
    const dialog = new DialogScene(services, { onClose: () => (dialogClosed = true) });
    const pause = new PauseScene(services, () => (pauseClosed = true));

    expect(dialog.bodyText).toContain('tidak ada dialog aktif');
    expect(containsText(pause.view, 'ESC — lanjut')).toBe(true);

    services.input?.press('KeyE');
    dialog.update();
    services.input?.endFrame();
    services.input?.release('KeyE');
    services.input?.endFrame();
    services.input?.press('Escape');
    pause.update();

    expect(dialogClosed).toBe(true);
    expect(pauseClosed).toBe(true);
  });

  it('advances an active dialog with interact and chooses options with number keys', () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const content = loadContent();
    const flags = new FlagStore();
    const ended: string[] = [];
    const dialogSystem = new DialogSystem(new Map(content.dialogs().map((d) => [d.id, d])), flags, {
      onEnded: (id) => ended.push(id),
    });
    dialogSystem.start('dlg_guild_intro');
    let closed = false;
    const dialog = new DialogScene(services, {
      dialog: dialogSystem,
      onClose: () => (closed = true),
    });
    const detail = () => dialog.bodyText;

    dialog.update();
    expect(detail()).toContain('Guild ini bukan tempat bermain');
    expect(dialog.choiceTexts[0]).toContain('Namaku Regara');

    services.input?.press('Digit1');
    dialog.update();
    services.input?.endFrame();
    services.input?.release('Digit1');
    services.input?.endFrame();
    expect(detail()).toContain('Regara... Baiklah');
    expect(flags.has('guild_open')).toBe(true);

    services.input?.press('KeyE');
    dialog.update();
    services.input?.endFrame();
    services.input?.release('KeyE');
    services.input?.endFrame();
    expect(detail()).toContain('kalahkan tiga slime');

    services.input?.press('Digit1');
    dialog.update();
    services.input?.endFrame();
    services.input?.release('Digit1');
    services.input?.endFrame();
    expect(detail()).toContain('Semoga berhasil, Regara');
    expect(flags.has('quest_started')).toBe(true);

    services.input?.press('KeyE');
    dialog.update();
    services.input?.endFrame();
    expect(closed).toBe(true);
    expect(ended).toEqual(['dlg_guild_intro']);
  });

  it('keeps boot visible and shows actionable text when startup fails', () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scene = new BootScene(services, async () => {});
    scene.showFailure('Konten gagal divalidasi. Periksa src/data/items.json.');
    expect(
      scene.view.children.some(
        (child) => child instanceof Text && child.text.includes('Konten gagal divalidasi'),
      ),
    ).toBe(true);
  });

  it('renders startup diagnostic context without a stack trace', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scene = new BootScene(services, async () => {
      throw new Error('items.json (item_bad) at use.0.id: status was not found');
    });

    scene.enter();
    await vi.waitFor(() => {
      expect(
        scene.view.children.some(
          (child) => child instanceof Text && child.text.includes('items.json (item_bad)'),
        ),
      ).toBe(true);
    });
    const shown = scene.view.children.find(
      (child) => child instanceof Text && child.text.includes('items.json'),
    );
    expect(shown).toBeInstanceOf(Text);
    expect((shown as Text).text).not.toContain('Error:');
    expect((shown as Text).text).not.toContain(' at ' + 'BootScene');
  });
});
