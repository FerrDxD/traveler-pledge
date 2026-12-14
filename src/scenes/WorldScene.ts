import { Container } from 'pixi.js';
import type { AreaDef, AttackDef, StatusEffectDef } from '../content/schema';
import { loadContent } from '../content/loadContent';
import type { Services } from '../core/Services';
import type { Scene } from '../core/Scene';
import { World } from '../ecs/World';
import type { SpriteView } from '../ecs/components/SpriteView';
import type { Collider } from '../ecs/components/Collider';
import type { EnemyAi } from '../ecs/components/EnemyAi';
import type { Health } from '../ecs/components/Health';
import type { Stamina } from '../ecs/components/Stamina';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Transform } from '../ecs/components/Transform';
import { createEnemy } from '../entities/createEnemy';
import { createPlayer, PLAYER_BASE_ATK, PLAYER_BASE_DEF } from '../entities/createPlayer';
import { Equipment, syncPlayerCombatant } from '../game/Equipment';
import { CollisionSystem } from '../systems/CollisionSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { EnemyAISystem, getEngagedEnemyIds } from '../systems/EnemyAISystem';
import { MovementSystem, type MovementInput } from '../systems/MovementSystem';
import { PickupSystem } from '../systems/PickupSystem';
import { InteractionSystem } from '../systems/InteractionSystem';
import { Bag } from '../game/Bag';
import { FlagStore } from '../game/FlagStore';
import { Journal } from '../game/Journal';
import { createInteractable } from '../entities/createInteractable';
import { DialogSystem } from '../game/DialogSystem';
import { QuestLog } from '../game/QuestLog';
import { QuestSystem } from '../systems/QuestSystem';
import type { Progression } from '../ecs/components/Progression';
import { createPickup } from '../entities/createPickup';
import { DialogScene } from './DialogScene';
import { GameOverScene } from './GameOverScene';
import { InventoryScene } from './InventoryScene';
import { NoteReaderScene } from './NoteReaderScene';
import type { OverlayScene } from './UiScene';
import { PlayerControlSystem } from '../systems/PlayerControlSystem';
import { RenderSyncSystem } from '../systems/RenderSyncSystem';
import { StatusEffectSystem } from '../systems/StatusEffectSystem';
import { CampfireSystem } from '../systems/CampfireSystem';
import { CookingSystem } from '../systems/CookingSystem';
import { FoodSystem } from '../systems/FoodSystem';
import { CameraSystem } from '../systems/CameraSystem';
import { CombatFeedbackView } from '../ui/CombatFeedbackView';
import { HudView } from '../ui/HudView';
import { bagSlotHudModel, dodgeIndicatorModel, interactionPromptLabel } from '../ui/hudModel';
import { REDUCED_SHAKE_FACTOR, screenShakeOffset } from '../ui/screenShake';
import { bindingLabel } from '../input/keyLabels';
import { trackForArea } from '../audio/AudioManager';
import type { GameSnapshot } from '../save/saveState';
import { buildSaveData } from '../save/saveState';
import { applySaveToState } from '../save/applySave';
import type { SaveData } from '../save/schema';
import { AutosaveService } from '../save/AutosaveService';
import { BUILD_STAMP } from '../core/BuildStamp';
import { createSeededRng } from '../utils/Rng';
import type { BufferedPress } from '../input/InputBuffer';
import type { InputAction } from '../input/bindings';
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

const PREVIEW_SCALE = 1;
const VIEWPORT_WIDTH = 480;
const VIEWPORT_HEIGHT = 270;
const SHAKE_DURATION_MS = 220;

/** HUD prompt wording per interactable kind (mock copy: "E — Api Unggun"). */
const PROMPT_TARGETS: Readonly<Record<string, string>> = {
  npc: 'Bicara',
  door: 'Pintu',
  trigger: 'Periksa',
  note: 'Baca catatan',
  chest: 'Buka peti',
  campfire: 'Api Unggun',
};

