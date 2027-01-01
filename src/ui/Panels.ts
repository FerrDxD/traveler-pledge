// Panel overlay: menu jeda, tas, quest log, jurnal, api unggun, dan layar game over.
import { Container, Graphics, Rectangle, Sprite, Text, type FederatedWheelEvent } from 'pixi.js';
import type { WorldScene } from '@/scenes/WorldScene';
import { Button, drawPanel, makeText, measureTextWidth, type TextKind } from './primitives';
import { paginateLines, wrapNoteText } from './noteLayout';
import { SettingsView } from './SettingsView';
import { drawSkillGlyph } from './HudView';
import { COLORS, INTERNAL_H, INTERNAL_W } from './tokens';

export type PauseMode =
  | 'menu'
  | 'profile'
  | 'journalMenu'
  | 'bag'
  | 'pouch'
  | 'equipment'
  | 'quest'
  | 'journal'
  | 'campfire'
  | 'settings'
  | 'skills';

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
  private bagFocusZone: 'slot' | 'actions' = 'slot';
  private journalSel = 0;
  private journalPage = 0;
  private journalPageCount = 1;
  private equipSelSlot: 'weapon' | 'armor' = 'weapon';
  private equipFocusZone: 'slot' | 'list' = 'slot';
  private questSel = 0;
  private skillSel = 0;
  private skillScroll = 0;
  private settingsView: SettingsView | null = null;
  private equipFocusFrame: Graphics | null = null;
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
    if (initialMode === 'skills') this.initSkillSelection();
    this.rebuild();
  }

  private get game() {
    return this.world.game;
  }

  private clearButtons(): void {
    this.buttons = [];
    this.equipFocusFrame = null;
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
    this.drawEquipFocusFrame();
  }

  private drawEquipFocusFrame(): void {
    if (!this.equipFocusFrame) return;
    this.equipFocusFrame.clear();
    const b = this.buttons[this.focusIdx];
    if (!b || b.alpha >= 1) return;
    this.equipFocusFrame
      .rect(b.x - 1, b.y - 1, b.buttonWidth + 2, b.buttonHeight + 2)
      .stroke({ width: 1, color: COLORS.accent, alpha: 1 });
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
    if (next === 'skills') this.initSkillSelection();
    if (next === 'equipment') this.equipFocusZone = 'slot';
    if (next === 'bag') this.bagFocusZone = 'slot';
    this.rebuild();
  }

  /** Pilih skill yang sedang terpasang saat dossier dibuka. */
  private initSkillSelection(): void {
    const defs = this.game.content.skills;
    const eq = this.world.skillProgression.equipped;
    const idx = defs.findIndex((d) => d.id === eq);
    this.skillSel = idx >= 0 ? idx : 0;
    this.skillScroll = 0;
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
      }, async () => {
        if (this.busy) return 'Tunggu sebentar...';
        this.busy = true;
        try {
          const msg = await this.world.manualSave();
          return msg;
        } finally {
          this.busy = false;
        }
      });
      this.addChild(this.settingsView);
      return;
    }

    if (this.mode === 'skills') {
      this.titleText.text = '';
      this.hintText.text = '';
      this.renderSkillsDossier();
      return;
    }

    this.hintText.text = 'Pilih: Atas/Bawah  |  Konfirmasi: E/Enter  |  Kembali: Esc';

    if (this.mode === 'menu') {
      this.titleText.text = 'Jeda';
      const area = this.game.content.area(this.world.player.areaId).name;
      const info = makeText(
        `${area} | Lv ${this.world.player.level} | HP ${this.world.player.hp}/${this.world.player.maxHp()}`,
        'micro',
        COLORS.meta,
      );
      info.anchor.set(0.5, 0);
      info.position.set(INTERNAL_W / 2, 52);
      this.content.addChild(info);
      const items: { label: string; run: () => void }[] = [
        { label: 'Lanjutkan', run: () => this.world.closeOverlay() },
        { label: 'Profil', run: () => this.switchMode('profile') },
        { label: 'Jurnal', run: () => this.switchMode('journalMenu') },
        {
          label: 'Pengaturan',
          run: () => {
            this.returnMode = 'menu';
            this.switchMode('settings');
          },
        },
        { label: 'Keluar', run: () => void this.game.goMenu() },
      ];
      items.forEach((it, i) => this.addButton(it.label, it.run, 160, 76 + i * 28, 160, false, 22));
      this.resetFocus();
      return;
    }

    if (this.mode === 'profile') {
      this.titleText.text = 'Profil';
      const items: { label: string; run: () => void }[] = [
        { label: 'Tas', run: () => { this.returnMode = 'profile'; this.switchMode('bag'); } },
        { label: 'Peralatan', run: () => { this.returnMode = 'profile'; this.switchMode('equipment'); } },
        { label: 'Kemampuan', run: () => { this.returnMode = 'profile'; this.switchMode('skills'); } },
        { label: 'Kembali', run: () => this.switchMode('menu') },
      ];
      items.forEach((it, i) => this.addButton(it.label, it.run, 160, 82 + i * 30, 160, false, 22));
      this.resetFocus();
      return;
    }

    if (this.mode === 'journalMenu') {
      this.titleText.text = 'Jurnal';
      const items: { label: string; run: () => void }[] = [
        { label: 'Quest Log', run: () => { this.returnMode = 'journalMenu'; this.switchMode('quest'); } },
        { label: 'Catatan', run: () => { this.returnMode = 'journalMenu'; this.switchMode('journal'); } },
        { label: 'Kembali', run: () => this.switchMode('menu') },
      ];
      items.forEach((it, i) => this.addButton(it.label, it.run, 160, 92 + i * 30, 160, false, 22));
      this.resetFocus();
      return;
    }

    if (this.mode === 'bag') {
      this.titleText.text = 'Tas Regara';
      this.messageText.visible = false;
      const bag = this.world.bag;
      if (bag.slots[this.bagSel] === null) {
        const alt = bag.slots.findIndex((s) => s !== null);
        this.bagSel = alt >= 0 ? alt : 0;
      }
      const slot = bag.slots[this.bagSel];
      const filledCount = bag.slots.filter((s) => s !== null).length;
      if (!slot) this.bagFocusZone = 'slot';
      const inActions = this.bagFocusZone === 'actions' && !!slot;

      // Grid 4px simetris di dalam panel (36..444, y=16..254)
      const leftX = 52;
      const leftW = 172;
      const rightX = 236;
      const rightW = 192;

      // Garis pemisah tipis di bawah judul panel
      this.g.rect(leftX, 46, rightX + rightW - leftX, 1).fill({ color: COLORS.borderMuted, alpha: 0.75 });

      // ===== Kolom kiri: 3 slot tas (+ slot ke-4 Kantong Dimensi jika terbuka) =====
      const hasPouch = this.world.hasDimensionalPouch();
      const totalSlots = hasPouch ? 4 : 3;
      const slotHeader = makeText('ISI TAS', 'micro', inActions ? COLORS.borderMuted : COLORS.meta);
      slotHeader.position.set(leftX, 54);
      this.content.addChild(slotHeader);

      const countLbl = makeText(`${filledCount}/3`, 'micro', inActions ? COLORS.borderMuted : COLORS.meta);
      countLbl.anchor.set(1, 0);
      countLbl.position.set(leftX + leftW, 54);
      this.content.addChild(countLbl);

      this.g.rect(leftX, 66, leftW, 1).fill({ color: COLORS.borderMuted, alpha: 0.45 });

      const slotH = hasPouch ? 26 : 34;
      const slotPitch = hasPouch ? 29 : 40;

      for (let i = 0; i < 3; i++) {
        const s = bag.slots[i];
        const sy = 72 + i * slotPitch;
        const sh = slotH;
        const selected = i === this.bagSel && s !== null;
        const item = s ? this.game.content.item(s.itemId) : null;

        if (!inActions) {
          const b = this.addButton(
            '',
            () => {
              this.bagSel = i;
              this.message = '';
              if (s) this.bagFocusZone = 'actions';
              this.rebuild();
            },
            leftX,
            sy,
            leftW,
            !s,
            sh,
          );
          b.alpha = 0.001;
        }

        const card = new Graphics();
        card.rect(leftX, sy, leftW, sh).fill({
          color: selected ? COLORS.accent : COLORS.surfaceAlt,
          alpha: selected ? (inActions ? 0.45 : 0.95) : s ? (inActions ? 0.42 : 0.78) : 0.42,
        });
        card.rect(leftX, sy, leftW, sh).stroke({
          width: 1,
          color: selected ? COLORS.accent : COLORS.borderMuted,
          alpha: selected ? (inActions ? 0.6 : 1) : s ? (inActions ? 0.45 : 0.85) : 0.45,
        });
        if (selected) {
          card.rect(leftX + 2, sy + 4, 2, sh - 8).fill({ color: inActions ? COLORS.accent : COLORS.onAccent, alpha: 0.65 });
        }
        this.content.addChild(card);

        const sLbl = makeText(`SLOT ${i + 1}`, 'micro', selected && !inActions ? COLORS.onAccent : COLORS.meta);
        sLbl.position.set(leftX + 8, sy + (hasPouch ? 2 : 4));
        this.content.addChild(sLbl);

        const qtyTxt = item && s ? `${s.qty}/${item.stackMax}` : '—';
        const sQty = makeText(qtyTxt, 'micro', selected && !inActions ? COLORS.onAccent : item ? COLORS.accent : COLORS.meta);
        sQty.anchor.set(1, 0);
        sQty.position.set(leftX + leftW - 8, sy + (hasPouch ? 2 : 4));
        this.content.addChild(sQty);

        const itemName = item ? this.fitText(item.name, 'meta', leftW - 16) : 'Kosong';
        const sName = makeText(itemName, 'meta', selected && !inActions ? COLORS.onAccent : item ? COLORS.fg : COLORS.meta);
        sName.position.set(leftX + 8, sy + (hasPouch ? 12 : 17));
        this.content.addChild(sName);
      }

      if (hasPouch) {
        const py = 72 + 3 * slotPitch;
        const usedPouch = this.world.dimensionalStorage.filter((s) => s !== null).length;
        if (!inActions) {
          const pb = this.addButton(
            '',
            () => {
              this.message = '';
              this.switchMode('pouch');
            },
            leftX,
            py,
            leftW,
            false,
            slotH,
          );
          pb.alpha = 0.001;
        }
        const pCard = new Graphics();
        pCard.rect(leftX, py, leftW, slotH).fill({ color: 0x321f45, alpha: inActions ? 0.45 : 0.9 });
        pCard.rect(leftX, py, leftW, slotH).stroke({ width: 1, color: 0xb682f2, alpha: inActions ? 0.5 : 0.95 });
        this.content.addChild(pCard);
        const pLbl = makeText('KANTONG DIMENSI', 'micro', 0xe6d4ff);
        pLbl.anchor.set(0, 0.5);
        pLbl.position.set(leftX + 8, py + slotH / 2);
        this.content.addChild(pLbl);
        const pCnt = makeText(`${usedPouch}/12 ›`, 'micro', COLORS.accent);
        pCnt.anchor.set(1, 0.5);
        pCnt.position.set(leftX + leftW - 8, py + slotH / 2);
        this.content.addChild(pCnt);
      }
      void totalSlots;

      // ===== Kolom kanan: detail item terpilih (tinggi sejajar 3 slot kiri: 114px) =====
      const detailHeader = makeText('DETAIL ITEM', 'micro', inActions ? COLORS.accent : COLORS.meta);
      detailHeader.position.set(rightX, 54);
      this.content.addChild(detailHeader);
      this.g.rect(rightX, 66, rightW, 1).fill({ color: inActions ? COLORS.accent : COLORS.borderMuted, alpha: inActions ? 0.65 : 0.45 });

      const detailY = 72;
      const detailH = 114;
      const detailBox = new Graphics();
      detailBox.rect(rightX, detailY, rightW, detailH).fill({ color: COLORS.surfaceAlt, alpha: 0.68 });
      detailBox.rect(rightX, detailY, rightW, detailH).stroke({ width: 1, color: inActions ? COLORS.accent : COLORS.borderMuted, alpha: inActions ? 0.7 : 0.8 });
      this.content.addChild(detailBox);

      if (slot) {
        const item = this.game.content.item(slot.itemId);
        const name = makeText(this.fitText(item.name, 'meta', rightW - 16), 'meta', COLORS.accent);
        name.position.set(rightX + 8, detailY + 8);
        this.content.addChild(name);

        const qty = makeText(`Jumlah ${slot.qty}/${item.stackMax}`, 'micro', COLORS.meta);
        qty.position.set(rightX + 8, detailY + 26);
        this.content.addChild(qty);

        detailBox.rect(rightX + 8, detailY + 42, rightW - 16, 1).fill({ color: COLORS.borderMuted, alpha: 0.55 });

        const desc = makeText(item.description, 'micro', COLORS.fg, rightW - 16);
        desc.position.set(rightX + 8, detailY + 49);
        this.content.addChild(desc);
      } else {
        const empty = makeText('Tidak ada item di slot ini.', 'micro', COLORS.meta, rightW - 16, 'center');
        empty.anchor.set(0.5, 0.5);
        empty.position.set(rightX + rightW / 2, detailY + detailH / 2);
        this.content.addChild(empty);
      }

      // ===== Baris tombol aksi (selaras grid kiri & kanan) =====
      const canUse = !!slot && this.world.canUseBagItem(this.bagSel);

      if (inActions) {
        // Saat item dipilih, selector terkunci di tombol Pakai & Buang 1
        this.addButton(
          'Pakai',
          () => {
            const msg = this.world.useBagItem(this.bagSel);
            this.message = msg;
            if (!this.world.bag.slots[this.bagSel]) this.bagFocusZone = 'slot';
            this.rebuild();
          },
          leftX,
          198,
          116,
          !canUse,
          20,
        );
        this.addButton(
          'Buang 1',
          () => {
            const msg = this.world.discardBagItem(this.bagSel);
            this.message = msg;
            if (!this.world.bag.slots[this.bagSel]) this.bagFocusZone = 'slot';
            this.rebuild();
          },
          leftX + 124,
          198,
          116,
          !slot,
          20,
        );
        // Kembali tetap terlihat tapi tidak masuk fokus keyboard
        const backVisual = new Graphics();
        backVisual.rect(332, 198, 96, 20).fill({ color: COLORS.surfaceAlt, alpha: 0.45 });
        backVisual.rect(332, 198, 96, 20).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.5 });
        this.content.addChild(backVisual);
        const backLbl = makeText('Kembali', 'meta', COLORS.meta);
        backLbl.anchor.set(0.5);
        backLbl.position.set(380, 208);
        this.content.addChild(backLbl);
      } else {
        // Saat di zona slot, Pakai & Buang 1 tampil redup (tidak masuk fokus keyboard)
        for (const [bx, label] of [
          [leftX, 'Pakai'],
          [leftX + 124, 'Buang 1'],
        ] as const) {
          const v = new Graphics();
          v.rect(bx, 198, 116, 20).fill({ color: COLORS.surfaceAlt, alpha: 0.45 });
          v.rect(bx, 198, 116, 20).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.5 });
          this.content.addChild(v);
          const lbl = makeText(label, 'meta', COLORS.meta);
          lbl.anchor.set(0.5);
          lbl.position.set(bx + 58, 208);
          this.content.addChild(lbl);
        }
        this.addButton(
          'Kembali',
          () => (this.returnMode === 'close' ? this.world.closeOverlay() : this.switchMode(this.returnMode as PauseMode)),
          332,
          198,
          96,
          false,
          20,
        );
      }

      // Pesan status di footer dalam panel
      if (this.message) {
        const msg = makeText(this.fitText(this.message, 'micro', rightX + rightW - leftX), 'micro', COLORS.accent, undefined, 'center');
        msg.anchor.set(0.5, 0);
        msg.position.set(INTERNAL_W / 2, 228);
        this.content.addChild(msg);
      }

      this.equipFocusFrame = new Graphics();
      this.content.addChild(this.equipFocusFrame);
      if (inActions) {
        const firstEnabled = this.buttons.findIndex((b) => !b.disabled);
        this.setFocus(firstEnabled >= 0 ? firstEnabled : 0);
      } else {
        const selIdx = this.buttons.findIndex((_, i) => i === this.bagSel && !this.buttons[i]!.disabled);
        this.setFocus(selIdx >= 0 ? selIdx : Math.max(0, this.buttons.findIndex((b) => !b.disabled)));
      }
      return;
    }

    if (this.mode === 'pouch') {
      this.titleText.text = 'Kantong Dimensi';
      this.messageText.visible = false;
      const startX = 52;
      const startY = 58;
      const cols = 4;
      const cellW = 90;
      const cellH = 38;
      const gapX = 5;
      const gapY = 6;
      const storage = this.world.dimensionalStorage;

      this.g.rect(startX, 46, 376, 1).fill({ color: 0xb682f2, alpha: 0.55 });

      for (let i = 0; i < 12; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = startX + col * (cellW + gapX);
        const cy = startY + row * (cellH + gapY);
        const slot = storage[i];
        const item = slot ? this.game.content.item(slot.itemId) : null;

        const btn = this.addButton(
          '',
          () => {
            this.message = this.world.withdrawFromPouch(i);
            this.rebuild();
          },
          cx,
          cy,
          cellW,
          !slot,
          cellH,
        );
        btn.alpha = 0.001;

        const box = new Graphics();
        box.rect(cx, cy, cellW, cellH).fill({ color: slot ? 0x261a36 : COLORS.surfaceAlt, alpha: slot ? 0.9 : 0.45 });
        box.rect(cx, cy, cellW, cellH).stroke({ width: 1, color: slot ? 0xb682f2 : COLORS.borderMuted, alpha: slot ? 0.9 : 0.55 });
        this.content.addChild(box);

        if (slot && item) {
          const nm = makeText(this.fitText(item.name, 'micro', cellW - 10), 'micro', 0xe6d4ff);
          nm.position.set(cx + 5, cy + 5);
          this.content.addChild(nm);
          const qt = makeText(`${slot.qty}/72`, 'micro', COLORS.accent);
          qt.anchor.set(1, 1);
          qt.position.set(cx + cellW - 5, cy + cellH - 4);
          this.content.addChild(qt);
        } else {
          const empty = makeText('—', 'micro', COLORS.borderMuted);
          empty.anchor.set(0.5);
          empty.position.set(cx + cellW / 2, cy + cellH / 2);
          this.content.addChild(empty);
        }
      }

      // Tombol cepat simpan slot tas 1-3 ke kantong dimensi
      this.g.rect(startX, 190, 376, 1).fill({ color: COLORS.borderMuted, alpha: 0.45 });
      const depLbl = makeText('SIMPAN DARI TAS:', 'micro', COLORS.meta);
      depLbl.position.set(startX, 196);
      this.content.addChild(depLbl);

      for (let i = 0; i < 3; i++) {
        const s = this.world.bag.slots[i];
        this.addButton(
          `Slot ${i + 1}`,
          () => {
            this.message = this.world.depositToPouch(i);
            this.rebuild();
          },
          startX + i * 74,
          210,
          68,
          !s,
          20,
        );
      }

      this.addButton('Kembali', () => this.switchMode('bag'), 332, 210, 96, false, 20);

      if (this.message) {
        const msg = makeText(this.fitText(this.message, 'micro', 376), 'micro', COLORS.accent, undefined, 'center');
        msg.anchor.set(0.5, 0);
        msg.position.set(INTERNAL_W / 2, 236);
        this.content.addChild(msg);
      }

      this.equipFocusFrame = new Graphics();
      this.content.addChild(this.equipFocusFrame);
      this.resetFocus();
      return;
    }

    if (this.mode === 'equipment') {
      this.titleText.text = 'Peralatan';
      this.messageText.visible = false;
      const owned = this.world.ownedEquipmentIds();
      const slotDefs = [
        { slot: 'weapon', label: 'Senjata' },
        { slot: 'armor', label: 'Zirah' },
      ] as const;

      const inList = this.equipFocusZone === 'list';

      // Grid 4px simetris di dalam panel (36..444, y=16..254)
      const leftX = 52;
      const leftW = 172;
      const rightX = 236;
      const rightW = 192;
      const fullW = rightX + rightW - leftX; // 376

      // Garis pemisah tipis di bawah judul panel
      this.g.rect(leftX, 46, fullW, 1).fill({ color: COLORS.borderMuted, alpha: 0.75 });

      const sel = slotDefs.find((s) => s.slot === this.equipSelSlot)!;
      const equippedId = sel.slot === 'weapon' ? this.world.equipment.weapon : this.world.equipment.armor;
      const activeDef = equippedId ? this.game.content.equipmentList.find((d) => d.id === equippedId) : undefined;
      const avail = this.game.content.equipmentList.filter((d) => d.slot === sel.slot && owned.has(d.id));

      // ===== Kolom kiri: slot yang sedang dipakai =====
      const slotHeader = makeText('SLOT DIPAKAI', 'micro', inList ? COLORS.borderMuted : COLORS.meta);
      slotHeader.position.set(leftX, 54);
      this.content.addChild(slotHeader);
      this.g.rect(leftX, 66, leftW, 1).fill({ color: COLORS.borderMuted, alpha: 0.45 });

      for (let i = 0; i < slotDefs.length; i++) {
        const s = slotDefs[i]!;
        const sy = 72 + i * 38;
        const sh = 32;
        const selected = this.equipSelSlot === s.slot;
        const sEqId = s.slot === 'weapon' ? this.world.equipment.weapon : this.world.equipment.armor;
        const eqDef = sEqId ? this.game.content.equipmentList.find((d) => d.id === sEqId) : undefined;
        const bonus = eqDef ? (s.slot === 'weapon' ? eqDef.atk ?? 0 : eqDef.def ?? 0) : 0;
        const statText = eqDef ? (s.slot === 'weapon' ? `ATK +${bonus}` : `DEF +${bonus}`) : '—';

        if (!inList) {
          const b = this.addButton(
            '',
            () => {
              this.equipSelSlot = s.slot;
              this.message = '';
              const slotAvail = this.game.content.equipmentList.filter((d) => d.slot === s.slot && owned.has(d.id));
              if (slotAvail.length > 0) this.equipFocusZone = 'list';
              this.rebuild();
            },
            leftX,
            sy,
            leftW,
            false,
            sh,
          );
          b.alpha = 0.001;
        }

        const card = new Graphics();
        card.rect(leftX, sy, leftW, sh).fill({
          color: selected ? COLORS.accent : COLORS.surfaceAlt,
          alpha: selected ? (inList ? 0.45 : 0.95) : inList ? 0.4 : 0.78,
        });
        card.rect(leftX, sy, leftW, sh).stroke({
          width: 1,
          color: selected ? COLORS.accent : COLORS.borderMuted,
          alpha: selected ? (inList ? 0.6 : 1) : inList ? 0.4 : 0.85,
        });
        if (selected) {
          card.rect(leftX + 2, sy + 5, 2, sh - 10).fill({ color: inList ? COLORS.accent : COLORS.onAccent, alpha: 0.7 });
        }
        this.content.addChild(card);

        const sLbl = makeText(s.label.toUpperCase(), 'micro', selected && !inList ? COLORS.onAccent : COLORS.meta);
        sLbl.position.set(leftX + 8, sy + 4);
        this.content.addChild(sLbl);

        const sStat = makeText(statText, 'micro', selected && !inList ? COLORS.onAccent : COLORS.accent);
        sStat.anchor.set(1, 0);
        sStat.position.set(leftX + leftW - 8, sy + 4);
        this.content.addChild(sStat);

        const eqName = this.fitText(eqDef?.name ?? 'Kosong', 'meta', leftW - 16);
        const sName = makeText(eqName, 'meta', selected && !inList ? COLORS.onAccent : COLORS.fg);
        sName.position.set(leftX + 8, sy + 15);
        this.content.addChild(sName);
      }

      // ===== Kolom kanan: daftar equipment tersedia =====
      const head = makeText(`${sel.label.toUpperCase()} TERSEDIA`, 'micro', inList ? COLORS.accent : COLORS.meta);
      head.position.set(rightX, 54);
      this.content.addChild(head);

      const countLbl = makeText(`${avail.length}`, 'micro', inList ? COLORS.accent : COLORS.meta);
      countLbl.anchor.set(1, 0);
      countLbl.position.set(rightX + rightW, 54);
      this.content.addChild(countLbl);

      this.g.rect(rightX, 66, rightW, 1).fill({ color: inList ? COLORS.accent : COLORS.borderMuted, alpha: inList ? 0.65 : 0.45 });

      if (avail.length === 0) {
        const none = makeText('Belum ada yang dimiliki.', 'micro', COLORS.meta, rightW);
        none.position.set(rightX, 78);
        this.content.addChild(none);
      } else {
        avail.forEach((d, i) => {
          const ry = 72 + i * 28;
          const rh = 24;
          const equipped = equippedId === d.id;
          const bonus = d.slot === 'weapon' ? d.atk ?? 0 : d.def ?? 0;
          const statLabel = d.slot === 'weapon' ? `+${bonus} ATK` : `+${bonus} DEF`;

          if (inList) {
            const btn = this.addButton(
              '',
              () => {
                if (!equipped) {
                  this.message = this.world.equipEquipment(sel.slot, d.id);
                }
                this.equipFocusZone = 'slot';
                this.rebuild();
              },
              rightX,
              ry,
              rightW,
              false,
              rh,
            );
            btn.alpha = 0.001;
          }

          const rowBg = new Graphics();
          rowBg.rect(rightX, ry, rightW, rh).fill({
            color: equipped ? COLORS.surface : COLORS.surfaceAlt,
            alpha: inList ? 0.92 : 0.58,
          });
          rowBg.rect(rightX, ry, rightW, rh).stroke({
            width: 1,
            color: equipped ? COLORS.accent : COLORS.borderMuted,
            alpha: inList ? 0.95 : 0.55,
          });
          this.content.addChild(rowBg);

          const prefix = equipped ? '◆ ' : '○ ';
          const maxNameW = rightW - 62;
          const nameTxt = makeText(
            this.fitText(`${prefix}${d.name}`, 'meta', maxNameW),
            'meta',
            equipped ? COLORS.accent : COLORS.fg,
          );
          nameTxt.alpha = inList ? 1 : 0.72;
          nameTxt.anchor.set(0, 0.5);
          nameTxt.position.set(rightX + 8, ry + rh / 2);
          this.content.addChild(nameTxt);

          const statTxt = makeText(statLabel, 'micro', equipped ? COLORS.accent : COLORS.meta);
          statTxt.alpha = inList ? 1 : 0.72;
          statTxt.anchor.set(1, 0.5);
          statTxt.position.set(rightX + rightW - 8, ry + rh / 2);
          this.content.addChild(statTxt);
        });
      }

      // ===== Kotak detail penuh di bawah kedua kolom (mencegah overflow teks panjang) =====
      const detailY = 158;
      const detailH = 58;
      const detailBox = new Graphics();
      detailBox.rect(leftX, detailY, fullW, detailH).fill({ color: COLORS.surfaceAlt, alpha: 0.68 });
      detailBox.rect(leftX, detailY, fullW, detailH).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.8 });
      this.content.addChild(detailBox);

      if (activeDef) {
        const dName = makeText(this.fitText(activeDef.name, 'micro', fullW - 16), 'micro', COLORS.accent);
        dName.position.set(leftX + 8, detailY + 5);
        this.content.addChild(dName);

        const dDesc = makeText(activeDef.description, 'micro', COLORS.fg, fullW - 16);
        dDesc.position.set(leftX + 8, detailY + 17);
        this.content.addChild(dDesc);
      } else {
        const empty = makeText('Belum ada item terpasang.', 'micro', COLORS.meta, fullW - 16);
        empty.position.set(leftX + 8, detailY + 8);
        this.content.addChild(empty);
      }

      // Footer: pesan status di kiri, tombol Kembali di kanan
      if (this.message) {
        const msg = makeText(this.fitText(this.message, 'micro', 260), 'micro', COLORS.accent);
        msg.anchor.set(0, 0.5);
        msg.position.set(leftX, 232);
        this.content.addChild(msg);
      }

      if (!inList) {
        this.addButton(
          'Kembali',
          () => (this.returnMode === 'close' ? this.world.closeOverlay() : this.switchMode(this.returnMode as PauseMode)),
          332,
          222,
          96,
          false,
          20,
        );
      } else {
        // Saat di mode daftar item, tombol Kembali tetap terlihat tapi tidak masuk fokus keyboard
        const backVisual = new Graphics();
        backVisual.rect(332, 222, 96, 20).fill({ color: COLORS.surfaceAlt, alpha: 0.45 });
        backVisual.rect(332, 222, 96, 20).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.5 });
        this.content.addChild(backVisual);
        const backLbl = makeText('Kembali', 'meta', COLORS.meta);
        backLbl.anchor.set(0.5);
        backLbl.position.set(380, 232);
        this.content.addChild(backLbl);
      }

      this.equipFocusFrame = new Graphics();
      this.content.addChild(this.equipFocusFrame);

      if (inList) {
        const eqIdx = avail.findIndex((d) => d.id === equippedId);
        this.setFocus(eqIdx >= 0 ? eqIdx : 0);
      } else {
        this.setFocus(this.equipSelSlot === 'weapon' ? 0 : 1);
      }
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
      this.addButton('Kembali', () => this.switchMode(this.returnMode === 'journalMenu' ? 'journalMenu' : 'menu'), 344, 224, 96, false, 18);
      this.resetFocus();
      this.messageText.visible = false;
      return;
    }

    if (this.mode === 'journal') {
      this.titleText.text = 'Catatan';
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
      this.addButton('Kembali', () => this.switchMode(this.returnMode === 'journalMenu' ? 'journalMenu' : 'menu'), 330, 222, 96, false, 18);
      this.resetFocus();
      this.messageText.visible = false;
      return;
    }

    if (this.mode === 'campfire') {
      this.titleText.text = 'Api Unggun';
      const meat = this.world.bag.count('item_strange_meat');
      const cooked = this.world.bag.count('item_strange_meat_cooked');

      // Grid 4px simetris di dalam panel (36..444, y=16..254)
      const colX = 100;
      const colW = 280;

      // Garis pemisah tipis di bawah judul panel
      this.g.rect(52, 46, 376, 1).fill({ color: COLORS.borderMuted, alpha: 0.75 });

      // Strip ringkasan stok daging
      const infoBar = new Graphics();
      infoBar.rect(colX, 54, colW, 24).fill({ color: COLORS.surfaceAlt, alpha: 0.72 });
      infoBar.rect(colX, 54, colW, 24).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.75 });
      infoBar.rect(INTERNAL_W / 2, 59, 1, 14).fill({ color: COLORS.borderMuted, alpha: 0.6 });
      this.content.addChild(infoBar);

      const rawLbl = makeText(`Daging Aneh: ${meat}`, 'micro', meat > 0 ? COLORS.accent : COLORS.meta);
      rawLbl.anchor.set(0.5, 0.5);
      rawLbl.position.set(colX + colW * 0.25, 66);
      this.content.addChild(rawLbl);

      const cookedLbl = makeText(`Daging Bakar: ${cooked}`, 'micro', cooked > 0 ? COLORS.ok : COLORS.meta);
      cookedLbl.anchor.set(0.5, 0.5);
      cookedLbl.position.set(colX + colW * 0.75, 66);
      this.content.addChild(cookedLbl);

      // Kolom tombol aksi (w=280 agar semua label lega dan tidak meluber)
      this.addButton(
        `Masak Daging Aneh (${meat})`,
        () => {
          this.message = this.world.cookAtCampfire();
          this.rebuild();
        },
        colX,
        90,
        colW,
        meat <= 0,
        24,
      );
      this.addButton(
        'Istirahat (Pulihkan HP & Stamina)',
        () => {
          this.message = this.world.restAtCampfire();
          this.rebuild();
        },
        colX,
        120,
        colW,
        false,
        24,
      );
      this.addButton(
        'Simpan Permainan',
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
        colX,
        150,
        colW,
        false,
        24,
      );
      this.addButton('Tutup', () => this.world.closeOverlay(), colX, 180, colW, false, 24);
      this.messageText.position.set(INTERNAL_W / 2, 220);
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
    if (this.mode === 'profile' || this.mode === 'journalMenu') {
      this.switchMode('menu');
      return true;
    }
    if (this.mode === 'pouch') {
      this.switchMode('bag');
      return true;
    }
    if (this.mode === 'bag' && this.bagFocusZone === 'actions') {
      this.bagFocusZone = 'slot';
      this.rebuild();
      return true;
    }
    if (this.mode === 'equipment' && this.equipFocusZone === 'list') {
      this.equipFocusZone = 'slot';
      this.rebuild();
      return true;
    }
    if (this.mode !== 'menu') {
      if (this.returnMode === 'close') this.world.closeOverlay();
      else this.switchMode(this.returnMode as PauseMode);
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
    // tombol Tas/Perlengkapan/Kemampuan saat panel jeda terbuka: buka/tutup tampilan masing-masing
    for (const [action, mode] of [
      ['bag', 'bag'],
      ['equipment', 'equipment'],
      ['skills', 'skills'],
    ] as const) {
      if (!input.wasPressed(action)) continue;
      if (this.mode === 'campfire') return;
      if (this.mode === mode) {
        if (this.returnMode === 'close') this.world.closeOverlay();
        else this.switchMode(this.returnMode as PauseMode);
      } else {
        this.returnMode = this.mode === 'profile' ? 'profile' : this.returnMode;
        this.switchMode(mode);
      }
      return;
    }
    if (this.mode === 'skills') {
      const defs = this.game.content.skills;
      if (defs.length === 0) return;
      const up = input.wasPressed('move_up');
      const down = !up && input.wasPressed('move_down');
      if (up || down) {
        const delta = up ? -1 : 1;
        const next = (this.skillSel + delta + defs.length) % defs.length;
        if (next !== this.skillSel) {
          this.skillSel = next;
          this.message = '';
          this.game.audio.playSfx('sfx_ui');
          this.rebuild();
        }
        return;
      }
      if (input.wasPressed('interact')) {
        const def = defs[this.skillSel];
        if (def) {
          this.message = this.world.equipSkill(def.id);
          this.rebuild();
        }
        return;
      }
      return;
    }
    if (this.mode === 'journal') {
      const up = input.wasPressed('move_up');
      const down = !up && input.wasPressed('move_down');
      if (up || down) {
        const delta = up ? -1 : 1;
        const next = Math.min(this.journalPageCount - 1, Math.max(0, this.journalPage + delta));
        if (next !== this.journalPage) {
          this.journalPage = next;
          this.game.audio.playSfx('sfx_ui');
          this.rebuild();
        }
        return;
      }
    }
    if (input.wasPressed('move_up')) this.moveFocus(-1);
    else if (input.wasPressed('move_down')) this.moveFocus(1);
    else if (input.wasPressed('move_left') && this.mode === 'journal') this.moveFocus(-1);
    else if (input.wasPressed('move_right') && this.mode === 'journal') this.moveFocus(1);
    else if (input.wasPressed('interact')) this.buttons[this.focusIdx]?.click();
  }

  /** Potong teks agar tidak melebihi lebar tertentu (aman untuk font piksel maupun fallback). */
  private fitText(text: string, kind: TextKind, maxWidth: number): string {
    if (measureTextWidth(text, kind) <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && measureTextWidth(out + '…', kind) > maxWidth) out = out.slice(0, -1);
    return out + '…';
  }

  /** Warna token skill dipetakan ke palet UI. */
  private skillColor(token: string): number {
    switch (token) {
      case 'ok': return COLORS.ok;
      case 'accent': return COLORS.accent;
      case 'stamina': return COLORS.stamina;
      case 'danger': return COLORS.danger;
      case 'fg': return COLORS.fg;
      default: return COLORS.meta;
    }
  }

  /** Coba ambil frame atlas; null bila ikon belum tersedia di atlas. */
  private tryFrame(icon: string) {
    try {
      return this.game.assets.frame('objects', icon);
    } catch {
      return null;
    }
  }

  /** Gambar ikon skill: tekstur atlas bila ada, fallback ikon vektor piksel unik. */
  private drawSkillIcon(parent: Container, def: { icon: string; colorToken: string }, x: number, y: number, size: number, dim: boolean): void {
    const tex = this.tryFrame(def.icon);
    if (tex) {
      const sp = new Sprite(tex);
      sp.position.set(x, y);
      sp.width = size;
      sp.height = size;
      sp.tint = dim ? 0x6b8577 : 0xffffff;
      parent.addChild(sp);
      return;
    }
    const color = this.skillColor(def.colorToken);
    const sw = new Graphics();
    const scale = Math.min(1, size / 22);
    sw.position.set(x + size / 2, y + size / 2);
    sw.scale.set(scale);
    drawSkillGlyph(sw, def.icon, 0, 0, color, !dim);
    parent.addChild(sw);
  }

  /** Render the Skills Dossier — a diegetic archival document showing Regara's abilities. */
  private renderSkillsDossier(): void {
    const skills = this.world.skillProgression;
    const allDefs = this.game.content.skills;
    const equippedId = skills.equipped;

    // Pesan dipindahkan ke footer dossier agar tidak menimpa tombol/hint bawaan.
    this.messageText.visible = false;

    const left = 44;
    const right = 436;
    const bodyTop = 84;
    const bodyBottom = 216;

    // Header
    const title = makeText('DOSSIER KEMAMPUAN', 'display', COLORS.fg);
    title.position.set(left, 24);
    this.content.addChild(title);

    const countLabel = makeText(`${allDefs.length} TERCATAT`, 'micro', COLORS.meta, undefined, 'right');
    countLabel.anchor.set(1, 0);
    countLabel.position.set(right, 30);
    this.content.addChild(countLabel);

    const subtitle = makeText('SUBJEK: REGARA  ·  AKSES: TERBATAS', 'micro', COLORS.meta);
    subtitle.position.set(left, 46);
    this.content.addChild(subtitle);

    const divider = new Graphics();
    divider.moveTo(left, 64);
    divider.lineTo(right, 64);
    divider.stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.8 });
    this.content.addChild(divider);

    // Empty state
    if (allDefs.length === 0) {
      const none = makeText('BELUM ADA DATA KEMAMPUAN TERCATAT', 'body', COLORS.meta, 350, 'center');
      none.anchor.set(0.5, 0);
      none.position.set(INTERNAL_W / 2, 140);
      this.content.addChild(none);
      const emptyHint = makeText('Esc kembali', 'micro', COLORS.meta);
      emptyHint.position.set(left, 226);
      this.content.addChild(emptyHint);
      this.addButton('KEMBALI', () => this.closeSkills(), 344, 222, 92, false, 20);
      return;
    }

    // ===== Left column: scrollable skill list =====
    const LIST_W = 172;
    const VISIBLE_ROWS = 4;
    const ROW_H = 30;
    const ROW_PITCH = 32;
    const listBottom = bodyBottom;

    this.skillSel = Math.min(Math.max(0, this.skillSel), allDefs.length - 1);
    const maxScroll = Math.max(0, allDefs.length - VISIBLE_ROWS);
    if (this.skillSel < this.skillScroll) this.skillScroll = this.skillSel;
    if (this.skillSel >= this.skillScroll + VISIBLE_ROWS) this.skillScroll = this.skillSel - VISIBLE_ROWS + 1;
    this.skillScroll = Math.min(maxScroll, Math.max(0, this.skillScroll));

    const listLabel = makeText('DAFTAR KEMAMPUAN', 'micro', COLORS.meta);
    listLabel.position.set(left, 68);
    this.content.addChild(listLabel);

    const listCount = makeText(`${this.skillSel + 1}/${allDefs.length}`, 'micro', COLORS.meta, undefined, 'right');
    listCount.anchor.set(1, 0);
    listCount.position.set(left + LIST_W, 68);
    this.content.addChild(listCount);

    const listView = new Container();
    listView.eventMode = 'static';
    listView.hitArea = new Rectangle(left, bodyTop, LIST_W, listBottom - bodyTop);
    listView.on('wheel', (e: FederatedWheelEvent) => {
      if (maxScroll <= 0) return;
      const next = Math.min(maxScroll, Math.max(0, this.skillScroll + (e.deltaY > 0 ? 1 : -1)));
      if (next !== this.skillScroll) {
        this.skillScroll = next;
        this.game.audio.playSfx('sfx_ui');
        this.rebuild();
      }
    });
    this.content.addChild(listView);

    const listMask = new Graphics();
    listMask.rect(left, bodyTop, LIST_W, listBottom - bodyTop).fill(0xffffff);
    listView.mask = listMask;
    this.content.addChild(listMask);

    const visibleStart = this.skillScroll;
    const visibleEnd = Math.min(allDefs.length, visibleStart + VISIBLE_ROWS);
    for (let i = visibleStart; i < visibleEnd; i++) {
      const def = allDefs[i]!;
      const rowY = bodyTop + (i - visibleStart) * ROW_PITCH;
      const count = skills.countOf(def.id);
      const level = skills.levelOf(def.id);
      const unlocked = level > 0;
      const isEquipped = equippedId === def.id;
      const selected = this.skillSel === i;

      const rowBg = new Graphics();
      rowBg
        .rect(left, rowY, LIST_W, ROW_H)
        .fill({ color: COLORS.surfaceAlt, alpha: selected ? 0.95 : 0.35 })
        .stroke({
          width: selected ? 1 : 0.5,
          color: selected ? COLORS.accent : isEquipped ? COLORS.accentDim : COLORS.borderMuted,
        });
      if (selected) rowBg.rect(left, rowY, 2, ROW_H).fill(COLORS.accent);
      if (isEquipped) rowBg.rect(left + LIST_W - 11, rowY + 12, 5, 5).fill(COLORS.accent);
      rowBg.eventMode = 'static';
      rowBg.cursor = 'pointer';
      rowBg.on('pointertap', () => {
        if (this.skillSel === i) return;
        this.skillSel = i;
        this.message = '';
        this.game.audio.playSfx('sfx_ui');
        this.rebuild();
      });
      listView.addChild(rowBg);

      this.drawSkillIcon(listView, def, left + 6, rowY + 7, 16, !unlocked);

      const nameX = left + 28;
      const nameMax = LIST_W - 34;
      const name = makeText(this.fitText(def.name, 'meta', nameMax), 'meta', unlocked ? (isEquipped ? COLORS.accent : COLORS.fg) : COLORS.meta);
      name.position.set(nameX, rowY + 1);
      listView.addChild(name);

      const nextT = level < 3 ? def.thresholds[level] ?? null : null;
      const threshold = nextT ?? def.thresholds[def.thresholds.length - 1] ?? 0;
      const shown = threshold > 0 ? Math.min(count, threshold) : count;
      const subText = unlocked
        ? nextT !== null ? `Lv.${level} · ${shown}/${nextT}` : `Lv.${level} · MAX`
        : `Terkunci · ${shown}/${threshold}`;
      const sub = makeText(subText, 'micro', isEquipped ? COLORS.accent : COLORS.meta);
      sub.position.set(nameX, rowY + 16);
      listView.addChild(sub);
    }

    // Scrollbar
    const trackX = left + LIST_W + 4;
    const trackY = bodyTop;
    const trackH = bodyBottom - trackY;
    const thumbH = maxScroll > 0 ? Math.max(18, Math.round(trackH * Math.min(1, VISIBLE_ROWS / allDefs.length))) : trackH;
    const thumbY = maxScroll > 0 ? trackY + Math.round((trackH - thumbH) * (this.skillScroll / maxScroll)) : trackY;
    const sb = new Graphics();
    sb.rect(trackX, trackY, 3, trackH).fill({ color: COLORS.borderMuted, alpha: 0.35 });
    sb.rect(trackX, thumbY, 3, thumbH).fill({ color: maxScroll > 0 ? COLORS.accent : COLORS.borderMuted, alpha: 0.85 });
    this.content.addChild(sb);

    // ===== Right column: pinned ability detail pane =====
    const detailX = 230;
    const detailW = right - detailX; // 206
    const innerX = detailX + 8;
    const innerW = detailW - 16; // 190
    const innerRight = innerX + innerW;

    const detailLabel = makeText('KEMAMPUAN TERPILIH', 'micro', COLORS.meta);
    detailLabel.position.set(detailX, 68);
    this.content.addChild(detailLabel);

    const pane = new Graphics();
    pane
      .rect(detailX, bodyTop, detailW, bodyBottom - bodyTop)
      .fill({ color: COLORS.surfaceAlt, alpha: 0.55 })
      .stroke({ width: 0.5, color: COLORS.borderMuted });
    this.content.addChild(pane);

    const selDef = allDefs[this.skillSel]!;
    const selCount = skills.countOf(selDef.id);
    const selLevel = skills.levelOf(selDef.id);
    const selUnlocked = selLevel > 0;
    const selEquipped = equippedId === selDef.id;

    // Icon + name
    this.drawSkillIcon(this.content, selDef, innerX, bodyTop + 7, 18, !selUnlocked);
    const selName = makeText(
      this.fitText(selDef.name, 'meta', innerRight - (innerX + 24)),
      'meta',
      selEquipped ? COLORS.accent : selUnlocked ? COLORS.fg : COLORS.meta,
    );
    selName.position.set(innerX + 24, bodyTop + 8);
    this.content.addChild(selName);

    // Status + level
    const statusY = bodyTop + 29; // 113
    const statusText = selEquipped ? '● AKTIF' : selUnlocked ? '○ SIAP DIPASANG' : '○ TERKUNCI';
    const statusColor = selEquipped ? COLORS.accent : selUnlocked ? COLORS.ok : COLORS.meta;
    const status = makeText(statusText, 'micro', statusColor);
    status.position.set(innerX, statusY);
    this.content.addChild(status);

    const lvl = makeText(selUnlocked ? `Lv.${selLevel}/3` : '—', 'micro', selUnlocked ? COLORS.accent : COLORS.meta, undefined, 'right');
    lvl.anchor.set(1, 0);
    lvl.position.set(innerRight, statusY);
    this.content.addChild(lvl);

    // Progress bar toward next threshold
    const prevThreshold = selLevel === 0 ? 0 : selDef.thresholds[selLevel - 1] ?? 0;
    const nextT = selLevel < 3 ? selDef.thresholds[selLevel] ?? null : null;
    const frac = nextT !== null && nextT > prevThreshold
      ? Math.min(1, Math.max(0, (selCount - prevThreshold) / (nextT - prevThreshold)))
      : 1;
    const barY = bodyTop + 45; // 129
    const bar = new Graphics();
    bar.rect(innerX, barY, innerW, 3).fill({ color: COLORS.borderMuted, alpha: 0.55 });
    if (frac > 0) bar.rect(innerX, barY, innerW * frac, 3).fill({ color: selEquipped ? COLORS.accent : COLORS.ok });
    this.content.addChild(bar);

    const progText = nextT !== null ? `Progres ${Math.min(selCount, nextT)}/${nextT}` : 'Level maksimal';
    const prog = makeText(progText, 'micro', COLORS.meta);
    prog.position.set(innerX, bodyTop + 51); // 135
    this.content.addChild(prog);

    const trigFull = 'Pemicu: ' + this.getTriggerLabel(selDef.trigger);
    const trigMaxW = Math.max(40, innerW - measureTextWidth(progText, 'micro') - 8);
    const trig = makeText(this.fitText(trigFull, 'micro', trigMaxW), 'micro', COLORS.meta, undefined, 'right');
    trig.anchor.set(1, 0);
    trig.position.set(innerRight, bodyTop + 51);
    this.content.addChild(trig);

    // Divider
    const sepY = bodyTop + 68; // 152
    const sep = new Graphics();
    sep.moveTo(innerX, sepY);
    sep.lineTo(innerRight, sepY);
    sep.stroke({ width: 0.5, color: COLORS.borderMuted, alpha: 0.8 });
    this.content.addChild(sep);

    // Description (max 4 lines so it can never spill past the pinned pane)
    const descTop = bodyTop + 72; // 156
    const descLines = wrapNoteText(selDef.description, innerW, (s) => measureTextWidth(s, 'micro'));
    const maxLines = 4;
    let descStr: string;
    if (descLines.length > maxLines) {
      const clipped = descLines.slice(0, maxLines);
      clipped[maxLines - 1] = this.fitText(clipped[maxLines - 1]! + '…', 'micro', innerW);
      descStr = clipped.join('\n');
    } else {
      descStr = descLines.join('\n');
    }
    const desc = makeText(descStr, 'micro', selUnlocked ? COLORS.fg : COLORS.meta);
    desc.position.set(innerX, descTop);
    this.content.addChild(desc);

    // ===== Footer =====
    const footer = this.message
      ? makeText(this.fitText(this.message, 'micro', 190), 'micro', COLORS.accent)
      : makeText('↑↓ pilih · Enter pasang', 'micro', COLORS.meta);
    footer.position.set(left, 226);
    this.content.addChild(footer);

    this.addButton(
      'PASANG',
      () => {
        this.message = this.world.equipSkill(selDef.id);
        this.rebuild();
      },
      248,
      222,
      88,
      !selUnlocked || selEquipped,
      20,
    );
    this.addButton('KEMBALI', () => this.closeSkills(), 344, 222, 92, false, 20);
  }

  /** Tutup panel Kemampuan: kembali ke menu asal (profil/menu) atau keluar overlay langsung. */
  private closeSkills(): void {
    if (this.returnMode === 'close') this.world.closeOverlay();
    else this.switchMode(this.returnMode as PauseMode);
  }

  /** Get human-readable trigger label for dossier metadata. */
  private getTriggerLabel(trigger: string): string {
    switch (trigger) {
      case 'raw_meat': return 'Daging Mentah';
      case 'damage_taken': return 'Terkena Damage';
      case 'parry': return 'Parry';
      case 'perfect_dodge': return 'Dodge Sempurna';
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

