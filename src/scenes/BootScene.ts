import { Container, Graphics, Text } from 'pixi.js';
import type { Scene } from '../core/Scene';
import type { Services } from '../core/Services';
import { colors, fontSizes, fonts, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';

const PROGRESS_SEGMENTS = 10;
const PROGRESS_FILLED = 6;

/**
 * S-01 Boot Loading from the WP-02 mock: title, status line, segmented progress
 * bar, and the meta line. The bar is decorative — the scene is replaced as soon
 * as content validation and asset loading resolve, not when the bar fills.
 */
export class BootScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = true;

  private readonly statusText: Text;
  private readonly segments: Graphics[] = [];
  private elapsedMs = 0;

  constructor(
    private readonly services: Services,
    private readonly showMenu: () => Promise<void>,
  ) {
    const title = uiText('MEMUAT', {
      color: colors.accent,
      size: fontSizes.display,
      font: fonts.display,
      align: 'center',
    });
    title.anchor.set(0.5, 0);
    title.position.set(viewport.width / 2, 42);
    this.view.addChild(title);

    this.statusText = uiText('Memuat jurnal ransel.', {
      color: colors.fg,
      size: fontSizes.body,
      align: 'center',
    });
    this.statusText.anchor.set(0.5, 0);
    this.statusText.position.set(viewport.width / 2, 74);
    this.view.addChild(this.statusText);

    const progress = new Container();
    const progressWidth = 192;
    const progressHeight = 16;
    const segmentWidth = (progressWidth - 4 * 4) / PROGRESS_SEGMENTS;
    for (let index = 0; index < PROGRESS_SEGMENTS; index += 1) {
      const segment = new Graphics();
      segment.position.set(index * (segmentWidth + 4), 4);
      this.segments.push(segment);
      progress.addChild(segment);
    }
    const frame = new Graphics()
      .rect(0, 0, progressWidth, progressHeight)
      .fill({ color: colors.surface })
      .rect(0.5, 0.5, progressWidth - 1, progressHeight - 1)
      .stroke({ color: colors.borderMuted, width: 1, alignment: 0.5 });
    progress.addChildAt(frame, 0);
    progress.position.set((viewport.width - progressWidth) / 2, 96);
    this.view.addChild(progress);
    this.drawSegments(PROGRESS_FILLED);

    const meta = uiText('Bab 1 — Hutan Malam', {
      color: colors.metadata,
      size: fontSizes.meta,
      align: 'center',
    });
    meta.anchor.set(0.5, 0);
    meta.position.set(viewport.width / 2, 126);
    this.view.addChild(meta);
  }

  showFailure(message: string): void {
    this.statusText.text = message;
  }

  enter(): void {
    // SceneManager attaches the boot view before enter, then queues this replacement.
    void this.showMenu().catch((error: unknown) => {
      this.showFailure(
        error instanceof Error
          ? error.message
          : 'Konten atau aset gagal dimuat. Periksa data dan aset game.',
      );
    });
  }

  update(dtSec = 1 / 60): void {
    this.elapsedMs += Number.isFinite(dtSec) && dtSec > 0 ? dtSec * 1000 : 1000 / 60;
    this.drawSegments(
      Math.min(PROGRESS_SEGMENTS, PROGRESS_FILLED + Math.floor(this.elapsedMs / 90)),
    );
  }

  exit(): void {
    this.view.destroy({ children: true });
  }

  render(): void {}

  private drawSegments(filled: number): void {
    for (let index = 0; index < this.segments.length; index += 1) {
      const segment = this.segments[index]!;
      const on = index < filled;
      segment.clear();
      segment
        .rect(0, 0, (192 - 4 * 4) / PROGRESS_SEGMENTS, 8)
        .fill({ color: on ? colors.accent : colors.borderMuted });
    }
  }
}