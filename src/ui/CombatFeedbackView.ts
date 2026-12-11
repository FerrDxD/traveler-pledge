import { Container, Graphics, Text } from 'pixi.js';
import { getAttackPhase, type AttackInstance } from '../combat/AttackInstance';
import type { World } from '../ecs/World';
import type { StatusEffects } from '../ecs/components/StatusEffects';
import { ObjectPool } from '../utils/ObjectPool';

export const TELEGRAPH_COLORS = { enemy: 0xff4d4d, player: 0xffe066 } as const;
/** Telegraph outline colours carried on every telegraph, independent of fill colour. */
export const TELEGRAPH_OUTLINE_COLORS = { outer: 0x000000, inner: 0xffffff } as const;
const ACTIVE_ALPHA = 0.55;
const DAMAGE_NUMBER_MS = 600;
const HIT_FLASH_MS = 150;

interface DamageNumber {
  node: Text;
  baseY: number;
  startedAtMs: number;
}

interface HitFlash {
  node: Graphics;
  expiresAtMs: number;
}

/**
 * Presentation-only combat feedback: windup/active telegraph rectangles over
 * locked hitboxes, hit flashes, slowed outlines, and pooled damage numbers.
 * All motion is a pure function of simulation time, so playback is deterministic.
 */
export class CombatFeedbackView {
  readonly groundLayer = new Container();
  readonly popupLayer = new Container();
  private readonly telegraphs = new Map<number, Graphics>();
  private readonly slowedOutlines = new Map<number, Graphics>();
  private readonly damageNumbers: DamageNumber[] = [];
  private readonly hitFlashes: HitFlash[] = [];
  private readonly textPool = new ObjectPool<Text>(
    () =>
      new Text({
        text: '',
        style: {
          fill: 0xffffff,
          fontFamily: 'monospace',
          fontSize: 8,
          stroke: { color: 0x000000, width: 2 },
        },
      }),
    {
      maxSize: 16,
      reset: (text) => {
        text.text = '';
        text.alpha = 1;
        text.visible = true;
      },
    },
  );

  constructor() {
    this.groundLayer.label = 'combat-telegraphs';
    this.popupLayer.label = 'combat-popups';
  }

  telegraphAlphaForTest(attackId: number): number | undefined {
    return this.telegraphs.get(attackId)?.alpha;
  }

  spawnDamageNumber(x: number, y: number, damage: number, nowMs: number): void {
    this.spawnPopup(x, y, `${damage}`, nowMs, `damage:${damage}`);
  }

  spawnPopupText(x: number, y: number, text: string, nowMs: number): void {
    this.spawnPopup(x, y, text, nowMs, `popup:${text}`);
  }

  private spawnPopup(x: number, y: number, text: string, nowMs: number, label: string): void {
    const node =
      this.textPool.acquire() ??
      new Text({ text: '', style: { fill: 0xffffff, fontFamily: 'monospace', fontSize: 8 } });
    node.text = text;
    node.label = label;
    node.anchor.set(0.5);
    node.position.set(x, y - 16);
    node.alpha = 1;
    node.visible = true;
    this.popupLayer.addChild(node);
    this.damageNumbers.push({ node, baseY: y - 16, startedAtMs: nowMs });
  }

  spawnHitFlash(x: number, y: number, nowMs: number, color = 0xffffff): void {
    const node = new Graphics().rect(-9, -7, 18, 14).fill({ color, alpha: 0.85 });
    node.position.set(x, y);
    this.popupLayer.addChild(node);
    this.hitFlashes.push({ node, expiresAtMs: nowMs + HIT_FLASH_MS });
  }

