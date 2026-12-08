import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export class PauseScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = false;
  constructor(
    services: Services,
    private readonly close: () => void = () => {},
  ) {
    super(services, 'Jeda', 'ESC: lanjutkan');
  }
  override update(): void {
    if (this.services.input?.wasPressed('pause')) this.close();
  }
}
