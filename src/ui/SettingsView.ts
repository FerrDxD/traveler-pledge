// Tampilan pengaturan: volume musik/SFX, kurangi guncangan layar, remap tombol, reset, simpan.
import { Container, Graphics } from 'pixi.js';
import type { Services } from '@/core/Services';
import { INPUT_ACTIONS, actionLabel, keyLabel, type InputAction } from '@/input/bindings';
import { isMobileTouch } from '@/input/TouchInputAdapter';
import { defaultSettings, type Settings } from '@/save/SettingsStore';
import { Button, drawPanel, makeText } from './primitives';
import { COLORS, INTERNAL_H, INTERNAL_W } from './tokens';

interface Row {
  label: string;
  value: string;
  left?: () => void;
  right?: () => void;
  activate?: () => void;
  section?: string;
}

export class SettingsView extends Container {
  private panel = new Graphics();
  private content = new Container();
  private titleText = makeText('Pengaturan', 'display', COLORS.fg);
  private hintText = makeText('', 'micro', COLORS.meta);
  private message = '';
  private page: 'main' | 'keys' = 'main';
  private focus = 0;
  private rows: Row[] = [];
  private capturing = false;
  private readonly touch = isMobileTouch();

  constructor(
    private game: Services,
    private onBack: () => void,
    private onSave?: () => void | Promise<string | void>,
  ) {
    super();
    this.addChild(this.panel, this.titleText, this.content, this.hintText);
    this.titleText.anchor.set(0.5, 0);
    this.titleText.position.set(INTERNAL_W / 2, 16);
    this.hintText.anchor.set(0.5, 0);
    this.hintText.position.set(INTERNAL_W / 2, INTERNAL_H - 16);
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

    const panelX = 60;
    const panelY = 36;
    const panelW = INTERNAL_W - 120;
    const panelH = INTERNAL_H - 72;
    drawPanel(this.panel, panelX, panelY, panelW, panelH, { accent: true });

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
        // Section: Audio
        { label: 'Audio', value: '', section: 'audio' },
        {
          label: 'Volume Musik',
          value: `${s.musicVolume}`,
          left: () => void this.applySettings({ ...this.s, musicVolume: Math.max(0, this.s.musicVolume - 5) }),
          right: () => void this.applySettings({ ...this.s, musicVolume: Math.min(100, this.s.musicVolume + 5) }),
        },
        {
          label: 'Volume SFX',
          value: `${s.sfxVolume}`,
          left: () => void this.applySettings({ ...this.s, sfxVolume: Math.max(0, this.s.sfxVolume - 5) }),
          right: () => void this.applySettings({ ...this.s, sfxVolume: Math.min(100, this.s.sfxVolume + 5) }),
        },
        // Section: Display
        { label: 'Tampilan', value: '', section: 'display' },
        {
          label: 'Guncangan Layar',
          value: s.reduceScreenShake ? 'Dikurangi' : 'Normal',
          left: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          right: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          activate: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
        },
        // Section: Controls
        { label: 'Kontrol', value: '', section: 'controls' },
        ...(!this.touch
          ? [
              {
                label: 'Petakan Ulang Tombol',
                value: 'Ubah ›',
                activate: () => {
                  this.page = 'keys';
                  this.focus = 0;
                  this.message = '';
                  this.rebuild();
                },
              },
            ]
          : []),
        // Section: Actions
        { label: 'Tindakan', value: '', section: 'actions' },
        {
          label: 'Simpan',
          value: '',
          activate: () => {
            const res = this.onSave?.();
            if (res && typeof (res as Promise<unknown>).then === 'function') {
              void (res as Promise<string | void>).then((msg) => {
                if (this.destroyed) return;
                if (typeof msg === 'string' && msg) this.message = msg;
                this.rebuild();
              });
            }
          },
        },
        {
          label: 'Kembali ke Default',
          value: '',
          activate: () => {
            this.message = 'Pengaturan dikembalikan ke default.';
            void this.applySettings(defaultSettings());
          },
        },
        {
          label: 'Kembali',
          value: '',
          activate: () => this.onBack(),
        },
      ];
      this.rows = rows;
    } else {
      this.rows = [
        { label: 'Petakan Ulang Tombol', value: '', section: 'keys' },
        ...INPUT_ACTIONS.map((action) => ({
          label: actionLabel(action),
          value: this.s.bindings[action].map(keyLabel).join(' / '),
          activate: () => void this.beginCapture(action),
        })),
        {
          label: 'Kembali',
          value: '',
          activate: () => {
            this.page = 'main';
            this.focus = 0;
            this.message = '';
            this.rebuild();
          },
        },
      ];
    }

    const startY = 60;
    const rowH = 28;
    const sectionGap = 18;
    const labelX = panelX + 24;
    const valueX = panelX + panelW - 24;
    const rowBgW = panelW - 48;
    const hitH = 26;

    let y = startY;
    this.rows.forEach((row, i) => {
      const focused = i === this.focus;

      // Draw section header
      if (row.section) {
        if (y > startY) y += sectionGap / 2;
        const sectionText = makeText(row.label.toUpperCase(), 'micro', COLORS.meta);
        sectionText.position.set(labelX, y);
        this.content.addChild(sectionText);
        y += 16;
      }

      if (!row.section) {
        const bg = new Graphics();
        const bgColor = focused ? COLORS.accent : COLORS.surfaceAlt;
        const bgAlpha = focused ? 0.95 : 0.6;
        const borderColor = focused ? COLORS.accent : COLORS.borderMuted;
        bg.rect(labelX - 12, y - 2, rowBgW + 24, hitH + 4).fill({ color: bgColor, alpha: bgAlpha });
        bg.rect(labelX - 12, y - 2, rowBgW + 24, hitH + 4).stroke({ width: focused ? 2 : 1, color: borderColor, alpha: focused ? 1 : 0.8 });
        this.content.addChild(bg);

        const label = makeText(row.label, 'body', focused ? COLORS.onAccent : COLORS.fg);
        label.position.set(labelX, y + 5);
        this.content.addChild(label);

        if (row.value) {
          const val = makeText(row.value, 'meta', focused ? COLORS.onAccent : COLORS.accent);
          val.anchor.set(1, 0);
          val.position.set(valueX, y + 5);
          this.content.addChild(val);
        }

        // clickable area
        const hit = new Button('', () => {
          this.focus = i;
          row.activate?.();
        }, { w: rowBgW + 24, h: hitH + 4 });
        hit.position.set(labelX - 12, y - 2);
        hit.alpha = 0.001;
        this.content.addChild(hit);

        y += rowH;
      }
    });

    // message
    if (this.message) {
      y += 12;
      const msg = makeText(this.message, 'micro', COLORS.accent, panelW - 48, 'center');
      msg.anchor.set(0.5, 0);
      msg.position.set(INTERNAL_W / 2, y);
      this.content.addChild(msg);
    }

    this.hintText.position.set(INTERNAL_W / 2, INTERNAL_H - 16);
  }

  private async beginCapture(action: InputAction): Promise<void> {
    if (this.capturing) return;
    this.capturing = true;
    this.message = `Tekan tombol untuk "${actionLabel(action)}"... (Esc batal)`;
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
      this.focus = (this.focus - 1 + this.rows.length) % this.rows.length;
      this.game.audio.playSfx('sfx_ui');
      this.rebuild();
    } else if (input.wasPressed('move_down')) {
      this.focus = (this.focus + 1) % this.rows.length;
      this.game.audio.playSfx('sfx_ui');
      this.rebuild();
    } else if (input.wasPressed('move_left')) {
      this.rows[this.focus]?.left?.();
    } else if (input.wasPressed('move_right')) {
      this.rows[this.focus]?.right?.();
    } else if (input.wasPressed('interact')) {
      this.rows[this.focus]?.activate?.();
    }
  }
}