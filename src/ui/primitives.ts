import { Container, Graphics, Text } from 'pixi.js';
import { colors, fontSizes, metrics, viewport } from './tokens';
import { uiText } from './text';

function fillRect(width: number, height: number, color: number, alpha = 1): Graphics {
  return new Graphics().rect(0, 0, width, height).fill({ color, alpha });
}

function borderRect(width: number, height: number, color: number, lineWidth = 1): Graphics {
  return new Graphics()
    .rect(0.5, 0.5, Math.max(0, width - 1), Math.max(0, height - 1))
    .stroke({ color, width: lineWidth, alignment: 0.5 });
}

/** Opaque full-screen surface; pass `null` for an overlay that keeps the world visible. */
export function createScreenBackground(color: number | null = colors.canvas, alpha = 1): Graphics {
  return fillRect(viewport.width, viewport.height, color ?? colors.canvas, color === null ? 0 : alpha);
}

/** Dims the world behind an overlay while keeping gameplay readable. */
export function createDimOverlay(alpha = 0.62): Graphics {
  return fillRect(viewport.width, viewport.height, colors.canvas, alpha);
}

export function createPanel(width: number, height: number): Container {
  const panel = new Container();
  panel.addChild(fillRect(width, height, colors.surface));
  panel.addChild(borderRect(width, height, colors.borderMuted));
  return panel;
}

export function createSectionTitle(text: string, color = colors.metadata): Text {
  return uiText(text, { color, size: fontSizes.meta });
}

/* -------------------------------------------------------------------------- */
/* Buttons                                                                     */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'default' | 'focus' | 'disabled' | 'danger';

export interface UiButtonOptions {
  label: string;
  width?: number;
  height?: number;
  variant?: ButtonVariant;
  onActivate?: () => void;
  onHover?: () => void;
}

export class UiButton extends Container {
  private readonly background = new Graphics();
  private readonly labelText: Text;
  private variant: ButtonVariant;
  private readonly onClick?: () => void;

  constructor(private readonly options: UiButtonOptions) {
    super();
    this.variant = options.variant ?? 'default';
    this.onClick = options.onActivate;
    this.eventMode = 'static';
    this.cursor = this.variant === 'disabled' ? 'default' : 'pointer';
    this.addChild(this.background);
    this.labelText = uiText(options.label, {
      color: colors.fg,
      size: fontSizes.body,
      align: 'center',
    });
    this.labelText.anchor.set(0.5);
    this.addChild(this.labelText);
    this.on('pointertap', () => this.activate());
    this.on('pointerover', () => this.options.onHover?.());
    this.on('pointerout', () => this.setCursorForVariant());
    this.redraw();
  }

  get text(): string {
    return this.labelText.text;
  }

  setLabel(label: string): void {
    this.labelText.text = label;
  }

  setVariant(variant: ButtonVariant): void {
    this.variant = variant;
    this.redraw();
  }

  activate(): void {
    if (this.variant === 'disabled') return;
    this.onClick?.();
  }

  private setCursorForVariant(): void {
    this.cursor = this.variant === 'disabled' ? 'default' : 'pointer';
  }

  private redraw(): void {
    const width = this.options.width ?? 120;
    const height = this.options.height ?? metrics.buttonHeight;
    this.background.clear();
    const disabled = this.variant === 'disabled';
    const fill =
      this.variant === 'focus'
        ? colors.accent
        : this.variant === 'danger'
          ? colors.danger
          : colors.surface;
    this.background.rect(0, 0, width, height).fill({ color: fill });
    if (this.variant === 'default' || disabled) {
      this.background
        .rect(0.5, 0.5, width - 1, height - 1)
        .stroke({ color: colors.borderMuted, width: 2, alignment: 0.5 });
    }
    this.labelText.style.fill =
      this.variant === 'focus'
        ? colors.onAccent
        : this.variant === 'danger'
          ? colors.onDanger
          : disabled
            ? colors.metadata
            : colors.fg;
    this.labelText.position.set(width / 2, height / 2);
    this.setCursorForVariant();
  }
}

/* -------------------------------------------------------------------------- */
/* Bars                                                                        */
/* -------------------------------------------------------------------------- */

export interface BarModel {
  label: string;
  ratio: number;
  tone: 'hp' | 'stamina';
  extra?: string;
  extraTone?: 'danger' | 'metadata';
}

