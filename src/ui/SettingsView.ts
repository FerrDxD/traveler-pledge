// Tampilan pengaturan: volume musik/SFX, kurangi guncangan layar, remap tombol, reset, simpan.
// Layout 480x270 dengan spacing system 4px, hierarki visual jelas, dan area scroll rapi.
import { Container, Graphics, type FederatedPointerEvent, type FederatedWheelEvent } from 'pixi.js';
import type { Services } from '@/core/Services';
import { INPUT_ACTIONS, actionLabel, keyLabel, type InputAction } from '@/input/bindings';
import { isMobileTouch } from '@/input/TouchInputAdapter';
import { defaultSettings, type Settings } from '@/save/SettingsStore';
import { drawPanel, makeText } from './primitives';
import { COLORS, INTERNAL_W } from './tokens';

interface Row {
  label: string;
  value?: string;
  percent?: number;
  left?: () => void;
  right?: () => void;
  activate?: () => void;
  section?: string;
  action?: string;
  tone?: 'default' | 'accent' | 'danger';
}

interface RowBounds {
  y: number;
  h: number;
}

export class SettingsView extends Container {
  private panel = new Graphics();
  private headerRule = new Graphics();
  private scrollbar = new Graphics();
  private content = new Container();
  private maskGfx = new Graphics();
  private titleText = makeText('Pengaturan', 'display', COLORS.fg);
  private messageText = makeText('', 'micro', COLORS.accent, 376, 'center');
  private hintText = makeText('', 'micro', COLORS.meta);
  private message = '';
  private page: 'main' | 'keys' = 'main';
  private focus = 0;
  private rows: Row[] = [];
  private rowBounds: RowBounds[] = [];
  private capturing = false;
  private readonly touch = isMobileTouch();

  // Scroll state
  private scrollY = 0;
  private maxScrollY = 0;
  private contentHeight = 0;

  // Layout constants (grid 4px, simetris di dalam panel 408x238)
  static readonly PANEL_X = 36;
  static readonly PANEL_Y = 16;
  static readonly PANEL_W = 408;
  static readonly PANEL_H = 238;
  static readonly PAD_X = 16;
  static readonly CONTENT_X = SettingsView.PANEL_X + SettingsView.PAD_X; // 52
  static readonly CONTENT_W = SettingsView.PANEL_W - SettingsView.PAD_X * 2; // 376
  static readonly VIEW_Y = 54;
  static readonly VIEW_H = 176; // 54..230; 234..248 untuk message, 255 untuk hint
  static readonly ROW_H = 22;
  static readonly ROW_GAP = 4;
  static readonly SECTION_HEADER_H = 14;
  static readonly SECTION_GAP = 6;
  static readonly HEADER_GAP = 3;

  constructor(
    private game: Services,
    private onBack: () => void,
    private onSave?: () => void | Promise<string | void>,
  ) {
    super();

    // Mask mencakup penuh border baris (left/right ±1px agar stroke tidak terpotong)
    this.maskGfx
      .rect(
        SettingsView.CONTENT_X - 2,
        SettingsView.VIEW_Y,
        SettingsView.CONTENT_W + 4,
        SettingsView.VIEW_H,
      )
      .fill({ color: 0xffffff });
    this.content.mask = this.maskGfx;

    // Scroll dengan mouse wheel
    this.eventMode = 'static';
    this.on('wheel', (e: FederatedWheelEvent) => {
      e.stopPropagation();
      if (this.destroyed || this.capturing || this.maxScrollY <= 0) return;
      const step = SettingsView.ROW_H + SettingsView.ROW_GAP;
      const delta = e.deltaY > 0 ? step : -step;
      const next = Math.max(0, Math.min(this.maxScrollY, this.scrollY + delta));
      if (next !== this.scrollY) {
        this.scrollY = next;
        this.updateScrollPosition();
      }
    });

    this.titleText.anchor.set(0.5, 0);
    this.titleText.position.set(INTERNAL_W / 2, SettingsView.PANEL_Y + 9);

    this.messageText.anchor.set(0.5, 0);
    this.messageText.position.set(INTERNAL_W / 2, 234);

    // Hint di bawah bingkai panel (konsisten dengan PausePanel)
    this.hintText.anchor.set(0.5, 0);
    this.hintText.position.set(INTERNAL_W / 2, 255);

    this.addChild(
      this.panel,
      this.headerRule,
      this.titleText,
      this.content,
      this.maskGfx,
      this.scrollbar,
      this.messageText,
      this.hintText,
    );

    this.rebuild();
  }

  private get s(): Settings {
    return this.game.settings.value;
  }

