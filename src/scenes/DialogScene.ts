import { Container, Graphics } from 'pixi.js';
import type { Services } from '../core/Services';
import type { DialogSystem } from '../game/DialogSystem';
import { colors, fontSizes, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { ChoiceRowView } from '../ui/primitives';
import { UiScene } from './UiScene';
import type { Text } from 'pixi.js';

export interface DialogSceneOptions {
  dialog?: DialogSystem;
  /** Fallback close handler for callers that do not use `onCloseRequest`. */
  onClose?: () => void;
}

const PANEL_X = 24;
const PANEL_WIDTH = 432;
const PANEL_BOTTOM = 24;
const PANEL_HEIGHT = 76;
const TEXT_WIDTH = 340;
const CHOICE_TOP = 56;
const CHOICE_GAP = 2;
const CHOICE_BOTTOM_PADDING = 14;

/**
 * S-04 Dialog dan Monolog. The world stays visible behind a dim overlay while
 * the dialog box sits on the bottom edge. Speakers, body text and numbered
 * choices all follow the modal typography from the mock; number keys pick a
 * choice and E advances or closes.
 */
export class DialogScene extends UiScene {
  readonly blocksRender = false;
  private readonly panel = new Container();
  private readonly panelBackground = new Graphics();
  private readonly speaker: Text;
  private readonly body: Text;
  private readonly cue: Text;
  private readonly portraitLabel: Text;
  private readonly choices: ChoiceRowView[] = [];
  private readonly choiceLayer = new Container();

  constructor(
    services: Services,
    private readonly options: DialogSceneOptions = {},
  ) {
    super(services, { opaque: false, dimAlpha: 0.4 });

    this.panel.addChild(this.panelBackground);
    this.speaker = uiText('', { color: colors.metadata, size: fontSizes.meta });
    this.speaker.position.set(12, 10);
    this.body = uiText('', { color: colors.fg, size: fontSizes.body, width: TEXT_WIDTH });
    this.body.position.set(12, 28);
    this.cue = uiText('▸', { color: colors.accent, size: fontSizes.body, align: 'right' });
    this.cue.anchor.set(1, 0);
    this.portraitLabel = uiText('Potret', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'center',
    });
    this.portraitLabel.anchor.set(0.5);
    this.portraitLabel.position.set(PANEL_WIDTH - 28, 28);
    this.choiceLayer.position.set(12, 0);
    this.panel.addChild(
      this.speaker,
      this.body,
      this.cue,
      this.portraitLabel,
      this.choiceLayer,
    );
    this.view.addChild(this.panel);

    for (let index = 0; index < 3; index += 1) {
      const row = new ChoiceRowView(TEXT_WIDTH);
      this.choices.push(row);
      this.choiceLayer.addChild(row);
    }

    this.refresh();
  }

  /** Body text, exposed for assertions and assistive tooling. */
  get bodyText(): string {
    return this.body.text;
  }

  get speakerText(): string {
    return this.speaker.text;
  }

  /** Numbered choice labels currently visible, for assertions/tooling. */
  get choiceTexts(): string[] {
    return this.choices
      .filter((row) => row.visible)
      .map((row, index) => `${index + 1}. ${this.options.dialog?.currentView()?.choices[index]?.text ?? ''}`);
  }

  override update(): void {
    const dialog = this.options.dialog;
    if (!dialog?.isActive()) {
      if (this.services.input?.wasPressed('interact')) this.close();
      return;
    }
    if (this.services.input?.wasPressed('use_item_1')) this.choose(0);
    else if (this.services.input?.wasPressed('use_item_2')) this.choose(1);
    else if (this.services.input?.wasPressed('use_item_3')) this.choose(2);
    else if (this.services.input?.wasPressed('interact')) {
      if (dialog.advance() === undefined) this.close();
    }
    this.refresh();
  }

  protected override close(): void {
    const handler = this.options.onClose ?? this.onCloseRequest;
    handler?.();
  }

  private choose(index: number): void {
    const dialog = this.options.dialog;
    if (!dialog?.isActive()) return;
    if ((dialog.currentView()?.choices.length ?? 0) <= index) return;
    try {
      dialog.choose(index);
    } catch {
      // Invalid choice indexes are ignored at the presentation layer.
    }
    this.refresh();
  }

  private refresh(): void {
    const view = this.options.dialog?.currentView();
    const hasChoices = (view?.choices.length ?? 0) > 0;

    this.speaker.text = view?.speaker ?? 'Regara';
    this.body.text = view?.line ?? '(tidak ada dialog aktif)';

    // Choice rows wrap, so the stack height and the panel height are measured
    // from the rows themselves instead of assuming one line per choice.
    let cursor = CHOICE_TOP;
    for (let index = 0; index < this.choices.length; index += 1) {
      const row = this.choices[index]!;
      const choice = view?.choices[index];
      row.visible = Boolean(choice);
      if (!choice) continue;
      row.update({ index, text: choice.text, selected: index === 0 });
      row.position.y = cursor;
      cursor += row.rowHeight + CHOICE_GAP;
    }

    // `cursor` is already an absolute offset inside the panel, so it is the
    // panel height once every visible choice has been stacked.
    const height = Math.max(PANEL_HEIGHT, cursor + CHOICE_BOTTOM_PADDING);
    const top = viewport.height - PANEL_BOTTOM - height;

    this.panel.position.set(PANEL_X, top);
    this.panelBackground.clear();
    this.panelBackground.rect(0, 0, PANEL_WIDTH, height).fill({ color: colors.surface });
    this.panelBackground
      .rect(0.5, 0.5, PANEL_WIDTH - 1, height - 1)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    this.panelBackground
      .rect(PANEL_WIDTH - 44.5, 11.5, 33, 33)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    this.portraitLabel.position.set(PANEL_WIDTH - 28, 27);
    this.cue.position.set(PANEL_WIDTH - 12, height - 20);
    this.cue.visible = !hasChoices;
  }

}

