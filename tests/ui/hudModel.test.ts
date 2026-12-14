import { describe, expect, it } from 'vitest';
import {
  bagSlotHudModel,
  bossHudModel,
  clockModel,
  dodgeIndicatorModel,
  hpBarModel,
  interactionPromptLabel,
  staminaBarModel,
} from '../../src/ui/hudModel';

describe('HUD view models', () => {
  it('labels low and empty HP with words, not colour alone', () => {
    expect(hpBarModel(24, 30)).toMatchObject({ label: 'HP 24/30', extra: undefined });
    expect(hpBarModel(6, 30)).toMatchObject({ label: 'HP 6/30', extra: 'KRITIS' });
    expect(hpBarModel(0, 30)).toMatchObject({ label: 'HP 0/30', extra: 'HABIS' });
  });

  it('labels low stamina and clamps out-of-range ratios', () => {
    expect(staminaBarModel(18, 20).extra).toBeUndefined();
    expect(staminaBarModel(4, 20).extra).toBe('KURANG');
    expect(staminaBarModel(-5, 20).ratio).toBe(0);
    expect(staminaBarModel(40, 20).ratio).toBe(1);
    expect(staminaBarModel(4, 0).ratio).toBe(0);
  });

  it('formats the clock as phase, day and time', () => {
    const night = clockModel(21 * 60 * 60 * 1000, 2);
    expect(night.label).toBe('Malam · Hari 2 · 21:00');
    expect(night.glyph).toBe('☾');
    expect(clockModel(9 * 60 * 60 * 1000, 1).label).toBe('Siang · Hari 1 · 09:00');
    expect(clockModel(18 * 60 * 60 * 1000, 1).phase).toBe('Sore');
  });

  it('counts the day counter from the elapsed clock', () => {
    expect(clockModel(0, 1).day).toBe(1);
    expect(clockModel(0, 0).day).toBe(1);
  });

  it('describes the perfect dodge cooldown in text', () => {
    expect(dodgeIndicatorModel(1000, 5000, 15000)).toMatchObject({
      label: 'DODGE 4.0s',
      tone: 'metadata',
    });
    expect(dodgeIndicatorModel(1000, 1000, 15000).label).toBe('DODGE SIAP');
    // First second after use says so explicitly.
    expect(dodgeIndicatorModel(1000, 16000, 15000).label).toBe('BARU TERPAKAI');
  });

  it('renders empty and filled bag slots', () => {
    expect(bagSlotHudModel(null, 5)).toEqual({ empty: true, qty: 0, max: 5 });
    expect(bagSlotHudModel({ itemId: 'item_herb', qty: 3 }, 5)).toEqual({
      empty: false,
      qty: 3,
      max: 5,
    });
  });

  it('warns on a low boss bar with an explicit label', () => {
    expect(bossHudModel('Raja Gua', 100, 100).warning).toBeUndefined();
    expect(bossHudModel('Raja Gua', 10, 100).warning).toBe('⚠ HP RENDAH');
  });

  it('marks a locked interaction with an explicit reason', () => {
    expect(interactionPromptLabel('E', 'Api Unggun')).toBe('E — Api Unggun');
    expect(interactionPromptLabel('E', 'Pintu', true)).toBe(
      '⊘ Pintu terkunci — butuh kunci',
    );
  });
});
