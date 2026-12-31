// Panel overlay: menu jeda, tas, quest log, jurnal, api unggun, dan layar game over.
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { WorldScene } from '@/scenes/WorldScene';
import { Button, drawPanel, makeText, measureTextWidth } from './primitives';
import { paginateLines, wrapNoteText } from './noteLayout';
import { SettingsView } from './SettingsView';
import { COLORS, INTERNAL_H, INTERNAL_W } from './tokens';

export type PauseMode = 'menu' | 'bag' | 'equipment' | 'quest' | 'journal' | 'campfire' | 'settings' | 'skills';

export class PausePanel extends Container {
  private g = new Graphics();
  private content = new Container();
  private titleText: Text;
  private messageText: Text;
  private hintText: Text;
  private buttons: Button[] = [];
  private focusIdx = 0;
  private mode: PauseMode;
  private returnMode: PauseMode | 'close' = 'menu';
  private message = '';
  private bagSel = 0;
  private journalSel = 0;
  private journalPage = 0;
  private journalPageCount = 1;
  private equipSelSlot: 'weapon' | 'armor' = 'weapon';
  private questSel = 0;
  private settingsView: SettingsView | null = null;
  private busy = false;

  constructor(
    private world: WorldScene,
    initialMode: PauseMode = 'menu',
    direct = false,
  ) {
    super();
    this.mode = initialMode;
    this.returnMode = direct && initialMode !== 'menu' ? 'close' : 'menu';
    this.titleText = makeText('', 'display', COLORS.fg);
    this.titleText.anchor.set(0.5, 0);
    this.titleText.position.set(INTERNAL_W / 2, 27);
    this.messageText = makeText('', 'meta', COLORS.accent, 360, 'center');
    this.messageText.anchor.set(0.5, 0);
    this.messageText.position.set(INTERNAL_W / 2, 228);
    this.hintText = makeText('', 'micro', COLORS.meta);
    this.hintText.anchor.set(0.5, 0);
    this.hintText.position.set(INTERNAL_W / 2, 255);
    this.addChild(this.g, this.titleText, this.content, this.messageText, this.hintText);
    this.rebuild();
  }

  private get game() {
    return this.world.game;
  }

  private clearButtons(): void {
    this.buttons = [];
    this.content.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (this.settingsView) {
      if (this.settingsView.parent === this) this.removeChild(this.settingsView);
      this.settingsView.destroy({ children: true });
      this.settingsView = null;
    }
  }

  private addButton(
    label: string,
    onClick: () => void,
    x: number,
    y: number,
    w: number,
    disabled = false,
    h = 20,
  ): Button {
    const b = new Button(label, onClick, { w, h, kind: 'meta' });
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
  }

