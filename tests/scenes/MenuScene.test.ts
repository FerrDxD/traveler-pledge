import { Container, Text } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { MenuScene } from '../../src/scenes/MenuScene';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { GameClock } from '../../src/core/GameClock';
import { InputManager } from '../../src/input/InputManager';
import type { Services } from '../../src/core/Services';
import type { SaveSummary } from '../../src/save/SaveRepository';

const services = (): Services => ({
  bus: new EventBus<GameEvents>(),
  clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
  input: new InputManager(),
});

const summary = (overrides: Partial<SaveSummary> = {}): SaveSummary => ({
  slot: 1,
  savedAt: '2026-12-08T10:00:00.000Z',
  areaId: 'area_cave',
  level: 3,
  playTimeSec: 600,
  day: 2,
  ...overrides,
});

function labelsOf(root: Container): string[] {
  const found: string[] = [];
  const stack: Container[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node instanceof Text) found.push(node.text);
    for (const child of node.children) stack.push(child as Container);
  }
  return found;
}

/** Presses a key for one frame, like a real keyboard press and release. */
function tap(scene: MenuScene, services: Services, code: string): void {
  services.input!.press(code);
  scene.update();
  services.input!.release(code);
  services.input!.endFrame();
}

describe('MenuScene', () => {
  it('keeps the continue row disabled and explicit when no save exists', () => {
    const scene = new MenuScene(services(), {
      startWorld: () => {},
      openSettings: () => {},
      latestSave: null,
    });

    expect(labelsOf(scene.view)).toContain('⊘ Lanjutkan — Belum ada save');
  });

  it('labels the continue row with the saved area and day', () => {
    const scene = new MenuScene(services(), {
      startWorld: () => {},
      continueWorld: () => {},
      openSettings: () => {},
      latestSave: summary(),
    });

    expect(labelsOf(scene.view)).toContain('Lanjutkan — area_cave · Hari 2');
  });

  it('starts a new game and opens settings from the menu', () => {
    let started = 0;
    let opened = 0;
    const menuServices = services();
    const scene = new MenuScene(menuServices, {
      startWorld: () => {
        started += 1;
      },
      continueWorld: () => {},
      openSettings: () => {
        opened += 1;
      },
      latestSave: summary(),
    });

    tap(scene, menuServices, 'KeyE');
    expect(started).toBe(1);

    // Two navigation steps land on "Pengaturan" (Game Baru → Lanjutkan → Pengaturan).
    tap(scene, menuServices, 'ArrowDown');
    tap(scene, menuServices, 'ArrowDown');
    tap(scene, menuServices, 'KeyE');
    expect(opened).toBe(1);
  });
});