import { Text } from 'pixi.js';
import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export class BootScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;

  constructor(
    services: Services,
    private readonly showMenu: () => Promise<void>,
  ) {
    super(services, 'A Traveler Pledge', 'Memuat…');
  }

  showFailure(message: string): void {
    const detail = this.view.children.find(
      (child) => child instanceof Text && child.text === 'Memuat…',
    );
    if (detail instanceof Text) detail.text = message;
  }

  override enter(): void {
    // SceneManager attaches the boot view before enter, then queues this replacement.
    void this.showMenu().catch((error: unknown) => {
      this.showFailure(
        error instanceof Error
          ? error.message
          : 'Konten atau aset gagal dimuat. Periksa data dan aset game.',
      );
    });
  }

  override exit(): void {
    super.exit();
  }
}
