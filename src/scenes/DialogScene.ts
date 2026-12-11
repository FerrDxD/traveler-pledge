import { Text } from 'pixi.js';
import type { DialogSystem } from '../game/DialogSystem';
import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export interface DialogSceneOptions {
  dialog?: DialogSystem;
  onClose?: () => void;
}

/**
 * Dialog overlay. With an active DialogSystem, interact advances lines and
 * number keys (use_item_1/2 bindings) pick choices; ending the dialog closes
 * the scene. Without one it keeps the legacy scaffold behaviour (E closes).
 */
export class DialogScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = false;
  /** Set by whoever pushes this scene (SceneManager owner) to pop it on close. */
  onCloseRequest?: () => void;
  private readonly headingText: Text;
  private readonly detailText: Text;

  constructor(
    services: Services,
    private readonly options: DialogSceneOptions = {},
  ) {
    super(services, 'Dialog', 'E: tutup dialog');
    const texts = this.view.children.filter((child): child is Text => child instanceof Text);
    this.headingText = texts[0]!;
    this.detailText = texts[1]!;
    this.detailText.style.wordWrap = true;
    this.detailText.style.wordWrapWidth = 340;
    this.refresh();
  }

  override update(): void {
    const dialog = this.options.dialog;
    if (!dialog?.isActive()) {
      if (this.services.input?.wasPressed('interact')) this.close();
      return;
    }
    if (this.services.input?.wasPressed('use_item_1')) this.choose(0);
    else if (this.services.input?.wasPressed('use_item_2')) this.choose(1);
    else if (this.services.input?.wasPressed('interact')) {
      if (dialog.advance() === undefined) this.close();
    }
    this.refresh();
  }

  override render(): void {
    this.refresh();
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

  private close(): void {
    (this.options.onClose ?? this.onCloseRequest)?.();
  }

  private refresh(): void {
    const view = this.options.dialog?.currentView();
    if (!view) {
      this.headingText.text = 'Dialog';
      this.detailText.text = 'E: tutup dialog';
      return;
    }
    this.headingText.text = view.speaker ?? view.dialogId;
    const choiceLines = view.choices
      .map((choice) => `${choice.index + 1}) ${choice.text}`)
      .join('\n');
    this.detailText.text = choiceLines ? `${view.line}\n${choiceLines}` : view.line;
  }
}
