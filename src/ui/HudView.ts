import { Container } from 'pixi.js';
import {
  BagSlotView,
  BarView,
  BossHpBarView,
  ChipView,
  InteractionPromptView,
  ToastView,
  type BagSlotModel,
  type ToastKind,
} from './primitives';
import {
  bagSlotHudModel,
  bossHudModel,
  clockModel,
  dodgeIndicatorModel,
  hpBarModel,
  staminaBarModel,
  type BagSlotHudModel,
  type DodgeIndicatorModel,
} from './hudModel';
import type { BagSlot } from '../game/Bag';
import { fontSizes, metrics, viewport } from './tokens';

const PADDING = 24;
const GAP = 8;

export interface HudModel {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  timeOfDayMs: number;
  day: number;
  /** Three entries in bag slot order; null slots render as empty. */
  bagSlots: readonly BagSlotHudModel[];
  dodge: DodgeIndicatorModel;
  prompt?: string;
  boss?: { name: string; hp: number; maxHp: number } | null;
}

/**
 * In-game HUD: HP/stamina, clock, three bag slots, perfect-dodge cooldown,
 * optional boss bar, interaction prompt, and a transient toast. The HUD is a
 * pure presentation layer: every value is computed by `hudModel` helpers so it
 * can be tested without PixiJS.
 */
export class HudView {
  readonly view = new Container();
  private readonly hpBar = new BarView();
  private readonly staminaBar = new BarView();
  private readonly clock = new ChipView(metrics.clockWidth, fontSizes.micro);
  private readonly slotViews: BagSlotView[] = [];
  private readonly dodge = new ChipView(metrics.dodgeWidth);
  private readonly boss = new BossHpBarView();
  private readonly prompt = new InteractionPromptView();
  private readonly toast = new ToastView();

  constructor() {
    this.view.label = 'hud';
    this.view.eventMode = 'none';

    this.hpBar.position.set(PADDING, PADDING);
    this.staminaBar.position.set(PADDING, PADDING + metrics.barHeight + 4);
    this.clock.position.set(viewport.width - PADDING - metrics.clockWidth, PADDING);

    const slotX = PADDING;
    const slotY = viewport.height - PADDING - metrics.bagSlot;
    for (let index = 0; index < 3; index += 1) {
      const slot = new BagSlotView(metrics.bagSlot);
      slot.position.set(slotX + index * (metrics.bagSlot + GAP), slotY);
      this.slotViews.push(slot);
      this.view.addChild(slot);
    }

    this.dodge.position.set(
      viewport.width - PADDING - metrics.dodgeWidth,
      viewport.height - PADDING - metrics.barHeight,
    );
    this.boss.position.set((viewport.width - metrics.bossWidth) / 2, 58);
    this.toast.position.set((viewport.width - metrics.toastWidth) / 2, 150);
    this.prompt.position.set(PADDING, viewport.height - PADDING - metrics.bagSlot - 36);

    this.view.addChild(
      this.hpBar,
      this.staminaBar,
      this.clock,
      this.dodge,
      this.boss,
      this.toast,
      this.prompt,
    );
  }

  update(model: HudModel): void {
    this.hpBar.update(hpBarModel(model.hp, model.maxHp));
    this.staminaBar.update(staminaBarModel(model.stamina, model.maxStamina));
    const clock = clockModel(model.timeOfDayMs, model.day);
    this.clock.update(clock.glyph, clock.label);

    for (let index = 0; index < this.slotViews.length; index += 1) {
      const slotModel: BagSlotHudModel = model.bagSlots[index] ?? {
        empty: true,
        qty: 0,
        max: 1,
      };
      this.slotViews[index]?.update(toSlotPrimitive(slotModel));
    }

    this.dodge.update(model.dodge.glyph, model.dodge.label, model.dodge.tone);
    this.boss.update(
      model.boss ? bossHudModel(model.boss.name, model.boss.hp, model.boss.maxHp) : null,
    );

    if (model.prompt) {
      this.prompt.update(model.prompt);
      this.prompt.position.x = (viewport.width - this.prompt.viewWidth) / 2;
    } else {
      this.prompt.visible = false;
    }
  }

  showToast(kind: ToastKind, message: string, nowMs: number): void {
    this.toast.show(kind, message, nowMs);
  }

  /**
   * Hides the interact prompt while an overlay owns the input (the mock hides
   * it while a dialog is open, FIX 6). The next `update` restores it.
   */
  hidePrompt(): void {
    this.prompt.visible = false;
  }

  updateTimers(nowMs: number): void {
    this.toast.update(nowMs);
  }

  /** Convenience for tests and callers that already hold Bag slots. */
  static bagSlots(slots: readonly BagSlot[], stackMaxOf: (itemId: string) => number): BagSlotHudModel[] {
    return slots.map((slot) =>
      bagSlotHudModel(slot, slot ? stackMaxOf(slot.itemId) : 1),
    );
  }

  static dodge(nowMs: number, readyAtMs: number, cooldownMs: number): DodgeIndicatorModel {
    return dodgeIndicatorModel(nowMs, readyAtMs, cooldownMs);
  }
}

function toSlotPrimitive(model: BagSlotHudModel): BagSlotModel {
  return { empty: model.empty, qty: model.qty, max: model.max };
}
