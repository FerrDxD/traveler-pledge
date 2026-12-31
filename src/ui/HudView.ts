// HUD: HP/stamina, jam, cooldown dodge, 3 slot tas, prompt interaksi, toast, dan bar boss opsional.
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { AssetLoader } from '@/assets/AssetLoader';
import type { HudModel } from './hudModel';
import { COLORS, INTERNAL_H, INTERNAL_W } from './tokens';
import { drawPanel, makeText, type PanelOpts } from './primitives';

/** Gambar ikon vektor piksel unik untuk setiap skill aktif sesuai colorToken. */
export function drawSkillGlyph(g: Graphics, icon: string, cx: number, cy: number, color: number, ready: boolean): void {
  const a = ready ? 1 : 0.45;
  if (icon === 'skill_acid_gut') {
    // Tetes asam + gelembung racun
    g.poly([cx, cy - 9, cx + 6, cy + 1, cx + 4, cy + 7, cx, cy + 9, cx - 4, cy + 7, cx - 6, cy + 1]).fill({ color, alpha: a });
    g.circle(cx - 2, cy + 2, 2).fill({ color: COLORS.surface, alpha: 0.65 });
    g.circle(cx + 2, cy - 1, 1.5).fill({ color: COLORS.fg, alpha: a * 0.85 });
    g.circle(cx + 5, cy - 6, 1.5).fill({ color, alpha: a * 0.85 });
    return;
  }
  if (icon === 'skill_iron_stand') {
    // Perisai kokoh dengan garis tengah
    g.poly([cx - 7, cy - 7, cx + 7, cy - 7, cx + 7, cy + 1, cx, cy + 9, cx - 7, cy + 1]).fill({ color, alpha: a });
    g.poly([cx - 5, cy - 5, cx + 5, cy - 5, cx + 5, cy, cx, cy + 6, cx - 5, cy]).fill({ color: COLORS.surface, alpha: 0.55 });
    g.rect(cx - 1, cy - 5, 2, 11).fill({ color, alpha: a });
    g.rect(cx - 4, cy - 1, 8, 2).fill({ color, alpha: a });
    return;
  }
  if (icon === 'skill_echo_slash') {
    // Gelombang tebas ganda
    g.beginPath();
    g.moveTo(cx - 7, cy + 6);
    g.quadraticCurveTo(cx - 1, cy - 6, cx + 7, cy - 7);
    g.stroke({ width: 3, color, alpha: a });
    g.beginPath();
    g.moveTo(cx - 4, cy + 8);
    g.quadraticCurveTo(cx + 2, cy - 1, cx + 8, cy - 1);
    g.stroke({ width: 2, color: COLORS.fg, alpha: a * 0.75 });
    return;
  }
  if (icon === 'skill_shadow_step') {
    // Siluet dash + jejak kecepatan
    g.rect(cx - 8, cy - 4, 5, 2).fill({ color, alpha: a * 0.45 });
    g.rect(cx - 9, cy, 6, 2).fill({ color, alpha: a * 0.65 });
    g.rect(cx - 7, cy + 4, 4, 2).fill({ color, alpha: a * 0.35 });
    g.poly([cx - 1, cy - 7, cx + 7, cy, cx - 1, cy + 7, cx + 2, cy]).fill({ color, alpha: a });
    return;
  }
  if (icon === 'skill_war_cry') {
    // Gelombang pekik / ledakan suara (beginPath mencegah garis nyasar dari titik sebelumnya)
    g.circle(cx - 3, cy, 3).fill({ color, alpha: a });
    g.rect(cx - 7, cy - 2, 3, 4).fill({ color, alpha: a });
    g.beginPath();
    g.arc(cx - 2, cy, 6, -Math.PI * 0.4, Math.PI * 0.4, false);
    g.stroke({ width: 2, color, alpha: a });
    g.beginPath();
    g.arc(cx - 2, cy, 10, -Math.PI * 0.4, Math.PI * 0.4, false);
    g.stroke({ width: 2, color, alpha: a * 0.7 });
    return;
  }
  // Fallback generik: diamond
  g.poly([cx, cy - 7, cx + 7, cy, cx, cy + 7, cx - 7, cy]).fill({ color, alpha: a });
}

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
  // Skill indicator (T10)
  private skillIcon: Sprite;
  private skillIconGfx: Graphics;
  private skillBg: Graphics;
  private skillCooldown: Graphics;
  private skillLabel: Text;
  // Banner (T10)
  private bannerText: Text;
  private bannerBg: Graphics;
  private bannerRemainingMs = 0;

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
    this.hpLabel.position.set(16, 13);
    this.hpText.anchor.set(1, 0);
    this.hpText.position.set(188, 13);
    this.stLabel.position.set(16, 26);
    this.stText.anchor.set(1, 0);
    this.stText.position.set(188, 26);
    // Skill indicator (T10) - di kanan atas, di bawah jam
    this.skillBg = new Graphics();
    this.addChild(this.skillBg);
    this.skillIcon = new Sprite();
    this.skillIcon.scale.set(2);
    this.skillIcon.anchor.set(0.5);
    this.addChild(this.skillIcon);
    this.skillIconGfx = new Graphics();
    this.addChild(this.skillIconGfx);
    this.skillCooldown = new Graphics();
    this.addChild(this.skillCooldown);
    this.skillLabel = makeText('Q', 'micro', COLORS.fg);
    this.skillLabel.anchor.set(0.5);
    this.addChild(this.skillLabel);
    // Banner (T10) - tengah atas
    this.bannerBg = new Graphics();
    this.addChild(this.bannerBg);
    this.bannerText = makeText('', 'body', COLORS.fg);
    this.bannerText.anchor.set(0.5);
    this.addChild(this.bannerText);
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

  /** Gambar kotak panel tanpa memanggil g.clear() agar elemen HUD lain tidak terhapus. */
  private drawBox(g: Graphics, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): void {
    g.rect(x, y, w, h).fill({ color: opts.fill ?? COLORS.surface, alpha: opts.alpha ?? 0.94 });
    g.rect(x, y, w, h).stroke({ width: 1, color: opts.border ?? COLORS.border, alpha: 0.9 });
    if (opts.accent) g.rect(x, y, w, 1).fill({ color: COLORS.accent });
  }

  updateHud(model: HudModel): void {
    const g = this.bg;
    g.clear();

    // --- vital (kiri atas) ---
    this.drawBox(g, 8, 8, 188, 38);
    this.drawBar(g, 36, 14, 92, 8, model.hp.ratio, COLORS.hp);
    this.drawBar(g, 36, 27, 92, 8, model.stamina.ratio, COLORS.stamina);
    this.hpText.text = `${model.hp.value}/${model.hp.max}${model.hp.label ? ' ' + model.hp.label : ''}`;
    this.hpText.style.fill = model.hp.label === 'KRITIS' || model.hp.label === 'HABIS' ? COLORS.danger : COLORS.fg;
    this.stText.text = `${model.stamina.value}/${model.stamina.max}${model.stamina.label ? ' ' + model.stamina.label : ''}`;
    this.stText.style.fill = model.stamina.label === 'HABIS' ? COLORS.danger : COLORS.fg;

    // --- chip jam (kanan atas) ---
    this.drawBox(g, 308, 8, 164, 20);
    this.clockText.text = model.clock.chip;
    this.clockText.position.set(390, 18);

    // --- skill indicator (kanan atas, di bawah jam) (T10) ---
    this.renderSkill(g, model.skill);

    // --- banner unlock (tengah atas) (T10) ---
    this.renderBanner(g, model.banner);

    // --- tiga slot tas (kiri bawah) ---
    const baseY = INTERNAL_H - 8 - 36;
    for (let i = 0; i < 3; i++) {
      const s = model.bag[i]!;
      const x = 8 + i * 40;
      this.drawBox(g, x, baseY, 36, 36, {
        fill: COLORS.surface,
        border: s.empty ? COLORS.borderMuted : COLORS.border,
        alpha: 0.94,
      });
      // ikon item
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
      const y = 218;
      this.drawBox(g, x, y, w, 18, {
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
    this.drawBox(g, 354, 242, 118, 20, { border: model.dodge.ready ? COLORS.accent : COLORS.border });
    this.dodgeText.text = model.dodge.ready ? `◇ ${model.dodge.text}` : `◆ ${model.dodge.text}`;
    this.dodgeText.style.fill = dodgeColor;
    this.dodgeText.position.set(413, 252);

    // --- prompt interaksi (tengah bawah) ---
    if (model.prompt) {
      this.promptText.text = `${this.promptKey}  ${model.prompt}`;
      this.promptText.style.fill = COLORS.fg;
      const w = Math.ceil(this.promptText.width) + 18;
      const x = Math.round(INTERNAL_W / 2 - w / 2);
      this.drawBox(g, x, 242, w, 20, { accent: false, border: COLORS.accent });
      this.promptText.position.set(INTERNAL_W / 2, 252);
      this.promptText.visible = true;
    } else {
      this.promptText.visible = false;
    }

    // --- toast (tengah atas, 6px di bawah panel vital y=8..46) ---
    if (model.toast) {
      this.toastText.text = model.toast;
      const w = Math.ceil(this.toastText.width) + 18;
      const x = Math.round(INTERNAL_W / 2 - w / 2);
      this.drawBox(g, x, 52, w, 18, { accent: true, alpha: 0.95 });
      this.toastText.position.set(INTERNAL_W / 2, 61);
      this.toastText.visible = true;
    } else {
      this.toastText.visible = false;
    }

    // --- bar boss (tengah atas, di bawah toast) ---
    if (model.boss) {
      this.drawBox(g, 140, 76, 200, 30);
      this.bossName.text = model.boss.name;
      this.bossName.position.set(146, 80);
      this.bossHp.text = model.boss.text;
      this.bossHp.position.set(334, 80);
      this.drawBar(g, 146, 95, 188, 7, model.boss.ratio, COLORS.danger);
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

  /** Render skill indicator: icon + cooldown sweep + Q label + ready state. */
  private renderSkill(_g: Graphics, skill: HudModel['skill']): void {
    const x = 456; // kanan atas, tepi kanan sejajar chip jam (472)
    const y = 50; // top edge 34, jarak 6px di bawah chip jam (8..28)
    const size = 28;
    const pad = 2;
    this.skillBg.clear();
    this.skillIconGfx.clear();
    this.skillCooldown.clear();

    if (!skill.skillId || !skill.icon) {
      this.skillIcon.visible = false;
      this.skillLabel.visible = false;
      return;
    }

    const token = skill.colorToken ?? 'fg';
    const iconColor = COLORS[token as keyof typeof COLORS] ?? COLORS.fg;

    // Background panel dengan border mengikuti warna token skill saat siap
    drawPanel(this.skillBg, x - size / 2 - pad, y - size / 2 - pad, size + pad * 2, size + pad * 2, {
      fill: COLORS.surface,
      border: skill.ready ? iconColor : COLORS.borderMuted,
      alpha: 0.94,
    });

    // Coba sprite atlas; jika tidak ada di atlas, gambar ikon vektor piksel unik
    let usedSprite = false;
    try {
      this.skillIcon.texture = this.assets.frame('objects', skill.icon);
      this.skillIcon.visible = true;
      this.skillIcon.position.set(x, y);
      this.skillIcon.tint = iconColor;
      usedSprite = true;
    } catch {
      this.skillIcon.visible = false;
    }

    if (!usedSprite) {
      drawSkillGlyph(this.skillIconGfx, skill.icon, x, y, iconColor, skill.ready);
    }

    // Cooldown sweep (arc from top, clockwise)
    if (skill.cooldownMs > 0) {
      const sweepRatio = Math.min(1, skill.cooldownMs / 10000); // assume max 10s cooldown for visual
      if (sweepRatio > 0) {
        const radius = size / 2 + 2;
        this.skillCooldown.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sweepRatio, false);
        this.skillCooldown.stroke({ width: 3, color: COLORS.danger, alpha: 0.8 });
      }
    }

    // Q label
    this.skillLabel.text = skill.ready ? 'Q' : '⏳';
    this.skillLabel.style.fill = skill.ready ? iconColor : COLORS.meta;
    this.skillLabel.position.set(x, y + size / 2 + 10);
    this.skillLabel.visible = true;
  }

  /** Render unlock banner (tengah atas). */
  private renderBanner(g: Graphics, banner: HudModel['banner']): void {
    this.bannerBg.clear();
    if (!banner || banner.remainingMs <= 0) {
      this.bannerText.visible = false;
      this.bannerRemainingMs = 0;
      return;
    }
    this.bannerRemainingMs = banner.remainingMs;
    const text = `✦ Terbuka: ${banner.text} ✦`;
    this.bannerText.text = text;
    this.bannerText.style.fill = COLORS[banner.colorToken as keyof typeof COLORS] ?? COLORS.accent;
    const w = Math.ceil(this.bannerText.width) + 24;
    const x = Math.round(INTERNAL_W / 2 - w / 2);
    const y = 68; // di bawah jam
    drawPanel(this.bannerBg, x, y, w, 22, {
      fill: COLORS.surface,
      border: COLORS[banner.colorToken as keyof typeof COLORS] ?? COLORS.accent,
      alpha: 0.95,
    });
    this.bannerText.position.set(INTERNAL_W / 2, y + 11);
    this.bannerText.visible = true;
  }
}
