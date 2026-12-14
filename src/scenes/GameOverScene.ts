import type { Services } from '../core/Services';
import { colors, fontSizes, fonts, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { createPanel, UiButton } from '../ui/primitives';
import { UiScene } from './UiScene';

export interface GameOverSceneOptions {
  onExitToMenu?: () => void;
}

const PANEL_WIDTH = 320;
const PANEL_HEIGHT = 150;
const BUTTON_WIDTH = 136;
const BUTTON_HEIGHT = 24;
const BUTTON_GAP = 8;

/**
 * S-11 Game Over — PROVISIONAL (D-44). Save/load is M7, so "Muat Save Terakhir"
 * stays visible but disabled with an explicit M7 label; the provisional marker
 * is rendered on the screen itself, not only in documentation.
 */
export class GameOverScene extends UiScene {
  readonly blocksRender = true;
  private readonly buttons: UiButton[] = [];
  private readonly disabled: boolean[] = [];
  private selected = 1;

  constructor(
    services: Services,
    private readonly options: GameOverSceneOptions = {},
  ) {
    super(services);

    const panel = createPanel(PANEL_WIDTH, PANEL_HEIGHT);
    panel.position.set(
      (viewport.width - PANEL_WIDTH) / 2,
      (viewport.height - PANEL_HEIGHT) / 2,
    );
    this.view.addChild(panel);

    const provisional = uiText('PROVISIONAL (D-44)', {
      color: colors.danger,
      size: fontSizes.micro,
      align: 'center',
    });
    provisional.anchor.set(0.5, 0);
    provisional.position.set(PANEL_WIDTH / 2, 10);
    panel.addChild(provisional);

    const title = uiText('REGARA TUMBANG', {
      color: colors.accent,
      size: fontSizes.display,
      font: fonts.display,
      align: 'center',
    });
    title.anchor.set(0.5, 0);
    title.position.set(PANEL_WIDTH / 2, 26);
    panel.addChild(title);

    const body = uiText('Api unggun terakhir padam. Regara terbaring di malam asing.', {
      color: colors.fg,
      size: fontSizes.body,
      width: 280,
      align: 'center',
    });
    body.anchor.set(0.5, 0);
    body.position.set(PANEL_WIDTH / 2, 54);
    panel.addChild(body);

    const saveNote = uiText('Save/load menyusul di M7.', {
      color: colors.metadata,
      size: fontSizes.micro,
      align: 'center',
    });
    saveNote.anchor.set(0.5, 0);
    saveNote.position.set(PANEL_WIDTH / 2, 84);
    panel.addChild(saveNote);

    const load = new UiButton({
      label: '⊘ Muat Save Terakhir',
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      variant: 'disabled',
      onActivate: () => {},
    });
    load.position.set(20, 106);
    panel.addChild(load);
    const menu = new UiButton({
      label: 'Kembali ke Menu',
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      variant: 'default',
      onActivate: () => this.exitToMenu(),
      onHover: () => this.focus(1),
    });
    menu.position.set(20 + BUTTON_WIDTH + BUTTON_GAP, 106);
    panel.addChild(menu);
    this.buttons.push(load, menu);
    this.disabled.push(true, false);
    this.refresh();
  }

  /** First interactive row: the disabled save row is skipped. */
  get selectedIndex(): number {
    return this.selected;
  }

  override update(): void {
    const input = this.services.input;
    if (input?.wasPressed('move_left') || input?.wasPressed('move_up')) this.focus(1);
    if (input?.wasPressed('move_right') || input?.wasPressed('move_down')) this.focus(1);
    if (input?.wasPressed('interact')) {
      if (this.selected === 1) this.exitToMenu();
    }
    if (this.escapePressed()) this.exitToMenu();
  }

  private focus(index: number): void {
    if (index < 0 || index >= this.buttons.length) return;
    this.selected = index;
    this.refresh();
  }

  private refresh(): void {
    for (let index = 0; index < this.buttons.length; index += 1) {
      const button = this.buttons[index]!;
      if (this.disabled[index]) button.setVariant('disabled');
      else button.setVariant(index === this.selected ? 'focus' : 'default');
    }
  }

  private exitToMenu(): void {
    this.services.audio?.playSfx('uiConfirm');
    this.options.onExitToMenu?.();
  }
}
