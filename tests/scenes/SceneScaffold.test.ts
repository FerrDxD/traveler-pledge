import { Container, Text } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { BootScene } from '../../src/scenes/BootScene';
import { DialogScene } from '../../src/scenes/DialogScene';
import { MenuScene } from '../../src/scenes/MenuScene';
import { PauseScene } from '../../src/scenes/PauseScene';
import { WorldScene } from '../../src/scenes/WorldScene';
import type { Services } from '../../src/core/Services';
import { EventBus } from '../../src/core/EventBus';
import { GameClock } from '../../src/core/GameClock';
import { InputManager } from '../../src/input/InputManager';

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

  it('shows the provisional Regara and reference tile in the world prototype', () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    const scene = new WorldScene(services);
    const labels = scene.view.children
      .filter((child): child is Text => child instanceof Text)
      .map((child) => child.text);

    expect(labels).toContain('PROTOTIPE M0.7 — PLACEHOLDER, BUKAN ASET FINAL');
    expect(labels).toContain('REGARA 16×24');
    expect(labels).toContain('TILE 16×16');
  });

  it('closes dialog and pause overlays using an action that is reachable from each overlay', async () => {
    const services: Services = {
      bus: new EventBus(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      input: new InputManager(),
    };
    let dialogClosed = false;
    let pauseClosed = false;
    const dialog = new DialogScene(services, () => (dialogClosed = true));
    const pause = new PauseScene(services, () => (pauseClosed = true));

    expect((dialog.view.children[2] as Text).text).toBe('E: tutup dialog');
    expect((pause.view.children[2] as Text).text).toBe('ESC: lanjutkan');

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
