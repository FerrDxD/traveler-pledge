import { Container } from 'pixi.js';
import type { InputManager } from '../input/InputManager';
import { UiButton } from './primitives';

export interface MenuEntry {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  activate: () => void;
}

/**
 * Keyboard/pointer focus list for menu-style screens. Disabled rows stay
 * visible (the mock's "Belum ada save" row) but are skipped by arrow keys.
 */
export class MenuList extends Container {
  private readonly entries: MenuEntry[] = [];
  private readonly buttons: UiButton[] = [];
  selected = 0;

  constructor(
    private readonly widthPx = 216,
    private readonly heightPx = 24,
    private readonly gapPx = 4,
  ) {
    super();
  }

  add(entry: MenuEntry): void {
    const button = new UiButton({
      label: entry.label,
      width: this.widthPx,
      height: this.heightPx,
      variant: entry.disabled ? 'disabled' : entry.danger ? 'danger' : 'default',
      onActivate: () => {
        entry.activate();
      },
      onHover: () => {
        const index = this.entries.indexOf(entry);
        if (index >= 0) this.focus(index);
      },
    });
    button.position.y = this.entries.length * (this.heightPx + this.gapPx);
    this.entries.push(entry);
    this.buttons.push(button);
    this.addChild(button);
    this.refresh();
  }

  focus(index: number): void {
    if (this.entries.length === 0) return;
    const clamped = Math.max(0, Math.min(this.entries.length - 1, index));
    this.selected = clamped;
    this.refresh();
  }

  move(delta: number): void {
    if (this.entries.length === 0) return;
    let next = this.selected;
    for (let step = 0; step < this.entries.length; step += 1) {
      next = (next + delta + this.entries.length) % this.entries.length;
      if (!this.entries[next]?.disabled) break;
    }
    this.focus(next);
  }

  activate(): void {
    const entry = this.entries[this.selected];
    if (!entry || entry.disabled) return;
    entry.activate();
  }

  /** Reads one frame of navigation input; returns true when it consumed a key. */
  handleInput(input: InputManager | undefined): boolean {
    if (!input) return false;
    if (input.wasPressed('move_up')) {
      this.move(-1);
      return true;
    }
    if (input.wasPressed('move_down')) {
      this.move(1);
      return true;
    }
    if (input.wasPressed('interact')) {
      this.activate();
      return true;
    }
    return false;
  }

  private refresh(): void {
    for (let index = 0; index < this.buttons.length; index += 1) {
      const entry = this.entries[index];
      const button = this.buttons[index];
      if (!entry || !button) continue;
      button.setVariant(
        entry.disabled
          ? 'disabled'
          : index === this.selected
            ? 'focus'
            : entry.danger
              ? 'danger'
              : 'default',
      );
    }
  }
}
