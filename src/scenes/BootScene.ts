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

  override enter(): void {
    // SceneManager attaches the boot view before enter, then queues this replacement.
    void this.showMenu();
  }

  override exit(): void {
    super.exit();
  }
}
