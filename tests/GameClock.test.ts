import { describe, it, expect } from 'vitest';
import { GameClock } from '@/core/GameClock';

describe('GameClock', () => {
  it('1 menit nyata = 10 menit game', () => {
    const c = new GameClock();
    const before = c.minute;
    c.advance(60);
    expect(c.minute).toBe(before + 600);
  });
  it('lewat tengah malam menambah hari', () => {
    const c = new GameClock();
    c.minute = 23 * 60;
    c.day = 2;
    c.advance(30); // +300 menit -> 04:00 hari berikutnya
    expect(c.day).toBe(3);
    expect(c.timeText()).toBe('04:00');
  });
  it('fase siang, sore, malam', () => {
    const c = new GameClock();
    c.minute = 10 * 60;
    expect(c.phase()).toBe('day');
    c.minute = 19 * 60;
    expect(c.phase()).toBe('evening');
    c.minute = 21 * 60;
    expect(c.phase()).toBe('night');
    c.minute = 3 * 60;
    expect(c.phase()).toBe('night');
    expect(c.phaseLabel()).toBe('Malam');
  });
  it('overlay siang transparan dan malam terlihat', () => {
    const c = new GameClock();
    c.minute = 12 * 60;
    expect(c.overlay().alpha).toBe(0);
    c.minute = 22 * 60;
    expect(c.overlay().alpha).toBeGreaterThan(0.3);
  });
  it('malam menaikkan aggro', () => {
    const c = new GameClock();
    c.minute = 12 * 60;
    const day = c.enemyAggroMult();
    c.minute = 22 * 60;
    expect(c.enemyAggroMult()).toBeGreaterThan(day);
  });
  it('load menjepit menit ke 0..1440', () => {
    const c = new GameClock();
    c.load({ day: 3, minute: 1500 });
    expect(c.day).toBe(3);
    expect(c.minute).toBe(60);
  });
});