  private buildRows(): Row[] {
    if (this.page === 'main') {
      const s = this.s;
      return [
        { label: 'AUDIO', section: 'audio' },
        {
          label: 'Volume Musik',
          value: `${s.musicVolume}%`,
          percent: s.musicVolume,
          left: () =>
            void this.applySettings({ ...this.s, musicVolume: Math.max(0, this.s.musicVolume - 5) }),
          right: () =>
            void this.applySettings({ ...this.s, musicVolume: Math.min(100, this.s.musicVolume + 5) }),
          action: 'musicVolume',
        },
        {
          label: 'Volume SFX',
          value: `${s.sfxVolume}%`,
          percent: s.sfxVolume,
          left: () =>
            void this.applySettings({ ...this.s, sfxVolume: Math.max(0, this.s.sfxVolume - 5) }),
          right: () =>
            void this.applySettings({ ...this.s, sfxVolume: Math.min(100, this.s.sfxVolume + 5) }),
          action: 'sfxVolume',
        },
        { label: 'TAMPILAN', section: 'display' },
        {
          label: 'Guncangan Layar',
          value: s.reduceScreenShake ? 'Dikurangi' : 'Normal',
          left: () =>
            void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          right: () =>
            void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          activate: () =>
            void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          action: 'screenShake',
        },
        { label: 'KONTROL', section: 'controls' },
        ...(!this.touch
          ? [
              {
                label: 'Petakan Ulang Tombol',
                value: 'Ubah ›',
                activate: () => {
                  this.page = 'keys';
                  this.focus = 0;
                  this.scrollY = 0;
                  this.message = '';
                  this.rebuild();
                },
                action: 'remapKeys',
              },
            ]
          : []),
        { label: 'TINDAKAN', section: 'actions' },
        {
          label: 'Simpan Pengaturan',
          tone: 'accent',
          activate: () => {
            void Promise.resolve(this.onSave?.()).then((res) => {
              if (this.destroyed) return;
              this.message = typeof res === 'string' && res ? res : 'Pengaturan disimpan.';
              this.rebuild();
            });
          },
          action: 'save',
        },
        {
          label: 'Kembali ke Default',
          tone: 'danger',
          activate: () => {
            this.message = 'Pengaturan dikembalikan ke default.';
            void this.applySettings(defaultSettings());
          },
          action: 'reset',
        },
        {
          label: 'Kembali',
          activate: () => this.onBack(),
          action: 'back',
        },
      ];
    }

    return [
      { label: 'PEMETAAN TOMBOL', section: 'keys' },
      ...INPUT_ACTIONS.map((action) => ({
        label: actionLabel(action),
        value: this.s.bindings[action].map(keyLabel).join(' / '),
        activate: () => void this.beginCapture(action),
        action: `bind_${action}`,
      })),
      { label: 'NAVIGASI', section: 'nav' },
      {
        label: 'Kembali',
        activate: () => {
          this.page = 'main';
          this.focus = 0;
          this.scrollY = 0;
          this.message = '';
          this.rebuild();
        },
        action: 'back_keys',
      },
    ];
  }

  private ensureValidFocus(): void {
    if (this.rows.length === 0) {
      this.focus = 0;
      return;
    }
    this.focus = Math.max(0, Math.min(this.focus, this.rows.length - 1));
    if (this.rows[this.focus]?.section) {
      const first = this.rows.findIndex((r) => !r.section);
      if (first >= 0) this.focus = first;
    }
  }

  private moveFocus(delta: 1 | -1): void {
    const len = this.rows.length;
    if (len === 0) return;
    let next = this.focus;
    for (let i = 0; i < len; i++) {
      next = (next + delta + len) % len;
      if (!this.rows[next]?.section) break;
    }
    if (next === this.focus) return;
    this.focus = next;
    this.game.audio.playSfx('sfx_ui');
    this.ensureFocusVisible();
    this.rebuild();
  }

  private async applySettings(next: Settings): Promise<void> {
    await this.game.settings.save(next);
    if (this.destroyed) return;
    const cur = this.game.settings.value;
    this.game.audio.setMusicVolume(cur.musicVolume);
    this.game.audio.setSfxVolume(cur.sfxVolume);
    this.game.input.setBindings(cur.bindings);
    this.rebuild();
  }

