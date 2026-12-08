import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Scene } from '../../src/core/Scene';
import { SceneManager } from '../../src/core/SceneManager';

function makeScene(name: string, calls: string[], options: Partial<Scene> = {}): Scene {
  return {
    view: new Container(),
    blocksUpdate: options.blocksUpdate ?? true,
    blocksRender: options.blocksRender ?? true,
    enter: async () => {
      calls.push(`${name}:enter`);
    },
    exit: () => calls.push(`${name}:exit`),
    pause: () => calls.push(`${name}:pause`),
    resume: () => calls.push(`${name}:resume`),
    update: () => calls.push(`${name}:update`),
    render: () => calls.push(`${name}:render`),
    ...options,
  };
}

describe('SceneManager', () => {
  it('pushes and pops with lifecycle ordering and resumes the underlying scene', async () => {
    const calls: string[] = [];
    const root = new Container();
    const manager = new SceneManager(root);
    const base = makeScene('base', calls);
    const overlay = makeScene('overlay', calls);

    await manager.push(base);
    await manager.push(overlay);
    await manager.pop();

    expect(calls).toEqual([
      'base:enter',
      'base:pause',
      'overlay:enter',
      'overlay:exit',
      'base:resume',
    ]);
    expect(manager.top()).toBe(base);
    expect(root.children).toEqual([base.view]);
  });

  it('rolls back stack and view when entering a pushed scene fails', async () => {
    const calls: string[] = [];
    const root = new Container();
    const manager = new SceneManager(root);
    const base = makeScene('base', calls);
    const failing = makeScene('failing', calls, {
      enter: async () => {
        calls.push('failing:enter');
        throw new Error('failed');
      },
    });
    await manager.push(base);

    await expect(manager.push(failing)).rejects.toThrow('failed');

    expect(manager.top()).toBe(base);
    expect(root.children).toEqual([base.view]);
    expect(calls.slice(-3)).toEqual(['base:pause', 'failing:enter', 'base:resume']);
  });

  it('updates and renders from the top until a blocking scene', async () => {
    const calls: string[] = [];
    const manager = new SceneManager(new Container());
    const base = makeScene('base', calls, { blocksUpdate: false, blocksRender: false });
    const overlay = makeScene('overlay', calls, { blocksUpdate: true, blocksRender: true });
    await manager.push(base);
    await manager.push(overlay);
    calls.length = 0;

    manager.update(1 / 60);
    manager.render(0.5);

    expect(calls).toEqual(['overlay:update', 'overlay:render']);
  });

  it('serializes transitions requested during update until the traversal ends', async () => {
    const calls: string[] = [];
    const root = new Container();
    const manager = new SceneManager(root);
    const overlay = makeScene('overlay', calls);
    const base = makeScene('base', calls, {
      blocksUpdate: false,
      update: () => {
        calls.push('base:update');
        void manager.push(overlay);
      },
    });
    await manager.push(base);

    manager.update(1 / 60);
    await manager.flushTransitions();

    expect(manager.top()).toBe(overlay);
    expect(calls.indexOf('base:update')).toBeLessThan(calls.indexOf('base:pause'));
  });

  it('pops safely when empty and replaces the current stack', async () => {
    const calls: string[] = [];
    const root = new Container();
    const manager = new SceneManager(root);
    await manager.pop();
    await manager.push(makeScene('old', calls));
    await manager.replace(makeScene('new', calls));

    expect(manager.size).toBe(1);
    expect(calls).toContain('old:exit');
    expect(manager.top()).toBeDefined();
  });

  it('restores the previous stack and view if replacement enter fails', async () => {
    const calls: string[] = [];
    const root = new Container();
    const manager = new SceneManager(root);
    const previous = makeScene('previous', calls);
    await manager.push(previous);
    const failing = makeScene('failing-replacement', calls, {
      enter: async () => {
        calls.push('failing-replacement:enter');
        throw new Error('replacement failed');
      },
    });

    await expect(manager.replace(failing)).rejects.toThrow('replacement failed');

    expect(manager.top()).toBe(previous);
    expect(root.children).toEqual([previous.view]);
  });
});
