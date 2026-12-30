// Primitif UI bersama: teks, panel, tombol, dan fokus keyboard.
import { CanvasTextMetrics, Container, Graphics, Text, TextStyle, type TextStyleOptions } from 'pixi.js';
import { COLORS, FONT, INTERNAL_H, INTERNAL_W } from './tokens';

export type TextKind = keyof typeof FONT;

const MEASURE_STYLES = new Map<TextKind, TextStyle>();

/** Ukur lebar teks satu baris dengan font UI sebenarnya (untuk wrapping manual yang deterministik). */
export function measureTextWidth(text: string, kind: TextKind = 'micro'): number {
  let style = MEASURE_STYLES.get(kind);
  if (!style) {
    style = new TextStyle(FONT[kind]);
    MEASURE_STYLES.set(kind, style);
  }
  return CanvasTextMetrics.measureText(text, style).width;
}

export function makeText(
  str: string,
  kind: TextKind = 'body',
  color: number = COLORS.fg,
  wrapWidth?: number,
  align: 'left' | 'center' | 'right' = 'left',
): Text {
  const style: TextStyleOptions = {
    ...FONT[kind],
    fill: color,
    align,
    lineHeight: FONT[kind].fontSize + 4,
  };
  if (wrapWidth) {
    style.wordWrap = true;
    style.wordWrapWidth = wrapWidth;
  }
  return new Text({ text: str, style });
}

export interface PanelOpts {
  fill?: number;
  border?: number;
  alpha?: number;
  accent?: boolean;
}

export function drawPanel(g: Graphics, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): void {
  g.clear();
  g.rect(x, y, w, h).fill({ color: opts.fill ?? COLORS.surface, alpha: opts.alpha ?? 0.96 });
  g.rect(x, y, w, h).stroke({ width: 1, color: opts.border ?? COLORS.border, alpha: 0.9 });
  if (opts.accent) g.rect(x, y, w, 1).fill({ color: COLORS.accent });
}

export function drawDim(g: Graphics, alpha = 0.62): void {
  g.clear();
  g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: COLORS.canvas, alpha });
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  kind?: TextKind;
  danger?: boolean;
}

export class Button extends Container {
  readonly bg = new Graphics();
  readonly labelText: Text;
  private w: number;
  private h: number;
  disabled = false;
  focused = false;
  hovered = false;

  constructor(
    text: string,
    private onClick: () => void,
    opts: ButtonOpts = {},
  ) {
    super();
    this.labelText = makeText(text, opts.kind ?? 'body', COLORS.fg);
    this.labelText.anchor.set(0.5);
    this.w = opts.w ?? Math.max(opts.kind === 'meta' ? 80 : 110, Math.ceil(this.labelText.width) + 24);
    this.h = opts.h ?? (opts.kind === 'micro' ? 16 : opts.kind === 'meta' ? 18 : 22);
    this.addChild(this.bg, this.labelText);
    this.labelText.position.set(this.w / 2, this.h / 2);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerover', () => this.setHovered(true));
    this.on('pointerout', () => this.setHovered(false));
    this.on('pointertap', () => this.click());
    this.redraw();
  }

  get buttonWidth(): number {
    return this.w;
  }
  get buttonHeight(): number {
    return this.h;
  }

  setText(text: string): void {
    this.labelText.text = text;
  }

  setFocused(v: boolean): void {
    if (this.focused === v) return;
    this.focused = v;
    this.redraw();
  }

  setHovered(v: boolean): void {
    if (this.hovered === v) return;
    this.hovered = v;
    this.redraw();
  }

  setDisabled(v: boolean, labelOpacity = true): void {
    this.disabled = v;
    this.eventMode = v ? 'none' : 'static';
    if (labelOpacity) this.alpha = v ? 0.6 : 1;
    this.redraw();
  }

  click(): void {
    if (!this.disabled) this.onClick();
  }

  private redraw(): void {
    const active = !this.disabled && (this.focused || this.hovered);
    const fill = active ? COLORS.accent : COLORS.surfaceAlt;
    const border = this.disabled ? COLORS.borderMuted : active ? COLORS.accent : COLORS.border;
    this.bg.clear();
    this.bg.rect(0, 0, this.w, this.h).fill({ color: fill, alpha: this.disabled ? 0.55 : 0.98 });
    this.bg.rect(0, 0, this.w, this.h).stroke({ width: 1, color: border, alpha: 0.95 });
    this.labelText.style.fill = this.disabled ? COLORS.meta : active ? COLORS.onAccent : COLORS.fg;
  }
}

export class FocusGroup {
  private buttons: Button[] = [];
  private idx = 0;

  add(b: Button): Button {
    this.buttons.push(b);
    if (this.buttons.length === 1) {
      this.idx = 0;
      b.setFocused(true);
    }
    return b;
  }

  set(buttons: Button[]): void {
    this.buttons = [];
    this.idx = 0;
    for (const b of buttons) this.add(b);
  }

  get current(): Button | undefined {
    return this.buttons[this.idx];
  }

  move(delta: number): void {
    if (this.buttons.length === 0) return;
    let next = this.idx;
    for (let k = 0; k < this.buttons.length; k++) {
      next = (next + delta + this.buttons.length) % this.buttons.length;
      if (!this.buttons[next]!.disabled) break;
    }
    if (next === this.idx) return;
    this.buttons[this.idx]?.setFocused(false);
    this.idx = next;
    this.buttons[this.idx]?.setFocused(true);
  }

  activate(): void {
    this.buttons[this.idx]?.click();
  }

  clear(): void {
    for (const b of this.buttons) b.setFocused(false);
    this.buttons = [];
    this.idx = 0;
  }
}