  private resetFocus(): void {
    this.focusIdx = 0;
    const firstEnabled = this.buttons.findIndex((b) => !b.disabled);
    for (let attempt = 0; attempt < this.buttons.length; attempt++) {
      const idx = (firstEnabled + attempt) % this.buttons.length;
      if (idx >= 0 && !this.buttons[idx]!.disabled) {
        this.focusIdx = idx;
        break;
      }
    }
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

  private switchMode(next: PauseMode): void {
    this.mode = next;
    this.message = '';
    this.focusIdx = 0;
    this.rebuild();
  }

  private rebuild(): void {
    this.clearButtons();
    this.world.syncTouchSlots();
    drawPanel(this.g, 36, 16, 408, 238, { accent: true });
    this.messageText.text = this.message;
    this.messageText.visible = !!this.message;
    if (this.mode === 'settings') {
      this.titleText.text = '';
      this.hintText.text = '';
      this.settingsView = new SettingsView(this.game, () => {
        this.mode = 'menu';
        this.rebuild();
      });
      this.addChild(this.settingsView);
      return;
    }

    if (this.mode === 'skills') {
      this.titleText.text = '';
      this.hintText.text = '';
      this.renderSkillsDossier();
    }

    this.hintText.text = '↑↓ pilih · E/Enter konfirmasi · Esc kembali';

    if (this.mode === 'menu') {
      this.titleText.text = 'Jeda';
      const area = this.game.content.area(this.world.player.areaId).name;
      const info = makeText(
        `${area} · Lv ${this.world.player.level} · HP ${this.world.player.hp}/${this.world.player.maxHp()}`,
        'micro',
        COLORS.meta,
      );
      info.anchor.set(0.5, 0);
      info.position.set(INTERNAL_W / 2, 48);
      this.content.addChild(info);
      const items: { label: string; run: () => void }[] = [
        { label: 'Lanjutkan', run: () => this.world.closeOverlay() },
        { label: 'Tas', run: () => this.switchMode('bag') },
        { label: 'Kemampuan', run: () => this.switchMode('skills') },
        { label: 'Quest Log', run: () => this.switchMode('quest') },
        { label: 'Jurnal', run: () => this.switchMode('journal') },
        {
          label: 'Simpan',
          run: () => {
            if (this.busy) return;
            this.busy = true;
            void this.world
              .manualSave()
              .then((msg) => {
                if (this.destroyed) return;
                this.message = msg;
                this.rebuild();
              })
              .finally(() => {
                this.busy = false;
              });
          },
        },
        { label: 'Peralatan', run: () => this.switchMode('equipment') },
        {
          label: 'Pengaturan',
          run: () => {
            this.returnMode = 'menu';
            this.switchMode('settings');
          },
        },
        { label: 'Keluar ke Menu', run: () => void this.game.goMenu() },
      ];
      items.forEach((it, i) => this.addButton(it.label, it.run, 160, 64 + i * 21, 160));
      this.resetFocus();
      return;
    }

    if (this.mode === 'bag') {
      this.titleText.text = 'Tas Regara';
      const bag = this.world.bag;
      if (bag.slots[this.bagSel] === null) {
        const alt = bag.slots.findIndex((s) => s !== null);
        this.bagSel = alt >= 0 ? alt : 0;
      }
      const slot = bag.slots[this.bagSel];
      for (let i = 0; i < 3; i++) {
        const s = bag.slots[i];
        const label = s ? `Slot ${i + 1}: ${this.game.content.item(s.itemId).name} x${s.qty}` : `Slot ${i + 1}: kosong`;
        const b = this.addButton(
          label,
          () => {
            this.bagSel = i;
            this.message = '';
            this.rebuild();
          },
          48,
          62 + i * 34,
          200,
          !s,
          30,
        );
        if (i === this.bagSel) b.setFocused(true);
      }
      // detail item terpilih (Graphics tersendiri: drawPanel selalu clear kanvasnya)
      const dx = 260;
      const detailBox = new Graphics();
      drawPanel(detailBox, dx, 62, 168, 104, { fill: COLORS.surfaceAlt, border: COLORS.borderMuted, alpha: 0.9 });
      this.content.addChild(detailBox);
      if (slot) {
        const item = this.game.content.item(slot.itemId);
        const name = makeText(item.name, 'meta', COLORS.accent, 156);
        name.position.set(dx + 8, 70);
        this.content.addChild(name);
        const qty = makeText(`Jumlah ${slot.qty}/${item.stackMax}`, 'micro', COLORS.meta);
        qty.position.set(dx + 8, 88);
        this.content.addChild(qty);
        const desc = makeText(item.description, 'micro', COLORS.fg, 156);
        desc.position.set(dx + 8, 104);
        this.content.addChild(desc);
      } else {
        const empty = makeText('Pilih slot untuk melihat detail.', 'micro', COLORS.meta, 156);
        empty.position.set(dx + 8, 70);
        this.content.addChild(empty);
      }
      const itemDef = slot ? this.game.content.item(slot.itemId) : null;
      const canUse = !!itemDef?.use && itemDef.use.length > 0;
      this.addButton(
        'Pakai',
        () => {
          const msg = this.world.useBagItem(this.bagSel);
          this.message = msg;
          this.rebuild();
        },
        48,
        186,
        120,
        !canUse,
        22,
      );
      this.addButton(
        'Buang 1',
        () => {
          const msg = this.world.discardBagItem(this.bagSel);
          this.message = msg;
          this.rebuild();
        },
        176,
        186,
        120,
        !slot,
        22,
      );
      this.addButton('Tutup', () => (this.returnMode === 'menu' ? this.switchMode('menu') : this.world.closeOverlay()), 304, 186, 120, false, 22);
      this.setFocus(this.buttons.findIndex((b) => !b.disabled));
      return;
    }

    if (this.mode === 'equipment') {
      this.titleText.text = 'Peralatan';
      const owned = this.world.ownedEquipmentIds();
      const slotDefs = [
        { slot: 'weapon', label: 'Senjata' },
        { slot: 'armor', label: 'Zirah' },
      ] as const;
      // kolom kiri: slot yang sedang dipakai (klik untuk memilih slot)
      for (let i = 0; i < slotDefs.length; i++) {
        const s = slotDefs[i]!;
        const equippedId = s.slot === 'weapon' ? this.world.equipment.weapon : this.world.equipment.armor;
        const eqDef = equippedId ? this.game.content.equipmentList.find((d) => d.id === equippedId) : undefined;
        const b = this.addButton(
          `${s.label}: ${eqDef?.name ?? '—'}`,
          () => {
            this.equipSelSlot = s.slot;
            this.message = '';
            this.rebuild();
          },
          48,
          62 + i * 36,
          200,
          false,
          30,
        );
        if (this.equipSelSlot === s.slot) b.setFocused(true);
      }
      // kolom kanan: daftar equipment yang tersedia untuk slot terpilih
      const dx = 260;
      const sel = slotDefs.find((s) => s.slot === this.equipSelSlot)!;
      const head = makeText(`${sel.label} tersedia`, 'micro', COLORS.meta);
      head.position.set(dx, 62);
      this.content.addChild(head);
      const equippedId = sel.slot === 'weapon' ? this.world.equipment.weapon : this.world.equipment.armor;
      const avail = this.game.content.equipmentList.filter((d) => d.slot === sel.slot && owned.has(d.id));
      if (avail.length === 0) {
        const none = makeText('Belum ada yang dimiliki.', 'micro', COLORS.meta, 160);
        none.position.set(dx, 84);
        this.content.addChild(none);
      }
      avail.forEach((d, i) => {
        const equipped = equippedId === d.id;
        const bonus = d.slot === 'weapon' ? d.atk ?? 0 : d.def ?? 0;
        const statLabel = d.slot === 'weapon' ? `ATK +${bonus}` : `DEF +${bonus}`;
        this.addButton(
          `${equipped ? '◆ ' : '○ '}${d.name} (${statLabel})`,
          () => {
            this.message = this.world.equipEquipment(sel.slot, d.id);
            this.rebuild();
          },
          dx,
          78 + i * 34,
          168,
          equipped,
          30,
        );
      });
      const selDef = avail.find((d) => d.id === equippedId);
      if (selDef) {
        const desc = makeText(selDef.description, 'micro', COLORS.meta, 160);
        desc.position.set(dx, 84 + avail.length * 34);
        this.content.addChild(desc);
      }
      this.addButton('Tutup', () => (this.returnMode === 'menu' ? this.switchMode('menu') : this.world.closeOverlay()), 304, 186, 120, false, 22);
      this.setFocus(this.equipSelSlot === 'weapon' ? 0 : 1);
      return;
    }

    if (this.mode === 'quest') {
      this.titleText.text = 'Quest Log';
      const active = this.world.questLog.activeViews();
      const done = this.world.questLog.doneViews();
      if (active.length === 0) {
        const none = makeText('Tidak ada quest aktif. Bicara dengan Master Guild.', 'meta', COLORS.meta, 370, 'center');
        none.anchor.set(0.5, 0);
        none.position.set(INTERNAL_W / 2, 100);
        this.content.addChild(none);
      } else {
        this.questSel = ((this.questSel % active.length) + active.length) % active.length;
        const q = active[this.questSel]!;
        const counter = makeText(`${this.questSel + 1}/${active.length}`, 'micro', COLORS.meta);
        counter.anchor.set(1, 0);
        counter.position.set(432, 52);
        this.content.addChild(counter);
        const title = makeText(`◆ ${q.def.title}`, 'meta', COLORS.accent);
        title.position.set(52, 54);
        this.content.addChild(title);
        const desc = makeText(q.def.description, 'micro', COLORS.meta, 372);
        desc.position.set(52, 74);
        this.content.addChild(desc);
        let y = 102;
        q.def.objectives.forEach((obj, i) => {
          const cur = q.progress[i] ?? 0;
          const need = q.required[i] ?? 1;
          const ok = cur >= need;
          const label = obj.label ? obj.label : obj.type;
          const line = makeText(`${ok ? '✓' : '○'} ${label}  (${Math.min(cur, need)}/${need})`, 'micro', ok ? COLORS.ok : COLORS.fg);
          line.position.set(52, y);
          this.content.addChild(line);
          const frac = need > 0 ? Math.min(1, cur / need) : 0;
          this.g.rect(52, y + 15, 120, 3).fill({ color: COLORS.borderMuted, alpha: 0.6 });
          if (frac > 0) this.g.rect(52, y + 15, 120 * frac, 3).fill({ color: ok ? COLORS.ok : COLORS.accent });
          y += 22;
        });
        if (done.length > 0) {
          const d = makeText(`Quest selesai: ${done.length}`, 'micro', COLORS.meta);
          d.position.set(52, 196);
          this.content.addChild(d);
        }
      }
      this.addButton('◀ Sebelumnya', () => {
        this.questSel--;
        this.rebuild();
      }, 48, 224, 112, active.length < 2, 18);
      this.addButton('Berikutnya ▶', () => {
        this.questSel++;
        this.rebuild();
      }, 168, 224, 118, active.length < 2, 18);
      this.addButton('Tutup', () => this.switchMode('menu'), 344, 224, 96, false, 18);
      this.resetFocus();
      this.messageText.visible = false;
      return;
    }

    if (this.mode === 'journal') {
      this.titleText.text = 'Jurnal';
      this.hintText.text = '←→ pilih · ↑↓ halaman · E/Enter · Esc';
      const notes = this.world.journal.collected;
      const initial = this.world.journalInitialNote;
      if (initial) {
        const idx = notes.indexOf(initial);
        if (idx >= 0) {
          this.journalSel = idx;
          this.journalPage = 0;
        }
        this.world.journalInitialNote = null;
      }
      const total = this.game.content.notes.length;
      // Grid konten jurnal: padding kiri/kanan 18px dari panel (36..444).
      const colX = 54;
      const colW = 372;
      // Baris meta: posisi catatan (kiri) dan progres koleksi (kanan).
      const progress = makeText(`${notes.length}/${total} terkumpul`, 'micro', COLORS.meta);
      progress.anchor.set(1, 0);
      progress.position.set(colX + colW, 48);
      this.content.addChild(progress);
      if (notes.length === 0) {
        this.journalPageCount = 1;
        const none = makeText('Belum ada catatan yang terkumpul.', 'meta', COLORS.meta, colW, 'center');
        none.anchor.set(0.5, 0);
        none.position.set(INTERNAL_W / 2, 110);
        this.content.addChild(none);
      } else {
        this.journalSel = ((this.journalSel % notes.length) + notes.length) % notes.length;
        const position = makeText(`Catatan ${this.journalSel + 1}/${notes.length}`, 'micro', COLORS.meta);
        position.position.set(colX, 48);
        this.content.addChild(position);

        const noteId = notes[this.journalSel]!;
        const note = this.game.content.note(noteId);

        // Judul catatan: aksen, boleh membungkus bila panjang, lalu garis pemisah tipis.
        const titleLines = wrapNoteText(note.title, colW, (s) => measureTextWidth(s, 'meta'));
        const titleY = 64;
        const title = makeText(titleLines.join('\n'), 'meta', COLORS.accent);
        title.position.set(colX, titleY);
        this.content.addChild(title);
        const sepY = titleY + titleLines.length * 16 + 3;
        this.g.rect(colX, sepY, colW, 1).fill({ color: COLORS.borderMuted, alpha: 0.8 });

        // Isi catatan: baris dibungkus manual agar jumlah baris per halaman pasti, tidak overlap footer.
        const bodyTop = sepY + 7;
        const bodyBottom = 214;
        const lineHeight = 14;
        const linesPerPage = Math.max(1, Math.floor((bodyBottom - bodyTop) / lineHeight));
        const bodyLines = wrapNoteText(note.text, colW, (s) => measureTextWidth(s, 'micro'));
        const pages = paginateLines(bodyLines, linesPerPage);
        this.journalPageCount = pages.length;
        this.journalPage = Math.min(Math.max(0, this.journalPage), pages.length - 1);
        const body = makeText(pages[this.journalPage]!.join('\n'), 'micro', COLORS.fg);
        body.position.set(colX, bodyTop);
        this.content.addChild(body);
        if (pages.length > 1) {
          const pageInfo = makeText(
            `${this.journalPage + 1}/${pages.length}`,
            'micro',
            COLORS.meta,
            undefined,
            'center',
          );
          pageInfo.anchor.set(0.5, 0);
          pageInfo.position.set(311, 225);
          this.content.addChild(pageInfo);
        }
      }
      this.addButton('◀ Sebelumnya', () => {
        this.journalSel--;
        this.journalPage = 0;
        this.rebuild();
      }, 54, 222, 112, notes.length < 2, 18);
      this.addButton('Berikutnya ▶', () => {
        this.journalSel++;
        this.journalPage = 0;
        this.rebuild();
      }, 174, 222, 118, notes.length < 2, 18);
      this.addButton('Tutup', () => this.switchMode('menu'), 330, 222, 96, false, 18);
      this.resetFocus();
      this.messageText.visible = false;
      return;
    }

    if (this.mode === 'campfire') {
      this.titleText.text = 'Api Unggun';
      const meat = this.world.bag.count('item_strange_meat');
      const cooked = this.world.bag.count('item_strange_meat_cooked');
      const info = makeText(`Daging Aneh: ${meat}  ·  Daging Bakar: ${cooked}`, 'micro', COLORS.meta);
      info.anchor.set(0.5, 0);
      info.position.set(INTERNAL_W / 2, 50);
      this.content.addChild(info);
      this.addButton(
        `Masak Daging Aneh (${meat})`,
        () => {
          this.message = this.world.cookAtCampfire();
          this.rebuild();
        },
        130,
        74,
        220,
        meat <= 0,
      );
      this.addButton(
        'Istirahat (pulihkan HP & stamina)',
        () => {
          this.message = this.world.restAtCampfire();
          this.rebuild();
        },
        130,
        102,
        220,
      );
      this.addButton(
        'Simpan',
        () => {
          if (this.busy) return;
          this.busy = true;
          void this.world
            .manualSave()
            .then((msg) => {
              if (this.destroyed) return;
              this.message = msg;
              this.rebuild();
            })
            .finally(() => {
              this.busy = false;
            });
        },
        130,
        130,
        220,
      );
      this.addButton('Tutup', () => this.world.closeOverlay(), 130, 158, 220);
      this.messageText.position.set(INTERNAL_W / 2, 202);
      this.resetFocus();
      return;
    }
  }

  onPause(): boolean {
    if (this.mode === 'settings') {
      if (this.settingsView?.handleBack()) return true;
      this.mode = 'menu';
      this.rebuild();
      return true;
    }
    if (this.mode !== 'menu') {
      if (this.returnMode === 'menu') this.switchMode('menu');
      else this.world.closeOverlay();
      return true;
    }
    return false;
  }

  update(_dtSec: number): void {
    if (this.mode === 'settings') {
      this.settingsView?.update(_dtSec);
      return;
    }
    if (this.busy) return;
    const input = this.game.input;
    // tombol Tas/Perlengkapan saat panel jeda terbuka: buka/tutup tampilan masing-masing
    for (const [action, mode] of [
      ['bag', 'bag'],
      ['equipment', 'equipment'],
    ] as const) {
      if (!input.wasPressed(action)) continue;
      if (this.mode === 'campfire') return;
      if (this.mode === mode) {
        if (this.returnMode === 'menu') this.switchMode('menu');
        else this.world.closeOverlay();
      } else {
        this.switchMode(mode);
      }
      return;
    }
    if (this.mode === 'journal' && (input.wasPressed('move_up') || input.wasPressed('move_down'))) {
      const delta = input.wasPressed('move_up') ? -1 : 1;
      const next = Math.min(this.journalPageCount - 1, Math.max(0, this.journalPage + delta));
      if (next !== this.journalPage) {
        this.journalPage = next;
        this.game.audio.playSfx('sfx_ui');
        this.rebuild();
      }
      return;
    }
    if (input.wasPressed('move_up')) this.moveFocus(-1);
    else if (input.wasPressed('move_down')) this.moveFocus(1);
    else if (input.wasPressed('move_left') && this.mode === 'journal') this.moveFocus(-1);
    else if (input.wasPressed('move_right') && this.mode === 'journal') this.moveFocus(1);
    else if (input.wasPressed('interact')) this.buttons[this.focusIdx]?.click();
  }

  /** Render the Skills Dossier — a diegetic archival document showing Regara's abilities. */
  private renderSkillsDossier(): void {
    const skills = this.world.skillProgression;
    const allDefs = this.game.content.skills;
    const equippedId = skills.equipped;

    // Dossier paper background (paper texture feel)
    const paper = new Graphics();
    paper.rect(36, 16, 408, 238);
    paper.fill(COLORS.surface);
    paper.stroke({ width: 1, color: COLORS.borderMuted });
    this.content.addChild(paper);

    // Inner content area border (paper edge)
    const innerBorder = new Graphics();
    innerBorder.rect(40, 20, 400, 230);
    innerBorder.stroke({ width: 0.5, color: COLORS.borderMuted });
    this.content.addChild(innerBorder);

    // Header: Classification stamp
    const headerY = 28;
    const stamp = new Graphics();
    stamp.rect(48, headerY, 120, 20);
    stamp.fill(COLORS.surfaceAlt);
    stamp.stroke({ width: 0.5, color: COLORS.border });
    this.content.addChild(stamp);
    const stampText = makeText('KLASIFIKASI', 'micro', COLORS.meta, 110, 'center');
    stampText.anchor.set(0.5, 0);
    stampText.position.set(108, headerY + 2);
    this.content.addChild(stampText);

    // Title block
    const title = makeText('DOSSIER KEMAMPUAN', 'display', COLORS.fg);
    title.position.set(48, headerY + 24);
    this.content.addChild(title);

    const subtitle = makeText('Subjek: Regara  |  Akses: TERBATAS', 'micro', COLORS.meta, 300, 'left');
    subtitle.position.set(48, headerY + 50);
    this.content.addChild(subtitle);

    // Divider line
    const divider = new Graphics();
    divider.moveTo(48, headerY + 66);
    divider.lineTo(432, headerY + 66);
    divider.stroke({ width: 0.5, color: COLORS.borderMuted });
    this.content.addChild(divider);

    // Empty state
    if (allDefs.length === 0) {
      const none = makeText('BELUM ADA DATA KEMAMPUAN TERCATAT', 'body', COLORS.meta, 350, 'center');
      none.anchor.set(0.5, 0);
      none.position.set(INTERNAL_W / 2, 140);
      this.content.addChild(none);

      this.addButton('TUTUP', () => (this.returnMode === 'menu' ? this.switchMode('menu') : this.world.closeOverlay()), 344, 224, 96, false, 22);
      this.resetFocus();
      return;
    }

    // Skill entries - dossier cards
    let y = headerY + 78;
    const cardWidth = 384;
    const cardHeight = 44;

    for (let i = 0; i < allDefs.length; i++) {
      const def = allDefs[i]!;
      const count = skills.countOf(def.id);
      const level = skills.levelOf(def.id);
      const unlocked = level > 0;
      const isEquipped = equippedId === def.id;
      const threshold = def.thresholds[level] ?? def.thresholds[def.thresholds.length - 1];
      const nextThreshold = def.thresholds[level] ?? null;
      const progressText = unlocked ? count + '/' + threshold : 'Terkunci (' + count + '/' + threshold + ')';
      const nextText = unlocked && nextThreshold ? ' → ' + nextThreshold : '';

      // Card background - paper card feel
      const cardBg = new Graphics();
      const cardAlpha = isEquipped ? 0x2a3a2f : unlocked ? 0x1a2a1f : 0x121a14;
      cardBg.rect(48, y - 2, cardWidth, cardHeight);
      cardBg.fill(cardAlpha);
      if (isEquipped) {
        cardBg.stroke({ width: 1, color: COLORS.accent });
      } else {
        cardBg.stroke({ width: 0.5, color: COLORS.borderMuted });
      }
      this.content.addChild(cardBg);

      // Skill icon (left)
      let iconTex;
      try {
        iconTex = this.game.assets.frame('objects', def.icon);
      } catch {
        iconTex = null;
      }
      let icon;
      if (iconTex) {
        icon = new Sprite(iconTex);
        icon.width = 32;
        icon.height = 32;
      } else {
        icon = new Graphics();
        icon.rect(0, 0, 32, 32);
        icon.fill(def.colorToken === 'ok' ? COLORS.ok : 0x888888);
      }
      icon.position.set(56, y + 6);
      this.content.addChild(icon);

      // Status indicator (diegetic: stamp/mark)
      const statusX = 96;
      if (isEquipped) {
        const activeStamp = makeText('▸ AKTIF', 'micro', COLORS.accent, 60, 'left');
        activeStamp.position.set(statusX, y + 4);
        this.content.addChild(activeStamp);
      } else if (unlocked) {
        const readyStamp = makeText('TERSEDIA', 'micro', COLORS.ok, 60, 'left');
        readyStamp.position.set(statusX, y + 4);
        this.content.addChild(readyStamp);
      } else {
        const lockedStamp = makeText('TERKUNCI', 'micro', COLORS.meta, 60, 'left');
        lockedStamp.position.set(statusX, y + 4);
        this.content.addChild(lockedStamp);
      }

      // Skill name
      const nameColor = unlocked ? COLORS.fg : COLORS.meta;
      const nameTxt = makeText(def.name, 'body', nameColor, 160, 'left');
      nameTxt.position.set(statusX, y + 18);
      this.content.addChild(nameTxt);

      // Level & progress (right side)
      const progressX = 280;
      if (unlocked) {
        const lvlText = makeText('Lv.' + level, 'micro', COLORS.accent, 50, 'right');
        lvlText.anchor.set(1, 0);
        lvlText.position.set(progressX, y + 4);
        this.content.addChild(lvlText);

        const progText = makeText(progressText + nextText, 'micro', COLORS.meta, 100, 'right');
        progText.anchor.set(1, 0);
        progText.position.set(424, y + 18);
        this.content.addChild(progText);
      } else {
        const lockedText = makeText(progressText, 'micro', COLORS.meta, 100, 'right');
        lockedText.anchor.set(1, 0);
        lockedText.position.set(424, y + 4);
        this.content.addChild(lockedText);
      }

      // Trigger type indicator (small, metadata style)
      const triggerLabel = this.getTriggerLabel(def.trigger);
      const triggerText = makeText('Pemicu: ' + triggerLabel, 'micro', COLORS.meta, 120, 'left');
      triggerText.position.set(424, y + 4);
      this.content.addChild(triggerText);

      // Description (below card)
      const desc = makeText(def.description, 'micro', COLORS.meta, 360, 'left');
      desc.position.set(56, y + 36);
      this.content.addChild(desc);

      // Interactive button (invisible, covers card + desc area)
      this.addButton(
        '',
        () => {
          if (!unlocked) return;
          const msg = this.world.equipSkill(def.id);
          this.message = msg;
          this.rebuild();
        },
        48,
        y - 2,
        cardWidth,
        false,
        cardHeight + 16,
      );

      y += 52;
    }

    // Footer: Controls hint (typewriter style)
    const hint = makeText('[E/Enter] Pasang  [Esc] Kembali', 'micro', COLORS.meta, 350, 'center');
    hint.anchor.set(0.5, 0);
    hint.position.set(INTERNAL_W / 2, 240);
    this.content.addChild(hint);

    this.addButton('TUTUP', () => (this.returnMode === 'menu' ? this.switchMode('menu') : this.world.closeOverlay()), 344, 224, 96, false, 22);
    this.resetFocus();
  }

  /** Get human-readable trigger label for dossier metadata. */
  private getTriggerLabel(trigger: string): string {
    switch (trigger) {
      case 'raw_meat': return 'Makan Daging Mentah';
      case 'damage_taken': return 'Menerima Kerusakan';
      case 'parry': return 'Parry Sempurna';
      case 'perfect_dodge': return 'Menghindar Sempurna';
      case 'kill': return 'Membunuh Musuh';
      default: return trigger;
    }
  }

  /** Dibuka langsung lewat tombol tas/perlengkapan atau interaksi api unggun: Tutup = keluar overlay. */
  static open(world: WorldScene, mode: Exclude<PauseMode, 'settings'>): PausePanel {
    return new PausePanel(world, mode, true);
  }
}

export class GameOverPanel extends Container {
  private g = new Graphics();
  private msg: Text;
  private buttons: Button[] = [];
  private focus = 0;
  private busy = false;