export type AreaMapLoader = (area: AreaDef) => Promise<WorldMapData>;

/** Default area-map loader: fetches the map JSON from the web root. */
export async function fetchAreaMap(area: AreaDef): Promise<WorldMapData> {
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

export interface WorldSceneOptions {
  /** Save restored on the first area load; position comes from the save. */
  restoreFrom?: SaveData;
}

export class WorldScene implements Scene {
  readonly view = new Container();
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
  readonly content = loadContent();
  private readonly combatSystem = new CombatSystem({
    rng: createSeededRng(1),
    variance: this.content.combat.damage.variance,
  });
  private readonly playerControlSystem = new PlayerControlSystem();
  private readonly statusEffectSystem = new StatusEffectSystem(
    new Map<string, StatusEffectDef>(this.content.statuses().map((s) => [s.id, s])),
  );
  private readonly enemyAiSystem = new EnemyAISystem({
    combat: this.combatSystem,
    enemyDefs: new Map(this.content.enemies().map((e) => [e.id, e])),
    attackDefs: new Map<string, AttackDef>(this.content.attacks().map((a) => [a.id, a])),
    statuses: this.statusEffectSystem,
  });
  private readonly weaponDef: AttackDef = this.resolveWeaponDef();
  readonly equipment = new Equipment();
  /** Autosave coordinator; built only when a save service is provided. */
  private readonly autosave?: AutosaveService;
  /** Save waiting to be applied once its area has finished loading. */
  private pendingRestore?: SaveData;

  private readonly feedback = new CombatFeedbackView();
  private readonly hud = new HudView();
  readonly bag = new Bag((itemId) => this.content.item(itemId).stackMax);
  private readonly pickupSystem = new PickupSystem();
  private readonly dropRng = createSeededRng(7);
  private readonly fullPickupNotified = new Set<number>();
  private readonly flags = new FlagStore();
  private readonly journal = new Journal();
  private readonly interactionSystem = new InteractionSystem({
    flags: this.flags,
    journal: this.journal,
    bag: this.bag,
    pickups: this.pickupSystem,
    notesById: new Map(this.content.notes().map((note) => [note.id, note])),
    hooks: {
      openDialog: (dialogId) => {
        this.dialogSystem.start(dialogId);
        // The mock hides the interaction prompt while a dialog is open (FIX 6).
        this.hud.hidePrompt();
        this.openOverlay(new DialogScene(this.services, { dialog: this.dialogSystem }));
      },
      trigger: (event) => {
        const center = this.entityCenter(this.playerId);
        this.feedback.spawnPopupText(center.x, center.y, event, this.simTimeMs);
      },
      campfire: (areaId) => this.handleCampfire(areaId),
    },
  });
  private readonly dialogSystem = new DialogSystem(
    new Map(this.content.dialogs().map((def) => [def.id, def])),
    this.flags,
    {
      bag: this.bag,
      onEnded: (dialogId) => this.services.bus.emit('dialog:ended', { dialogId }),
    },
  );
  private readonly cookingSystem = new CookingSystem();
  private readonly foodSystem = new FoodSystem(this.statusEffectSystem);
  private readonly campfireSystem = new CampfireSystem({
    flags: this.flags,
    cooking: this.cookingSystem,
    food: this.foodSystem,
  });
  readonly questLog = new QuestLog();
  private readonly questSystem: QuestSystem;
  private readonly visitedAreas = new Set<string>();
  private readonly disposers: Array<() => void> = [];
  private simTimeMs = 0;
  private playerDiedEmitted = false;
  private shakeStartedAtMs = 0;
  private shakeAmplitude = 0;
  private currentMap?: WorldMapData;
  private collisionGrid?: TileCollisionGrid;
  private worldView?: WorldView;
  private currentAreaId = '';

  constructor(
    private readonly services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openOverlay: (scene: OverlayScene) => void = () => {},
    private readonly returnToMenu: () => void = () => {},
    loadAreaMap: AreaMapLoader = fetchAreaMap,
    options: WorldSceneOptions = {},
  ) {
    this.pendingRestore = options.restoreFrom;
    this.fade = new AreaFadeTransition(this.view, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, 200);
    this.playerId = createPlayer(this.world, 0, 0);
    this.world.add<SpriteView>(this.playerId, 'spriteView', {
      assetId: 'placeholder:regara',
      width: 16,
      height: 24,
      footOffsetY: 22,
    });
    // Provisional starter set: every current equipment def starts equipped.
    const equipmentDefs = new Map(this.content.equipmentList().map((def) => [def.id, def]));
    for (const def of this.content.equipmentList()) this.equipment.equip(def);
    syncPlayerCombatant(this.world, this.playerId, this.equipment, equipmentDefs, {
      atk: PLAYER_BASE_ATK,
      def: PLAYER_BASE_DEF,
    });
    this.questSystem = new QuestSystem({
      defsById: new Map(this.content.quests().map((def) => [def.id, def])),
      log: this.questLog,
      bus: services.bus,
      flags: this.flags,
      bag: this.bag,
      onReward: (def) => {
        const progression = this.world.get<Progression>(this.playerId, 'progression');
        if (progression && def.rewards.xp) progression.xp += def.rewards.xp;
        const transform = this.world.get<Transform>(this.playerId, 'transform');
        for (const rewardItem of def.rewards.items ?? []) {
          const added = this.bag.add(rewardItem.itemId, rewardItem.qty);
          const leftover = rewardItem.qty - added;
          if (leftover > 0 && transform) {
            createPickup(this.world, rewardItem.itemId, leftover, transform.x, transform.y);
          }
        }
      },
    });
    this.questSystem.attach();

    this.areaManager = new AreaManager({
      areas: this.content.areas(),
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
    this.view.addChild(this.hud.view);
    this.autosave = services.saves
      ? new AutosaveService({
          save: services.saves,
          bus: services.bus,
          buildSave: () =>
            buildSaveData(this.snapshot(), {
              savedAt: new Date().toISOString(),
              build: BUILD_STAMP,
            }),
        })
      : undefined;
    this.disposers.push(
      services.bus.on('item:pickupFailed', () => {
        this.hud.showToast('warning', 'Tas penuh! Buang item.', this.simTimeMs);
      }),
      services.bus.on('note:collected', () => {
        this.hud.showToast('info', 'Catatan jurnal tersimpan.', this.simTimeMs);
      }),
      services.bus.on('save:written', () => {
        this.hud.showToast('info', 'Progres tersimpan.', this.simTimeMs);
      }),
      services.bus.on('save:failed', (event) => {
        this.hud.showToast('warning', event.reason, this.simTimeMs);
      }),
    );
    void this.areaManager.enter('area_guild', 'start');
  }

  enter(): void {}

  /**
   * Current progress as a pure snapshot for the save layer. World lists
   * (opened chests, defeated bosses, taken pickups) stay empty until the
   * world-state restore lands; everything else is live state.
   */
  snapshot(): GameSnapshot {
    const health = this.world.get<Health>(this.playerId, 'health');
    const stamina = this.world.get<Stamina>(this.playerId, 'stamina');
    const progression = this.world.get<Progression>(this.playerId, 'progression');
    const transform = this.world.get<Transform>(this.playerId, 'transform');
    const campfires = this.flags
      .snapshot()
      .filter((flag) => flag.startsWith('campfire_lit:'))
      .map((flag) => flag.slice('campfire_lit:'.length));

    return {
      areaId: this.currentAreaId,
      x: transform?.x ?? 0,
      y: transform?.y ?? 0,
      hp: health?.hp ?? 0,
      stamina: stamina?.value ?? 0,
      level: progression?.level ?? 1,
      xp: progression?.xp ?? 0,
      weaponId: this.equipment.equippedId('weapon'),
      armorId: this.equipment.equippedId('armor'),
      bagSlots: this.bag.slots,
      journal: this.journal.collectedIds(),
      flags: this.flags.snapshot(),
      quests: this.questLog.entriesList().map((entry) => ({
        defId: entry.defId,
        completed: entry.completed,
        progress: entry.objectives.map((objective) => objective.progress),
      })),
      openedChests: [],
      defeatedBosses: [],
      takenPickups: [],
      litCampfires: campfires,
      day: this.services.clock.day,
      timeOfDayMs: this.services.clock.timeOfDayMs,
      playTimeSec: Math.round(this.simTimeMs / 1000),
    };
  }

  exit(): void {
    for (const dispose of this.disposers.splice(0)) dispose();
    this.view.destroy({ children: true });
  }

  /** Slot autosave writes to; undefined when saves are unavailable. */
  get autosaveSlot(): number | undefined {
    return this.autosave?.slot;
  }

  /** Points autosave at the slot the player just saved into or loaded from. */
  useAutosaveSlot(slot: number): void {
    this.autosave?.useSlot(slot);
  }

  render(): void {}

  /** Starts a decaying shake; reduced-motion keeps a quarter of the amplitude. */
  private startShake(amplitudePx: number): void {
    const reduced = this.services.settings?.get().reduceScreenShake ?? false;
    this.shakeStartedAtMs = this.simTimeMs;
    this.shakeAmplitude = reduced ? amplitudePx * REDUCED_SHAKE_FACTOR : amplitudePx;
  }

  private syncHud(nowMs: number): void {
    const health = this.world.get<Health>(this.playerId, 'health');
    const stamina = this.world.get<Stamina>(this.playerId, 'stamina');
    const control = this.world.get<PlayerControl>(this.playerId, 'playerControl');
    const clock = this.services.clock;
    const bagSlots = this.bag.slots.map((slot) =>
      bagSlotHudModel(slot, slot ? this.content.item(slot.itemId).stackMax : 1),
    );
    const dodge = dodgeIndicatorModel(
      nowMs,
      control?.perfectDodgeReadyAtMs ?? 0,
      this.content.combat.perfectDodge.cooldownMs,
    );
    const nearby = this.interactionSystem.findNearby(this.world, this.playerId);
    let prompt: string | undefined;
    if (nearby) {
      const key = bindingLabel(this.services.input?.bindings.interact ?? []);
      const target = nearby.interactable
        ? (PROMPT_TARGETS[nearby.interactable.kind] ?? 'Periksa')
        : 'Ambil';
      prompt = interactionPromptLabel(key, target);
    }
    this.hud.update({
      hp: health?.hp ?? 0,
      maxHp: health?.maxHp ?? 0,
      stamina: stamina?.value ?? 0,
      maxStamina: stamina?.max ?? 0,
      timeOfDayMs: clock.timeOfDayMs,
      day: clock.day,
      bagSlots,
      dodge,
      prompt,
    });
    this.hud.updateTimers(nowMs);
  }

  private applyArea(loaded: LoadedArea, spawnX: number, spawnY: number): void {
    const nextView = loaded.view as WorldView;
    if (this.worldView) {
      this.worldView.decorLayer.removeChild(this.feedback.groundLayer);
      this.worldView.aboveLayer.removeChild(this.feedback.popupLayer);
      this.view.removeChild(this.worldView);
    }
    this.worldView = nextView;
    this.worldView.scale.set(PREVIEW_SCALE);
    this.worldView.decorLayer.addChild(this.feedback.groundLayer);
    this.worldView.aboveLayer.addChild(this.feedback.popupLayer);
    this.view.addChild(this.worldView);
    this.currentAreaId = loaded.areaId;
    // HUD sits above the world; the transition fade sits above both.
    this.view.addChild(this.hud.view);
    this.fade.bringToFront();
    this.currentMap = loaded.map;
    this.collisionGrid = buildCollisionGrid(loaded.map);
    this.combatSystem.clearAttacks();
    for (const pickup of this.world.query(['pickup'], ['pickup'])) this.world.destroy(pickup.id);
    this.fullPickupNotified.clear();
    this.spawnEnemies(loaded.map);
    this.spawnInteractables(loaded.map, loaded.areaId);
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
    const firstEntry = !this.visitedAreas.has(loaded.areaId);
    this.visitedAreas.add(loaded.areaId);
    this.services.audio?.playMusic(trackForArea(loaded.areaId));
    this.renderSync.sync(this.world, this.worldView.entityLayer);

    // A restore must run after the area exists (enemies/interactables
    // respawned by the spawners) so the saved position and state are applied
    // on top of a freshly prepared area.
    if (this.pendingRestore) {
      const save = this.pendingRestore;
      this.pendingRestore = undefined;
      this.applyRestoredProgress(save);
    }
    this.services.bus.emit('area:entered', { areaId: loaded.areaId, first: firstEntry });
  }

  /**
   * Applies a loaded save on top of the live world. The rules live in
   * `applySaveToState` (domain, PixiJS-free); this method only gathers the
   * world's components and resets the scene-level bookkeeping afterwards.
   */
  private applyRestoredProgress(data: SaveData): void {
    applySaveToState(
      {
        world: this.world,
        playerId: this.playerId,
        equipment: this.equipment,
        bag: this.bag,
        flags: this.flags,
        journal: this.journal,
        questLog: this.questLog,
        clock: this.services.clock,
        questDefsById: new Map(this.content.quests().map((def) => [def.id, def])),
        equipmentDefsById: new Map(this.content.equipmentList().map((def) => [def.id, def])),
        baseStats: { atk: PLAYER_BASE_ATK, def: PLAYER_BASE_DEF },
        inputBuffer: this.services.inputBuffer,
        clearAttacks: () => this.combatSystem.clearAttacks(),
      },
      data,
      this.simTimeMs,
    );
    // Scene-level transient bookkeeping follows the same rule.
    this.playerDiedEmitted = false;
    this.simTimeMs = 0;
  }

  private resolveWeaponDef(): AttackDef {
    const weapon = this.content
      .equipmentList()
      .find((item) => item.slot === 'weapon' && item.attackId);
    return this.content.attack(weapon?.attackId ?? 'attack_player_slash');
  }

  private spawnEnemies(map: WorldMapData): void {
    for (const entity of this.world.query(['enemyAi'], ['enemy'])) this.world.destroy(entity.id);
    for (const object of map.objects) {
      if (object.objectType !== 'enemy_spawn') continue;
      let def;
      try {
        def = this.content.enemy(String(object.properties.enemyId));
      } catch {
        continue; // Unknown enemy ids in a map must not break the area transition.
      }
      const enemyId = createEnemy(this.world, def, object.x, object.y);
      this.world.add<SpriteView>(enemyId, 'spriteView', {
        assetId: `placeholder:${def.sprite}`,
        width: 16,
        height: 24,
        footOffsetY: 22,
      });
    }
  }

  private spawnInteractables(map: WorldMapData, areaId: string): void {
    for (const entity of this.world.query(['interactable'], ['interactable']))
      this.world.destroy(entity.id);
    for (const object of map.objects) {
      switch (object.objectType) {
        case 'note':
          createInteractable(
            this.world,
            'note',
            String(object.properties.noteId),
            object.x,
            object.y,
            { areaId },
          );
          break;
        case 'chest':
          createInteractable(
            this.world,
            'chest',
            String(object.properties.lootTable),
            object.x,
            object.y,
            { areaId },
          );
          break;
        case 'campfire_spot':
          createInteractable(this.world, 'campfire', areaId, object.x, object.y, { areaId });
          break;
        case 'trigger': {
          const event = String(object.properties.event);
          if (event.startsWith('dialog:')) {
            createInteractable(
              this.world,
              'npc',
              event.slice('dialog:'.length),
              object.x,
              object.y,
              { areaId },
            );
          } else {
            createInteractable(this.world, 'trigger', event, object.x, object.y, { areaId });
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /** Placeholder campfire menu cycle until the M6 panels exist: light → cook → eat → rest. */
  private handleCampfire(areaId: string): void {
    const center = this.entityCenter(this.playerId);
    const popup = (text: string) =>
      this.feedback.spawnPopupText(center.x, center.y, text, this.simTimeMs);
    let areaDef;
    try {
      areaDef = this.content.area(areaId);
    } catch {
      popup('BUKAN TEMPAT AMAN');
      return;
    }
    const result = this.campfireSystem.interact(areaDef);
    if (result.kind === 'denied') {
      popup('BUKAN TEMPAT AMAN');
      return;
    }
    if (result.kind === 'lit') {
      this.services.bus.emit('campfire:lit', { areaId: result.areaId });
      popup('API MENYALA');
      this.services.audio?.playSfx('hit');
      return;
    }
    // Menu actions, in a fixed placeholder priority order.
    if (this.cookingSystem.isCooking) {
      popup(`MEMASAK ${Math.ceil(this.cookingSystem.remainingMs(this.simTimeMs) / 1000)}s`);
      return;
    }
    const recipe = this.content.recipes().find((candidate) => candidate.station === 'campfire');
    if (recipe && this.bag.countOf(recipe.input.itemId) >= recipe.input.qty) {
      if (this.campfireSystem.startCooking(recipe, this.bag, this.simTimeMs)) {
        popup('MEMASAK…');
        this.services.audio?.playSfx('swing');
        return;
      }
    }
    const health = this.world.get<Health>(this.playerId, 'health');
    const cookedDef = recipe ? this.content.item(recipe.output.itemId) : undefined;
    if (cookedDef && health && health.hp < health.maxHp && this.bag.countOf(cookedDef.id) > 0) {
      const eaten = this.campfireSystem.eat(
        this.world,
        this.playerId,
        this.bag,
        cookedDef,
        this.simTimeMs,
      );
      if (eaten.used) {
        popup(`+${eaten.healed} HP`);
        return;
      }
    }
    this.campfireSystem.rest(this.world, this.playerId);
      popup('ISTIRAHAT');
      // Resting is a documented autosave trigger (ARCHITECT §14.4).
      void this.autosave?.request('campfire');
  }

  private consumePress(action: InputAction): BufferedPress | undefined {
    if (this.services.inputBuffer) {
      return this.services.inputBuffer.consume(
        action,
        this.simTimeMs,
        this.content.combat.inputBufferMs,
      );
    }
    if (this.services.input?.wasPressed(action)) {
      return { action, pressedAtMs: this.simTimeMs };
    }
    return undefined;
  }

  private entityCenter(entityId: number): { x: number; y: number } {
    const transform = this.world.get<Transform>(entityId, 'transform');
    return transform ? { x: transform.x + 8, y: transform.y + 12 } : { x: 0, y: 0 };
  }

  update(dtSec = 1 / 60): void {
    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('bag')) {
      this.openOverlay(
        new InventoryScene(this.services, {
          bag: this.bag,
          equipment: this.equipment,
          content: this.content,
        }),
      );
    }
    if (!this.worldView || !this.currentMap || !this.collisionGrid) return;
    this.simTimeMs += Number.isFinite(dtSec) && dtSec > 0 ? dtSec * 1000 : 1000 / 60;
    const nowMs = this.simTimeMs;

    if (!this.areaManager.isTransitioning) {
      const input = this.services.input;
      const moveInput = {
        x: (input?.isDown('move_right') ? 1 : 0) - (input?.isDown('move_left') ? 1 : 0),
        y: (input?.isDown('move_down') ? 1 : 0) - (input?.isDown('move_up') ? 1 : 0),
      };

      const attackPress = this.consumePress('attack');
      if (attackPress) {
        const result = this.playerControlSystem.tryAttackPress(
          this.world,
          this.playerId,
          attackPress,
          nowMs,
          this.content.combat,
          this.combatSystem.activeAttacks,
          this.weaponDef,
          this.combatSystem,
        );
        if (result.parried) {
          for (const attackerId of result.attackerIds) {
            this.services.bus.emit('player:parry', { attackerId: String(attackerId) });
          }
          const center = this.entityCenter(this.playerId);
          this.feedback.spawnHitFlash(center.x, center.y, nowMs, 0xffe066);
          this.services.audio?.playSfx('parry');
        } else if (result.startedAttack) {
          this.services.audio?.playSfx('swing');
        }
      }

      const dashPress = this.consumePress('dash');
      if (dashPress) {
        const result = this.playerControlSystem.tryPerfectDodge(
          this.world,
          this.playerId,
          dashPress,
          nowMs,
          this.content.combat,
          moveInput,
          this.combatSystem.activeAttacks,
          getEngagedEnemyIds(this.world, this.playerId),
          this.statusEffectSystem.statusesById,
        );
        if (result.perfect) {
          this.services.bus.emit('player:perfectDodge', { enemiesSlowed: result.enemiesSlowed });
          const center = this.entityCenter(this.playerId);
          this.feedback.spawnHitFlash(center.x, center.y, nowMs, 0x66ccff);
          this.services.audio?.playSfx('perfectDodge');
          this.startShake(1.5);
        }
      }

      this.movementInputs.set(this.playerId, moveInput);
      this.movementSystem.update(this.world, this.movementInputs);
      this.playerControlSystem.update(this.world, this.playerId, nowMs, moveInput);
      this.enemyAiSystem.update(this.world, nowMs, this.playerId);
      this.collisionSystem.update(this.world, this.collisionGrid, dtSec);

      for (const hit of this.combatSystem.update(this.world, nowMs)) {
        const center = this.entityCenter(hit.targetId);
        this.feedback.spawnDamageNumber(center.x, center.y, hit.damage, nowMs);
        this.feedback.spawnHitFlash(center.x, center.y, nowMs);
        if (hit.targetId === this.playerId) {
          this.services.audio?.playSfx('hurt');
          this.startShake(3);
        } else {
          this.services.audio?.playSfx('hit');
        }
        if (hit.killed && hit.targetId !== this.playerId) {
          const ai = this.world.get<EnemyAi>(hit.targetId, 'enemyAi');
          this.services.bus.emit('enemy:killed', {
            enemyId: String(hit.targetId),
            defId: ai?.defId ?? '',
          });
          const transform = this.world.get<Transform>(hit.targetId, 'transform');
          if (transform && ai?.defId) {
            try {
              const def = this.content.enemy(ai.defId);
              this.pickupSystem.spawnEnemyDrops(
                this.world,
                def,
                transform.x,
                transform.y,
                this.dropRng,
              );
            } catch {
              // Unknown enemy defs simply drop nothing.
            }
          }
        }
      }
      for (const tick of this.statusEffectSystem.update(this.world, nowMs)) {
        const center = this.entityCenter(tick.entityId);
        this.feedback.spawnDamageNumber(center.x, center.y, tick.damage, nowMs);
      }

      const cookingDone = this.campfireSystem.updateCooking(this.bag, nowMs);
      if (cookingDone.completed) {
        this.services.bus.emit('food:cooked', { itemId: cookingDone.outputItemId });
        const center = this.entityCenter(this.playerId);
        if (cookingDone.leftoverQty > 0) {
          const transform = this.world.get<Transform>(this.playerId, 'transform');
          if (transform) {
            createPickup(
              this.world,
              cookingDone.outputItemId,
              cookingDone.leftoverQty,
              transform.x,
              transform.y,
            );
          }
        }
        this.feedback.spawnPopupText(center.x, center.y, `+${cookingDone.addedQty} MASAKAN`, nowMs);
        this.services.audio?.playSfx('perfectDodge');
      }

      const overlappingPickups = this.pickupSystem.findOverlapping(this.world, this.playerId);
      for (const pickupId of overlappingPickups) {
        const result = this.pickupSystem.tryPickup(this.world, pickupId, this.bag);
        if (!result) continue;
        const center = this.entityCenter(this.playerId);
        if (result.pickedQty > 0) {
          this.services.bus.emit('item:picked', { itemId: result.itemId, qty: result.pickedQty });
          this.feedback.spawnPopupText(center.x, center.y, `+${result.pickedQty}`, nowMs);
        } else if (!this.fullPickupNotified.has(pickupId)) {
          this.fullPickupNotified.add(pickupId);
          this.services.bus.emit('item:pickupFailed', { itemId: result.itemId });
          this.feedback.spawnPopupText(center.x, center.y, 'TAS PENUH', nowMs);
        }
      }
      for (const notifiedId of [...this.fullPickupNotified]) {
        if (!overlappingPickups.includes(notifiedId)) this.fullPickupNotified.delete(notifiedId);
      }

      if (this.services.input?.wasPressed('interact')) {
        const result = this.interactionSystem.interact(this.world, this.playerId);
        const center = this.entityCenter(this.playerId);
        switch (result.kind) {
          case 'note':
            if (result.collected) {
              this.services.bus.emit('note:collected', { noteId: result.noteId });
              // Reader and dialog both take over the input, so the prompt hides.
              this.hud.hidePrompt();
              const remaining = this.journal.remainingCount(this.content.notes());
              this.feedback.spawnPopupText(
                center.x,
                center.y,
                result.noteId === 'note_cave_01' ? `CATATAN ${remaining} LAGI` : 'CATATAN',
                nowMs,
              );
              this.openOverlay(
                new NoteReaderScene(this.services, {
                  journal: this.journal,
                  notes: this.content.notes(),
                }),
              );
            } else {
              this.feedback.spawnPopupText(center.x, center.y, 'TERKUNCI', nowMs);
            }
            break;
          case 'chest':
            this.feedback.spawnPopupText(center.x, center.y, 'PETI', nowMs);
            for (const grant of result.grants) {
              if (grant.addedQty > 0) {
                this.services.bus.emit('item:picked', {
                  itemId: grant.itemId,
                  qty: grant.addedQty,
                });
              }
            }
            break;
          case 'none':
            break;
          default:
            break;
        }
      }

      for (const enemy of this.world.query(['enemyAi', 'health'], ['enemy'])) {
        if ((enemy.components.get('health') as Health).hp <= 0) this.world.destroy(enemy.id);
      }

      const control = this.world.get<PlayerControl>(this.playerId, 'playerControl');
      const dead = control?.mode === 'dead';
      if (dead && !this.playerDiedEmitted) {
        this.playerDiedEmitted = true;
        this.services.bus.emit('player:died', {});
        this.openOverlay(
          new GameOverScene(this.services, { onExitToMenu: this.returnToMenu }),
        );
      }
    }

    this.cameraSystem.update(this.world, this.playerId, this.camera, dtSec);
    const shake = screenShakeOffset(
      nowMs,
      this.shakeStartedAtMs,
      SHAKE_DURATION_MS,
      this.shakeAmplitude,
    );
    this.worldView.position.set(
      -this.camera.position.x * PREVIEW_SCALE + shake.x,
      -this.camera.position.y * PREVIEW_SCALE + shake.y,
    );
    this.worldView.updateCulling(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.viewportWidth,
      this.camera.viewportHeight,
    );
    this.renderSync.sync(this.world, this.worldView.entityLayer);
    this.feedback.sync(this.combatSystem.activeAttacks, nowMs, this.world);
    this.syncHud(nowMs);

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
