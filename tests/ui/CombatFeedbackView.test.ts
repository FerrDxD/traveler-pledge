import { describe, expect, it } from 'vitest';
import { createAttackInstance } from '../../src/combat/AttackInstance';
import type { AttackDef } from '../../src/content/schema';
import { CombatFeedbackView } from '../../src/ui/CombatFeedbackView';

const SLASH: AttackDef = {
  id: 'attack_demon_slash',
  windupMs: 450,
  activeMs: 120,
  recoveryMs: 400,
  power: 2,
  knockbackPx: 24,
  hitbox: { w: 28, h: 20, reach: 16 },
  telegraph: 'line',
};

function attack(startedAtMs = 1000) {
  return createAttackInstance({
    ownerId: 9,
    ownerTeam: 'demon',
    def: SLASH,
    facing: 'down',
    ownerRect: { x: 100, y: 100, width: 16, height: 24 },
    startedAtMs,
  });
}

describe('CombatFeedbackView telegraphs', () => {
  it('draws a pulsing telgraph during windup and a solid one during active', () => {
    const view = new CombatFeedbackView();
    const instance = attack();

    view.sync([instance], 1100);
    const windupAlpha = view.telegraphAlphaForTest(instance.id);
    view.sync([instance], 1200);
    const windupAlphaLater = view.telegraphAlphaForTest(instance.id);
    expect(windupAlpha).toBeDefined();
    expect(windupAlphaLater).not.toBe(windupAlpha);

    view.sync([instance], 1500); // active (hitAt 1450)
    expect(view.telegraphAlphaForTest(instance.id)).toBeCloseTo(0.55, 5);
  });

  it('draws nothing for cancelled or finished attacks', () => {
    const view = new CombatFeedbackView();
    const instance = attack();
    instance.phase = 'cancelled';
    view.sync([instance], 1100);
    expect(view.telegraphAlphaForTest(instance.id)).toBeUndefined();
    expect(view.groundLayer.children).toHaveLength(0);
  });
});

describe('CombatFeedbackView popups', () => {
  it('spawns a damage number that rises and fades within 600ms', () => {
    const view = new CombatFeedbackView();
    view.spawnDamageNumber(100, 100, 7, 1000);
    const popup = view.popupLayer.children[0]!;
    const startY = popup.position.y;
    expect(popup.label).toBe('damage:7');

    view.sync([], 1300);
    expect(popup.position.y).toBeLessThan(startY);
    expect(view.popupLayer.children).toContain(popup);

    view.sync([], 1600);
    expect(view.popupLayer.children).not.toContain(popup);
  });

  it('flashes a hit marker that expires', () => {
    const view = new CombatFeedbackView();
    view.spawnHitFlash(50, 60, 1000);
    expect(view.popupLayer.children.length).toBeGreaterThan(0);
    view.sync([], 1200);
    expect(view.popupLayer.children).toHaveLength(0);
  });
});