export class BarView extends Container {
  private readonly labelText: Text;
  private readonly extraText: Text;
  private readonly track = new Graphics();
  private readonly fill = new Graphics();
  /** Fixed columns keep the two vitals aligned without runtime text metrics. */
  private static readonly EXTRA_X = 244;
  private static readonly TRACK_X = 116;
  private static readonly TEXT_Y = 4;

  constructor() {
    super();
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.meta });
    this.extraText = uiText('', { color: colors.danger, size: fontSizes.micro });
    this.addChild(this.labelText, this.track, this.fill, this.extraText);
    this.track
      .rect(0, 0, metrics.barTrackWidth, metrics.barTrackHeight)
      .fill({ color: colors.worldDeep })
      .rect(0.5, 0.5, metrics.barTrackWidth - 1, metrics.barTrackHeight - 1)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    this.track.position.y = (metrics.barHeight - metrics.barTrackHeight) / 2;
    this.fill.position.y = this.track.position.y;
  }

  update(model: BarModel): void {
    if (this.labelText.text !== model.label) this.labelText.text = model.label;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(model.ratio) ? model.ratio : 0));
    const segment = Math.round(metrics.barTrackWidth * clamped);
    this.fill.clear();
    if (segment > 0) {
      this.fill
        .rect(0, 0, segment, metrics.barTrackHeight)
        .fill({ color: model.tone === 'hp' ? colors.fg : colors.accent });
    }
    const trackX = BarView.TRACK_X;
    this.track.position.x = trackX;
    this.fill.position.x = trackX;
    this.labelText.position.y = BarView.TEXT_Y;

    const extra = model.extra ?? '';
    if (this.extraText.text !== extra) this.extraText.text = extra;
    this.extraText.style.fill =
      model.extraTone === 'danger' ? colors.danger : colors.metadata;
    this.extraText.style.fontSize = fontSizes.micro;
    this.extraText.position.set(BarView.EXTRA_X, BarView.TEXT_Y + 2);
    this.extraText.visible = extra.length > 0;
  }
}

/* -------------------------------------------------------------------------- */
/* Chips (clock / dodge)                                                       */
/* -------------------------------------------------------------------------- */

export type ChipTone = 'metadata' | 'accent' | 'danger';

export class ChipView extends Container {
  private readonly box = new Graphics();
  private readonly glyphText: Text;
  private readonly labelText: Text;
  private tone: ChipTone = 'metadata';

  constructor(
    private readonly widthPx: number = metrics.dodgeWidth,
    labelSize: number = fontSizes.meta,
  ) {
    super();
    this.addChild(fillRect(widthPx, metrics.buttonHeight, colors.surface));
    this.addChild(this.box);
    this.box.position.set(4, 4);
    this.glyphText = uiText('', { color: colors.metadata, size: fontSizes.meta, align: 'center' });
    this.glyphText.anchor.set(0.5);
    this.glyphText.position.set(12, 12);
    this.labelText = uiText('', { color: colors.metadata, size: labelSize });
    this.labelText.position.set(24, 5);
    this.addChild(this.glyphText, this.labelText);
  }

  update(glyph: string, label: string, tone: ChipTone = 'metadata'): void {
    this.tone = tone;
    const color = tone === 'danger' ? colors.danger : tone === 'accent' ? colors.accent : colors.metadata;
    this.box.clear();
    this.box
      .rect(0, 0, 16, 16)
      .fill({ color: colors.surface })
      .rect(0.5, 0.5, 15, 15)
      .stroke({ color, width: 1, alignment: 0.5 });
    if (this.glyphText.text !== glyph) this.glyphText.text = glyph;
    this.glyphText.style.fill = color;
    this.glyphText.position.set(12, 12);
    if (this.labelText.text !== label) this.labelText.text = label;
    this.labelText.style.fill = color;
    this.labelText.position.set(24, 6);
  }

  get toneValue(): ChipTone {
    return this.tone;
  }
}

/* -------------------------------------------------------------------------- */
/* Bag slots                                                                   */
/* -------------------------------------------------------------------------- */

export interface BagSlotModel {
  empty: boolean;
  qty: number;
  max: number;
}