  sync(attacks: Iterable<AttackInstance>, nowMs: number, world?: World): void {
    const seen = new Set<number>();
    for (const attack of attacks) {
      const phase = getAttackPhase(attack, nowMs);
      if (phase === 'cancelled') continue;
      seen.add(attack.id);
      let node = this.telegraphs.get(attack.id);
      if (!node) {
        node = new Graphics();
        node.label = `telegraph:${attack.id}`;
        this.telegraphs.set(attack.id, node);
        this.groundLayer.addChild(node);
      }
      const elapsed = nowMs - attack.startedAtMs;
      const alpha =
        phase === 'windup'
          ? 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(elapsed / 90))
          : phase === 'active'
            ? ACTIVE_ALPHA
            : 0.35 *
              Math.max(
                0,
                1 -
                  elapsed /
                    Math.max(1, attack.def.windupMs + attack.def.activeMs + attack.def.recoveryMs),
              );
      node.alpha = alpha;
      const color =
        attack.ownerTeam === 'player' ? TELEGRAPH_COLORS.player : TELEGRAPH_COLORS.enemy;
      node.clear();
      // Dark outer outline + white inner outline: readable on light and dark
      // placeholder grounds regardless of the fill colour (DESIGN.md §9).
      node
        .rect(attack.hitbox.x, attack.hitbox.y, attack.hitbox.width, attack.hitbox.height)
        .fill({ color, alpha: 1 });
      node
        .rect(attack.hitbox.x, attack.hitbox.y, attack.hitbox.width, attack.hitbox.height)
        .stroke({ color: TELEGRAPH_OUTLINE_COLORS.outer, width: 3 });
      node
        .rect(attack.hitbox.x, attack.hitbox.y, attack.hitbox.width, attack.hitbox.height)
        .stroke({
          color: TELEGRAPH_OUTLINE_COLORS.inner,
          width: attack.def.telegraph === 'line' ? 2 : 1,
        });
    }
    for (const [attackId, node] of [...this.telegraphs]) {
      if (!seen.has(attackId)) {
        this.groundLayer.removeChild(node);
        node.destroy();
        this.telegraphs.delete(attackId);
      }
    }

    this.syncSlowedOutlines(world, nowMs);
    this.syncPopups(nowMs);
  }

  private syncSlowedOutlines(world: World | undefined, nowMs: number): void {
    if (!world) return;
    const slowed = new Set<number>();
    for (const entity of world.query(['statusEffects', 'transform'])) {
      const effects = entity.components.get('statusEffects') as StatusEffects;
      if (!effects.active.some((s) => s.defId === 'slow' && nowMs < s.endsAtMs)) continue;
      slowed.add(entity.id);
      let node = this.slowedOutlines.get(entity.id);
      if (!node) {
        node = new Graphics();
        this.slowedOutlines.set(entity.id, node);
        this.groundLayer.addChild(node);
      }
      const transform = entity.components.get('transform') as { x: number; y: number };
      node.clear();
      node.rect(transform.x - 1, transform.y - 1, 18, 26).stroke({ color: 0x66ccff, width: 1 });
    }
    for (const [entityId, node] of [...this.slowedOutlines]) {
      if (!slowed.has(entityId)) {
        this.groundLayer.removeChild(node);
        node.destroy();
        this.slowedOutlines.delete(entityId);
      }
    }
  }

  private syncPopups(nowMs: number): void {
    for (let i = this.damageNumbers.length - 1; i >= 0; i -= 1) {
      const entry = this.damageNumbers[i]!;
      const progress = (nowMs - entry.startedAtMs) / DAMAGE_NUMBER_MS;
      if (progress >= 1) {
        this.popupLayer.removeChild(entry.node);
        this.textPool.release(entry.node);
        this.damageNumbers.splice(i, 1);
        continue;
      }
      entry.node.position.y = entry.baseY - progress * 18;
      entry.node.alpha = 1 - progress;
    }
    for (let i = this.hitFlashes.length - 1; i >= 0; i -= 1) {
      const flash = this.hitFlashes[i]!;
      if (nowMs >= flash.expiresAtMs) {
        this.popupLayer.removeChild(flash.node);
        flash.node.destroy();
        this.hitFlashes.splice(i, 1);
      }
    }
  }

  destroy(): void {
    for (const node of this.telegraphs.values()) node.destroy();
    for (const node of this.slowedOutlines.values()) node.destroy();
    for (const entry of this.damageNumbers) entry.node.destroy();
    for (const flash of this.hitFlashes) flash.node.destroy();
    this.telegraphs.clear();
    this.slowedOutlines.clear();
    this.damageNumbers.length = 0;
    this.hitFlashes.length = 0;
  }
}