  constructor(private world: WorldScene) {
    super();
    this.addChild(this.g);
    drawPanel(this.g, 84, 56, 312, 158, { border: COLORS.danger, accent: false });
    const title = makeText('Regara Gugur', 'display', COLORS.danger);
    title.anchor.set(0.5, 0);
    title.position.set(INTERNAL_W / 2, 70);
    this.addChild(title);
    const sub = makeText('Kegelapan dunia iblis menelannya...', 'meta', COLORS.fg, 270, 'center');
    sub.anchor.set(0.5, 0);
    sub.position.set(INTERNAL_W / 2, 100);
    this.addChild(sub);
    this.msg = makeText('', 'micro', COLORS.accent, 270, 'center');
    this.msg.anchor.set(0.5, 0);
    this.msg.position.set(INTERNAL_W / 2, 176);
    this.addChild(this.msg);
    const b1 = new Button('Muat Simpanan Terakhir', () => {
      if (this.busy) return;
      this.busy = true;
      void this.world
        .manualLoad()
        .catch((e: unknown) => {
          if (this.destroyed) return;
          this.msg.text = e instanceof Error ? e.message : 'Tidak ada simpanan.';
          this.busy = false;
        })
        .finally(() => {
          this.busy = false;
        });
    }, { w: 220, h: 20, kind: 'meta' });
    b1.position.set(130, 128);
    const b2 = new Button('Kembali ke Menu', () => {
      void this.world.game.goMenu();
    }, { w: 220, h: 20, kind: 'meta' });
    b2.position.set(130, 152);
    b1.setFocused(true);
    this.buttons = [b1, b2];
    this.addChild(b1, b2);
  }

  update(_dt: number): void {
    if (this.busy) return;
    const input = this.world.game.input;
    if (input.wasPressed('move_up') || input.wasPressed('move_down')) {
      this.focus = 1 - this.focus;
      this.buttons.forEach((b, i) => b.setFocused(i === this.focus));
      this.world.game.audio.playSfx('sfx_ui');
    } else if (input.wasPressed('interact')) {
      this.buttons[this.focus]?.click();
    }
  }
}