export class BagSlotView extends Container {
  private readonly base = new Graphics();
  private readonly badge = new Graphics();
  private readonly iconText: Text;
  private readonly countText: Text;
  private readonly sizePx: number;

  constructor(sizePx: number = metrics.bagSlot) {
    super();
    this.sizePx = sizePx;
    this.addChild(this.base, this.badge);
    this.iconText = uiText('', { color: colors.fg, size: fontSizes.meta, align: 'center' });
    this.iconText.anchor.set(0.5);
    this.countText = uiText('', { color: colors.fg, size: fontSizes.micro, align: 'center' });
    this.countText.anchor.set(0.5);
    this.addChild(this.iconText, this.countText);
    this.update({ empty: true, qty: 0, max: 1 }, false);
  }

  update(model: BagSlotModel, focused = false): void {
    const size = this.sizePx;
    this.base.clear();
    this.base.rect(0, 0, size, size).fill({ color: colors.surface });
    this.base
      .rect(0.5, 0.5, size - 1, size - 1)
      .stroke({ color: focused ? colors.accent : colors.metadata, width: focused ? 2 : 1, alignment: 0.5 });

    this.badge.clear();
    if (model.empty) {
      this.iconText.text = '·';
      this.iconText.style.fill = colors.metadata;
      this.iconText.style.fontSize = 18;
      this.iconText.position.set(size / 2, size / 2);
      this.countText.visible = false;
      return;
    }

    const maxed = model.max > 0 && model.qty >= model.max;
    const box = Math.max(18, size - 12);
    const boxX = (size - box) / 2;
    const boxY = 3;
    this.base
      .rect(boxX, boxY, box, box)
      .fill({ color: colors.surface })
      .rect(boxX + 0.5, boxY + 0.5, box - 1, box - 1)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    this.iconText.text = '■';
    this.iconText.style.fill = colors.fg;
    this.iconText.style.fontSize = fontSizes.meta;
    this.iconText.position.set(size / 2, boxY + box / 2);

    const badgeWidth = size - 4;
    const badgeY = size - 14;
    this.badge
      .rect(2, badgeY, badgeWidth, 12)
      .fill({ color: maxed ? colors.accent : colors.surface })
      .rect(2.5, badgeY + 0.5, badgeWidth - 1, 11)
      .stroke({ color: maxed ? colors.accent : colors.borderMuted, width: 1, alignment: 0.5 });
    this.countText.text = maxed ? `${model.qty}/${model.max}` : `${model.qty}`;
    this.countText.style.fill = maxed ? colors.onAccent : colors.metadata;
    this.countText.style.fontSize = fontSizes.micro;
    this.countText.position.set(size / 2, badgeY + 6);
    this.countText.visible = true;
  }
}

/* -------------------------------------------------------------------------- */
/* Toast                                                                       */
/* -------------------------------------------------------------------------- */

export type ToastKind = 'info' | 'save' | 'warning';

const TOAST_GLYPHS: Record<ToastKind, string> = { info: 'i', save: '✓', warning: '⚠' };
const TOAST_TONES: Record<ToastKind, number> = {
  info: colors.metadata,
  save: colors.accent,
  warning: colors.danger,
};

export class ToastView extends Container {
  private readonly glyphText: Text;
  private readonly labelText: Text;
  private expiresAtMs = 0;

  constructor() {
    super();
    this.addChild(fillRect(metrics.toastWidth, metrics.toastHeight, colors.surface));
    this.addChild(borderRect(metrics.toastWidth, metrics.toastHeight, colors.borderMuted));
    this.glyphText = uiText('', { color: colors.metadata, size: fontSizes.body });
    this.glyphText.position.set(8, 8);
    this.labelText = uiText('', {
      color: colors.fg,
      size: fontSizes.body,
      width: metrics.toastWidth - 40,
    });
    this.labelText.position.set(30, 8);
    this.addChild(this.glyphText, this.labelText);
    this.visible = false;
  }

  show(kind: ToastKind, message: string, nowMs: number, durationMs = 2600): void {
    this.glyphText.text = TOAST_GLYPHS[kind];
    this.glyphText.style.fill = TOAST_TONES[kind];
    this.labelText.text = message;
    this.expiresAtMs = nowMs + durationMs;
    this.visible = true;
  }

  update(nowMs: number): void {
    if (this.visible && nowMs >= this.expiresAtMs) this.visible = false;
  }

