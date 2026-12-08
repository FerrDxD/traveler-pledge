import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export class DialogScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = false;
  constructor(
    services: Services,
    private readonly close: () => void = () => {},
  ) {
    super(services, 'Dialog', 'E: tutup dialog');
  }
  override update(): void {
    if (this.services.input?.wasPressed('interact')) this.close();
  }
}
