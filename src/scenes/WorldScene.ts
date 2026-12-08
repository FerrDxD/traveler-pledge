import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

export class WorldScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  constructor(
    services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openDialog: () => void = () => {},
    private readonly returnToMenu: () => void = () => {},
  ) {
    super(services, 'World — Scaffold', 'ESC: jeda  •  E: dialog  •  I: menu');
  }
  override update(): void {
    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('interact')) this.openDialog();
    if (this.services.input?.wasPressed('bag')) this.returnToMenu();
  }
}