  hide(): void {
    this.visible = false;
  }
}

/* -------------------------------------------------------------------------- */
/* Boss HP + interaction prompt                                                */
/* -------------------------------------------------------------------------- */

export interface BossBarModel {
  name: string;
  ratio: number;
  warning?: string;
}

export class BossHpBarView extends Container {
  private readonly nameText: Text;
  private readonly warningText: Text;
  private readonly track = new Graphics();
  private readonly fill = new Graphics();
  private readonly widthPx = metrics.bossWidth;

  constructor() {
    super();
    this.nameText = uiText('', { color: colors.metadata, size: fontSizes.meta });
    this.warningText = uiText('', { color: colors.danger, size: fontSizes.meta, align: 'right' });
    this.warningText.anchor.set(1, 0);
    this.addChild(this.nameText, this.track, this.fill, this.warningText);
    this.track.position.set(4, 20);
    this.fill.position.set(4, 20);
    this.warningText.position.set(this.widthPx - 4, 2);
    this.visible = false;
  }

  update(model: BossBarModel | null): void {
    this.visible = model !== null;
    if (!model) return;
    this.nameText.text = model.name;
    this.warningText.text = model.warning ?? '';
    this.warningText.visible = Boolean(model.warning);
    const width = this.widthPx - 8;
    this.track.clear();
    this.track
      .rect(0, 0, width, 10)
      .fill({ color: colors.worldDeep })
      .rect(0.5, 0.5, width - 1, 9)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    const ratio = Math.max(0, Math.min(1, Number.isFinite(model.ratio) ? model.ratio : 0));
    const segment = Math.round(width * ratio);
    this.fill.clear();
    if (segment > 0) {
      this.fill.rect(0, 0, segment, 10).fill({ color: colors.danger });
    }
  }
}

export class InteractionPromptView extends Container {
  private readonly background = new Graphics();
  private readonly labelText: Text;

  constructor() {
    super();
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.body });
    this.addChild(this.background, this.labelText);
    this.visible = false;
  }

  update(label: string): void {
    this.labelText.text = label;
    // Estimated from character count: text metrics need a canvas, and the HUD
    // prompt must stay testable in a headless environment.
    const width = Math.max(120, 24 + label.length * 8);
    const height = metrics.promptHeight;
    this.background.clear();
    this.background
      .rect(0, 0, width, height)
      .fill({ color: colors.surface })
      .rect(0.5, 0.5, width - 1, height - 1)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    this.labelText.position.set(12, 5);
    this.viewWidth = width;
    this.visible = true;
  }

  /** Measured width including padding, used to centre the prompt. */
  viewWidth = 0;
}

/* -------------------------------------------------------------------------- */
/* Settings controls                                                           */
/* -------------------------------------------------------------------------- */

export interface SliderModel {
  label: string;
  value: number;
  focused?: boolean;
  disabled?: boolean;
}

export class SliderView extends Container {
  private readonly base = new Graphics();
  private readonly fill = new Graphics();
  private readonly knob = new Graphics();
  private readonly labelText: Text;
  private readonly valueText: Text;
  private readonly widthPx: number;

  constructor(widthPx = 432) {
    super();
    this.widthPx = widthPx;
    this.addChild(this.base, this.fill, this.knob);
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.body });
    this.valueText = uiText('', { color: colors.fg, size: fontSizes.body, align: 'right' });
    this.addChild(this.labelText, this.valueText);
  }

  update(model: SliderModel): void {
    const trackX = 180;
    const trackY = 5;
    const trackW = 160;
    const trackH = 14;
    const disabled = model.disabled ?? false;
    const focused = model.focused ?? false;
    this.base.clear();
    this.base
      .rect(trackX, trackY, trackW, trackH)
      .fill({ color: colors.worldDeep })
      .rect(trackX + 0.5, trackY + 0.5, trackW - 1, trackH - 1)
      .stroke({
        color: disabled ? colors.borderMuted : focused ? colors.accent : colors.borderMuted,
        width: 1,
        alignment: 0.5,
      });
    const pct = Math.max(0, Math.min(100, model.value));
    const fillW = Math.max(0, Math.round(((trackW - 5) * pct) / 100));
    this.fill.clear();
    if (fillW > 0) {
      this.fill
        .rect(trackX, trackY + 4, fillW, 6)
        .fill({ color: disabled ? colors.borderMuted : colors.accent });
    }
    const knobX = Math.min(trackX + trackW - 10, trackX + fillW);
    this.knob.clear();
    this.knob
      .rect(knobX, trackY, 10, trackH)
      .fill({ color: disabled ? colors.borderMuted : colors.accent });
    this.labelText.text = model.label;
    this.labelText.style.fill = disabled ? colors.metadata : colors.fg;
    this.labelText.position.set(0, 5);
    this.valueText.text = `${Math.round(pct)}%`;
    this.valueText.style.fill = disabled ? colors.metadata : colors.fg;
    this.valueText.anchor.set(1, 0);
    this.valueText.position.set(this.widthPx, 5);
  }
}

