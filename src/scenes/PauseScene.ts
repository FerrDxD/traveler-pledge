import type { Services } from '../core/Services';
import { colors, fontSizes, fonts, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { createPanel } from '../ui/primitives';
import { MenuList } from '../ui/menuList';
import { UiScene } from './UiScene';

export interface PauseSceneOptions {
  onBag?: () => void;
  onQuestLog?: () => void;
  onSettings?: () => void;
  /** Opens the S-09 save/load panel for the running world. */
  onSaveLoad?: () => void;
  /** Whether the world can produce a save payload; the row stays disabled otherwise. */
  saveLoadEnabled?: boolean;
  onExitToMenu?: () => void;
}

/**
 * S-06 Menu Jeda. Pauses the world but keeps it visible behind a dim overlay.
 * Save is disabled with an explicit M7 label rather than silently doing
 * nothing; save/load is out of scope for M6.
 */
export class PauseScene extends UiScene {
  readonly blocksRender = false;
  private readonly menu: MenuList;

  constructor(
    services: Services,
    private readonly fallbackClose: () => void = () => {},
    options: PauseSceneOptions = {},
  ) {
    super(services, { opaque: false, dimAlpha: 0.62 });

    const panel = createPanel(240, 216);
    panel.position.set((viewport.width - 240) / 2, (viewport.height - 216) / 2);
    this.view.addChild(panel);

    const title = uiText('Jeda', {
      color: colors.accent,
      size: fontSizes.display,
      font: fonts.display,
      align: 'center',
    });
    title.anchor.set(0.5, 0);
    title.position.set(120, 12);
    panel.addChild(title);

    this.menu = new MenuList(216, 22, 4);
    this.menu.position.set(12, 42);
    this.menu.add({
      label: 'Lanjut',
      activate: () => this.closeScene(),
    });
    this.menu.add({
      label: 'Tas',
      activate: () => options.onBag?.(),
    });
    this.menu.add({
      label: 'Quest Log',
      activate: () => options.onQuestLog?.(),
    });
    this.menu.add({
      label: options.saveLoadEnabled === false ? '⊘ Simpan — belum ada game' : 'Simpan / Muat',
      disabled: options.saveLoadEnabled === false,
      activate: () => options.onSaveLoad?.(),
    });
    this.menu.add({
      label: 'Pengaturan',
      activate: () => options.onSettings?.(),
    });
    this.menu.add({
      label: 'Keluar ke Menu Utama',
      danger: true,
      activate: () => options.onExitToMenu?.(),
    });
    panel.addChild(this.menu);

    const hint = uiText('ESC — lanjut', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'center',
    });
    hint.anchor.set(0.5, 0);
    hint.position.set(120, 198);
    panel.addChild(hint);
  }

  override update(): void {
    if (this.escapePressed()) {
      this.closeScene();
      return;
    }
    this.menu.handleInput(this.services.input);
  }

  private closeScene(): void {
    if (this.onCloseRequest) this.onCloseRequest();
    else this.fallbackClose();
  }
}
