import { Container, Text } from 'pixi.js';
import type { Services } from '../core/Services';
import { World } from '../ecs/World';
import type { SpriteView } from '../ecs/components/SpriteView';
import { createPlayer } from '../entities/createPlayer';
import { RenderSyncSystem } from '../systems/RenderSyncSystem';
import { interpretWorldMap } from '../world/interpretWorldMap';
import { parseTiledMap } from '../world/parseTiledMap';
import { WorldView } from '../world/WorldView';
import { Camera } from '../world/Camera';
import { CameraSystem } from '../systems/CameraSystem';
import { ScaffoldScene } from './ScaffoldScene';

const PREVIEW_SCALE = 1;
const TILE_SIZE = 16;

function addLabel(view: Container, text: string, x: number, y: number): void {
  const label = new Text({
    text,
    style: { fill: 0xc8c0b4, fontFamily: 'monospace', fontSize: 8 },
  });
  label.position.set(x, y);
  view.addChild(label);
}

export class WorldScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  private readonly world = new World();
  private readonly playerId: number;
  private readonly renderSync = new RenderSyncSystem();
  private readonly cameraSystem = new CameraSystem();
  private readonly camera = new Camera(15 * TILE_SIZE, 8 * TILE_SIZE, 480, 270);
  private readonly worldView: WorldView;
  constructor(
    services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openDialog: () => void = () => {},
    private readonly returnToMenu: () => void = () => {},
  ) {
    super(services, 'World — Placeholder', 'ESC: jeda  •  E: dialog  •  I: menu');
    const rawMap = {
      type: 'map',
      orientation: 'orthogonal',
      renderorder: 'right-down',
      width: 15,
      height: 8,
      tilewidth: TILE_SIZE,
      tileheight: TILE_SIZE,
      infinite: false,
      tilesets: [{ firstgid: 1, source: 'placeholder.tsj' }],
      layers: [
        {
          id: 1,
          name: 'ground',
          type: 'tilelayer',
          width: 15,
          height: 8,
          data: Array(120).fill(1),
        },
        {
          id: 2,
          name: 'decor',
          type: 'tilelayer',
          width: 15,
          height: 8,
          data: Array.from({ length: 120 }, (_, i) => (i % 17 === 0 ? 2 : 0)),
        },
        {
          id: 3,
          name: 'above',
          type: 'tilelayer',
          width: 15,
          height: 8,
          data: Array(120).fill(0),
        },
        { id: 4, name: 'objects', type: 'objectgroup', objects: [] },
      ],
    };
    const map = interpretWorldMap(parseTiledMap(rawMap));
    this.worldView = new WorldView(map);
    this.worldView.scale.set(PREVIEW_SCALE);
    this.view.addChild(this.worldView);

    this.playerId = createPlayer(this.world, 120, 72);
    this.world.add<SpriteView>(this.playerId, 'spriteView', {
      assetId: 'placeholder:regara',
      width: 16,
      height: 24,
      footOffsetY: 22,
    });
    this.renderSync.sync(this.world, this.worldView.entityLayer);
    addLabel(this.view, 'PROTOTIPE — TILE/CHARACTER PLACEHOLDER', 8, 8);
  }
  override update(dtSec = 1 / 60): void {
    this.cameraSystem.update(this.world, this.playerId, this.camera, dtSec);
    this.worldView.position.set(
      -this.camera.position.x * PREVIEW_SCALE,
      -this.camera.position.y * PREVIEW_SCALE,
    );
    this.worldView.updateCulling(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.viewportWidth,
      this.camera.viewportHeight,
    );
    this.renderSync.sync(this.world, this.worldView.entityLayer);
    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('interact')) this.openDialog();
    if (this.services.input?.wasPressed('bag')) this.returnToMenu();
  }
}
