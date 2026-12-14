import type { Services } from '../core/Services';
import { fonts, fontSizes, colors, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { MenuList } from '../ui/menuList';
import { UiScene } from './UiScene';

/**
 * S-02 Menu Utama. "Lanjutkan" is disabled until save/load lands in M7; the
 * row stays visible so the missing feature is explicit rather than hidden.
 */
export class MenuScene extends UiScene {
  readonly blocksRender = true;
  private readonly menu: MenuList;

  constructor(
    services: Services,
    private readonly startWorld: () => void = () => {},
    private readonly openSettings: () => void = () => {},
  ) {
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
      activate: () => this.activate(() => this.startWorld()),
    });
    this.menu.add({
      label: '⊘ Lanjutkan — Belum ada save',
      disabled: true,
      activate: () => {},
    });
    this.menu.add({
      label: 'Pengaturan',
      activate: () => this.activate(() => this.openSettings()),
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
