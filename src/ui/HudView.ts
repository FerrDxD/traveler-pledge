// HUD: HP/stamina, jam, cooldown dodge, 3 slot tas, prompt interaksi, toast, dan bar boss opsional.
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { AssetLoader } from '@/assets/AssetLoader';
import type { HudModel } from './hudModel';
import { COLORS, INTERNAL_H, INTERNAL_W } from './tokens';
import { drawPanel, makeText } from './primitives';

export class HudView extends Container {
  private bg = new Graphics();
  private hpLabel: Text;
  private stLabel: Text;
  private hpText: Text;
  private stText: Text;
  private clockText: Text;
  private dodgeText: Text;
  private lifestealText: Text;
  private promptText: Text;
  private toastText: Text;
  private bossName: Text;
  private bossHp: Text;
  private slotQty: Text[] = [];
  private slotIcons: Sprite[] = [];
  private promptKey = 'E';

  constructor(private assets: AssetLoader) {
    super();
    this.addChild(this.bg);
    this.hpLabel = makeText('HP', 'micro', COLORS.meta);
    this.stLabel = makeText('ST', 'micro', COLORS.meta);
    this.hpText = makeText('', 'micro', COLORS.fg);
    this.stText = makeText('', 'micro', COLORS.fg);
    this.clockText = makeText('', 'micro', COLORS.fg);
    this.clockText.anchor.set(0.5);
    this.dodgeText = makeText('', 'micro', COLORS.accent);
    this.dodgeText.anchor.set(0.5);
    this.lifestealText = makeText('', 'micro', COLORS.accent);
    this.lifestealText.anchor.set(0.5);
    this.lifestealText.visible = false;
    this.promptText = makeText('', 'micro', COLORS.fg);
    this.promptText.anchor.set(0.5);
    this.toastText = makeText('', 'micro', COLORS.fg);
    this.toastText.anchor.set(0.5);
    this.bossName = makeText('', 'micro', COLORS.fg);
    this.bossHp = makeText('', 'micro', COLORS.meta);
    this.bossHp.anchor.set(1, 0);
    this.hpLabel.position.set(14, 12);
    this.hpText.position.set(132, 12);
    this.stLabel.position.set(14, 24);
    this.stText.position.set(132, 24);
    this.addChild(
      this.hpLabel,
      this.stLabel,
      this.hpText,
      this.stText,
      this.clockText,
      this.dodgeText,
      this.lifestealText,
      this.promptText,
      this.toastText,
      this.bossName,
      this.bossHp,
    );
    for (let i = 0; i < 3; i++) {
      const icon = new Sprite();
      icon.scale.set(2);
      icon.visible = false;
      this.slotIcons.push(icon);
      this.addChild(icon);
      const qty = makeText('', 'micro', COLORS.fg);
      qty.anchor.set(0, 0);
      this.slotQty.push(qty);
      this.addChild(qty);
    }
    this.eventMode = 'none';
  }

  setPromptKey(key: string): void {
    this.promptKey = key;
  }