  private rebuild(): void {
    if (this.destroyed) return;
    this.rows = this.buildRows();
    this.ensureValidFocus();
    this.content.removeChildren().forEach((c) => c.destroy({ children: true }));

    drawPanel(
      this.panel,
      SettingsView.PANEL_X,
      SettingsView.PANEL_Y,
      SettingsView.PANEL_W,
      SettingsView.PANEL_H,
      { accent: true },
    );

    // Garis pemisah tipis di bawah judul panel
    this.headerRule.clear();
    this.headerRule
      .rect(SettingsView.CONTENT_X, 46, SettingsView.CONTENT_W, 1)
      .fill({ color: COLORS.borderMuted, alpha: 0.75 });

    this.titleText.text = this.page === 'main' ? 'Pengaturan' : 'Petakan Ulang Tombol';
    this.hintText.text =
      this.page === 'main'
        ? this.touch
          ? 'Joystick pilih · kiri/kanan ubah · Interaksi konfirmasi · Jeda kembali'
          : '↑↓ pilih · ←→ ubah · Enter/klik konfirmasi · Esc kembali'
        : '↑↓ pilih aksi · Enter/klik rekam tombol · Esc batal';

    this.messageText.text = this.message;
    this.messageText.visible = !!this.message;

    this.renderRows();
  }

  private renderRows(): void {
    const x = SettingsView.CONTENT_X;
    const w = SettingsView.CONTENT_W;
    let y = 0;
    let sawSection = false;
    this.rowBounds = [];

    this.rows.forEach((row, i) => {
      if (row.section) {
        if (sawSection) y += SettingsView.SECTION_GAP;
        sawSection = true;

        const bounds = { y, h: SettingsView.SECTION_HEADER_H };
        this.rowBounds.push(bounds);

        // Label seksi dengan garis tipis bawah agar pemisah grup tegas
        const headerText = makeText(row.label, 'micro', COLORS.meta);
        headerText.position.set(x, y + 1);
        this.content.addChild(headerText);

        const rule = new Graphics();
        rule
          .rect(x, y + SettingsView.SECTION_HEADER_H - 1, w, 1)
          .fill({ color: COLORS.borderMuted, alpha: 0.45 });
        this.content.addChild(rule);

        y += SettingsView.SECTION_HEADER_H + SettingsView.HEADER_GAP;
        return;
      }

      const focused = i === this.focus;
      const h = SettingsView.ROW_H;
      this.rowBounds.push({ y, h });

      const bg = new Graphics();
      const bgColor = focused ? COLORS.accent : COLORS.surfaceAlt;
      const bgAlpha = focused ? 1 : 0.72;
      const borderColor = focused ? COLORS.accent : COLORS.borderMuted;

      bg.rect(x, y, w, h).fill({ color: bgColor, alpha: bgAlpha });
      bg.rect(x, y, w, h).stroke({ width: 1, color: borderColor, alpha: focused ? 1 : 0.8 });

      // Indikator fokus kecil di sisi kiri untuk keterbacaan instan
      if (focused) {
        bg.rect(x + 2, y + 4, 2, h - 8).fill({ color: COLORS.onAccent, alpha: 0.55 });
      }
      this.content.addChild(bg);

      // Label baris
      const labelColor = focused
        ? COLORS.onAccent
        : row.tone === 'danger'
          ? COLORS.danger
          : row.tone === 'accent'
            ? COLORS.accent
            : COLORS.fg;
      const label = makeText(row.label, 'meta', labelColor);
      label.anchor.set(0, 0.5);
      label.position.set(x + 10, y + h / 2);
      this.content.addChild(label);

      const rightX = x + w - 10;

      if (typeof row.percent === 'number') {
        // Kontrol volume: bar tipis + kontrol "◀ 50% ▶" rapi tanpa tumpang tindih
        const barW = 52;
        const barH = 4;
        const valText = makeText(`◀ ${row.percent}% ▶`, 'meta', focused ? COLORS.onAccent : COLORS.accent);
        valText.anchor.set(1, 0.5);
        valText.position.set(rightX, y + h / 2);
        this.content.addChild(valText);

        const barX = rightX - 78 - barW;
        const barY = y + Math.round((h - barH) / 2);
        const barGfx = new Graphics();
        barGfx.rect(barX, barY, barW, barH).fill({
          color: focused ? COLORS.onAccent : COLORS.canvas,
          alpha: focused ? 0.25 : 0.85,
        });
        const fillW = Math.round((barW * Math.max(0, Math.min(100, row.percent))) / 100);
        if (fillW > 0) {
          barGfx.rect(barX, barY, fillW, barH).fill({
            color: focused ? COLORS.onAccent : COLORS.accent,
          });
        }
        this.content.addChild(barGfx);
      } else if (row.value) {
        const displayValue = row.left && row.right ? `◀ ${row.value} ▶` : row.value;
        const val = makeText(displayValue, 'meta', focused ? COLORS.onAccent : COLORS.accent);
        val.anchor.set(1, 0.5);
        val.position.set(rightX, y + h / 2);
        this.content.addChild(val);
      }

      // Interaksi klik/hover pada baris
      const hit = new Graphics();
      hit.rect(x, y, w, h).fill({ color: 0xffffff, alpha: 0.001 });
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      hit.on('pointerover', () => {
        if (this.focus !== i && !this.capturing) {
          this.focus = i;
          this.rebuild();
        }
      });
      hit.on('pointertap', (e: FederatedPointerEvent) => {
        if (this.capturing) return;
        this.focus = i;
        if (row.left && row.right && !row.activate) {
          const local = e.getLocalPosition(this.content);
          if (local.x < rightX - 36) row.left();
          else row.right();
        } else {
          row.activate?.();
        }
      });
      this.content.addChild(hit);

      y += h + SettingsView.ROW_GAP;
    });

    this.contentHeight = Math.max(0, y - SettingsView.ROW_GAP);
    this.maxScrollY = Math.max(0, this.contentHeight - SettingsView.VIEW_H);
    this.scrollY = Math.max(0, Math.min(this.maxScrollY, this.scrollY));
    this.updateScrollPosition();
  }

