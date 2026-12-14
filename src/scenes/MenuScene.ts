import type { Services } from '../core/Services';
import type { SaveSummary } from '../save/SaveRepository';
import { fonts, fontSizes, colors, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { MenuList } from '../ui/menuList';
import { UiScene } from './UiScene';

export interface MenuSceneOptions {
  /** Starts a fresh game. */
  startWorld: () => void;
  /** Loads the most recent save; when absent the row stays disabled. */
  continueWorld?: () => void;
  /** Opens the settings panel. */
  openSettings: () => void;
  /** Latest save summary, used to label (or disable) the continue row. */
  latestSave?: SaveSummary | null;
}

/**
 * S-02 Menu Utama. The continue row is enabled only when a save exists and is
 * labelled with its area and day, so "what will I load?" is never a guess.
 */
export class MenuScene extends UiScene {
  readonly blocksRender = true;
  private readonly menu: MenuList;

  constructor(services: Services, options: MenuSceneOptions) {
    super(services);

    const title = uiText('A TRAVELER PLEDGE', {
      color: colors.accent,
      size: fontSizes.display,
      font: fonts.display,
      align: 'center',
    });
    title.anchor.set(0.5, 0);
    title.position.set(viewport.width / 2, 48);
    this.view.addChild(title);

    const subtitle = uiText('Jurnal Regara — Malam Pertama', {
      color: colors.fg,
      size: fontSizes.body,
      align: 'center',
    });
    subtitle.anchor.set(0.5, 0);
    subtitle.position.set(viewport.width / 2, 74);
    this.view.addChild(subtitle);

    this.menu = new MenuList(264, 24, 8);
    this.menu.position.set((viewport.width - 264) / 2, 112);
    this.menu.add({
      label: 'Game Baru',
      activate: () => this.activate(() => options.startWorld()),
    });
    const latest = options.latestSave ?? null;
    const continueEnabled = latest !== null && options.continueWorld !== undefined;
    this.menu.add({
      label: continueEnabled
        ? `Lanjutkan — ${latest.areaId} · Hari ${latest.day ?? 1}`
        : '⊘ Lanjutkan — Belum ada save',
      disabled: !continueEnabled,
      activate: () => {
        if (!continueEnabled) return;
        this.activate(() => options.continueWorld?.());
      },
    });
    this.menu.add({
      label: 'Pengaturan',
      activate: () => this.activate(() => options.openSettings()),
    });
    this.view.addChild(this.menu);

    const hint = uiText('↑↓ pilih · ENTER/E pilih', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'center',
    });
    hint.anchor.set(0.5, 0);
    hint.position.set(viewport.width / 2, 238);
    this.view.addChild(hint);
  }

  override update(): void {
    this.menu.handleInput(this.services.input);
  }

  private activate(action: () => void): void {
    this.services.audio?.playSfx('uiConfirm');
    action();
  }
}