export interface ToggleModel {
  label: string;
  on: boolean;
  focused?: boolean;
  disabled?: boolean;
}

export class ToggleView extends Container {
  private readonly labelText: Text;
  private readonly valueText: Text;
  private readonly box = new Graphics();
  private readonly glyphText: Text;
  private readonly widthPx: number;

  constructor(widthPx = 210) {
    super();
    this.widthPx = widthPx;
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.body });
    this.valueText = uiText('', { color: colors.fg, size: fontSizes.meta });
    this.glyphText = uiText('', { color: colors.accent, size: fontSizes.meta, align: 'center' });
    this.glyphText.anchor.set(0.5);
    this.addChild(this.box, this.labelText, this.glyphText, this.valueText);
  }

  update(model: ToggleModel): void {
    const disabled = model.disabled ?? false;
    const focused = model.focused ?? false;
    const boxX = this.widthPx - 64;
    const boxY = 2;
    this.box.clear();
    this.box
      .rect(boxX, boxY, 18, 18)
      .fill({ color: colors.surface })
      .rect(boxX + 0.5, boxY + 0.5, 17, 17)
      .stroke({ color: focused ? colors.accent : colors.metadata, width: 1, alignment: 0.5 });
    this.glyphText.text = model.on ? '✓' : '—';
    this.glyphText.style.fill = model.on ? colors.accent : colors.metadata;
    this.glyphText.style.fontSize = fontSizes.meta;
    this.glyphText.position.set(boxX + 9, boxY + 9);
    this.labelText.text = model.label;
    this.labelText.style.fill = disabled ? colors.metadata : colors.fg;
    this.labelText.position.set(0, 7);
    this.valueText.text = model.on ? 'YA' : 'TIDAK';
    this.valueText.style.fill = disabled ? colors.metadata : colors.fg;
    this.valueText.position.set(this.widthPx - 36, 7);
  }
}

export type KeybindMode = 'default' | 'listening' | 'conflict';

export interface KeybindModel {
  action: string;
  key: string;
  mode?: KeybindMode;
  focused?: boolean;
}

export class KeybindRowView extends Container {
  private readonly background = new Graphics();
  private readonly labelText: Text;
  private readonly plate = new Graphics();
  private readonly keyText: Text;
  private readonly widthPx: number;
  private readonly rowHeight: number;

  constructor(widthPx = 210, rowHeight = 24) {
    super();
    this.widthPx = widthPx;
    this.rowHeight = rowHeight;
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.meta });
    this.keyText = uiText('', { color: colors.fg, size: fontSizes.meta, align: 'center' });
    this.keyText.anchor.set(0.5);
    this.addChild(this.background, this.plate, this.labelText, this.keyText);
  }

  update(model: KeybindModel): void {
    const mode = model.mode ?? 'default';
    const conflict = mode === 'conflict';
    const listening = mode === 'listening';
    this.background.clear();
    if (model.focused) {
      this.background.rect(0, 0, this.widthPx, this.rowHeight).fill({ color: colors.worldAlt });
      this.background.rect(0, 0, 3, this.rowHeight).fill({ color: colors.accent });
    }
    const plateW = 62;
    const plateX = this.widthPx - plateW;
    const plateY = 1;
    const plateH = Math.max(12, this.rowHeight - 2);
    this.plate.clear();
    this.plate
      .rect(plateX, plateY, plateW, plateH)
      .fill({ color: colors.surface })
      .rect(plateX + 0.5, plateY + 0.5, plateW - 1, plateH - 1)
      .stroke({
        color: conflict ? colors.danger : listening ? colors.accent : colors.metadata,
        width: 1,
        alignment: 0.5,
      });
    this.labelText.text = model.action;
    this.labelText.position.set(0, Math.max(2, (this.rowHeight - 12) / 2));
    this.keyText.text = listening ? 'TEKAN' : model.key;
    this.keyText.style.fill = conflict
      ? colors.danger
      : listening
        ? colors.accent
        : colors.fg;
    this.keyText.style.fontSize = listening ? fontSizes.micro : fontSizes.meta;
    this.keyText.position.set(plateX + plateW / 2, plateY + plateH / 2);
  }
}

