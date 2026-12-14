import type { Text } from 'pixi.js';
import type { NoteDef } from '../content/schema';
import type { Services } from '../core/Services';
import type { Journal } from '../game/Journal';
import { colors, fontSizes, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { createPanel } from '../ui/primitives';
import { UiScene } from './UiScene';

export interface NoteReaderSceneOptions {
  journal: Journal;
  notes: readonly NoteDef[];
  /** Static framing text from the mock; kept until narrative copy is authored. */
  intro?: string;
  chapterTitle?: string;
}

const MARGIN = 24;
const CONTENT_WIDTH = 432;

/**
 * S-05 Narrative Reader. Lists every journal note with an explicit collected
 * marker (`✓` plus "ditemukan") versus an undiscovered placeholder, so progress
 * never depends on colour alone.
 */
export class NoteReaderScene extends UiScene {
  readonly blocksRender = true;
  private readonly introText: Text;
  private readonly indicatorText: Text;

  constructor(
    services: Services,
    private readonly options: NoteReaderSceneOptions,
  ) {
    super(services);

    const header = createPanel(CONTENT_WIDTH, 36);
    header.position.set(MARGIN, 12);
    this.view.addChild(header);
    const title = uiText(options.chapterTitle ?? 'Jurnal — Bab 1: Hutan Malam', {
      color: colors.fg,
      size: fontSizes.body,
    });
    title.position.set(12, 10);
    header.addChild(title);

    this.introText = uiText(
      options.intro ??
        'Malam pertama di luar desa. Api unggun menyala di mulut gua — ranting terakhir dicatat sebelum tidur.',
      { color: colors.fg, size: fontSizes.body, width: 408 },
    );
    this.introText.position.set(MARGIN, 58);
    this.view.addChild(this.introText);

    this.indicatorText = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'right',
      width: 120,
    });
    this.indicatorText.anchor.set(1, 0);
    this.indicatorText.position.set(MARGIN + CONTENT_WIDTH, 96);
    this.view.addChild(this.indicatorText);

    let y = 118;
    options.notes.forEach((note, index) => {
      const collected = options.journal.has(note.id);
      const label = collected
        ? `✓ ${index + 1}. ${note.title} — ditemukan`
        : `${index + 1}. — belum ditemukan —`;
      const row = uiText(label, {
        color: collected ? colors.accent : colors.metadata,
        size: fontSizes.body,
        width: 408,
      });
      row.position.set(MARGIN, y);
      this.view.addChild(row);
      y += 20;
    });

    const hint = uiText('E / ESC — tutup', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'right',
    });
    hint.anchor.set(1, 0);
    hint.position.set(viewport.width - MARGIN, viewport.height - 18);
    this.view.addChild(hint);
  }

  override enter(): void {
    this.refresh();
  }

  override update(): void {
    const input = this.services.input;
    if (input?.wasPressed('interact') || this.escapePressed()) this.close();
  }

  private refresh(): void {
    const collected = this.options.journal.count;
    const total = this.options.notes.length;
    this.indicatorText.text = `${collected}/${total}`;
  }
}
