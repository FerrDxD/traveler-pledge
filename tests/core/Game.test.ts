import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { GameClock } from '../../src/core/GameClock';
import { Game } from '../../src/core/Game';
import type { Scene } from '../../src/core/Scene';

describe('Game', () => {
  it('starts the initial scene, advances clock and scene on fixed updates, and renders interpolation', async () => {
    const calls: string[] = [];
    const game = new Game(new Container(), {
      bus: new EventBus<GameEvents>(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 10000 }),
    });
    const scene: Scene = {
      view: new Container(),
      blocksUpdate: true,
      blocksRender: true,
      enter: async () => {
        calls.push('enter');
      },
      exit: () => calls.push('exit'),
      update: (dt) => calls.push(`update:${dt}`),
      render: (alpha) => calls.push(`render:${alpha}`),
    };

    await game.start(scene);
    game.tick(1000 / 60);

    expect(calls[0]).toBe('enter');
    expect(calls.some((call) => call.startsWith('update:'))).toBe(true);
    expect(calls).toContain('render:0');
    expect(game.services.clock.elapsedMs).toBeCloseTo(1000 / 60);
  });

  it('destroys the game and ignores later ticks', async () => {
    let updates = 0;
    const game = new Game(new Container(), {
      bus: new EventBus<GameEvents>(),
      clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
    });
    await game.start({
      view: new Container(),
      blocksUpdate: true,
      blocksRender: true,
      enter: () => {},
      exit: () => {},
      update: () => updates++,
    });

    await game.destroy();
    game.tick(1000 / 60);

    expect(updates).toBe(0);
    expect(game.sceneManager.size).toBe(0);
  });

  it('runs the input hook at each fixed simulation timestamp before scene updates', async () => {
    const calls: string[] = [];
    const game = new Game(
      new Container(),
      {
        bus: new EventBus<GameEvents>(),
        clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
      },
      (simTimeMs) => calls.push(`input:${simTimeMs}`),
    );
    await game.start({
      view: new Container(),
      blocksUpdate: true,
      blocksRender: true,
      enter: () => {},
      exit: () => {},
      update: () => calls.push('scene'),
    });

    game.tick(1000 / 60);

    expect(calls).toEqual([`input:${1000 / 60}`, 'scene']);
  });
});