/* -------------------------------------------------------------------------- */
/* Lists                                                                       */
/* -------------------------------------------------------------------------- */

export type QuestRowMode = 'available' | 'active' | 'done' | 'locked';

export interface QuestRowModel {
  mode: QuestRowMode;
  label: string;
  selected?: boolean;
}

const QUEST_GLYPHS: Record<QuestRowMode, string> = {
  available: '◇',
  active: '◆',
  done: '✓',
  locked: '⊘',
};

const QUEST_COLORS: Record<QuestRowMode, number> = {
  available: colors.fg,
  active: colors.accent,
  done: colors.metadata,
  locked: colors.metadata,
};

export class QuestRowView extends Container {
  private readonly background = new Graphics();
  private readonly glyphText: Text;
  private readonly labelText: Text;
  private readonly widthPx: number;

  constructor(widthPx = 432) {
    super();
    this.widthPx = widthPx;
    this.addChild(this.background);
    this.glyphText = uiText('', { color: colors.metadata, size: fontSizes.body });
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.body });
    this.addChild(this.glyphText, this.labelText);
  }

  update(model: QuestRowModel): void {
    const color = QUEST_COLORS[model.mode];
    this.background.clear();
    if (model.selected) {
      this.background.rect(0, 0, this.widthPx, 28).fill({ color: colors.worldAlt });
      this.background.rect(0, 0, 3, 28).fill({ color: colors.accent });
    }
    this.glyphText.text = QUEST_GLYPHS[model.mode];
    this.glyphText.style.fill = color;
    this.glyphText.position.set(model.selected ? 10 : 8, 5);
    this.labelText.text = model.label;
    this.labelText.style.fill = color;
    this.labelText.position.set(model.selected ? 32 : 30, 5);
  }
}

export interface ChoiceRowModel {
  index: number;
  text: string;
  selected?: boolean;
  disabled?: boolean;
  reason?: string;
}

export class ChoiceRowView extends Container {
  private readonly background = new Graphics();
  private readonly labelText: Text;
  private readonly reasonText: Text;
  private readonly widthPx: number;
  private rowHeightValue = 18;

  constructor(widthPx = 340) {
    super();
    this.widthPx = widthPx;
    this.addChild(this.background);
    this.labelText = uiText('', { color: colors.fg, size: fontSizes.meta });
    this.labelText.style.wordWrap = true;
    this.labelText.style.wordWrapWidth = widthPx - 8;
    this.reasonText = uiText('', { color: colors.metadata, size: fontSizes.micro, align: 'right' });
    this.reasonText.anchor.set(1, 0);
    this.addChild(this.labelText, this.reasonText);
  }

  /** Estimated row height for one wrapped choice; used to stack rows. */
  get rowHeight(): number {
    return this.rowHeightValue;
  }

  update(model: ChoiceRowModel): void {
    const selected = model.selected ?? false;
    const disabled = model.disabled ?? false;
    this.background.clear();
    if (selected) {
      this.background.rect(0, 2, 3, 16).fill({ color: colors.accent });
    }
    this.labelText.text = `${model.index + 1}. ${model.text}`;
    this.labelText.style.fill = disabled ? colors.metadata : colors.fg;
    this.labelText.position.set(selected ? 12 : 4, 1);
    this.reasonText.text = disabled ? (model.reason ?? 'terkunci') : '';
    this.reasonText.position.set(this.widthPx, 3);
    // ~12px monospace fits roughly 44 characters per 340px column; estimating
    // high is safe (a little extra panel height) while estimating low overlaps.
    const lines = Math.max(1, Math.ceil(this.labelText.text.length / 44));
    this.rowHeightValue = lines * 14 + 3;
  }
}
