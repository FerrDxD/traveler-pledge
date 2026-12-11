import type { RecipeDef } from '../content/schema';
import type { Bag } from '../game/Bag';

export type CookingUpdateResult =
  | { completed: false }
  | { completed: true; outputItemId: string; addedQty: number; leftoverQty: number };

/**
 * Single-slot campfire cooking timer. Starting consumes the input
 * immediately; completing adds the output to the bag and reports any
 * overflow so the caller can leave it in the world as a pickup.
 */
export class CookingSystem {
  private pending: { recipe: RecipeDef; readyAtMs: number } | undefined;

  get isCooking(): boolean {
    return this.pending !== undefined;
  }

  remainingMs(nowMs: number): number {
    if (!this.pending) return 0;
    return Math.max(0, this.pending.readyAtMs - nowMs);
  }

  start(recipe: RecipeDef, bag: Bag, nowMs: number): boolean {
    if (this.pending) return false;
    if (
      !Number.isFinite(nowMs) ||
      nowMs < 0 ||
      !Number.isFinite(recipe.timeMs) ||
      recipe.timeMs < 0
    ) {
      throw new RangeError('Cooking start time and recipe time must be finite and non-negative.');
    }
    if (bag.countOf(recipe.input.itemId) < recipe.input.qty) return false;
    bag.removeByItemId(recipe.input.itemId, recipe.input.qty);
    this.pending = { recipe, readyAtMs: nowMs + recipe.timeMs };
    return true;
  }

  update(bag: Bag, nowMs: number): CookingUpdateResult {
    if (!this.pending || nowMs < this.pending.readyAtMs) return { completed: false };
    const { output } = this.pending.recipe;
    const addedQty = bag.add(output.itemId, output.qty);
    this.pending = undefined;
    return {
      completed: true,
      outputItemId: output.itemId,
      addedQty,
      leftoverQty: output.qty - addedQty,
    };
  }

  cancel(): void {
    this.pending = undefined;
  }
}
