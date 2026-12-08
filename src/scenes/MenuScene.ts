import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export class MenuScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  constructor(
    services: Services,
    private readonly startWorld: () => void = () => {},
  ) {
    super(services, 'A Traveler Pledge', 'E: mulai dunia');
  }
  override update(): void {
    if (this.services.input?.wasPressed('interact')) this.startWorld();
  }
}
