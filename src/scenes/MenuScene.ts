// Menu utama: Game Baru, Lanjutkan, Pengaturan, Kredit, serta pemilihan 3 slot save.
import { Container, Graphics } from 'pixi.js';
import type { Scene } from '@/core/Scene';
import type { Services } from '@/core/Services';
import type { SaveSummary } from '@/save/schema';
import { SAVE_SLOT_COUNT } from '@/save/LocalSaveRepository';
import { SettingsView } from '@/ui/SettingsView';
import { Button, drawPanel, makeText } from '@/ui/primitives';
import { COLORS, INTERNAL_H, INTERNAL_W } from '@/ui/tokens';

type MenuMode = 'main' | 'slots-new' | 'slots-load' | 'settings' | 'credits';

export class MenuScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = true;

  private bg = new Graphics();
  private panel = new Graphics();
  private title = makeText('A TRAVELER PLEDGE', 'display', COLORS.accent);
  private subtitle = makeText('Demo MVP · 0.1.0', 'micro', COLORS.meta);
  private content = new Container();
  private hint = makeText('↑↓ pilih · E/Enter/klik konfirmasi', 'micro', COLORS.meta);
  private message = makeText('', 'micro', COLORS.danger, 440, 'center');
  private buttons: Button[] = [];
  private focusIdx = 0;
  private mode: MenuMode = 'main';
  private summaries: SaveSummary[] = [];
  private busy = false;
  private settingsView: SettingsView | null = null;
  private slotFocusFrame: Graphics | null = null;
  private dead = false;

  constructor(private game: Services) {
    this.view.addChild(this.bg, this.panel, this.title, this.subtitle, this.content, this.hint, this.message);
    this.title.anchor.set(0.5, 0);
    this.title.position.set(INTERNAL_W / 2, 36);
    this.subtitle.anchor.set(0.5, 0);
    this.subtitle.position.set(INTERNAL_W / 2, 60);
    this.hint.anchor.set(0.5, 0);
    this.hint.position.set(INTERNAL_W / 2, INTERNAL_H - 14);
    this.message.anchor.set(0.5, 0);
    this.message.position.set(INTERNAL_W / 2, INTERNAL_H - 30);
  }

  async enter(): Promise<void> {
    this.mode = 'main';
    this.message.text = '';
    await this.refreshSummaries();
    this.rebuild();
  }

  exit(): void {
    this.dead = true;
    this.content.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (this.settingsView) {
      this.settingsView.destroy({ children: true });
      this.settingsView = null;
    }
    this.view.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  private async refreshSummaries(): Promise<void> {
    try {
      this.summaries = await this.game.save.list();
    } catch {
      this.summaries = [];
    }
  }

  private summaryOf(slot: number): SaveSummary | undefined {
    return this.summaries.find((s) => s.slot === slot);
  }

  private describe(slot: number): string {
    const s = this.summaryOf(slot);
    if (!s) return 'Kosong';
    let area = s.areaId;
    try {
      area = this.game.content.area(s.areaId).name;
    } catch {
      // pakai id
    }
    const mins = Math.floor(s.playTimeSec / 60);
    const secs = String(Math.floor(s.playTimeSec % 60)).padStart(2, '0');
    return `Lv ${s.level} · ${area} · ${mins}:${secs}`;
  }

  private drawBackground(): void {
    const g = this.bg;
    g.clear();
    g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: COLORS.canvas });
    // bintang
    for (let i = 0; i < 46; i++) {
      const x = (i * 97 + 13) % INTERNAL_W;
      const y = (i * 53 + 7) % 110;
      const a = 0.25 + ((i * 37) % 60) / 100;
      g.rect(x, y, 1, 1).fill({ color: i % 5 === 0 ? COLORS.accent : COLORS.fg, alpha: a });
    }
    // bulan
    g.circle(405, 60, 18).fill({ color: COLORS.accent, alpha: 0.16 });
    g.circle(405, 60, 11).fill({ color: COLORS.accent, alpha: 0.5 });
    // perbukitan berlapis
    g.rect(0, 216, INTERNAL_W, 54).fill({ color: COLORS.worldDeep });
    for (let i = 0; i < 9; i++) g.circle(30 + i * 56, 222 + (i % 2) * 8, 34).fill({ color: COLORS.world });
    for (let i = 0; i < 8; i++) g.circle(58 + i * 62, 244, 30).fill({ color: COLORS.worldAlt, alpha: 0.75 });
    // pohon jauh
    for (const [x, h] of [
      [38, 30],
      [88, 22],
      [392, 34],
      [436, 24],
    ] as [number, number][]) {
      g.rect(x - 2, 214 - h, 4, h).fill({ color: COLORS.worldDeep });
      g.rect(x - 10, 206 - h, 20, 14).fill({ color: COLORS.world });
      g.rect(x - 6, 198 - h, 12, 10).fill({ color: COLORS.worldAlt });
    }
  }

  private clearContent(): void {
    this.buttons = [];
    this.slotFocusFrame = null;
    this.panel.clear();
    this.content.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (this.settingsView) {
      if (this.settingsView.parent === this.view) this.view.removeChild(this.settingsView);
      this.settingsView.destroy({ children: true });
      this.settingsView = null;
    }
  }

  private addButton(label: string, onClick: () => void, x: number, y: number, w: number, disabled = false, kind: 'body' | 'meta' | 'micro' = 'body', h?: number): Button {
    const b = new Button(label, onClick, { w, kind, h });
    b.position.set(x, y);
    b.setDisabled(disabled);
    b.on('pointerover', () => {
      const i = this.buttons.indexOf(b);
      if (i >= 0 && i !== this.focusIdx) this.setFocus(i);
    });
    this.buttons.push(b);
    this.content.addChild(b);
    return b;
  }

  private setFocus(i: number): void {
    this.focusIdx = i;
    this.buttons.forEach((b, k) => b.setFocused(k === i));
    this.drawSlotFocusFrame();
  }

  private drawSlotFocusFrame(): void {
    if (!this.slotFocusFrame) return;
    this.slotFocusFrame.clear();
    const b = this.buttons[this.focusIdx];
    if (!b || b.alpha >= 1) return;
    this.slotFocusFrame
      .rect(b.x - 1, b.y - 1, b.buttonWidth + 2, b.buttonHeight + 2)
      .stroke({ width: 1, color: COLORS.accent, alpha: 1 });
  }

  private resetFocus(): void {
    const first = this.buttons.findIndex((b) => !b.disabled);
    this.focusIdx = first >= 0 ? first : 0;
    this.buttons.forEach((b, k) => b.setFocused(k === this.focusIdx));
  }

  private moveFocus(delta: number): void {
    if (this.buttons.length === 0) return;
    let next = this.focusIdx;
    for (let k = 0; k < this.buttons.length; k++) {
      next = (next + delta + this.buttons.length) % this.buttons.length;
      if (!this.buttons[next]!.disabled) break;
    }
    if (next === this.focusIdx) return;
    this.game.audio.playSfx('sfx_ui');
    this.setFocus(next);
  }

  private rebuild(): void {
    this.clearContent();
    this.drawBackground();
    this.message.text = '';
    if (this.mode === 'settings') {
      this.title.visible = false;
      this.subtitle.visible = false;
      this.hint.visible = false;
      this.message.visible = false;
      this.settingsView = new SettingsView(this.game, () => {
        this.mode = 'main';
        this.rebuild();
      });
      this.view.addChild(this.settingsView);
      return;
    }
    this.title.visible = true;
    this.subtitle.visible = true;
    this.hint.visible = true;
    this.message.visible = true;

    if (this.mode === 'main') {
      this.title.text = 'A TRAVELER PLEDGE';
      this.title.style.fill = COLORS.accent;
      this.title.position.set(INTERNAL_W / 2, 34);
      this.subtitle.text = 'Demo MVP · 0.1.0';
      this.subtitle.position.set(INTERNAL_W / 2, 60);
      this.hint.text = '↑↓ pilih · E/Enter/klik konfirmasi';
      this.hint.position.set(INTERNAL_W / 2, INTERNAL_H - 14);
      this.message.position.set(INTERNAL_W / 2, 224);

      // Garis aksen tipis di bawah judul
      this.panel.rect(160, 54, 160, 1).fill({ color: COLORS.borderMuted, alpha: 0.7 });

      // Kartu menu utama berbingkai tegas
      const cardG = new Graphics();
      drawPanel(cardG, 140, 80, 200, 136, { accent: true, alpha: 0.94 });
      this.content.addChild(cardG);

      const anySave = this.summaries.length > 0;
      this.addButton('Game Baru', () => this.openSlots('slots-new'), 156, 94, 168, false, 'body', 22);
      this.addButton('Lanjutkan', () => this.openSlots('slots-load'), 156, 124, 168, !anySave, 'body', 22);
      this.addButton('Pengaturan', () => {
        this.mode = 'settings';
        this.rebuild();
      }, 156, 154, 168, false, 'body', 22);
      this.addButton('Kredit', () => {
        this.mode = 'credits';
        this.rebuild();
      }, 156, 184, 168, false, 'body', 22);
      this.resetFocus();
      return;
    }

    if (this.mode === 'credits') {
      drawPanel(this.panel, 36, 16, 408, 238, { accent: true });
      this.title.text = 'Kredit';
      this.title.style.fill = COLORS.fg;
      this.title.position.set(INTERNAL_W / 2, 25);
      this.subtitle.text = '';
      this.subtitle.visible = false;
      this.hint.text = 'Esc / Enter pada Kembali';
      this.hint.position.set(INTERNAL_W / 2, 256);

      const x = 52;
      const w = 376;
      this.panel.rect(x, 46, w, 1).fill({ color: COLORS.borderMuted, alpha: 0.75 });

      const appTitle = makeText('A Traveler Pledge — Demo MVP 0.1.0', 'meta', COLORS.accent, w, 'center');
      appTitle.anchor.set(0.5, 0);
      appTitle.position.set(INTERNAL_W / 2, 52);
      this.content.addChild(appTitle);

      const cards: { title: string; body: string }[] = [
        {
          title: 'TEKNOLOGI',
          body: 'PixiJS v8 · TypeScript · Vite · Howler.js',
        },
        {
          title: 'ASET & AUDIO',
          body: 'Sprite, tileset, peta, musik & SFX dibuat via scripts/ (tanpa aset pihak ketiga).',
        },
        {
          title: 'TIPOGRAFI',
          body: 'Monospace sistem. Font piksel belum dibundel (A-02).',
        },
      ];

      let cy = 72;
      for (const c of cards) {
        const lbl = makeText(c.title, 'micro', COLORS.meta);
        lbl.position.set(x + 12, cy + 5);

        const body = makeText(c.body, 'micro', COLORS.fg, w - 22);
        body.position.set(x + 12, cy + 17);

        const ch = Math.max(34, Math.ceil(17 + body.height + 6));

        const box = new Graphics();
        box.rect(x, cy, w, ch).fill({ color: COLORS.surfaceAlt, alpha: 0.72 });
        box.rect(x, cy, w, ch).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.8 });
        box.rect(x + 2, cy + 5, 2, ch - 10).fill({ color: COLORS.accent, alpha: 0.7 });
        this.content.addChild(box, lbl, body);

        cy += ch + 6;
      }

      this.addButton('Kembali', () => {
        this.mode = 'main';
        this.rebuild();
      }, 332, 222, 96, false, 'meta', 20);
      this.resetFocus();
      return;
    }

    // slots-new / slots-load
    const isNew = this.mode === 'slots-new';
    drawPanel(this.panel, 36, 16, 408, 238, { accent: true });
    this.title.text = isNew ? 'Game Baru' : 'Lanjutkan';
    this.title.style.fill = COLORS.fg;
    this.title.position.set(INTERNAL_W / 2, 24);
    this.subtitle.text = 'Pilih slot simpanan';
    this.subtitle.position.set(INTERNAL_W / 2, 43);
    this.hint.text = '↑↓ pilih slot · Enter konfirmasi · Impor/Ekspor dengan mouse';
    this.hint.position.set(INTERNAL_W / 2, 256);
    this.message.position.set(INTERNAL_W / 2, 198);

    const x = 52;
    const w = 376;
    const slotW = 272;
    const slotH = 34;
    this.panel.rect(x, 58, w, 1).fill({ color: COLORS.borderMuted, alpha: 0.75 });

    for (let slot = 0; slot < SAVE_SLOT_COUNT; slot++) {
      const has = !!this.summaryOf(slot);
      const y = 70 + slot * 42;
      const disabled = !isNew && !has;

      const b = this.addButton(
        '',
        () => void this.chooseSlot(slot, isNew),
        x,
        y,
        slotW,
        disabled,
        'meta',
        slotH,
      );
      b.alpha = 0.001;

      const card = new Graphics();
      card.rect(x, y, slotW, slotH).fill({
        color: COLORS.surfaceAlt,
        alpha: disabled ? 0.42 : 0.82,
      });
      card.rect(x, y, slotW, slotH).stroke({
        width: 1,
        color: has ? COLORS.border : COLORS.borderMuted,
        alpha: disabled ? 0.45 : 0.9,
      });
      this.content.addChild(card);

      const sLbl = makeText(`SLOT ${slot + 1}`, 'micro', has ? COLORS.accent : COLORS.meta);
      sLbl.position.set(x + 10, y + 5);
      this.content.addChild(sLbl);

      const status = makeText(has ? 'TERISI' : 'KOSONG', 'micro', has ? COLORS.ok : COLORS.meta);
      status.anchor.set(1, 0);
      status.position.set(x + slotW - 10, y + 5);
      this.content.addChild(status);

      const desc = makeText(this.describe(slot), 'meta', disabled ? COLORS.meta : COLORS.fg);
      desc.position.set(x + 10, y + 17);
      this.content.addChild(desc);

      const imp = this.addButton('Impor', () => this.pickImportFile(slot), x + slotW + 6, y, 46, false, 'micro', slotH);
      imp.labelText.anchor.set(0.5);
      const exp = this.addButton('Ekspor', () => void this.exportSlot(slot), x + slotW + 58, y, 46, !has, 'micro', slotH);
      exp.labelText.anchor.set(0.5);
    }

    this.addButton('Kembali', () => {
      this.mode = 'main';
      void this.refreshSummaries().then(() => this.rebuild());
    }, 332, 222, 96, false, 'meta', 20);

    // fokus keyboard hanya pada tombol slot dan Kembali
    this.buttons = this.buttons.filter((b) => b.buttonWidth >= 96);
    this.slotFocusFrame = new Graphics();
    this.content.addChild(this.slotFocusFrame);
    this.resetFocus();
  }

  private openSlots(mode: 'slots-new' | 'slots-load'): void {
    void this.refreshSummaries().then(() => {
      if (this.dead) return;
      this.mode = mode;
      this.rebuild();
    });
  }

  private async chooseSlot(slot: number, isNew: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.game.audio.playSfx('sfx_confirm');
    try {
      if (isNew) await this.game.startNewGame(slot);
      else await this.game.loadGame(slot);
    } catch (e) {
      if (!this.dead) {
        this.message.text = e instanceof Error ? e.message : 'Gagal memuat slot.';
        this.message.visible = true;
      }
    } finally {
      this.busy = false;
    }
  }

  private pickImportFile(slot: number): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        input.remove();
        return;
      }
      void file.text().then(async (text) => {
        try {
          await this.game.save.importJson(slot, text);
          this.message.style.fill = COLORS.ok;
          this.message.text = `Impor berhasil ke Slot ${slot + 1}.`;
        } catch (e) {
          this.message.style.fill = COLORS.danger;
          this.message.text = `Impor gagal: ${e instanceof Error ? e.message : 'berkas tidak valid'}`;
        }
        await this.refreshSummaries();
        input.remove();
        if (!this.dead) {
          const msg = this.message.text;
          const color = this.message.style.fill as number;
          this.rebuild();
          this.message.text = msg;
          this.message.style.fill = color;
          this.message.visible = true;
        }
      });
    });
    document.body.appendChild(input);
    input.click();
  }

  private async exportSlot(slot: number): Promise<void> {
    try {
      const json = await this.game.save.exportJson(slot);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `atp-save-slot-${slot + 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      this.message.style.fill = COLORS.ok;
      this.message.text = `Slot ${slot + 1} diekspor.`;
    } catch (e) {
      this.message.style.fill = COLORS.danger;
      this.message.text = `Ekspor gagal: ${e instanceof Error ? e.message : 'slot kosong'}`;
    }
    if (!this.dead) {
      this.message.visible = true;
      // rebuild menghapus pesan; pulihkan setelahnya
      const msg = this.message.text;
      const color = this.message.style.fill as number;
      this.rebuild();
      this.message.text = msg;
      this.message.style.fill = color;
      this.message.visible = true;
    }
  }

  update(dtSec: number): void {
    if (this.mode === 'settings') {
      if (this.settingsView) {
        if (this.game.input.capturing) return;
        if (this.game.input.wasPressed('pause')) {
          if (!this.settingsView.handleBack()) {
            this.mode = 'main';
            this.rebuild();
          }
          return;
        }
        this.settingsView.update(dtSec);
      }
      return;
    }
    if (this.busy) return;
    const input = this.game.input;
    if (input.wasPressed('pause') && this.mode !== 'main') {
      this.mode = 'main';
      void this.refreshSummaries().then(() => {
        if (!this.dead) this.rebuild();
      });
      return;
    }
    if (input.wasPressed('move_up')) this.moveFocus(-1);
    else if (input.wasPressed('move_down')) this.moveFocus(1);
    else if (input.wasPressed('interact')) {
      const b = this.buttons[this.focusIdx];
      if (b) {
        if (!b.disabled) this.game.audio.playSfx('sfx_ui');
        b.click();
      }
    }
    // menjaga pesan tetap terlihat setelah rebuild
    if (this.message.text && !this.message.visible) this.message.visible = true;
  }
}
