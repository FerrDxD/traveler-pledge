// Tampilan pengaturan: volume musik/SFX, kurangi guncangan layar, remap tombol, reset, simpan.
// Scrollable dengan pinned section headers.
import { Container, Graphics, TextStyle } from 'pixi.js';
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
  action?: string;
}

interface SectionInfo {
  name: string;
  startIdx: number;
  y: number;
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
  private viewportH = 0;
  private pinnedSections: SectionInfo[] = [];
  private pinnedContainer = new Container();

  constructor(
    private game: Services,
    private onBack: () => void,
    private onSave?: () => void | Promise<string | void>,
  ) {
    super();
    // Mask for scrolling content
    this.maskGfx.rect(0, 0, INTERNAL_W, INTERNAL_H);
    this.content.mask = this.maskGfx;

    this.addChild(this.panel, this.titleText, this.content, this.pinnedContainer, this.hintText, this.maskGfx);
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
    this.pinnedContainer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const panelX = 60;
    const panelY = 44;
    const panelW = INTERNAL_W - 120;
    const panelH = INTERNAL_H - 88;
    drawPanel(this.panel, panelX, panelY, panelW, panelH, { accent: true });

    // Update mask to panel inner area
    this.maskGfx.clear();
    this.maskGfx.rect(panelX + 8, panelY + 36, panelW - 16, panelH - 52).fill({ color: 0xffffff });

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
        { label: 'Audio', value: '', section: 'audio' },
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
        { label: 'Tampilan', value: '', section: 'display' },
        {
          label: 'Guncangan Layar',
          value: s.reduceScreenShake ? 'Dikurangi' : 'Normal',
          left: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          right: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          activate: () => void this.applySettings({ ...this.s, reduceScreenShake: !this.s.reduceScreenShake }),
          action: 'screenShake',
        },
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
                  this.scrollY = 0;
                  this.rebuild();
                },
                action: 'remapKeys',
              },
            ]
          : []),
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
        { label: 'Petakan Ulang Tombol', value: '', section: 'keys' },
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
            this.message = '';
            this.scrollY = 0;
            this.rebuild();
          },
          action: 'back_keys',
        },
      ];
    }

    // Layout constants
    const panelInnerX = panelX + 16;
    const panelInnerY = panelY + 44;
    const panelInnerW = panelW - 32;
    const panelInnerH = panelH - 60;
    const rowH = 36;
    const sectionHeaderH = 28;
    const sectionGap = 8;

    this.viewportH = panelInnerH;
    this.pinnedSections = [];

    let y = 0;
    this.rows.forEach((row, i) => {
      const focused = i === this.focus;

      if (row.section) {
        // Section header
        const sectionName = row.label.toUpperCase();
        this.pinnedSections.push({ name: sectionName, startIdx: i, y });

        const header = new Graphics();
        header.rect(panelInnerX - 8, y, panelInnerW + 16, sectionHeaderH).fill({ color: COLORS.surface, alpha: 0.98 });
        header.rect(panelInnerX - 8, y + sectionHeaderH - 1, panelInnerW + 16, 1).fill({ color: COLORS.borderMuted, alpha: 0.5 });
        this.content.addChild(header);

        const headerText = makeText(sectionName, 'micro', COLORS.meta);
        headerText.position.set(panelInnerX + 4, y + 6);
        this.content.addChild(headerText);

        y += sectionHeaderH + sectionGap;
      } else {
        // Row background
        const bg = new Graphics();
        const bgColor = focused ? COLORS.accent : COLORS.surfaceAlt;
        const bgAlpha = focused ? 0.95 : 0.6;
        const borderColor = focused ? COLORS.accent : COLORS.borderMuted;
        const borderWidth = focused ? 2 : 1;
        bg.rect(panelInnerX - 8, y - 2, panelInnerW + 16, rowH + 4).fill({ color: bgColor, alpha: bgAlpha });
        bg.rect(panelInnerX - 8, y - 2, panelInnerW + 16, rowH + 4).stroke({ width: borderWidth, color: borderColor, alpha: focused ? 1 : 0.8 });
        this.content.addChild(bg);

        // Label
        const label = makeText(row.label, 'body', focused ? COLORS.onAccent : COLORS.fg);
        label.position.set(panelInnerX + 4, y + 8);
        this.content.addChild(label);

        // Value
        if (row.value) {
          const val = makeText(row.value, 'meta', focused ? COLORS.onAccent : COLORS.accent);
          val.anchor.set(1, 0);
          val.position.set(panelInnerX + panelInnerW - 4, y + 8);
          this.content.addChild(val);
        }

        // Arrow hint for adjustable values
        if (row.left && row.right && !row.activate) {
          const hint = makeText('◀ ▶', 'micro', focused ? COLORS.onAccent : COLORS.meta);
          hint.anchor.set(1, 0);
          hint.position.set(panelInnerX + panelInnerW - 4, y + 8);
          this.content.addChild(hint);
        }

        // Clickable area
        const hit = new Button('', () => {
          this.focus = i;
          row.activate?.();
        }, { w: panelInnerW + 16, h: rowH + 4 });
        hit.position.set(panelInnerX - 8, y - 2);
        hit.alpha = 0.001;
        this.content.addChild(hit);

        y += rowH;
      }
    });

    this.contentHeight = y + 20;
    this.maxScrollY = Math.max(0, this.contentHeight - this.viewportH);
    this.scrollY = Math.min(this.scrollY, this.maxScrollY);

    // Position content with scroll offset
    this.content.position.set(0, panelInnerY - this.scrollY);

    // Message (pinned at bottom of viewport, outside scroll)
    if (this.message) {
      const msg = makeText(this.message, 'micro', COLORS.accent, panelInnerW, 'center');
      msg.anchor.set(0.5, 0);
      msg.position.set(INTERNAL_W / 2, panelInnerY + this.viewportH - 28);
      this.content.addChild(msg);
    }

    this.updatePinnedHeaders();
  }

  private updatePinnedHeaders(): void {
    this.pinnedContainer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const panelInnerX = 60 + 8;
    const panelInnerY = 44 + 44;
    const panelInnerW = INTERNAL_W - 120 - 16;

    // Find which section should be pinned (the last section header that has scrolled past the top)
    let pinnedSection: SectionInfo | null = null;
    for (const section of this.pinnedSections) {
      const sectionScreenY = panelInnerY + section.y - this.scrollY;
      if (sectionScreenY <= panelInnerY) {
        pinnedSection = section;
      } else {
        break;
      }
    }

    if (pinnedSection) {
      const header = new Graphics();
      header.rect(panelInnerX - 8, 0, panelInnerW + 16, 32).fill({ color: COLORS.surface, alpha: 1 });
      header.rect(panelInnerX - 8, 31, panelInnerW + 16, 1).fill({ color: COLORS.accent, alpha: 0.6 });
      this.pinnedContainer.addChild(header);

      const headerText = makeText(pinnedSection.name, 'micro', COLORS.accent);
      headerText.position.set(panelInnerX + 4, 6);
      this.pinnedContainer.addChild(headerText);

      this.pinnedContainer.position.set(0, panelInnerY);
    }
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
      this.scrollY = 0;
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
      changed = true;
    } else if (input.wasPressed('move_down')) {
      this.focus = (this.focus + 1) % this.rows.length;
      this.game.audio.playSfx('sfx_ui');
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
      // Scroll to keep focused row visible
      this.ensureFocusVisible();
      this.rebuild();
    }
  }

  private ensureFocusVisible(): void {
    const panelInnerY = 44 + 44;
    const rowH = 36;
    const sectionHeaderH = 28;
    const sectionGap = 8;

    // Calculate Y position of focused row
    let y = 0;
    for (let i = 0; i <= this.focus && i < this.rows.length; i++) {
      const row = this.rows[i];
      if (!row) continue;
      if (row.section) {
        y += sectionHeaderH + sectionGap;
      } else {
        if (i === this.focus) break;
        y += rowH;
      }
    }

    const rowTop = panelInnerY + y - this.scrollY;
    const rowBottom = rowTop + rowH;
    const viewportTop = panelInnerY + 32; // below pinned header
    const viewportBottom = panelInnerY + this.viewportH;

    if (rowTop < viewportTop) {
      this.scrollY = Math.max(0, panelInnerY + y - viewportTop);
    } else if (rowBottom > viewportBottom) {
      this.scrollY = Math.min(this.maxScrollY, panelInnerY + y + rowH - viewportBottom);
    }
    this.scrollY = Math.min(this.scrollY, this.maxScrollY);
  }
}