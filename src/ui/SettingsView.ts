// Tampilan pengaturan: volume musik/SFX, kurangi guncangan layar, remap tombol, reset, simpan.
// Scrollable layout dengan section headers.
import { Container, Graphics } from 'pixi.js';
import type { Services } from '@/core/Services';
import { INPUT_ACTIONS, actionLabel, keyLabel, type InputAction } from '@/input/bindings';
import { isMobileTouch } from '@/input/TouchInputAdapter';
import { defaultSettings, type Settings } from '@/save/SettingsStore';
import { Button, drawPanel, makeText } from './primitives';
import { COLORS, LAYOUT, INTERNAL_H, INTERNAL_W } from './tokens';

interface Row {
  label: string;
  value: string;
  left?: () => void;
  right?: () => void;
  activate?: () => void;
  section?: string;
  action?: string;
}

export class SettingsView extends Container {
  private panel = new Graphics();
  private content = new Container();
  private maskGfx = new Graphics();
  private titleText = makeText('Pengaturan', 'display', COLORS.fg);
  private hintText = makeText('', 'micro', COLORS.meta);
  private message = '';
  private page: 'main' | 'keys' = 'main';
  private focus = 0;
  private rows: Row[] = [];
  private capturing = false;
  private readonly touch = isMobileTouch();

  // Scroll state
  private scrollY = 0;
  private maxScrollY = 0;
  private contentHeight = 0;

  // Layout constants
  static readonly PANEL_X = 36;
  static readonly PANEL_Y = 16;
  static readonly PANEL_W = 408;
  static readonly PANEL_H = 238;
  static readonly INNER_X = 44;
  static readonly INNER_Y = 52;
  static readonly INNER_W = 360;
  static readonly INNER_H = 170;
  static readonly ROW_H = 28;
  static readonly SECTION_GAP = 12;
  static readonly SECTION_HEADER_H = 20;
  static readonly PAD = LAYOUT.pad; // 8px

  constructor(
    private game: Services,
    private onBack: () => void,
    private onSave?: () => void | Promise<string | void>,
  ) {
    super();
    // Mask for scrolling content
    this.maskGfx.rect(
      SettingsView.PANEL_X + 8,
      SettingsView.PANEL_Y + 36,
      SettingsView.PANEL_W - 16,
      SettingsView.PANEL_H - 52,
    ).fill({ color: 0xffffff });
    this.content.mask = this.maskGfx;

    this.addChild(this.panel, this.titleText, this.content, this.hintText, this.maskGfx);
    this.titleText.anchor.set(0.5, 0);
    this.titleText.position.set(INTERNAL_W / 2, 27);
    this.hintText.anchor.set(0.5, 0);
    this.hintText.position.set(INTERNAL_W / 2, INTERNAL_H - 24);
    this.rebuild();
  }

