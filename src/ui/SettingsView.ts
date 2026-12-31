// Tampilan pengaturan: volume musik/SFX, kurangi guncangan layar, remap tombol, reset.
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
    drawPanel(this.panel, 40, 36, 400, 206, { accent: true });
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
        {
          label: 'Guncangan Layar',
          value: s.reduceScreenShake ? 'Dikurangi' : 'Normal',
          left: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          right: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          activate: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
        },
      ];
      // remap butuh tombol keyboard, jadi dilewati di perangkat sentuh
      if (!this.touch) {
        rows.push({
          label: 'Petakan Ulang Tombol',
          value: 'Ubah ›',
          activate: () => {
            this.page = 'keys';
            this.focus = 0;
            this.message = '';
            this.rebuild();
          },
        });
      }
      rows.push(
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
      );
      this.rows = rows;
      this.hintText.position.set(INTERNAL_W / 2, INTERNAL_H - 16);
    } else {
      this.rows = INPUT_ACTIONS.map((action) => ({
        label: actionLabel(action),
        value: this.s.bindings[action].map(keyLabel).join(' / '),
        activate: () => void this.beginCapture(action),
      }));
      this.rows.push({
        label: 'Kembali',
        value: '',
        activate: () => {
          this.page = 'main';
          this.focus = 0;
          this.message = '';
          this.rebuild();
        },
      });
    }

    const startY = 58;
    const rowH = this.page === 'main' ? 24 : 13.5;
    this.rows.forEach((row, i) => {
      const focused = i === this.focus;
      const y = startY + i * rowH;
      const g = new Graphics();
      g.rect(54, y, 372, Math.min(rowH - 2, 20)).fill({ color: focused ? COLORS.accent : COLORS.surfaceAlt, alpha: focused ? 0.95 : 0.75 });
      g.rect(54, y, 372, Math.min(rowH - 2, 20)).stroke({ width: 1, color: focused ? COLORS.accent : COLORS.borderMuted, alpha: 0.9 });
      this.content.addChild(g);
      const label = makeText(row.label, this.page === 'main' ? 'body' : 'meta', focused ? COLORS.onAccent : COLORS.fg);
      label.position.set(62, y + (this.page === 'main' ? 4 : 1));
      if (this.page === 'keys') label.scale.set(0.8);
      this.content.addChild(label);
      if (row.value) {
        const val = makeText(row.value, this.page === 'main' ? 'meta' : 'micro', focused ? COLORS.onAccent : COLORS.accent);
        val.anchor.set(1, 0);
        val.position.set(418, y + (this.page === 'main' ? 5 : 2));
        this.content.addChild(val);
      }
      // area klik per baris
      const hit = new Button('', () => {
        this.focus = i;
        row.activate?.();
      }, { w: 372, h: Math.min(rowH - 2, 20) });
      hit.position.set(54, y);
      hit.alpha = 0.001;
      this.content.addChild(hit);
    });
    if (this.message) {
      const msg = makeText(this.message, 'micro', COLORS.accent, 380, 'center');
      msg.anchor.set(0.5, 0);
      msg.position.set(INTERNAL_W / 2, this.page === 'keys' ? 240 : 224);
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
