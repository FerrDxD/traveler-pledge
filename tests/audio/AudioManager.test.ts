import { describe, expect, it } from 'vitest';
import { AudioManager, MUSIC_TRACKS, trackForArea } from '../../src/audio/AudioManager';

function fakeContext(): AudioContext {
  const oscillator = {
    type: 'sine',
    frequency: { value: 0 },
    connect: () => {},
    start: () => {},
    stop: () => {},
  };
  const gain = {
    gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
    connect: () => {},
  };
  return {
    currentTime: 0,
    resume: async () => {},
    close: async () => {},
    createOscillator: () => oscillator,
    createGain: () => gain,
    destination: {},
  } as unknown as AudioContext;
}

describe('AudioManager', () => {
  it('maps each MVP area to one of the four tracks', () => {
    expect(trackForArea('area_guild')).toBe('guild');
    expect(trackForArea('area_forest_01')).toBe('forest');
    expect(trackForArea('area_cave_01')).toBe('cave');
    expect(trackForArea('area_demon_01')).toBe('demon');
    expect(Object.keys(MUSIC_TRACKS)).toEqual(['guild', 'forest', 'demon', 'cave']);
  });

  it('creates no audio context and starts nothing before a user gesture', () => {
    let created = 0;
    const manager = new AudioManager({
      createContext: () => {
        created += 1;
        return fakeContext();
      },
    });

    manager.playMusic('forest');
    manager.playSfx('swing');

    expect(created).toBe(0);
    expect(manager.isUnlocked).toBe(false);
    expect(manager.currentTrack).toBeUndefined();
  });

  it('starts the remembered track once unlocked', () => {
    let created = 0;
    const scheduled: Array<() => void> = [];
    const manager = new AudioManager({
      createContext: () => {
        created += 1;
        return fakeContext();
      },
      schedule: (callback) => {
        scheduled.push(callback);
        return 0 as unknown as ReturnType<typeof setTimeout>;
      },
      cancel: () => {},
    });

    manager.playMusic('cave');
    manager.unlock();

    expect(created).toBe(1);
    expect(manager.isUnlocked).toBe(true);
    expect(manager.currentTrack).toBe('cave');
    expect(scheduled.length).toBe(1);
  });

  it('switches tracks and stops cleanly after unlock', () => {
    const manager = new AudioManager({
      createContext: fakeContext,
      schedule: () => 0 as unknown as ReturnType<typeof setTimeout>,
      cancel: () => {},
    });
    manager.unlock();
    manager.playMusic('guild');
    expect(manager.currentTrack).toBe('guild');
    manager.playMusic('demon');
    expect(manager.currentTrack).toBe('demon');
    manager.stopMusic();
    expect(manager.currentTrack).toBeUndefined();
  });

  it('never throws when audio is unavailable', () => {
    const manager = new AudioManager({ createContext: () => undefined });
    expect(() => manager.unlock()).not.toThrow();
    expect(() => manager.playMusic('guild')).not.toThrow();
    expect(() => manager.playSfx('hit')).not.toThrow();
  });
});
