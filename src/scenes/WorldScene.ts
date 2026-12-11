import { Container, Text } from 'pixi.js';
import type { AreaDef } from '../content/schema';
import type { Services } from '../core/Services';
import { World } from '../ecs/World';
import type { SpriteView } from '../ecs/components/SpriteView';
import type { Transform } from '../ecs/components/Transform';
import { createPlayer } from '../entities/createPlayer';
import { CollisionSystem } from '../systems/CollisionSystem';
import { MovementSystem, type MovementInput } from '../systems/MovementSystem';
import { RenderSyncSystem } from '../systems/RenderSyncSystem';
import { CameraSystem } from '../systems/CameraSystem';
import { AreaFadeTransition } from '../world/AreaTransition';
import { AreaManager, findDoorAtPosition, findSpawn, type LoadedArea } from '../world/AreaManager';
import { Camera } from '../world/Camera';
import { interpretWorldMap, type WorldMapData } from '../world/interpretWorldMap';
import { parseTiledMap } from '../world/parseTiledMap';
import { TileCollisionGrid } from '../world/TileCollisionGrid';
import { WorldView } from '../world/WorldView';
import { ScaffoldScene } from './ScaffoldScene';

const PREVIEW_SCALE = 1;
const TILE_SIZE = 16;
const MAP_WIDTH = 15;
const MAP_HEIGHT = 8;

// Provisional two-area pair for the M3.8 transition smoke test; the five real
// MVP maps arrive in M3.9 and replace this inline placeholder.
const PLACEHOLDER_AREAS: AreaDef[] = [
  {
    id: 'area_guild',
    name: 'Guild Petualang',
    map: 'placeholder:guild',
    bundle: 'area:area_guild',
    safe: false,
  },
  {
    id: 'area_forest',
    name: 'Hutan',
    map: 'placeholder:forest',
    bundle: 'area:area_forest',
    safe: false,
  },
];

function borderCollision(): number[] {
  return Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, (_, index) => {
    const x = index % MAP_WIDTH;
    const y = Math.floor(index / MAP_WIDTH);
    // Keep the placeholder door tiles (right edge in guild, left edge in
    // forest, both on the player's row) walkable so the door can be reached.
    if (y === 5 && (x === 0 || x === MAP_WIDTH - 1)) return 0;
    return x === 0 || y === 0 || x === MAP_WIDTH - 1 || y === MAP_HEIGHT - 1 ? 1 : 0;
  });
}

function spawnObject(id: number, spawnId: string, x: number, y: number) {
  return {
    id,
    type: 'spawn',
    x,
    y,
    width: 0,
    height: 0,
    properties: [{ name: 'id', type: 'string', value: spawnId }],
  };
}

function doorObject(id: number, x: number, y: number, toArea: string, toSpawn: string) {
  return {
    id,
    type: 'door',
    x,
    y,
    width: TILE_SIZE,
    height: TILE_SIZE,
    properties: [
      { name: 'toArea', type: 'string', value: toArea },
      { name: 'toSpawn', type: 'string', value: toSpawn },
    ],
  };
}

function buildPlaceholderMap(areaId: string): WorldMapData {
  const isForest = areaId === 'area_forest';
  const rawMap = {
    type: 'map',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tilewidth: TILE_SIZE,
    tileheight: TILE_SIZE,
    infinite: false,
    tilesets: [{ firstgid: 1, source: 'placeholder.tsj' }],
    layers: [
      {
        id: 1,
        name: 'ground',
        type: 'tilelayer',
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        data: Array(MAP_WIDTH * MAP_HEIGHT).fill(isForest ? 3 : 1),
      },
      {
        id: 2,
        name: 'decor',
        type: 'tilelayer',
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        data: Array.from({ length: MAP_WIDTH * MAP_HEIGHT }, (_, i) =>
          i % (isForest ? 13 : 17) === 0 ? 2 : 0,
        ),
      },
      {
        id: 3,
        name: 'collision',
        type: 'tilelayer',
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        data: borderCollision(),
      },
      {
        id: 4,
        name: 'above',
        type: 'tilelayer',
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        data: Array(MAP_WIDTH * MAP_HEIGHT).fill(0),
      },
      {
        id: 5,
        name: 'objects',
        type: 'objectgroup',
        objects: isForest
          ? [
              spawnObject(1, 'start', 24, 72),
              spawnObject(2, 'from_guild', 24, 72),
              doorObject(3, 0, 80, 'area_guild', 'from_forest'),
            ]
          : [
              spawnObject(1, 'start', 120, 72),
              spawnObject(2, 'from_forest', 200, 72),
              doorObject(3, 224, 80, 'area_forest', 'from_guild'),
            ],
      },
    ],
  };
  return interpretWorldMap(parseTiledMap(rawMap));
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
  private readonly camera = new Camera(MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE, 480, 270);
  private readonly areaManager: AreaManager;
  private readonly fade: AreaFadeTransition;
  private currentMap: WorldMapData;
  private collisionGrid: TileCollisionGrid;
  private worldView: WorldView;

  constructor(
    services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openDialog: () => void = () => {},
    private readonly returnToMenu: () => void = () => {},
  ) {
    super(services, 'World — Placeholder', 'ESC: jeda  •  E: dialog  •  I: menu');
    this.currentMap = buildPlaceholderMap('area_guild');
    this.worldView = new WorldView(this.currentMap);
    this.worldView.scale.set(PREVIEW_SCALE);
    this.view.addChild(this.worldView);
    this.fade = new AreaFadeTransition(this.view, 480, 270, 200);
    this.collisionGrid = buildCollisionGrid(this.currentMap);

    const start = findSpawn(this.currentMap, 'start') ?? { x: 120, y: 72 };
    this.playerId = createPlayer(this.world, start.x, start.y);
    this.world.add<SpriteView>(this.playerId, 'spriteView', {
      assetId: 'placeholder:regara',
      width: 16,
      height: 24,
      footOffsetY: 22,
    });
    this.renderSync.sync(this.world, this.worldView.entityLayer);

    const initialView = this.worldView;
    this.areaManager = new AreaManager({
      areas: PLACEHOLDER_AREAS,
      loadArea: async (area) => {
        const map = buildPlaceholderMap(area.id);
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
    this.areaManager.adopt(
      {
        areaId: 'area_guild',
        map: this.currentMap,
        view: initialView,
        dispose: () => initialView.destroy({ children: true }),
      },
      'start',
    );
    addLabel(this.view, 'PROTOTIPE — TILE/CHARACTER PLACEHOLDER', 8, 8);
  }

  private applyArea(loaded: LoadedArea, spawnX: number, spawnY: number): void {
    const nextView = loaded.view as WorldView;
    this.view.removeChild(this.worldView);
    this.worldView = nextView;
    this.worldView.scale.set(PREVIEW_SCALE);
    this.view.addChild(this.worldView);
    this.fade.bringToFront();
    this.currentMap = loaded.map;
    this.collisionGrid = buildCollisionGrid(loaded.map);
    const transform = this.world.get<Transform>(this.playerId, 'transform');
    if (transform) {
      transform.x = spawnX;
      transform.y = spawnY;
    }
  }

  override update(dtSec = 1 / 60): void {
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
      if (transform) {
        const door = findDoorAtPosition(this.currentMap, transform.x + 8, transform.y + 12);
        if (door) {
          void this.areaManager.transitionTo(
            String(door.properties.toArea),
            String(door.properties.toSpawn),
          );
        }
      }
    }

    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('interact')) this.openDialog();
    if (this.services.input?.wasPressed('bag')) this.returnToMenu();
  }
}