  updateHud(model: HudModel): void {
    const g = this.bg;
    g.clear();

    // --- vital (kiri atas) ---
    drawPanel(g, 8, 8, 196, 38);
    this.drawBar(g, 34, 13, 92, 8, model.hp.ratio, COLORS.hp);
    this.drawBar(g, 34, 26, 92, 8, model.stamina.ratio, COLORS.stamina);
    this.hpText.text = `${model.hp.value}/${model.hp.max}${model.hp.label ? ' ' + model.hp.label : ''}`;
    this.hpText.style.fill = model.hp.label === 'KRITIS' || model.hp.label === 'HABIS' ? COLORS.danger : COLORS.fg;
    this.stText.text = `${model.stamina.value}/${model.stamina.max}${model.stamina.label ? ' ' + model.stamina.label : ''}`;
    this.stText.style.fill = model.stamina.label === 'HABIS' ? COLORS.danger : COLORS.fg;

    // --- chip jam (kanan atas) ---
    drawPanel(g, 308, 8, 164, 20);
    this.clockText.text = model.clock.chip;
    this.clockText.position.set(390, 18);

    // --- tiga slot tas (kiri bawah) ---
    const baseY = INTERNAL_H - 8 - 36;
    for (let i = 0; i < 3; i++) {
      const s = model.bag[i]!;
      const x = 8 + i * 40;
      drawPanel(g, x, baseY, 36, 36, { fill: COLORS.surface, border: s.empty ? COLORS.borderMuted : COLORS.border, alpha: 0.94 });
      // nomor slot kecil di kiri atas
      const icon = this.slotIcons[i]!;
      if (s.icon) {
        try {
          icon.texture = this.assets.frame('objects', s.icon);
          icon.visible = true;
          icon.position.set(x + 2, baseY + 1);
        } catch {
          icon.visible = false;
        }
      } else {
        icon.visible = false;
      }
      const qty = this.slotQty[i]!;
      if (s.empty) {
        qty.text = '–';
        qty.anchor.set(0.5, 0);
        qty.style.fill = COLORS.borderMuted;
        qty.position.set(x + 18, baseY + 14);
      } else {
        qty.text = s.qtyText;
        qty.anchor.set(0, 0);
        qty.style.fill = s.full ? COLORS.accent : COLORS.fg;
        qty.position.set(x + 4, baseY + 23);
        g.rect(x + 3, baseY + 22, 31, 12).fill({ color: COLORS.canvas, alpha: 0.8 });
      }
      // pastikan teks di atas latar
      this.addChild(qty);
    }

    // --- indikator pasif lifesteal (kanan bawah, di atas dodge) ---
    if (model.lifesteal.active) {
      const ls = model.lifesteal;
      this.lifestealText.text = ls.text;
      const w = Math.ceil(this.lifestealText.width) + 14;
      const x = 472 - w;
      const y = 216;
      drawPanel(g, x, y, w, 18, {
        fill: ls.justHealed ? COLORS.surfaceAlt : COLORS.surface,
        border: ls.justHealed ? COLORS.ok : COLORS.border,
        alpha: 0.94,
      });
      this.lifestealText.style.fill = ls.justHealed ? COLORS.ok : COLORS.accent;
      this.lifestealText.position.set(x + w / 2, y + 9);
      this.lifestealText.visible = true;
    } else {
      this.lifestealText.visible = false;
    }

    // --- indikator dodge (kanan bawah) ---
    const dodgeColor = !model.dodge.ready ? COLORS.meta : COLORS.accent;
    drawPanel(g, 354, 242, 118, 20, { border: model.dodge.ready ? COLORS.accent : COLORS.border });
    this.dodgeText.text = model.dodge.ready ? `◇ ${model.dodge.text}` : `◆ ${model.dodge.text}`;
    this.dodgeText.style.fill = dodgeColor;
    this.dodgeText.position.set(413, 252);

    // --- prompt interaksi (tengah bawah) ---
    if (model.prompt) {
      this.promptText.text = `${this.promptKey}  ${model.prompt}`;
      this.promptText.style.fill = COLORS.fg;
      const w = Math.ceil(this.promptText.width) + 18;
      const x = Math.round(INTERNAL_W / 2 - w / 2);
      drawPanel(g, x, 238, w, 18, { accent: false, border: COLORS.accent });
      this.promptText.position.set(INTERNAL_W / 2, 247);
      this.promptText.visible = true;
    } else {
      this.promptText.visible = false;
    }

    // --- toast (tengah atas) ---
    if (model.toast) {
      this.toastText.text = model.toast;
      const w = Math.ceil(this.toastText.width) + 18;
      const x = Math.round(INTERNAL_W / 2 - w / 2);
      drawPanel(g, x, 40, w, 18, { accent: true, alpha: 0.95 });
      this.toastText.position.set(INTERNAL_W / 2, 49);
      this.toastText.visible = true;
    } else {
      this.toastText.visible = false;
    }

    // --- bar boss (tengah atas) ---
    if (model.boss) {
      drawPanel(g, 140, 62, 200, 30);
      this.bossName.text = model.boss.name;
      this.bossName.position.set(146, 66);
      this.bossHp.text = model.boss.text;
      this.bossHp.position.set(334, 66);
      this.drawBar(g, 146, 81, 188, 7, model.boss.ratio, COLORS.danger);
      this.bossName.visible = true;
      this.bossHp.visible = true;
    } else {
      this.bossName.visible = false;
      this.bossHp.visible = false;
    }
  }

  private drawBar(g: Graphics, x: number, y: number, w: number, h: number, ratio: number, color: number): void {
    g.rect(x, y, w, h).fill({ color: COLORS.canvas, alpha: 0.95 });
    const r = Math.max(0, Math.min(1, ratio));
    if (r > 0) g.rect(x + 1, y + 1, Math.max(1, Math.round((w - 2) * r)), h - 2).fill({ color });
    g.rect(x, y, w, h).stroke({ width: 1, color: COLORS.borderMuted, alpha: 1 });
    // penanda 25/50/75 persen
    for (const frac of [0.25, 0.5, 0.75]) {
      const tx = Math.round(x + w * frac);
      g.rect(tx, y + 1, 1, h - 2).fill({ color: COLORS.canvas, alpha: 0.5 });
    }
  }
}