  private updateScrollPosition(): void {
    this.content.position.set(0, SettingsView.VIEW_Y - this.scrollY);
    this.drawScrollbar();
  }

  private drawScrollbar(): void {
    this.scrollbar.clear();
    if (this.maxScrollY <= 0) return;

    const trackX = SettingsView.PANEL_X + SettingsView.PANEL_W - 7;
    const trackY = SettingsView.VIEW_Y;
    const trackH = SettingsView.VIEW_H;
    const trackW = 2;

    this.scrollbar.rect(trackX, trackY, trackW, trackH).fill({ color: COLORS.borderMuted, alpha: 0.5 });

    const thumbH = Math.max(20, Math.round((SettingsView.VIEW_H / this.contentHeight) * trackH));
    const ratio = this.maxScrollY > 0 ? this.scrollY / this.maxScrollY : 0;
    const thumbY = trackY + Math.round(ratio * (trackH - thumbH));

    this.scrollbar.rect(trackX, thumbY, trackW, thumbH).fill({ color: COLORS.border, alpha: 0.95 });
  }

  private async beginCapture(action: InputAction): Promise<void> {
    if (this.capturing) return;
    this.capturing = true;
    this.message = `Tekan tombol untuk "${actionLabel(action)}"… (Esc batal)`;
    this.rebuild();
    const code = await this.game.input.captureNextKey();
    this.capturing = false;
    if (this.destroyed) return;
    if (!code) {
      this.message = 'Pemetaan dibatalkan.';
      this.rebuild();
      return;
    }
    const res = await this.game.settings.setBinding(action, code);
    if (this.destroyed) return;
    if (res.ok) {
      this.game.input.setBindings(this.game.settings.value.bindings);
      this.message = `${actionLabel(action)} → ${keyLabel(code)}`;
    } else {
      const who = res.conflictAction ? actionLabel(res.conflictAction) : 'aksi lain';
      this.message = `Bentrok dengan ${who} — ditolak.`;
      this.game.audio.playSfx('sfx_error');
    }
    this.rebuild();
  }

  handleBack(): boolean {
    if (this.capturing || this.game.input.capturing) return true;
    if (this.page === 'keys') {
      this.page = 'main';
      this.focus = 0;
      this.scrollY = 0;
      this.message = '';
      this.rebuild();
      return true;
    }
    return false;
  }

  update(_dt: number): void {
    if (this.destroyed || this.capturing || this.game.input.capturing) return;
    const input = this.game.input;
    if (this.rows.length === 0) return;

    if (input.wasPressed('move_up')) {
      this.moveFocus(-1);
    } else if (input.wasPressed('move_down')) {
      this.moveFocus(1);
    } else if (input.wasPressed('move_left')) {
      this.rows[this.focus]?.left?.();
    } else if (input.wasPressed('move_right')) {
      this.rows[this.focus]?.right?.();
    } else if (input.wasPressed('interact')) {
      this.rows[this.focus]?.activate?.();
    }
  }

  private ensureFocusVisible(): void {
    const b = this.rowBounds[this.focus];
    if (!b) return;
    const top = b.y;
    const bottom = b.y + b.h;
    if (top < this.scrollY) {
      this.scrollY = top;
    } else if (bottom > this.scrollY + SettingsView.VIEW_H) {
      this.scrollY = bottom - SettingsView.VIEW_H;
    }
    this.scrollY = Math.max(0, Math.min(this.maxScrollY, this.scrollY));
  }
}