  private get s(): Settings {
    return this.game.settings.value;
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
    this.focus = Math.min(this.focus, Math.max(0, this.rows.length - 1));
    this.content.removeChildren().forEach((c) => c.destroy({ children: true }));

    drawPanel(this.panel, SettingsView.PANEL_X, SettingsView.PANEL_Y, SettingsView.PANEL_W, SettingsView.PANEL_H, { accent: true });

    this.titleText.text = this.page === 'main' ? 'Pengaturan' : 'Petakan Ulang Tombol';
    this.hintText.text =
      this.page === 'main'
        ? this.touch
          ? 'Joystick pilih · kiri/kanan ubah · Interaksi konfirmasi · Jeda kembali'
          : '↑↓ pilih · ←→ ubah · Enter/klik konfirmasi · Esc kembali'
        : '↑↓ pilih aksi · Enter/klik untuk merekam tombol · Esc batal';

    if (this.page === 'main') {
      const s = this.s;
      const rows: Row[] = [
        { label: 'AUDIO', value: '', section: 'audio' },
        {
          label: 'Volume Musik',
          value: `${s.musicVolume}`,
          left: () => void this.applySettings({ ...this.s, musicVolume: Math.max(0, this.s.musicVolume - 5) }),
          right: () => void this.applySettings({ ...this.s, musicVolume: Math.min(100, this.s.musicVolume + 5) }),
          action: 'musicVolume',
        },
        {
          label: 'Volume SFX',
          value: `${s.sfxVolume}`,
          left: () => void this.applySettings({ ...this.s, sfxVolume: Math.max(0, this.s.sfxVolume - 5) }),
          right: () => void this.applySettings({ ...this.s, sfxVolume: Math.min(100, this.s.sfxVolume + 5) }),
          action: 'sfxVolume',
        },
        { label: 'TAMPILAN', value: '', section: 'display' },
        {
          label: 'Guncangan Layar',
          value: s.reduceScreenShake ? 'Dikurangi' : 'Normal',
          left: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          right: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          activate: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          action: 'screenShake',
        },
        { label: 'KONTROL', value: '', section: 'controls' },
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
        { label: 'TINDAKAN', value: '', section: 'actions' },
        {
          label: 'Simpan',
          value: '',
          activate: () => {
            this.onSave?.();
            this.message = 'Pengaturan disimpan.';
            this.rebuild();
          },
          action: 'save',
        },
        {
          label: 'Kembali ke Default',
          value: '',
          activate: () => {
            this.message = 'Pengaturan dikembalikan ke default.';
            void this.applySettings(defaultSettings());
          },
          action: 'reset',
        },
        {
          label: 'Kembali',
          value: '',
          activate: () => this.onBack(),
          action: 'back',
        },
      ];
      this.rows = rows;
    } else {
      this.rows = [
        { label: 'PETAKAN ULANG TOMBOL', value: '', section: 'keys' },
        ...INPUT_ACTIONS.map((action) => ({
          label: actionLabel(action),
          value: this.s.bindings[action].map(keyLabel).join(' / '),
          activate: () => void this.beginCapture(action),
          action: `bind_${action}`,
        })),
        {
          label: 'Kembali',
          value: '',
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

    this.renderRows();
  }

  private renderRows(): void {
    const startX = SettingsView.INNER_X;
    const startY = SettingsView.INNER_Y;
    let y = 0;

    this.rows.forEach((row, i) => {
      const focused = i === this.focus;

      if (row.section) {
        // Section header
        const headerBg = new Graphics();
        headerBg
          .rect(startX - 4, y, SettingsView.INNER_W + 8, SettingsView.SECTION_HEADER_H)
          .fill({ color: COLORS.surface, alpha: 0.95 });
        this.content.addChild(headerBg);

        const headerText = makeText(row.label.toUpperCase(), 'micro', COLORS.meta);
        headerText.position.set(startX + 4, y + 3);
        this.content.addChild(headerText);

        y += SettingsView.SECTION_HEADER_H + 4;
        if (row.section !== 'actions') {
          y += 4; // Extra gap after section header
        }
      } else {
        // Row background
        const bg = new Graphics();
        const bgColor = focused ? COLORS.accent : COLORS.surfaceAlt;
        const bgAlpha = focused ? 0.95 : 0.6;
        const borderColor = focused ? COLORS.accent : COLORS.borderMuted;
        const borderWidth = focused ? 2 : 1;

        bg
          .rect(startX - 8, y - 2, SettingsView.INNER_W + 16, SettingsView.ROW_H + 4)
          .fill({ color: bgColor, alpha: bgAlpha });
        bg
          .rect(startX - 8, y - 2, SettingsView.INNER_W + 16, SettingsView.ROW_H + 4)
          .stroke({ width: borderWidth, color: borderColor, alpha: focused ? 1 : 0.8 });
        this.content.addChild(bg);

        // Label
        const label = makeText(row.label, 'body', focused ? COLORS.onAccent : COLORS.fg);
        label.position.set(startX + 4, y + 5);
        this.content.addChild(label);

        // Value
        if (row.value) {
          const val = makeText(row.value, 'meta', focused ? COLORS.onAccent : COLORS.accent);
          val.anchor.set(1, 0);
          val.position.set(startX + SettingsView.INNER_W - 4, y + 5);
          this.content.addChild(val);
        }

        // Arrow hint for adjustable values (no activate, has left/right)
        if (row.left && row.right && !row.activate) {
          const hint = makeText('◀ ▶', 'micro', focused ? COLORS.onAccent : COLORS.meta);
          hint.anchor.set(1, 0);
          hint.position.set(startX + SettingsView.INNER_W - 4, y + 5);
          this.content.addChild(hint);
        }

        // Clickable area
        const hit = new Button('', () => {
          this.focus = i;
          row.activate?.();
        }, { w: SettingsView.INNER_W + 16, h: SettingsView.ROW_H + 4 });
        hit.position.set(startX - 8, y - 2);
        hit.alpha = 0.001;
        this.content.addChild(hit);

        y += SettingsView.ROW_H;
      }
    });

    this.contentHeight = y + 20;
    this.maxScrollY = Math.max(0, this.contentHeight - SettingsView.INNER_H);
    this.scrollY = Math.min(this.scrollY, this.maxScrollY);

    // Position content with scroll offset
    this.content.position.set(0, startY - this.scrollY);

    // Message (below scroll area, inside panel)
    if (this.message) {
      const msg = makeText(this.message, 'micro', COLORS.accent, SettingsView.INNER_W, 'center');
      msg.anchor.set(0.5, 0);
      msg.position.set(INTERNAL_W / 2, SettingsView.INNER_Y + SettingsView.INNER_H + 14);
      this.content.addChild(msg);
    }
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

    let changed = false;
    if (input.wasPressed('move_up')) {
      this.focus = (this.focus - 1 + this.rows.length) % this.rows.length;
      this.game.audio.playSfx('sfx_ui');
      this.scrollY = this.clampScrollY();
      changed = true;
    } else if (input.wasPressed('move_down')) {
      this.focus = (this.focus + 1) % this.rows.length;
      this.game.audio.playSfx('sfx_ui');
      this.scrollY = this.clampScrollY();
      changed = true;
    } else if (input.wasPressed('move_left')) {
      this.rows[this.focus]?.left?.();
      changed = true;
    } else if (input.wasPressed('move_right')) {
      this.rows[this.focus]?.right?.();
      changed = true;
    } else if (input.wasPressed('interact')) {
      this.rows[this.focus]?.activate?.();
      changed = true;
    }

    if (changed) {
      this.ensureFocusVisible();
      this.rebuild();
    }
  }

  private clampScrollY(): number {
    return Math.min(this.maxScrollY, Math.max(0, this.scrollY));
  }

  private ensureFocusVisible(): void {
    const startX = SettingsView.INNER_X;
    const startY = SettingsView.INNER_Y;
    const focusScreenY = startY + 32 + this.focus * (SettingsView.ROW_H + 4); // 32 offset for potential header

    if (focusScreenY < startY + 32) {
      // Focus is above visible area
      // Find the actual row Y by counting rows before focus
      let rowY = 0;
      for (let i = 0; i < this.focus; i++) {
        const r = this.rows[i];
        if (r?.section) {
          rowY += SettingsView.SECTION_HEADER_H + 8;
        } else {
          rowY += SettingsView.ROW_H;
        }
      }
      this.scrollY = Math.max(0, rowY + startY - 32 - 8);
    } else if (focusScreenY > startY + SettingsView.INNER_H) {
      // Focus is below visible area
      let rowY = 0;
      for (let i = 0; i <= this.focus; i++) {
        const r = this.rows[i];
        if (r?.section) {
          rowY += SettingsView.SECTION_HEADER_H + 8;
        } else {
          rowY += SettingsView.ROW_H;
        }
      }
      this.scrollY = Math.max(0, rowY + this.scrollY - (startY + SettingsView.INNER_H));
    }

    this.scrollY = this.clampScrollY();
  }
}