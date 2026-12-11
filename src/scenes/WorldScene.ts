import { Container, Text } from 'pixi.js';
import type { AreaDef } from '../content/schema';
import { loadContent } from '../content/loadContent';
import type { Services } from '../core/Services';
import { World } from '../ecs/World';
import type { SpriteView } from '../ecs/components/SpriteView';
import type { Collider } from '../ecs/components/Collider';
import type { Transform } from '../ecs/components/Transform';
import { createPlayer } from '../entities/createPlayer';
import { CollisionSystem } from '../systems/CollisionSystem';
import { MovementSystem, type MovementInput } from '../systems/MovementSystem';
import { RenderSyncSystem } from '../systems/RenderSyncSystem';
import { CameraSystem } from '../systems/CameraSystem';
import { AreaFadeTransition } from '../world/AreaTransition';
import {
  AreaManager,
  findDoorAtPosition,
  findDoorOverlappingRect,
  type LoadedArea,
} from '../world/AreaManager';
import { Camera } from '../world/Camera';
import { interpretWorldMap, type WorldMapData } from '../world/interpretWorldMap';
import { parseTiledMap } from '../world/parseTiledMap';
import { TileCollisionGrid } from '../world/TileCollisionGrid';
import { WorldView } from '../world/WorldView';
import { ScaffoldScene } from './ScaffoldScene';

const PREVIEW_SCALE = 1;
const VIEWPORT_WIDTH = 480;
const VIEWPORT_HEIGHT = 270;

export type AreaMapLoader = (area: AreaDef) => Promise<WorldMapData>;

async function fetchAreaMap(area: AreaDef): Promise<WorldMapData> {
  const response = await fetch(area.map);
  if (!response.ok) {
    throw new Error(`Failed to load area map "${area.map}": HTTP ${response.status}`);
  }
  return interpretWorldMap(parseTiledMap(await response.json()));
}

function buildCollisionGrid(map: WorldMapData): TileCollisionGrid {
  return new TileCollisionGrid(
    map.width,
    map.height,
    map.tileWidth,
    map.tileHeight,
    map.collision?.data ?? Array<number>(map.width * map.height).fill(0),
  );
}

function addLabel(view: Container, text: string, x: number, y: number): Text {
  const label = new Text({
    text,
    style: { fill: 0xc8c0b4, fontFamily: 'monospace', fontSize: 8 },
  });
  label.position.set(x, y);
  view.addChild(label);
  return label;
}

export class WorldScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  private readonly world = new World();
  private readonly playerId: number;
  private readonly renderSync = new RenderSyncSystem();
  private readonly movementSystem = new MovementSystem();
  private readonly collisionSystem = new CollisionSystem();
  private readonly movementInputs = new Map<number, MovementInput>();
  private readonly cameraSystem = new CameraSystem();
  private camera = new Camera(320, 192, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
  private readonly areaManager: AreaManager;
  private readonly fade: AreaFadeTransition;
  private currentMap?: WorldMapData;
  private collisionGrid?: TileCollisionGrid;
  private worldView?: WorldView;

  constructor(
    services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openDialog: () => void = () => {},
    private readonly returnToMenu: () => void = () => {},
    loadAreaMap: AreaMapLoader = fetchAreaMap,
  ) {
    super(services, 'World — Placeholder', 'ESC: jeda  •  E: dialog  •  I: menu');
    this.fade = new AreaFadeTransition(this.view, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, 200);
    this.playerId = createPlayer(this.world, 0, 0);
    this.world.add<SpriteView>(this.playerId, 'spriteView', {
      assetId: 'placeholder:regara',
      width: 16,
      height: 24,
      footOffsetY: 22,
    });

    this.areaManager = new AreaManager({
      areas: loadContent().areas(),
      loadArea: async (area) => {
        const map = await loadAreaMap(area);
        const view = new WorldView(map);
        view.scale.set(PREVIEW_SCALE);
        return {
          areaId: area.id,
          map,
          view,
          dispose: () => view.destroy({ children: true }),
        };
      },
      transition: this.fade,
      onAreaChanged: (loaded, spawn) => this.applyArea(loaded, spawn.x, spawn.y),
    });
    void this.areaManager.enter('area_guild', 'start');
    addLabel(this.view, 'PROTOTIPE — TILE/CHARACTER PLACEHOLDER', 8, 8);
  }

  private applyArea(loaded: LoadedArea, spawnX: number, spawnY: number): void {
    const nextView = loaded.view as WorldView;
    if (this.worldView) this.view.removeChild(this.worldView);
    this.worldView = nextView;
    this.worldView.scale.set(PREVIEW_SCALE);
    this.view.addChild(this.worldView);
    this.fade.bringToFront();
    this.currentMap = loaded.map;
    this.collisionGrid = buildCollisionGrid(loaded.map);
    this.camera = new Camera(
      loaded.map.width * loaded.map.tileWidth,
      loaded.map.height * loaded.map.tileHeight,
      VIEWPORT_WIDTH,
      VIEWPORT_HEIGHT,
    );
    const transform = this.world.get<Transform>(this.playerId, 'transform');
    if (transform) {
      transform.x = spawnX;
      transform.y = spawnY;
    }
    this.renderSync.sync(this.world, this.worldView.entityLayer);
  }

  override update(dtSec = 1 / 60): void {
    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('interact')) this.openDialog();
    if (this.services.input?.wasPressed('bag')) this.returnToMenu();
    if (!this.worldView || !this.currentMap || !this.collisionGrid) return;

    if (!this.areaManager.isTransitioning) {
      const input = this.services.input;
      const x = (input?.isDown('move_right') ? 1 : 0) - (input?.isDown('move_left') ? 1 : 0);
      const y = (input?.isDown('move_down') ? 1 : 0) - (input?.isDown('move_up') ? 1 : 0);
      this.movementInputs.set(this.playerId, { x, y });
      this.movementSystem.update(this.world, this.movementInputs);
      this.collisionSystem.update(this.world, this.collisionGrid, dtSec);
    }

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

    if (!this.areaManager.isTransitioning) {
      const transform = this.world.get<Transform>(this.playerId, 'transform');
      const collider = this.world.get<Collider>(this.playerId, 'collider');
      if (transform && collider) {
        // Overlap covers approaches along a wall; the center-point check
        // covers spawns aligned exactly on a tile boundary with the door.
        const door =
          findDoorOverlappingRect(this.currentMap, {
            x: transform.x + collider.offsetX,
            y: transform.y + collider.offsetY,
            width: collider.width,
            height: collider.height,
          }) ?? findDoorAtPosition(this.currentMap, transform.x + 8, transform.y + 12);
        if (door) {
          void this.areaManager.transitionTo(
            String(door.properties.toArea),
            String(door.properties.toSpawn),
          );
        }
      }
    }
  }
}
