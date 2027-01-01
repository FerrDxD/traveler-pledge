// WorldScene: dunia permainan, combat, AI musuh, interaksi, quest, waktu, save, HUD.
import { AnimatedSprite, Container, Graphics, Sprite, Text } from 'pixi.js';
import { AssetLoadError } from '@/assets/AssetLoader';
import { computeHitbox, facingVector, type AttackInstance, type EntityId, type Facing } from '@/combat/AttackInstance';
import { evaluateAttackPress, evaluateDash, isEngaged, type EnemyAIState } from '@/combat/CombatActions';
import {
  calcDamage,
  createLifestealCapState,
  lifestealHealCapped,
  parryRiposte,
  type LifestealCapState,
} from '@/combat/DamageCalc';
import { ENEMY_ATTACK_GAP_MS, attackTriggerRange, computeEnemyAttackHitbox } from '@/combat/EnemyAttack';
import {
  createAttackSequence,
  isBossDormant,
  isEnragedHp,
  nextAttackIndex,
  peekAttackIndex,
  scaledAttackTiming,
  shouldCloseBossGate,
  type AttackSequenceState,
} from '@/combat/BossPhase';
import { StatusStore } from '@/combat/StatusEffects';
import type { AttackDef, DialogDef, DialogEffect, EnemyDef, EquipmentDef } from '@/content/schema';
import type { Scene } from '@/core/Scene';
import type { Services } from '@/core/Services';
import type { TiledObjectDef } from '@/world/TiledMap';
import type { AreaView } from '@/world/AreaView';
import { buildAreaView } from '@/world/AreaView';
import { Camera } from '@/world/Camera';
import { Bag } from '@/game/Bag';
import { createEquipment, equipItem, type Equipment } from '@/game/Equipment';
import { FlagStore } from '@/game/FlagStore';
import { Journal } from '@/game/Journal';
import { createDefaultPlayer, PlayerState } from '@/game/PlayerState';
import { QuestLog } from '@/game/QuestLog';
import { SkillProgression } from '@/game/skills/SkillProgression';
import { SkillRuntime } from '@/game/skills/SkillRuntime';
import { SkillActivationContext, SkillPlan, type IronBurstResult } from '@/game/skills/skillRules';
import { InputBuffer } from '@/input/InputBuffer';
import { keyLabel } from '@/input/bindings';
import { AutosaveService } from '@/save/AutosaveService';
import {
  applySave,
  createTransient,
  createWorldProgress,
  resetTransient,
  type RuntimeTransient,
  type SaveContext,
  type WorldProgress,
} from '@/save/applySave';
import { createNewSave } from '@/save/newSave';
import { CURRENT_SAVE_VERSION, type SaveData } from '@/save/schema';
import { HudView } from '@/ui/HudView';
import { buildHudModel, promptFor, type InteractKind, type HudInput } from '@/ui/hudModel';
import { GameOverPanel, PausePanel } from '@/ui/Panels';
import { screenShakeOffset } from '@/ui/screenShake';
import { drawEnemyAttackTelegraph } from '@/ui/TelegraphView';
import { COLORS, INTERNAL_H, INTERNAL_W } from '@/ui/tokens';
import { makeText } from '@/ui/primitives';
import { Rng, clamp, dist, intersects, type Rect } from '@/utils/math';
import { DialogScene } from './DialogScene';
import { UiScene } from './UiScene';

const PLAYER_ENTITY_ID = 0;

interface EnemyEntity {
  id: number;
  spawnId: string;
  def: EnemyDef;
  x: number;
  y: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  stateSinceMs: number;
  stateUntilMs: number;
  targetIsPlayer: boolean;
  attackCooldownUntilMs: number;
  attackDefId: string | null;
  attackSeq: AttackSequenceState;
  enrageAnnounced: boolean;
  attackActiveUntilMs: number;
  attackRecoverUntilMs: number;
  patrolHomeX: number;
  patrolHomeY: number;
  patrolTX: number;
  patrolTY: number;
  statuses: StatusStore;
  knockVx: number;
  knockVy: number;
  hitFlashUntilMs: number;
  staggerUntilMs: number;
  isBoss: boolean;
  airborne?: boolean;
  wyvernNextLandMs?: number;
  wyvernLandUntilMs?: number;
  alive: boolean;
  currentAttackId: number | null;
  container: Container;
  sprite: AnimatedSprite;
  currentAnim: string;
}

interface GateDef {
  id: string;
  obj: TiledObjectDef;
  tiles: { tx: number; ty: number }[];
  container: Container | null;
}

interface Interactable {
  kind: InteractKind;
  id: string;
  x: number;
  y: number;
  radius: number;
  object: TiledObjectDef;
  container: Container | null;
  onInteract: () => void;
  removed?: boolean;
}

interface PickupEntity {
  x: number;
  y: number;
  itemId: string;
  /** Diisi bila pickup adalah equipment (bukan item tas). */
  equipmentId?: string;
  qty: number;
  spawnMs: number;
  sprite: Sprite;
}

interface DamageText {
  text: Text;
  x: number;
  y: number;
  startMs: number;
  durationMs: number;
  active: boolean;
}

interface HealSpark {
  x: number;
  y: number;
  rise: number;
  drift: number;
  startMs: number;
  durationMs: number;
}

interface SlashFx {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  color: number;
  startMs: number;
  durationMs: number;
}

interface SkillFx {
  kind:
    | 'echo_arc'
    | 'acid_cone'
    | 'acid_pool'
    | 'shadow_trail'
    | 'shadow_afterimage'
    | 'war_cry_ring'
    | 'iron_shield'
    | 'iron_burst';
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  startMs: number;
  durationMs: number;
  width: number;
  range: number;
  color: number;
  alpha: number;
  perfect?: boolean;
}

interface AcidPool {
  x: number;
  y: number;
  radius: number;
  dps: number;
  endMs: number;
  lastTickMs: number;
}

interface PendingSkillBlast {
  x: number;
  y: number;
  radius: number;
  triggerAtMs: number;
  damage: number;
}

interface BossCutscene {
  phase: 'flash' | 'talk';
  startMs: number;
  durationMs: number;
  dialogId: string | null;
}

type TransitionPhase = 'none' | 'out' | 'loading' | 'in';

export interface WorldSceneParams {
  kind: 'new' | 'load';
  slot: number;
  data?: SaveData;
}

function facingFromDir(dx: number, dy: number): Facing {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

export class WorldScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = true;

  readonly game: Services;
  readonly player: PlayerState;
  readonly equipment: Equipment = createEquipment(null, null);
  readonly bag: Bag;
  readonly flags: FlagStore;
  readonly questLog: QuestLog;
  readonly journal = new Journal();
  readonly worldProgress: WorldProgress = createWorldProgress();
  readonly skills: SkillProgression;
  readonly skillRuntime: SkillRuntime;
  journalInitialNote: string | null = null;

  private transient: RuntimeTransient;
  private statusStore: StatusStore;
  private inputBuffer: InputBuffer;
  private autosave: AutosaveService;
  private rng = new Rng((Date.now() ^ 0x9e3779b9) >>> 0);

  private simMs = 0;
  private playTimeSec = 0;
  private activeSlot: number | null = null;
  private areaId = 'guild';

  // view
  private worldLayer = new Container();
  private groundLayer = new Container();
  private entityLayer = new Container();
  private aboveLayer = new Container();
  private fxLayer = new Container();
  private lighting = new Graphics();
  private hud: HudView;
  private fadeG = new Graphics();
  private loadingText: Text;
  private loadingKicker: Text;
  private loadingSub: Text;
  private loadingAreaName = '';
  private loadingAnimSec = 0;
  private healFxG = new Graphics();
  private slashFxG = new Graphics();
  private telegraphG = new Graphics();
  private cutsceneFlashG = new Graphics();
  private cutsceneTitle: Text;

  private camera = new Camera(INTERNAL_W, INTERNAL_H);
  private areaView: AreaView | null = null;
  private map: import('@/world/TiledMap').TiledMapData | null = null;
  private buildingSprites: Sprite[] = []; // sprite bangunan untuk transparansi

  private enemies: EnemyEntity[] = [];
  private interactables: Interactable[] = [];
  private pickups: PickupEntity[] = [];
  private noteSpawns = new Set<string>();
  private nextEnemyId = 100;
  private nextAttackId = 1;
  private gateSolidTiles: { tx: number; ty: number }[] = [];
  private gateDefs = new Map<string, GateDef>();
  private gatesUnlocked = new Set<string>();
  private bossGateClosed = false;
  private portalTrigger: { x: number; y: number } | null = null;
  private portalCooldownUntilMs = 0;
  private riftCutscene: { phase: 'pull' | 'suck'; speed: number; suckT: number } | null = null;
  private bossCutscene: BossCutscene | null = null;
  private slashFxs: SlashFx[] = [];
  private skillFxs: SkillFx[] = [];
  private acidPools: AcidPool[] = [];
  private pendingSkillBlasts: PendingSkillBlast[] = [];
  private lastNoWeaponToastMs = -99999;
  private pickupBlockedUntilMs = 0;
  private lifestealCap: LifestealCapState = createLifestealCapState();
  private healSparks: HealSpark[] = [];
  private healPulse: { x: number; y: number; startMs: number } | null = null;
  private lastLifestealHealMs = -99999;

  private playerContainer: Container | null = null;
  private playerSprite: AnimatedSprite | null = null;
  private playerAnim = '';
  private playerAction: 'idle' | 'attack' | 'parry' | 'dash' | 'hurt' | 'dead' = 'idle';
  private playerActionUntilMs = 0;
  private playerMoving = false;
  private attackFacing: Facing = 'down';
  private attackIsParry = false;
  private dashUntilMs = 0;
  private dashVelX = 0;
  private dashVelY = 0;
  private dashFacing: Facing = 'down';
  private knockVx = 0;
  private knockVy = 0;
  private hurtAnimUntilMs = 0;

  private shakeStartMs = -99999;
  private shakeDurationMs = 0;
  private shakeAmp = 0;

  private toastText = '';
  private toastUntilMs = 0;
  // Banner (T10)
  private bannerText = '';
  private bannerColorToken = 'accent';
  private bannerUntilMs = 0;
  private prompt: string | null = null;
  private promptTarget: Interactable | null = null;

  private fadeState: TransitionPhase = 'in';
  private fadeAlpha = 1;
  private pendingTransition: { areaId: string; spawnId: string } | null = null;

  private dialogOpen = false;
  private dead = false;
  private gameOverShown = false;
  private overlayOpen = false;
  private damageTexts: DamageText[] = [];

  constructor(game: Services) {
    this.game = game;
    this.player = createDefaultPlayer(game.content.combat.leveling);
    this.bag = new Bag((id) => {
      try {
        return game.content.item(id).stackMax;
      } catch {
        return 12;
      }
    });
    this.flags = game.flags;
    this.questLog = QuestLog.fromContent(game.content.quests);
    this.skills = new SkillProgression(game.content.skills);
    this.skillRuntime = new SkillRuntime(game.content.skills);
    this.transient = createTransient();
    this.statusStore = new StatusStore((id) => {
      try {
        return game.content.status(id);
      } catch {
        return undefined;
      }
    });
    this.inputBuffer = new InputBuffer(game.content.combat.inputBufferMs);

    this.hud = new HudView(game.assets);
    this.loadingText = makeText('Memuat...', 'body', COLORS.accent);
    this.loadingText.anchor.set(0.5);
    this.loadingText.position.set(INTERNAL_W / 2, 128);
    this.loadingKicker = makeText('MENUJU AREA', 'micro', COLORS.meta);
    this.loadingKicker.anchor.set(0.5);
    this.loadingKicker.position.set(INTERNAL_W / 2, 108);
    this.loadingSub = makeText('Memuat...', 'micro', COLORS.fg);
    this.loadingSub.anchor.set(0.5);
    this.loadingSub.position.set(INTERNAL_W / 2, 160);
    this.cutsceneTitle = makeText('PENJAGA RERUNTUHAN\nDIKALAHKAN', 'meta', COLORS.accent, undefined, 'center');
    this.cutsceneTitle.anchor.set(0.5);
    this.cutsceneTitle.position.set(INTERNAL_W / 2, INTERNAL_H / 2 - 14);
    this.cutsceneTitle.visible = false;

    this.entityLayer.sortableChildren = true;
    this.worldLayer.addChild(this.groundLayer, this.entityLayer, this.aboveLayer, this.fxLayer);
    this.fxLayer.addChild(this.slashFxG, this.healFxG, this.telegraphG);
    this.view.addChild(
      this.worldLayer,
      this.lighting,
      this.cutsceneFlashG,
      this.cutsceneTitle,
      this.hud,
      this.fadeG,
      this.loadingKicker,
      this.loadingText,
      this.loadingSub,
    );
    this.loadingText.visible = false;
    this.loadingKicker.visible = false;
    this.loadingSub.visible = false;

    this.autosave = new AutosaveService(
      game.save,
      {
        buildSave: () => this.buildSave(),
        onSaved: (slot) => {
          game.bus.emit('save:written', { slot });
          this.showToast(`Progres tersimpan · Slot ${slot + 1}`, 1800);
        },
        onFailed: (slot, err) => {
          game.bus.emit('save:failed', { slot, message: err instanceof Error ? err.message : String(err) });
          this.showToast('Gagal menyimpan progres!', 2400);
        },
      },
      () => this.activeSlot,
    );
  }

  // ================= Scene lifecycle =================

  async enter(params?: unknown): Promise<void> {
    const p = (params ?? { kind: 'new', slot: 0 }) as WorldSceneParams;
    this.activeSlot = p.slot;
    this.simMs = 0;
    this.playTimeSec = 0;
    this.dead = false;
    this.gameOverShown = false;
    this.dialogOpen = false;
    this.overlayOpen = false;
    this.fadeState = 'in';
    this.fadeAlpha = 1;
    this.fadeG.clear();
    this.fadeG.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: 0x070a09, alpha: 1 });

    if (p.kind === 'new') {
      const fresh = createNewSave('guild', 0, 0);
      applySave(fresh, this.saveCtx());
      this.statusStore.load(this.transient.statuses);
      this.inputBuffer.clear();
      this.areaId = 'guild';
      await this.loadArea('guild', 'start', null);
      this.postAreaEnter(true, true);
    } else {
      const data = p.data ?? (await this.game.save.read(p.slot));
      if (!data) throw new Error('Slot ini belum punya simpanan.');
      applySave(data, this.saveCtx());
      this.statusStore.load(this.transient.statuses);
      this.inputBuffer.clear();
      let areaId = data.player.areaId;
      let savedPos: { x: number; y: number } | null = { x: data.player.x, y: data.player.y };
      if (!this.game.content.hasArea(areaId)) {
        areaId = 'guild';
        savedPos = null;
      }
      this.areaId = areaId;
      await this.loadArea(areaId, savedPos ? null : 'start', savedPos);
      if (this.flags.isSet('demon_world_entered')) this.startAutoQuests();
      this.playTimeSec = data.meta.playTimeSec;
      this.game.bus.emit('save:loaded', { slot: p.slot });
      this.postAreaEnter(false, false);
    }
    // Subscribe to skill events (T10)
    this.bindSkillEvents();
  }

  private bindSkillEvents(): void {
    this.game.bus.on('player:damaged', this.onPlayerDamaged);
    this.game.bus.on('player:perfectDodge', this.onPerfectDodge);
    this.game.bus.on('player:parry', this.onParry);
    this.game.bus.on('enemy:killed', this.onEnemyKilled);
    this.game.bus.on('item:raw_meat_eaten', this.onRawMeatEaten);
    this.game.bus.on('skill:unlocked', this.onSkillUnlocked);
  }

  private unbindSkillEvents(): void {
    this.game.bus.off('player:damaged', this.onPlayerDamaged);
    this.game.bus.off('player:perfectDodge', this.onPerfectDodge);
    this.game.bus.off('player:parry', this.onParry);
    this.game.bus.off('enemy:killed', this.onEnemyKilled);
    this.game.bus.off('item:raw_meat_eaten', this.onRawMeatEaten);
    this.game.bus.off('skill:unlocked', this.onSkillUnlocked);
  }

  private onPlayerDamaged = (payload: { amount: number; source: string }): void => {
    // amount sudah termitigasi (termasuk Iron Stand); ini yang disimpan untuk burst.
    this.skillRuntime.recordIncoming(payload.amount, this.simMs);
    // Record skill progression for damage_taken trigger (Iron Stand)
    const newly = this.skills.record('damage_taken', 1);
    for (const def of newly) {
      this.game.bus.emit('skill:unlocked', { skillId: def.id, skillName: def.name });
    }
  };

  private onPerfectDodge = (_payload: { enemiesSlowed: number }): void => {
    // Record skill progression for perfect_dodge trigger (Shadow Step)
    const newly = this.skills.record('perfect_dodge', 1);
    for (const def of newly) {
      this.game.bus.emit('skill:unlocked', { skillId: def.id, skillName: def.name });
    }
  };

  private onParry = (_payload: { attackerId: string }): void => {
    // Record skill progression for parry trigger (Echo Slash)
    const newly = this.skills.record('parry', 1);
    for (const def of newly) {
      this.game.bus.emit('skill:unlocked', { skillId: def.id, skillName: def.name });
    }
  };

  private onEnemyKilled = (_payload: { enemyId: string; defId: string; isBoss: boolean; x: number; y: number }): void => {
    // Record skill progression for kill trigger (War Cry)
    const newly = this.skills.record('kill', 1);
    for (const def of newly) {
      this.game.bus.emit('skill:unlocked', { skillId: def.id, skillName: def.name });
    }
  };

  private onRawMeatEaten = (_payload: { itemId: string }): void => {
    // Record skill progression for raw_meat trigger (Acid Gut)
    const newly = this.skills.record('raw_meat', 1);
    for (const def of newly) {
      this.game.bus.emit('skill:unlocked', { skillId: def.id, skillName: def.name });
    }
  };

  private onSkillUnlocked = (payload: { skillId: string; skillName: string }): void => {
    this.showBanner(`Terbuka: ${payload.skillName}`, 'accent', 3000);
    // Auto-equip if no skill equipped
    if (!this.skills.snapshot().equipped) {
      this.skills.equip(payload.skillId);
    }
  };

  exit(): void {
    this.unbindSkillEvents();
    this.game.touch?.setQuickSlots([]);
    this.disposeArea();
    this.view.removeChildren().forEach((c) => {
      if (c !== this.loadingText && c !== this.loadingKicker && c !== this.loadingSub) {
        c.destroy({ children: true });
      }
    });
    this.enemies = [];
    this.interactables = [];
    this.pickups = [];
  }

  // ================= Save / domain =================

  private saveCtx(): SaveContext {
    return {
      player: this.player,
      bag: this.bag,
      dimensionalStorage: this.dimensionalStorage,
      equipment: this.equipment,
      flags: this.flags,
      questLog: this.questLog,
      journal: this.journal,
      clock: this.game.clock,
      world: this.worldProgress,
      skills: this.skills,
      transient: this.transient,
    };
  }

  buildSave(): SaveData {
    return {
      version: CURRENT_SAVE_VERSION,
      meta: {
        savedAt: new Date().toISOString(),
        playTimeSec: Math.round(this.playTimeSec),
        build: '0.1.0',
      },
      player: {
        areaId: this.areaId,
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        hp: Math.round(this.player.hp),
        stamina: Math.round(this.player.stamina),
        level: this.player.level,
        xp: Math.floor(this.player.xp),
      },
      equipment: { weapon: this.equipment.weapon, armor: this.equipment.armor },
      bag: this.bag.toJSON(),
      dimensionalStorage: this.dimensionalStorage.map((s) => (s ? { itemId: s.itemId, qty: s.qty } : null)),
      flags: this.flags.all(),
      quests: this.questLog.toJSON(),
      journal: { collected: [...this.journal.collected] },
      skills: this.skills.snapshot(),
      world: {
        openedChests: [...this.worldProgress.openedChests],
        defeatedBosses: [...this.worldProgress.defeatedBosses],
        takenPickups: [...this.worldProgress.takenPickups],
        litCampfires: [...this.worldProgress.litCampfires],
      },
      time: this.game.clock.toJSON(),
    };
  }

  async manualSave(): Promise<string> {
    const slot = this.activeSlot;
    if (slot === null) return 'Tidak ada slot aktif.';
    try {
      await this.game.save.write(slot, this.buildSave());
      this.game.bus.emit('save:written', { slot });
      this.showToast(`Tersimpan · Slot ${slot + 1}`, 1800);
      this.game.audio.playSfx('sfx_confirm');
      return `Tersimpan di Slot ${slot + 1}.`;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.game.bus.emit('save:failed', { slot, message });
      this.showToast('Gagal menyimpan save!', 2400);
      return 'Gagal menyimpan save.';
    }
  }

  async manualLoad(): Promise<string> {
    const slot = this.activeSlot;
    if (slot === null) throw new Error('Tidak ada slot aktif.');
    const data = await this.game.save.read(slot);
    if (!data) throw new Error('Slot ini belum punya simpanan.');
    this.closeOverlayIfAny();
    applySave(data, this.saveCtx());
    this.statusStore.load(this.transient.statuses);
    this.inputBuffer.clear();
    this.dead = false;
    this.gameOverShown = false;
    let areaId = data.player.areaId;
    let savedPos: { x: number; y: number } | null = { x: data.player.x, y: data.player.y };
    if (!this.game.content.hasArea(areaId)) {
      areaId = 'guild';
      savedPos = null;
    }
    this.areaId = areaId;
    await this.loadArea(areaId, savedPos ? null : 'start', savedPos);
    if (this.flags.isSet('demon_world_entered')) this.startAutoQuests();
    this.fadeState = 'in';
    this.fadeAlpha = 1;
    this.game.bus.emit('save:loaded', { slot });
    this.postAreaEnter(false, false);
    this.showToast(`Dimuat dari Slot ${slot + 1}`, 1800);
    return `Dimuat dari Slot ${slot + 1}.`;
  }

  private closeOverlayIfAny(): void {
    const top = this.game.scenes.top();
    if (top instanceof UiScene) this.game.scenes.pop();
    this.overlayOpen = false;
  }

  // ================= Area loading =================

  private disposeArea(): void {
    this.clearEntities();
    if (this.areaView) {
      this.areaView.dispose();
      this.areaView = null;
    }
    this.groundLayer.removeChildren();
    this.aboveLayer.removeChildren();
  }

  private clearEntities(): void {
    for (const e of this.enemies) {
      if (e.container.parent) e.container.parent.removeChild(e.container);
      e.container.destroy({ children: true });
    }
    this.enemies = [];
    for (const it of this.interactables) {
      if (it.container) {
        if (it.container.parent) it.container.parent.removeChild(it.container);
        it.container.destroy({ children: true });
      }
    }
    this.interactables = [];
    for (const p of this.pickups) {
      if (p.sprite.parent) p.sprite.parent.removeChild(p.sprite);
      p.sprite.destroy();
    }
    this.pickups = [];
    this.noteSpawns.clear();
    for (const d of this.damageTexts) {
      d.active = false;
      d.text.visible = false;
    }
    for (const c of [...this.entityLayer.children]) {
      this.entityLayer.removeChild(c);
      if (c !== this.playerContainer) c.destroy({ children: true });
    }
    this.playerContainer = null;
    this.playerSprite = null;
    this.playerAnim = '';
    this.prompt = null;
    this.promptTarget = null;
    this.portalTrigger = null;
    this.riftCutscene = null;
    this.gateSolidTiles = [];
    this.gateDefs.clear();
    this.gatesUnlocked.clear();
    this.bossGateClosed = false;
    this.bossCutscene = null;
    this.cutsceneFlashG.clear();
    this.cutsceneTitle.visible = false;
    this.telegraphG.clear();
    this.slashFxG.clear();
    this.slashFxs.length = 0;
    this.skillFxs.length = 0;
    this.acidPools.length = 0;
    this.pendingSkillBlasts.length = 0;
    this.healFxG.clear();
    this.healSparks.length = 0;
    this.healPulse = null;
    this.lastLifestealHealMs = -99999;
  }

  private async loadArea(areaId: string, spawnId: string | null, savedPos: { x: number; y: number } | null): Promise<void> {
    const areaDef = this.game.content.area(areaId);
    const map = await this.game.assets.loadMap(areaId, areaDef.map);
    this.disposeArea();
    this.areaId = areaId;
    this.map = map;
    const view = await buildAreaView(map, this.game.assets, this.game.app.renderer);
    this.areaView = view;
    this.groundLayer.addChild(view.ground);
    this.aboveLayer.addChild(view.above);
    // kumpulkan sprite bangunan untuk transparansi saat player di belakang
    this.buildingSprites = [];
    this.collectBuildingSprites(this.groundLayer);

    // reset state sementara permainan
    resetTransient(this.transient);
    this.statusStore.load(this.transient.statuses);
    this.inputBuffer.clear();
    this.playerAction = 'idle';
    this.playerActionUntilMs = 0;
    this.lifestealCap = createLifestealCapState();
    this.knockVx = 0;
    this.knockVy = 0;
    this.hurtAnimUntilMs = 0;

    // pemain
    this.createPlayerView();
    let px: number;
    let py: number;
    const spawn = spawnId ? map.objects.find((o) => o.type === 'spawn' && String(o.props.id) === spawnId) : undefined;
    if (spawn) {
      px = spawn.x;
      py = spawn.y - 2;
    } else if (savedPos) {
      px = savedPos.x;
      py = savedPos.y;
    } else {
      const anySpawn = map.objects.find((o) => o.type === 'spawn');
      px = anySpawn ? anySpawn.x : map.width * map.tileWidth * 0.5;
      py = anySpawn ? anySpawn.y - 2 : map.height * map.tileHeight * 0.5;
    }
    if (this.boxCollides(px, py, 5, 8)) {
      // cari tile terdekat yang bebas agar pemain tidak terjebak
      let found = false;
      for (let radius = 1; radius <= 8 && !found; radius++) {
        for (let dy = -radius; dy <= radius && !found; dy++) {
          for (let dx = -radius; dx <= radius && !found; dx++) {
            const cx = px + dx * 16;
            const cy = py + dy * 16;
            if (cx > 8 && cy > 12 && cx < map.width * 16 - 8 && cy < map.height * 16 - 2 && !this.boxCollides(cx, cy, 5, 8)) {
              px = cx;
              py = cy;
              found = true;
            }
          }
        }
      }
    }
    this.player.x = px;
    this.player.y = py;
    this.player.areaId = areaId;
    this.player.facing = 'down';

    this.buildObjects();
    this.camera.setMap(map.width * map.tileWidth, map.height * map.tileHeight);
    this.camera.follow(this.player.x, this.player.y - 8, 0, true);
    this.worldLayer.position.set(-this.camera.pixelX, -this.camera.pixelY);

    const visitedFlag = `visited:${areaId}`;
    const first = !this.flags.isSet(visitedFlag);
    this.flags.set(visitedFlag, true);
    if (this.worldProgress.litCampfires.includes(areaId)) this.flags.set(`campfire_lit:${areaId}`, true);

    this.game.audio.playMusic(areaDef.music ?? 'forest');
    this.syncSprites();
    this.updateLighting();
    this.updateHud();
    this.game.bus.emit('area:entered', { areaId, first });
    this.completeIfDone(this.questLog.handleReach(areaId));
  }

  private createPlayerView(): void {
    const container = new Container();
    const shadow = new Sprite(this.game.assets.frame('objects', 'shadow'));
    shadow.position.set(-8, -6);
    const sprite = new AnimatedSprite(this.game.assets.animationTextures('player', 'idle_down'));
    sprite.anchor.set(0.5, 1);
    container.addChild(shadow, sprite);
    container.position.set(Math.round(this.player.x), Math.round(this.player.y));
    container.zIndex = Math.round(this.player.y);
    this.entityLayer.addChild(container);
    this.playerContainer = container;
    this.playerSprite = sprite;
    this.playerAnim = 'idle_down';
    sprite.animationSpeed = 0.05;
    sprite.play();
  }

  private postAreaEnter(initial: boolean, isNewGame: boolean): void {
    if (this.areaId === 'demon_1' && !this.flags.isSet('demon_world_entered')) {
      this.openDialog('dlg_enter_demon', () => {
        this.startAutoQuests();
      });
      return;
    }
    if (this.areaId === 'cave' && !this.flags.isSet('cave_found')) {
      this.openDialog('dlg_cave_first', () => {
        this.refreshNotes();
      });
      return;
    }
    if (initial && isNewGame && !this.flags.isSet('intro_done')) {
      this.flags.set('intro_done', true);
      this.openDialog('dlg_intro');
    }
  }

  private startAutoQuests(): void {
    for (const id of this.questLog.startAuto()) this.flags.set(`${id}_active`, true);
  }

  // ================= Object / entity creation =================

  private buildObjects(): void {
    const map = this.map;
    if (!map) return;
    for (const obj of map.objects) {
      const p = obj.props;
      switch (obj.type) {
        case 'enemy_spawn': {
          const enemyId = String(p.enemyId ?? '');
          if (!enemyId) break;
          const def = this.game.content.enemy(enemyId);
          const respawn = p.respawn !== false && String(p.respawn) !== 'false';
          const spawnId = obj.name || `enemy_${obj.id}`;
          if (!respawn && this.worldProgress.defeatedBosses.includes(spawnId)) break;
          this.spawnEnemy(def, spawnId, obj.x, obj.y - 2);
          break;
        }
        case 'note':
          this.tryCreateNote(obj);
          break;
        case 'npc': {
          const spriteName = String(p.sprite ?? 'npc_guard');
          const anim = `${spriteName}_idle`;
          let container: Container | null = null;
          try {
            const spr = new AnimatedSprite(this.game.assets.animationTextures('actors', anim));
            spr.anchor.set(0.5, 1);
            spr.animationSpeed = 0.05;
            spr.play();
            container = new Container();
            container.addChild(spr);
            container.position.set(obj.x, obj.y);
            container.zIndex = obj.y;
            this.entityLayer.addChild(container);
          } catch {
            container = null;
          }
          const dialogId = String(p.dialogId ?? '');
          this.interactables.push({
            kind: 'npc',
            id: obj.name || `npc_${obj.id}`,
            x: obj.x,
            y: obj.y,
            radius: 26,
            object: obj,
            container,
            onInteract: () => {
              if (dialogId && this.game.content.hasDialog(dialogId)) this.openDialog(dialogId);
            },
          });
          break;
        }
        case 'door': {
          const toArea = String(p.toArea ?? '');
          const toSpawn = String(p.toSpawn ?? '');
          if (!toArea || !this.game.content.hasArea(toArea)) break;
          this.interactables.push({
            kind: 'door',
            id: obj.name || `door_${obj.id}`,
            x: obj.x,
            y: obj.y,
            radius: 24,
            object: obj,
            container: null,
            onInteract: () => this.requestTransition(toArea, toSpawn, 'sfx_door'),
          });
          break;
        }
        case 'sign': {
          const text = String(p.text ?? '');
          this.interactables.push({
            kind: 'sign',
            id: obj.name || `sign_${obj.id}`,
            x: obj.x,
            y: obj.y,
            radius: 24,
            object: obj,
            container: null,
            onInteract: () => this.showSign(text),
          });
          break;
        }
        case 'chest': {
          const chestId = String(p.id ?? obj.name);
          const opened = this.worldProgress.openedChests.includes(chestId);
          const container = this.makeObjectSprite(chestId, opened ? 'chest_open' : 'chest_closed', obj.x, obj.y);
          this.interactables.push({
            kind: 'chest',
            id: chestId,
            x: obj.x,
            y: obj.y,
            radius: 24,
            object: obj,
            container,
            onInteract: () => this.openChest(obj, container),
          });
          break;
        }
        case 'campfire_spot': {
          const lit = this.worldProgress.litCampfires.includes(this.areaId);
          const container = this.makeCampfireSprite(obj.x, obj.y, lit);
          this.interactables.push({
            kind: 'campfire',
            id: obj.name || `campfire_${obj.id}`,
            x: obj.x,
            y: obj.y,
            radius: 28,
            object: obj,
            container,
            onInteract: () => this.useCampfire(obj, container),
          });
          break;
        }
        case 'portal': {
          try {
            const spr = new AnimatedSprite(this.game.assets.animationTextures('objects', 'portal'));
            spr.anchor.set(0.5, 1);
            spr.animationSpeed = 0.08;
            spr.play();
            const container = new Container();
            container.addChild(spr);
            container.position.set(obj.x, obj.y);
            container.zIndex = obj.y - 1;
            this.entityLayer.addChild(container);
          } catch {
            // dekorasi portal opsional
          }
          break;
        }
        case 'trigger': {
          const ev = String(p.event ?? '');
          if (ev === 'portal_forest') {
            const w = typeof p.w === 'number' ? p.w : 28;
            const h = typeof p.h === 'number' ? p.h : 36;
            this.portalTrigger = { x: obj.x, y: obj.y - h / 2 };
            void w;
          }
          break;
        }
        case 'locked_gate': {
          this.createGate(obj);
          break;
        }
        default:
          break;
      }
    }
  }

  private makeObjectSprite(id: string, frame: string, x: number, y: number): Container {
    const container = new Container();
    const shadow = new Sprite(this.game.assets.frame('objects', 'shadow'));
    shadow.position.set(-8, -5);
    shadow.alpha = 0.7;
    const sprite = new Sprite(this.game.assets.frame('objects', frame));
    sprite.anchor.set(0.5, 1);
    sprite.label = 'sprite';
    container.addChild(shadow, sprite);
    container.position.set(x, y);
    container.zIndex = y - 1;
    void id;
    this.entityLayer.addChild(container);
    return container;
  }

  private swapObjectFrame(container: Container | null, frame: string): void {
    if (!container) return;
    const spr = container.getChildByLabel('sprite');
    if (spr instanceof Sprite) {
      try {
        spr.texture = this.game.assets.frame('objects', frame);
      } catch {
        // abaikan
      }
    }
  }

  private makeCampfireSprite(x: number, y: number, lit: boolean): Container {
    const container = new Container();
    if (lit) {
      const spr = new AnimatedSprite(this.game.assets.animationTextures('objects', 'campfire_lit'));
      spr.anchor.set(0.5, 1);
      spr.animationSpeed = 0.1;
      spr.play();
      spr.label = 'flame';
      container.addChild(spr);
    } else {
      const spr = new Sprite(this.game.assets.frame('objects', 'campfire_off'));
      spr.anchor.set(0.5, 1);
      spr.label = 'off';
      container.addChild(spr);
    }
    container.position.set(x, y);
    container.zIndex = y - 2;
    this.entityLayer.addChild(container);
    return container;
  }

  private swapCampfireLit(container: Container | null): void {
    if (!container) return;
    container.removeChildren().forEach((c) => c.destroy({ children: true }));
    const spr = new AnimatedSprite(this.game.assets.animationTextures('objects', 'campfire_lit'));
    spr.anchor.set(0.5, 1);
    spr.animationSpeed = 0.1;
    spr.play();
    container.addChild(spr);
  }

  private createGate(obj: TiledObjectDef): void {
    const p = obj.props;
    const id = String(p.id ?? obj.name ?? 'gate');
    const open =
      this.flags.isSet(`${id}_open`) ||
      this.gatesUnlocked.has(id) ||
      (id === 'gate_boss' && this.flags.isSet('gate_boss_open'));
    const tiles: { tx: number; ty: number }[] = [];
    for (const part of String(p.tiles ?? '').split(';')) {
      const [txs, tys] = part.split(',');
      const tx = Number(txs);
      const ty = Number(tys);
      if (Number.isFinite(tx) && Number.isFinite(ty)) tiles.push({ tx, ty });
    }
    const def: GateDef = { id, obj, tiles, container: null };
    this.gateDefs.set(id, def);
    if (open) return;
    this.setGateClosed(id, true);
    const requires = String(p.requires ?? 'item_dungeon_key');
    const it: Interactable = {
      kind: 'locked_gate',
      id,
      x: obj.x,
      y: obj.y,
      radius: 30,
      object: obj,
      container: def.container,
      onInteract: () => this.useGate(it, requires),
    };
    this.interactables.push(it);
  }

  private buildGateVisual(def: GateDef): Container | null {
    const tiles = def.tiles;
    if (tiles.length === 0) return null;
    const obj = def.obj;
    const minX = Math.min(...tiles.map((t) => t.tx)) * 16;
    const minY = Math.min(...tiles.map((t) => t.ty)) * 16;
    const maxX = (Math.max(...tiles.map((t) => t.tx)) + 1) * 16;
    const g = new Graphics();
    g.rect(minX, minY, maxX - minX, 16).fill({ color: 0x2a1a30, alpha: 0.95 });
    for (let x = minX; x < maxX; x += 6) g.rect(x, minY, 2, 16).fill({ color: 0x8a94a8, alpha: 0.9 });
    g.rect(minX, minY, maxX - minX, 2).fill({ color: 0xc7cedb, alpha: 0.9 });
    g.rect(minX, minY + 14, maxX - minX, 2).fill({ color: 0x3a2748, alpha: 0.95 });
    g.rect(obj.x - 3, minY + 5, 6, 6).fill({ color: COLORS.accent, alpha: 0.95 });
    const container = new Container();
    container.addChild(g);
    container.zIndex = 9999;
    this.entityLayer.addChild(container);
    return container;
  }

  private setGateClosed(id: string, closed: boolean): void {
    const def = this.gateDefs.get(id);
    if (!def) return;
    const keys = new Set(def.tiles.map((t) => `${t.tx},${t.ty}`));
    if (closed) {
      for (const t of def.tiles) {
        if (!this.gateSolidTiles.some((g) => g.tx === t.tx && g.ty === t.ty)) {
          this.gateSolidTiles.push({ tx: t.tx, ty: t.ty });
        }
      }
      if (!def.container) def.container = this.buildGateVisual(def);
      const it = this.interactables.find((i) => i.kind === 'locked_gate' && i.id === id);
      if (it) it.container = def.container;
    } else {
      this.gateSolidTiles = this.gateSolidTiles.filter((g) => !keys.has(`${g.tx},${g.ty}`));
      if (def.container) {
        if (def.container.parent) def.container.parent.removeChild(def.container);
        def.container.destroy({ children: true });
        def.container = null;
      }
      const it = this.interactables.find((i) => i.kind === 'locked_gate' && i.id === id);
      if (it) {
        it.container = null;
        it.removed = true;
      }
    }
  }

  private tryCreateNote(obj: TiledObjectDef): boolean {
    const noteId = String(obj.props.noteId ?? '');
    if (!noteId || !this.game.content.note(noteId)) return false;
    if (this.journal.has(noteId)) return true;
    const note = this.game.content.note(noteId);
    if (!note.requires.every((f) => this.flags.isSet(f))) return false;
    const key = obj.name || noteId;
    if (this.noteSpawns.has(key)) return true;
    this.noteSpawns.add(key);
    const container = this.makeObjectSprite(noteId, 'note', obj.x, obj.y);
    const it: Interactable = {
      kind: 'note',
      id: key,
      x: obj.x,
      y: obj.y,
      radius: 22,
      object: obj,
      container,
      onInteract: () => this.collectNote(noteId, it),
    };
    this.interactables.push(it);
    return true;
  }

  private refreshNotes(): void {
    if (!this.map) return;
    for (const obj of this.map.objects) {
      if (obj.type === 'note') this.tryCreateNote(obj);
    }
  }

  private spawnEnemy(def: EnemyDef, spawnId: string, x: number, y: number): EnemyEntity {
    const container = new Container();
    const shadow = new Sprite(this.game.assets.frame('objects', 'shadow'));
    shadow.position.set(-8, -6);
    if (def.sprite === 'boss_wyvern') {
      shadow.scale.set(2.2, 2.2);
      shadow.position.set(-14, -10);
    } else if (def.sprite === 'boss_warden' || def.sprite === 'demon_brute') {
      shadow.scale.set(1.5, 1.5);
    }
    let idleAnim = `${def.sprite}_idle`;
    let textures: import('pixi.js').Texture[];
    try {
      textures = this.game.assets.animationTextures('actors', idleAnim);
    } catch {
      idleAnim = `${def.sprite}_move`;
      textures = this.game.assets.animationTextures('actors', idleAnim);
    }
    const sprite = new AnimatedSprite(textures);
    sprite.anchor.set(0.5, 1);
    if (def.sprite === 'boss_wyvern') sprite.scale.set(1.85);
    sprite.animationSpeed = 0.06;
    sprite.play();
    container.addChild(shadow, sprite);
    container.position.set(x, y);
    container.zIndex = Math.round(y);
    this.entityLayer.addChild(container);
    const statuses = new StatusStore((id) => {
      try {
        return this.game.content.status(id);
      } catch {
        return undefined;
      }
    });
    const isBoss = def.id === 'enemy_boss_warden' || def.id === 'enemy_boss_wyvern';
    const enemy: EnemyEntity = {
      id: this.nextEnemyId++,
      spawnId,
      def,
      x,
      y,
      facing: 'down',
      hp: def.hp,
      maxHp: def.hp,
      state: 'idle',
      stateSinceMs: this.simMs,
      stateUntilMs: this.simMs + 500 + Math.floor(this.rng.next() * 700),
      targetIsPlayer: false,
      attackCooldownUntilMs: this.simMs + 400,
      attackDefId: null,
      attackSeq: createAttackSequence(),
      enrageAnnounced: false,
      attackActiveUntilMs: 0,
      attackRecoverUntilMs: 0,
      patrolHomeX: x,
      patrolHomeY: y,
      patrolTX: x,
      patrolTY: y,
      statuses,
      knockVx: 0,
      knockVy: 0,
      hitFlashUntilMs: 0,
      staggerUntilMs: 0,
      isBoss,
      alive: true,
      currentAttackId: null,
      container,
      sprite,
      currentAnim: idleAnim,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  private spawnPickup(itemId: string, qty: number, x: number, y: number): void {
    let frame = 'pickup_meat';
    if (itemId === 'item_strange_meat_cooked') frame = 'pickup_cooked';
    else if (itemId === 'item_dungeon_key') frame = 'pickup_key';
    else if (itemId === 'item_dimensional_pouch') frame = 'icon_pouch';
    let sprite: Sprite;
    try {
      sprite = new Sprite(this.game.assets.frame('objects', frame));
    } catch {
      sprite = new Sprite();
    }
    sprite.anchor.set(0.5, 0.5);
    sprite.position.set(x, y);
    sprite.zIndex = y;
    this.entityLayer.addChild(sprite);
    this.pickups.push({ x, y, itemId, qty, spawnMs: this.simMs, sprite });
  }

  private spawnEquipmentPickup(equipmentId: string, x: number, y: number): void {
    let sprite: Sprite;
    try {
      sprite = new Sprite(this.game.assets.frame('objects', 'pickup_sword'));
    } catch {
      sprite = new Sprite();
    }
    sprite.anchor.set(0.5, 0.5);
    sprite.position.set(x, y);
    sprite.zIndex = y;
    this.entityLayer.addChild(sprite);
    this.pickups.push({ x, y, itemId: 'equipment', equipmentId, qty: 1, spawnMs: this.simMs, sprite });
  }

  // ================= Collision =================

  private boxCollides(cx: number, cy: number, halfW: number, feetH: number): boolean {
    const map = this.map;
    if (!map) return true;
    const left = cx - halfW;
    const right = cx + halfW - 0.001;
    const top = cy - feetH;
    const bottom = cy - 0.001;
    const tx0 = Math.floor(left / 16);
    const tx1 = Math.floor(right / 16);
    const ty0 = Math.floor(top / 16);
    const ty1 = Math.floor(bottom / 16);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return true;
        if ((map.collision[ty * map.width + tx] ?? 0) !== 0) return true;
        for (const g of this.gateSolidTiles) if (g.tx === tx && g.ty === ty) return true;
      }
    }
    return false;
  }

  private moveEntity(target: { x: number; y: number }, dx: number, dy: number, halfW: number, feetH: number): void {
    const map = this.map;
    if (!map) return;
    if (dx !== 0) {
      const nx = target.x + dx;
      if (!this.boxCollides(nx, target.y, halfW, feetH)) target.x = nx;
    }
    if (dy !== 0) {
      const ny = target.y + dy;
      if (!this.boxCollides(target.x, ny, halfW, feetH)) target.y = ny;
    }
    target.x = clamp(target.x, 6, map.width * map.tileWidth - 6);
    target.y = clamp(target.y, 10, map.height * map.tileHeight - 2);
  }

  private playerHurtbox(): Rect {
    return { x: this.player.x - 5, y: this.player.y - 13, w: 10, h: 12 };
  }
  private enemyHurtbox(e: EnemyEntity): Rect {
    if (e.isBoss) return { x: e.x - 10, y: e.y - 24, w: 20, h: 22 };
    if (e.def.sprite === 'demon_brute') return { x: e.x - 8, y: e.y - 18, w: 16, h: 18 };
    if (e.def.sprite === 'slime') return { x: e.x - 6, y: e.y - 10, w: 12, h: 10 };
    return { x: e.x - 6, y: e.y - 15, w: 12, h: 14 };
  }

  // ================= Update loop =================

  update(dtSec: number): void {
    this.simMs += dtSec * 1000;
    const now = this.simMs;
    // Tick SkillRuntime (waktu simulasi absolut).
    const skillTick = this.skillRuntime.tick(now);
    if (skillTick.ironBurst) this.resolveIronBurst(skillTick.ironBurst, now);

    if (this.fadeState === 'out') {
      this.loadingAnimSec += dtSec;
      this.fadeAlpha = Math.min(1, this.fadeAlpha + dtSec * 6);
      this.drawFade();
      if (this.fadeAlpha >= 1) {
        this.fadeState = 'loading';
        const t = this.pendingTransition;
        this.pendingTransition = null;
        if (t) void this.finishTransition(t);
      }
      return;
    }
    if (this.fadeState === 'loading') {
      this.loadingAnimSec += dtSec;
      this.drawFade();
      return;
    }
    if (this.fadeState === 'in') {
      this.loadingAnimSec += dtSec;
      this.fadeAlpha = Math.max(0, this.fadeAlpha - dtSec * 4.5);
      if (this.fadeAlpha <= 0) {
        this.fadeAlpha = 0;
        this.fadeState = 'none';
      }
    }
    this.drawFade();

    this.tickPendingPanels(now);
    if (!this.map || this.dead) {
      this.updateHud();
      return;
    }

    this.playTimeSec += dtSec;
    const input = this.game.input;

    // buffer input (dibekukan selama cutscene)
    if (!this.riftCutscene && !this.bossCutscene) {
      if (input.wasPressed('attack')) this.inputBuffer.push('attack', now);
      if (input.wasPressed('dash')) this.inputBuffer.push('dash', now);
      if (input.wasPressed('skill')) this.tryActivateSkill(now);

      if (input.wasPressed('pause') && this.fadeState === 'none') {
        this.openOverlay(PausePanel.open(this, 'menu'));
        if (this.game.scenes.top() instanceof UiScene) return;
      }
      if (input.wasPressed('bag') && this.fadeState === 'none') {
        this.openOverlay(PausePanel.open(this, 'bag'));
        if (this.game.scenes.top() instanceof UiScene) return;
      }
      if (input.wasPressed('equipment') && this.fadeState === 'none') {
        this.openOverlay(PausePanel.open(this, 'equipment'));
        if (this.game.scenes.top() instanceof UiScene) return;
      }
      if (input.wasPressed('skills') && this.fadeState === 'none') {
        this.openOverlay(PausePanel.open(this, 'skills'));
        if (this.game.scenes.top() instanceof UiScene) return;
      }

      // tombol cepat item tas (1/2/3)
      const hotkeys = [
        ['use_item_1', 0],
        ['use_item_2', 1],
        ['use_item_3', 2],
      ] as const;
      for (const [action, i] of hotkeys) {
        if (input.wasPressed(action)) {
          const res = this.useBagItem(i);
          if (res === 'Slot kosong.' || res === 'HP sudah penuh.' || res.endsWith('tidak bisa dipakai.')) {
            this.showToast(res, 1400);
          }
        }
      }
    }

    this.game.clock.advance(dtSec);

    // status effect pemain (tidak mengetuk selama cutscene celah)
    const dot = this.statusStore.update(dtSec * 1000);
    if (dot > 0 && !this.riftCutscene && !this.bossCutscene) this.applyPoison(dot);

    if (this.riftCutscene) {
      this.updateRiftCutscene(dtSec);
    } else if (this.bossCutscene) {
      this.updateBossCutscene();
    } else {
      this.updatePlayer(dtSec, now);
      this.updateEnemies(dtSec, now);
      this.updateAttacks(now);
      this.updateBossGate();
      this.updatePickups(now);
      this.updateTriggers(now);
      this.updateInteraction(now);
    }

    // kamera dan guncangan layar
    this.camera.follow(this.player.x, this.player.y - 8, dtSec);
    const shake = screenShakeOffset(now, this.shakeStartMs, this.shakeDurationMs, this.shakeAmp, this.game.settings.value.reduceScreenShake);
    this.worldLayer.position.set(-this.camera.pixelX + shake.x, -this.camera.pixelY + shake.y);

    this.syncSprites();
    this.updatePendingSkillBlasts(now);
    this.updateFx(now);
    // Tick acid pools (Lv3 Acid Spray)
    this.tickAcidPools(now);
    this.updateLighting();
    this.updateHud();
  }

  private drawFade(): void {
    const g = this.fadeG;
    g.clear();
    const showCard = this.fadeState === 'loading' || this.fadeState === 'out';
    if (this.fadeAlpha > 0.001) {
      g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: 0x070a09, alpha: Math.min(1, this.fadeAlpha) });
    }
    if (showCard && this.fadeAlpha > 0.25) {
      const a = Math.min(1, (this.fadeAlpha - 0.25) / 0.65);
      const cw = 240;
      const ch = 78;
      const cx = Math.round(INTERNAL_W / 2 - cw / 2);
      const cy = Math.round(INTERNAL_H / 2 - ch / 2);

      // Kartu transisi area berbingkai tipis dengan aksen emas di atas
      g.rect(cx, cy, cw, ch).fill({ color: COLORS.surface, alpha: 0.96 * a });
      g.rect(cx, cy, cw, ch).stroke({ width: 1, color: COLORS.border, alpha: 0.9 * a });
      g.rect(cx, cy, cw, 2).fill({ color: COLORS.accent, alpha: a });

      // Garis pemisah tipis di bawah nama area
      g.rect(cx + 24, cy + 44, cw - 48, 1).fill({ color: COLORS.borderMuted, alpha: 0.7 * a });

      // Bar progres tipis teranimasi
      const bx = cx + 30;
      const by = cy + 52;
      const bw = cw - 60;
      const bh = 4;
      g.rect(bx, by, bw, bh).fill({ color: COLORS.canvas, alpha: 0.95 * a });
      g.rect(bx, by, bw, bh).stroke({ width: 1, color: COLORS.borderMuted, alpha: 0.8 * a });

      const pulse = (Math.sin(this.loadingAnimSec * 5) + 1) * 0.5;
      const segW = 48;
      const segX = bx + 1 + Math.round((bw - segW - 2) * (this.fadeState === 'loading' ? pulse : Math.min(1, this.fadeAlpha)));
      g.rect(segX, by + 1, segW, bh - 2).fill({ color: COLORS.accent, alpha: a });

      this.loadingKicker.visible = true;
      this.loadingKicker.alpha = a;
      this.loadingText.visible = true;
      this.loadingText.alpha = a;
      this.loadingText.text = this.loadingAreaName || 'Memuat Area';
      this.loadingSub.visible = true;
      this.loadingSub.alpha = a;
      const dots = '.'.repeat(1 + (Math.floor(this.loadingAnimSec * 4) % 3));
      this.loadingSub.text = this.fadeState === 'out' ? `Menyiapkan${dots}` : `Memuat${dots}`;
    } else {
      this.loadingKicker.visible = false;
      this.loadingText.visible = false;
      this.loadingSub.visible = false;
    }
  }

  // ================= Player =================

  private canActNow(now: number): boolean {
    return (
      !this.dead &&
      this.fadeState === 'none' &&
      now >= this.transient.actionLockUntilMs &&
      now >= this.transient.hurtUntilMs &&
      !this.isParalyzed()
    );
  }

  /** Status dengan affectsAttackTiming (mis. lumpuh) menghentikan gerak dan aksi. */
  private isParalyzed(): boolean {
    for (const s of this.statusStore.entries()) {
      try {
        if (this.game.content.status(s.id).affectsAttackTiming) return true;
      } catch {
        // status tak dikenal di data: abaikan
      }
    }
    return false;
  }

  private updatePlayer(dtSec: number, now: number): void {
    const input = this.game.input;
    const active = this.canActNow(now);

    if (active) {
      const dashPress = this.inputBuffer.consume('dash', now);
      if (dashPress) this.handleDash(dashPress.pressedAtMs);
      const atkPress = this.inputBuffer.consume('attack', now);
      if (atkPress) this.handleAttackPress(atkPress.pressedAtMs);
    }

    const canMove = this.canActNow(now);
    if (canMove) {
      let dx = 0;
      let dy = 0;
      if (input.down('move_left')) dx -= 1;
      if (input.down('move_right')) dx += 1;
      if (input.down('move_up')) dy -= 1;
      if (input.down('move_down')) dy += 1;
      this.playerMoving = dx !== 0 || dy !== 0;
      if (this.playerMoving) {
        this.player.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
        const len = Math.hypot(dx, dy) || 1;
        const speed = this.player.speed() * this.statusStore.speedMult();
        this.moveEntity(this.player, (dx / len) * speed * dtSec, (dy / len) * speed * dtSec, 5, 8);
      }
    } else {
      this.playerMoving = false;
    }

    if (now < this.dashUntilMs) {
      this.moveEntity(this.player, this.dashVelX * dtSec, this.dashVelY * dtSec, 5, 8);
    }

    if (Math.abs(this.knockVx) > 1 || Math.abs(this.knockVy) > 1) {
      this.moveEntity(this.player, this.knockVx * dtSec, this.knockVy * dtSec, 5, 8);
      const decay = Math.exp(-dtSec * 13);
      this.knockVx *= decay;
      this.knockVy *= decay;
    } else {
      this.knockVx = 0;
      this.knockVy = 0;
    }

    if (now >= this.transient.staminaRegenDelayUntilMs) {
      this.player.restoreStamina(24 * dtSec);
    }
  }

  private handleDash(pressedAtMs: number): void {
    const input = this.game.input;
    let dx = 0;
    let dy = 0;
    if (input.down('move_left')) dx -= 1;
    if (input.down('move_right')) dx += 1;
    if (input.down('move_up')) dy -= 1;
    if (input.down('move_down')) dy += 1;
    let dirX: number;
    let dirY: number;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dirX = dx / len;
      dirY = dy / len;
      this.dashFacing = facingFromDir(dx, dy);
    } else {
      const fv = facingVector(this.player.facing);
      dirX = fv.x;
      dirY = fv.y;
      this.dashFacing = this.player.facing;
    }
    const cfg = this.game.content.combat;
    const decision = evaluateDash({
      canAct: this.canActNow(this.simMs),
      dashReadyAtMs: this.transient.dashReadyAtMs,
      perfectDodgeReadyAtMs: this.transient.perfectDodgeReadyAtMs,
      stamina: this.player.stamina,
      hurtbox: this.playerHurtbox(),
      attacks: this.transient.attacks,
      config: cfg,
      pressedAtMs,
    });
    if (decision.kind === 'none') return;

    this.player.spendStamina(cfg.dash.staminaCost);
    this.transient.staminaRegenDelayUntilMs = this.simMs + 450;
    this.transient.dashReadyAtMs = pressedAtMs + cfg.dash.cooldownMs;
    this.transient.actionLockUntilMs = Math.max(this.transient.actionLockUntilMs, this.simMs + cfg.dash.durationMs);
    this.dashUntilMs = this.simMs + cfg.dash.durationMs;
    const dashSpeed = cfg.dash.distancePx / (cfg.dash.durationMs / 1000);
    this.dashVelX = dirX * dashSpeed;
    this.dashVelY = dirY * dashSpeed;
    this.player.facing = this.dashFacing;
    this.playerAction = 'dash';
    this.playerActionUntilMs = this.dashUntilMs;
    this.game.audio.playSfx('sfx_dodge');

    if (decision.kind !== 'perfectDodge') return;

    // dodge sempurna: kebal singkat, slow 80% ke musuh yang sedang bertarung, cooldown 15 detik
    this.transient.iframesUntilMs = this.simMs + cfg.perfectDodge.iframesMs;
    this.transient.perfectDodgeReadyAtMs = pressedAtMs + cfg.perfectDodge.cooldownMs;
    this.transient.lastPerfectDodgeAtMs = this.simMs;
    let slowed = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!isEngaged({ targetIsPlayer: e.targetIsPlayer, state: e.state })) continue;
      e.statuses.apply(cfg.perfectDodge.slow.statusId, cfg.perfectDodge.slow.durationMs);
      slowed++;
    }
    this.game.bus.emit('player:perfectDodge', { enemiesSlowed: slowed });
    this.addShake(160, 3);
    this.game.audio.playSfx('sfx_parry');
    this.addDamageText('DODGE!', this.player.x, this.player.y - 28, COLORS.stamina);
    this.showToast(slowed > 0 ? `DODGE SEMPURNA! ${slowed} musuh melambat.` : 'DODGE SEMPURNA!', 1600);
  }

  /** Regara hanya bisa menyerang/menangkis setelah memegang pedang. */
  private hasWeapon(): boolean {
    return this.equipment.weapon !== null;
  }

  private handleAttackPress(pressedAtMs: number): void {
    if (!this.hasWeapon()) {
      if (this.simMs - this.lastNoWeaponToastMs > 1200) {
        this.lastNoWeaponToastMs = this.simMs;
        this.showToast('Belum punya pedang. Ambil misi dari Master Guild.', 1800);
        this.game.audio.playSfx('sfx_error');
      }
      return;
    }
    const cfg = this.game.content.combat;
    const threats = evaluateAttackPress({
      attacks: this.transient.attacks,
      hurtbox: this.playerHurtbox(),
      pressedAtMs,
      windowMs: cfg.parry.windowMs,
    });
    if (threats.length > 0) {
      let any = false;
      for (const { attack } of threats) {
        attack.phase = 'cancelled';
        any = true;
        const enemy = this.enemies.find((e) => e.id === attack.ownerId && e.alive);
        if (!enemy) continue;
        enemy.currentAttackId = null;
        enemy.state = 'stagger';
        enemy.stateSinceMs = this.simMs;
        enemy.stateUntilMs = this.simMs + cfg.parry.enemyStaggerMs;
        enemy.attackCooldownUntilMs = Math.max(enemy.attackCooldownUntilMs, enemy.stateUntilMs + ENEMY_ATTACK_GAP_MS);
        const dx = enemy.x - this.player.x;
        const dy = enemy.y - this.player.y;
        const len = Math.hypot(dx, dy) || 1;
        const impulse = cfg.parry.knockbackPx / 0.12;
        enemy.knockVx = (dx / len) * impulse;
        enemy.knockVy = (dy / len) * impulse;
        enemy.hitFlashUntilMs = this.simMs + 150;
        // riposte: damage serangan normal + bonus parry — parry juga cara menyerang, bukan cuma bertahan
        const base = calcDamage(
          this.playerAtk(),
          enemy.def.def,
          this.rng,
          this.game.content.combat.damage.variance,
        );
        let riposte = Math.round(parryRiposte(base, cfg.parry.damageBonus) * this.skillRuntime.attackMultiplier(this.simMs));
        riposte = Math.round(riposte * this.getVulnMul(enemy));
        this.skillRuntime.consumeShadowBuff(this.simMs);
        enemy.hp -= riposte;
        enemy.hitFlashUntilMs = this.simMs + 110;
        this.addDamageText(String(riposte), enemy.x, enemy.y - (enemy.isBoss ? 38 : 24), COLORS.fg);
        this.applyLifesteal(riposte);
        if (enemy.hp <= 0) this.killEnemy(enemy);
        this.game.bus.emit('player:parry', { attackerId: String(enemy.id) });
      }
      if (any) {
        this.playerAction = 'parry';
        this.attackFacing = this.player.facing;
        this.attackIsParry = true;
        this.playerActionUntilMs = this.simMs + 220;
        this.transient.actionLockUntilMs = Math.max(this.transient.actionLockUntilMs, this.simMs + 110);
        this.game.audio.playSfx('sfx_parry');
        this.addShake(110, 2.5);
        this.addDamageText('PARRY!', this.player.x, this.player.y - 28, COLORS.accent);
      }
      return;
    }

    const weaponId = this.equipment.weapon;
    let attackId = 'attack_player_slash';
    let slashSfx = 'sfx_attack';
    let slashColor: number = COLORS.fg;
    if (weaponId) {
      try {
        const eq = this.game.content.equipment(weaponId);
        attackId = eq.attackId ?? attackId;
        slashSfx = eq.attackSfx ?? slashSfx;
        if (eq.slashColor) slashColor = Number.parseInt(eq.slashColor.slice(1), 16);
      } catch {
        // pakai serangan default
      }
    }
    const def = this.game.content.attack(attackId);
    const fv = facingVector(this.player.facing);
    const hitbox = computeHitbox(this.player.x, this.player.y, fv.x, fv.y, def.hitbox.w, def.hitbox.h, def.hitbox.reach);
    const inst: AttackInstance = {
      id: this.nextAttackId++,
      ownerId: PLAYER_ENTITY_ID,
      ownerTeam: 'player',
      defId: attackId,
      phase: 'windup',
      startedAtMs: this.simMs,
      hitAtMs: this.simMs + def.windupMs,
      activeUntilMs: this.simMs + def.windupMs + def.activeMs,
      recoveryUntilMs: this.simMs + def.windupMs + def.activeMs + def.recoveryMs,
      hitbox,
      alreadyHit: new Set<EntityId>(),
      power: def.power,
      knockbackPx: def.knockbackPx,
      dirX: fv.x,
      dirY: fv.y,
    };
    this.transient.attacks.push(inst);
    this.playerAction = 'attack';
    this.attackFacing = this.player.facing;
    this.attackIsParry = false;
    this.playerActionUntilMs = inst.recoveryUntilMs;
    this.transient.actionLockUntilMs = Math.max(this.transient.actionLockUntilMs, inst.recoveryUntilMs);
    this.game.audio.playSfx(slashSfx);
    this.spawnSlashFx(this.player.x, this.player.y - 10, fv.x, fv.y, slashColor);
  }

  private spawnSlashFx(x: number, y: number, dirX: number, dirY: number, color: number): void {
    this.slashFxs.push({ x, y, dirX, dirY, color, startMs: this.simMs, durationMs: 170 });
    if (this.slashFxs.length > 8) this.slashFxs.splice(0, this.slashFxs.length - 8);
  }

  private applyPoison(dot: number): void {
    if (this.dead) return;
    const before = this.player.hp;
    // racun tidak membunuh: HP minimal 1
    this.player.hp = Math.max(1, this.player.hp - dot);
    const lost = before - this.player.hp;
    if (lost > 0) {
      this.addDamageText(String(lost), this.player.x, this.player.y - 24, COLORS.ok);
    }
  }

  // ================= Combat resolution =================

  private updateAttacks(now: number): void {
    for (const a of this.transient.attacks) {
      if (a.phase === 'cancelled' || a.phase === 'recovery') continue;
      if (a.phase === 'windup') {
        if (now >= a.hitAtMs) a.phase = 'active';
        else continue;
      }
      if (a.phase !== 'active') continue;
      if (a.ownerTeam === 'player') {
        for (const e of this.enemies) {
          if (!e.alive || a.alreadyHit.has(e.id)) continue;
          if (!intersects(a.hitbox, this.enemyHurtbox(e))) continue;
          a.alreadyHit.add(e.id);
          this.hitEnemy(e, a);
        }
      } else {
        if (!this.dead && !a.alreadyHit.has(PLAYER_ENTITY_ID) && intersects(a.hitbox, this.playerHurtbox())) {
          a.alreadyHit.add(PLAYER_ENTITY_ID);
          this.hitPlayer(a);
        }
      }
      if (now >= a.activeUntilMs) a.phase = 'recovery';
    }
    // buang serangan yang selesai/dibatalkan
    for (let i = this.transient.attacks.length - 1; i >= 0; i--) {
      const a = this.transient.attacks[i]!;
      if (a.phase === 'cancelled') {
        this.transient.attacks.splice(i, 1);
      } else if (a.phase === 'recovery' && now >= a.recoveryUntilMs) {
        this.transient.attacks.splice(i, 1);
      }
    }
  }

  private playerAtk(): number {
    return this.player.atk(this.equipment, (id) => {
      try {
        return this.game.content.equipment(id).atk ?? 0;
      } catch {
        return 0;
      }
    });
  }

  private playerDef(): number {
    return this.player.def(this.equipment, (id) => {
      try {
        return this.game.content.equipment(id).def ?? 0;
      } catch {
        return 0;
      }
    });
  }

  private getVulnMul(e: EnemyEntity): number {
    if (!e.statuses.has('vuln')) return 1;
    try {
      return this.game.content.status('vuln').vulnMul ?? 1.25;
    } catch {
      return 1.25;
    }
  }

  private hitEnemy(e: EnemyEntity, a: AttackInstance): void {
    if (e.def.id === 'enemy_boss_wyvern' && e.airborne) {
      this.addDamageText('TERBANG!', e.x, e.y - 46, COLORS.meta);
      return;
    }
    const variance = this.game.content.combat.damage.variance;
    const skillMul = this.skillRuntime.attackMultiplier(this.simMs);
    let dmg = calcDamage(this.playerAtk() + a.power, e.def.def, this.rng, variance);
    dmg = Math.round(dmg * skillMul);
    dmg = Math.round(dmg * this.getVulnMul(e));
    this.skillRuntime.consumeShadowBuff(this.simMs);
    e.hp -= dmg;
    e.hitFlashUntilMs = this.simMs + 110;
    const dx = e.x - this.player.x;
    const dy = e.y - this.player.y;
    const len = Math.hypot(dx, dy) || 1;
    const impulse = a.knockbackPx / 0.15;
    e.knockVx = (dx / len) * impulse;
    e.knockVy = (dy / len) * impulse;
    this.addDamageText(String(dmg), e.x, e.y - (e.isBoss ? 38 : 24), COLORS.fg);
    this.applyLifesteal(dmg);
    this.addShake(90, 2.2);
    this.game.audio.playSfx('sfx_hit');
    if (e.hp <= 0) {
      this.killEnemy(e);
    } else if ((e.state === 'idle' || e.state === 'patrol') && !this.isBossDormant(e)) {
      e.targetIsPlayer = true;
      e.state = 'chase';
      e.stateSinceMs = this.simMs;
    }
  }

  /** Damage enemy from skill effect (with optional stagger and knockback). */
  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    now: number,
    opts: { staggerMs?: number; knockbackPx?: number; dirX?: number; dirY?: number; applySkillBuffs?: boolean } = {},
  ): void {
    if (e.def.id === 'enemy_boss_wyvern' && e.airborne) {
      this.addDamageText('TERBANG!', e.x, e.y - 46, COLORS.meta);
      return;
    }
    let final = dmg;
    if (opts.applySkillBuffs) {
      final = Math.round(final * this.skillRuntime.attackMultiplier(now));
      this.skillRuntime.consumeShadowBuff(now);
    }
    final = Math.round(final * this.getVulnMul(e));

    e.hp -= final;
    e.hitFlashUntilMs = now + 110;

    // Apply stagger (pauses enemy AI)
    if (opts.staggerMs && opts.staggerMs > 0) {
      e.staggerUntilMs = Math.max(e.staggerUntilMs, now + opts.staggerMs);
    }

    // Apply knockback
    if (opts.knockbackPx && opts.knockbackPx > 0) {
      const dx = opts.dirX ?? (e.x - this.player.x);
      const dy = opts.dirY ?? (e.y - this.player.y);
      const len = Math.hypot(dx, dy) || 1;
      const impulse = opts.knockbackPx / 0.15;
      e.knockVx = (dx / len) * impulse;
      e.knockVy = (dy / len) * impulse;
    }

    this.addDamageText(String(final), e.x, e.y - (e.isBoss ? 38 : 24), COLORS.fg);
    this.game.audio.playSfx('sfx_hit');

    if (e.hp <= 0) {
      this.killEnemy(e);
    } else if ((e.state === 'idle' || e.state === 'patrol') && !this.isBossDormant(e)) {
      e.targetIsPlayer = true;
      e.state = 'chase';
      e.stateSinceMs = now;
    }
  }

  private playerLifesteal(): { fraction: number; maxPerSecond?: number } {
    const id = this.equipment.weapon;
    if (!id) return { fraction: 0 };
    try {
      const def = this.game.content.equipment(id);
      return { fraction: def.lifesteal ?? 0, maxPerSecond: def.lifestealMaxPerSecond };
    } catch {
      return { fraction: 0 };
    }
  }

  private applyLifesteal(dealt: number): void {
    if (this.dead || this.player.hp >= this.player.maxHp()) return;
    const { fraction, maxPerSecond } = this.playerLifesteal();
    const result = lifestealHealCapped(this.lifestealCap, this.simMs, dealt, fraction, maxPerSecond);
    this.lifestealCap = result.state;
    if (result.heal <= 0) return;
    const healed = this.player.heal(result.heal);
    if (healed > 0) {
      this.lastLifestealHealMs = this.simMs;
      this.addDamageText(`+${healed} HP`, this.player.x, this.player.y - 26, COLORS.ok);
      this.spawnHealFx();
    }
  }

  private spawnHealFx(): void {
    const now = this.simMs;
    this.healPulse = { x: this.player.x, y: this.player.y - 8, startMs: now };
    const count = 5;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + this.rng.next() * 0.5;
      const radius = 6 + this.rng.next() * 5;
      this.healSparks.push({
        x: this.player.x + Math.cos(angle) * radius,
        y: this.player.y - 10 + Math.sin(angle) * radius * 0.45,
        rise: 10 + this.rng.next() * 6,
        drift: (this.rng.next() - 0.5) * 10,
        startMs: now,
        durationMs: 380 + this.rng.next() * 140,
      });
    }
    if (this.healSparks.length > 40) this.healSparks.splice(0, this.healSparks.length - 40);
  }

  private hitPlayer(a: AttackInstance): void {
    if (this.dead) return;
    if (this.simMs <= this.transient.iframesUntilMs) {
      this.addDamageText('MISS', this.player.x, this.player.y - 24, COLORS.stamina);
      return;
    }
    const enemy = this.enemies.find((e) => e.id === a.ownerId);
    const atk = (enemy?.def.atk ?? 4) + a.power;
    const rawDmg = calcDamage(atk, this.playerDef(), this.rng, this.game.content.combat.damage.variance);
    const ironMul = this.skillRuntime.ironStandDamageTakenMul(this.simMs);
    const dmg = Math.max(0, Math.round(rawDmg * ironMul));
    this.player.hp = Math.max(0, this.player.hp - dmg);
    // Emit skill event: player damaged (jumlah yang benar-benar diterima/termitigasi).
    this.game.bus.emit('player:damaged', { amount: dmg, source: enemy?.def.id ?? 'unknown' });
    const sx = enemy?.x ?? this.player.x;
    const sy = enemy?.y ?? this.player.y - 1;
    const dx = this.player.x - sx;
    const dy = this.player.y - sy;
    const len = Math.hypot(dx, dy) || 1;
    const impulse = a.knockbackPx / 0.15;
    this.knockVx = (dx / len) * impulse;
    this.knockVy = (dy / len) * impulse;
    this.transient.hurtUntilMs = this.simMs + 200;
    this.transient.actionLockUntilMs = Math.max(this.transient.actionLockUntilMs, this.simMs + 200);
    this.playerAction = 'hurt';
    this.hurtAnimUntilMs = this.simMs + 220;
    this.addDamageText(String(dmg), this.player.x, this.player.y - 26, COLORS.danger);
    if (ironMul < 1 && dmg < rawDmg) {
      this.addDamageText('Tahan!', this.player.x, this.player.y - 38, COLORS.accent);
    }
    this.addShake(130, 4);
    this.game.audio.playSfx('sfx_hurt');
    this.applyStatusOnHit(a.defId);
    if (this.player.hp <= 0) this.onPlayerDied();
  }

  /**
   * Terapkan status dari data serangan (mis. lumpuh dari pukulan boss).
   * Peluang dan durasi dibaca dari `statusOnHit` di attacks.json.
   */
  private applyStatusOnHit(defId: string): void {
    let def: AttackDef | undefined;
    try {
      def = this.game.content.attack(defId);
    } catch {
      return;
    }
    const st = def?.statusOnHit;
    if (!st) return;
    if (this.rng.next() > (st.chance ?? 1)) return;
    if (!this.statusStore.apply(st.id, st.durationMs)) return;
    this.addDamageText('LUMPUH!', this.player.x, this.player.y - 40, COLORS.accent);
    this.showToast('Lumpuh! Gerak dan serangan terhenti sebentar.', 1200);
  }

  private killEnemy(e: EnemyEntity): void {
    e.alive = false;
    e.state = 'dead';
    e.hp = 0;
    if (e.container.parent) e.container.parent.removeChild(e.container);
    e.container.destroy({ children: true });
    this.game.audio.playSfx(e.isBoss ? 'sfx_boss_defeat' : 'sfx_enemy_die');
    for (const d of e.def.drops) {
      if (this.rng.next() <= d.chance) {
        const qty = this.rng.int(d.qty[0], d.qty[1]);
        for (let i = 0; i < qty; i++) {
          this.spawnPickup(d.itemId, 1, e.x + (this.rng.next() * 18 - 9), e.y + (this.rng.next() * 10 - 2));
        }
      }
    }
    for (const d of e.def.equipmentDrops ?? []) {
      if (this.rng.next() <= d.chance) {
        this.spawnEquipmentPickup(d.equipmentId, e.x + (this.rng.next() * 12 - 6), e.y + 2);
      }
    }
    this.grantXp(e.def.xp);
    if (e.isBoss) {
      if (!this.worldProgress.defeatedBosses.includes(e.spawnId)) this.worldProgress.defeatedBosses.push(e.spawnId);
      this.showToast(`${e.def.name} dikalahkan!`, 2600);
      this.addShake(260, 5);
      this.updateBossGate();
      this.startBossCutscene(e);
    }
    this.game.bus.emit('enemy:killed', { enemyId: e.spawnId, defId: e.def.id, isBoss: e.isBoss, x: e.x, y: e.y });
    this.completeIfDone(this.questLog.handleKill(e.def.id));
  }

  private onPlayerDied(): void {
    if (this.dead) return;
    this.dead = true;
    this.playerAction = 'dead';
    this.player.hp = 0;
    this.game.bus.emit('player:died', { areaId: this.areaId });
    this.game.audio.playSfx('sfx_hurt');
    if (!this.gameOverShown) {
      this.gameOverShown = true;
      this.closeOverlayIfAny();
      this.openOverlay(new GameOverPanel(this), true);
    }
  }

  private grantXp(amount: number): void {
    const gained = this.player.addXp(amount);
    if (gained > 0) {
      this.game.bus.emit('player:levelUp', { level: this.player.level });
      this.game.audio.playSfx('sfx_levelup');
      this.showToast(`Naik ke Level ${this.player.level}!`, 2400);
    }
  }

  // ================= Enemy AI =================

  /** Info gerbang arena bos: apakah sudah dibuka dan baris atas tile gerbang. */
  private bossGateInfo(): { gateOpen: boolean; gateTopY: number } | null {
    const gate = this.gateDefs.get('gate_boss');
    if (!gate || gate.tiles.length === 0) return null;
    return {
      gateOpen: this.flags.isSet('gate_boss_open') || this.gatesUnlocked.has('gate_boss'),
      gateTopY: Math.min(...gate.tiles.map((t) => t.ty)) * 16,
    };
  }

  /** Bos diam di tengah sampai gerbang dibuka dan Regara masuk ke arena. */
  private isBossDormant(e: EnemyEntity): boolean {
    if (!e.isBoss) return false;
    const info = this.bossGateInfo();
    if (!info) return false;
    return isBossDormant({ gateOpen: info.gateOpen, playerY: this.player.y, gateTopY: info.gateTopY });
  }

  private updateEnemies(dtSec: number, now: number): void {
    const aggroMult = this.game.clock.enemyAggroMult();
    for (const e of this.enemies) {
      if (!e.alive || e.state === 'dead') continue;
      e.statuses.update(dtSec * 1000);
      if (this.isBossDormant(e)) {
        e.x = e.patrolHomeX;
        e.y = e.patrolHomeY;
        e.state = 'idle';
        e.targetIsPlayer = false;
        e.currentAttackId = null;
        e.facing = 'down';
        e.knockVx = 0;
        e.knockVy = 0;
        continue;
      }
      const speedMult = e.statuses.speedMult();
      if (e.def.enrage && !e.enrageAnnounced && isEnragedHp(e.hp, e.maxHp, e.def.enrage.hpThreshold)) {
        e.enrageAnnounced = true;
        this.showToast(`${e.def.name} mengamuk! Serangan ${e.def.enrage.attackSpeedMult}x lebih cepat!`, 2400);
        this.addShake(220, 4);
      }

      if (Math.abs(e.knockVx) > 1 || Math.abs(e.knockVy) > 1) {
        this.moveEntity(e, e.knockVx * dtSec, e.knockVy * dtSec, e.isBoss ? 9 : 5, 8);
        const decay = Math.exp(-dtSec * 13);
        e.knockVx *= decay;
        e.knockVy *= decay;
      } else {
        e.knockVx = 0;
        e.knockVy = 0;
      }

      const dxp = this.player.x - e.x;
      const dyp = this.player.y - e.y;
      const distP = Math.hypot(dxp, dyp);
      const aggro = e.def.aggroRadius * aggroMult;
      const halfW = e.isBoss ? 9 : e.def.sprite === 'demon_brute' ? 7 : 5;

      switch (e.state) {
        case 'idle': {
          if (!this.dead && distP <= aggro) {
            e.state = 'chase';
            e.targetIsPlayer = true;
            e.stateSinceMs = now;
            break;
          }
          if (now >= e.stateUntilMs) {
            const ang = this.rng.next() * Math.PI * 2;
            const rad = 20 + this.rng.next() * 28;
            e.patrolTX = clamp(e.patrolHomeX + Math.cos(ang) * rad, 24, (this.map?.width ?? 60) * 16 - 24);
            e.patrolTY = clamp(e.patrolHomeY + Math.sin(ang) * rad, 24, (this.map?.height ?? 34) * 16 - 8);
            e.state = 'patrol';
            e.stateSinceMs = now;
            e.stateUntilMs = now + 2400;
          }
          break;
        }
        case 'patrol': {
          if (!this.dead && distP <= aggro) {
            e.state = 'chase';
            e.targetIsPlayer = true;
            e.stateSinceMs = now;
            break;
          }
          const tx = e.patrolTX - e.x;
          const ty = e.patrolTY - e.y;
          const td = Math.hypot(tx, ty);
          if (td < 4 || now >= e.stateUntilMs) {
            e.state = 'idle';
            e.stateUntilMs = now + 600 + this.rng.next() * 900;
            break;
          }
          const spd = e.def.speed * 0.4 * speedMult;
          this.moveEntity(e, (tx / td) * spd * dtSec, (ty / td) * spd * dtSec, halfW, 8);
          e.facing = facingFromDir(tx, ty);
          break;
        }
        case 'chase': {
          if (this.dead || (distP > aggro * 1.9 && now >= e.attackCooldownUntilMs)) {
            e.targetIsPlayer = false;
            e.state = 'idle';
            e.stateSinceMs = now;
            e.stateUntilMs = now + 700;
            break;
          }
          const enragedNow = !!e.def.enrage && isEnragedHp(e.hp, e.maxHp, e.def.enrage.hpThreshold);
          const nextIdx = peekAttackIndex(e.def.attacks.length, enragedNow, e.attackSeq, this.rng);
          const nextAttackId = e.def.attacks[nextIdx]!;
          let nextAttackDef: AttackDef | undefined;
          try {
            nextAttackDef = this.game.content.attack(nextAttackId);
          } catch {
            nextAttackDef = undefined;
          }
          const triggerRange = attackTriggerRange(nextAttackDef, e.def.attackRange);
          if (distP <= triggerRange && now >= e.attackCooldownUntilMs) {
            this.startEnemyAttack(e, dxp, dyp, distP, now);

            break;
          }
          if (distP > 2) {
            const spd = e.def.speed * speedMult;
            const nx = dxp / distP;
            const ny = dyp / distP;
            this.moveEntity(e, nx * spd * dtSec, ny * spd * dtSec, halfW, 8);
            e.facing = facingFromDir(nx, ny);
          }
          break;
        }
        case 'windup': {
          if (now >= e.stateUntilMs) {
            e.state = 'attack';
            e.stateUntilMs = e.attackActiveUntilMs;
          }
          break;
        }
        case 'attack': {
          if (now >= e.stateUntilMs) {
            e.state = 'recover';
            e.stateUntilMs = e.attackRecoverUntilMs;
            e.currentAttackId = null;
          }
          break;
        }
        case 'recover': {
          if (now >= e.stateUntilMs) {
            e.state = 'chase';
            e.stateSinceMs = now;
            e.targetIsPlayer = !this.dead;
          }
          break;
        }
        case 'stagger': {
          if (now >= e.stateUntilMs) {
            e.state = e.targetIsPlayer && !this.dead ? 'chase' : 'idle';
            e.stateSinceMs = now;
            e.stateUntilMs = now + 400;
          }
          break;
        }
        default:
          break;
      }
    }
    // buang musuh mati dari daftar setelah satu langkah agar HUD tidak menghitungnya
    if (this.enemies.some((e) => !e.alive)) {
      this.enemies = this.enemies.filter((e) => e.alive);
    }
  }

  private startEnemyAttack(e: EnemyEntity, dxp: number, dyp: number, distP: number, now: number): void {
    const rule = e.def.enrage;
    const enraged = !!rule && isEnragedHp(e.hp, e.maxHp, rule.hpThreshold);
    let idx = nextAttackIndex(e.def.attacks.length, enraged, e.attackSeq, this.rng);
    if (e.def.id === 'enemy_boss_wyvern') {
      // 0..3 = serangan darat, 4..7 = serangan udara
      // Saat HP <= 35% (enraged), Wyvern selalu di udara dan hanya memakai pola udara.
      if (enraged) idx = 4 + (idx % 4);
      const inLandWindow = e.wyvernLandUntilMs !== undefined && now < e.wyvernLandUntilMs;
      e.airborne = inLandWindow ? false : idx >= 4;
    }
    const defId = e.def.attacks[idx]!;
    const def: AttackDef = this.game.content.attack(defId);
    const timing = scaledAttackTiming(
      def,
      enraged && rule ? rule.attackSpeedMult : 1,
      enraged && rule ? rule.gapMs : ENEMY_ATTACK_GAP_MS,
    );
    const nx = dxp / (distP || 1);
    const ny = dyp / (distP || 1);
    const hitbox = computeEnemyAttackHitbox(e.x, e.y, this.player.x, this.player.y, def);
    const inst: AttackInstance = {
      id: this.nextAttackId++,
      ownerId: e.id,
      ownerTeam: 'demon',
      defId,
      phase: 'windup',
      startedAtMs: now,
      hitAtMs: now + timing.windupMs,
      activeUntilMs: now + timing.windupMs + timing.activeMs,
      recoveryUntilMs: now + timing.windupMs + timing.activeMs + timing.recoveryMs,
      hitbox,
      alreadyHit: new Set<EntityId>(),
      power: def.power,
      knockbackPx: def.knockbackPx,
      dirX: nx,
      dirY: ny,
    };
    this.transient.attacks.push(inst);
    e.currentAttackId = inst.id;
    e.attackDefId = defId;
    e.facing = facingFromDir(nx, ny);
    e.state = 'windup';
    e.stateSinceMs = now;
    e.stateUntilMs = inst.hitAtMs;
    e.attackActiveUntilMs = inst.activeUntilMs;
    e.attackRecoverUntilMs = inst.recoveryUntilMs;
    e.attackCooldownUntilMs = inst.recoveryUntilMs + timing.gapMs;
  }

  /** Cutscene kemenangan bos: kilat layar + judul, lalu dialog penutup khusus bos. */
  private startBossCutscene(e: EnemyEntity): void {
    if (this.bossCutscene) return;
    this.inputBuffer.clear();
    this.transient.attacks.length = 0;
    this.playerMoving = false;
    this.playerAction = 'idle';
    this.playerActionUntilMs = 0;
    this.cutsceneTitle.text = `${e.def.name.toUpperCase()}\nDIKALAHKAN`;
    this.bossCutscene = {
      phase: 'flash',
      startMs: this.simMs,
      durationMs: 1100,
      dialogId: e.def.defeatDialog ?? null,
    };
    this.addShake(420, 6);
  }

  private updateBossCutscene(): void {
    const cs = this.bossCutscene;
    if (!cs || cs.phase !== 'flash') return;
    const now = this.simMs;
    const t = Math.min(1, Math.max(0, (now - cs.startMs) / cs.durationMs));
    const g = this.cutsceneFlashG;
    g.clear();
    const flashAlpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
    g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: 0xfff3c4, alpha: flashAlpha * 0.8 });
    g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: 0x070a09, alpha: t * 0.5 });
    this.cutsceneTitle.visible = t > 0.1;
    this.cutsceneTitle.alpha = t < 0.3 ? (t - 0.1) / 0.2 : Math.max(0, 1 - (t - 0.55) / 0.45);
    if (now - cs.startMs < cs.durationMs) return;

    cs.phase = 'talk';
    g.clear();
    this.cutsceneTitle.visible = false;
    this.cutsceneTitle.alpha = 1;
    if (cs.dialogId && this.game.content.hasDialog(cs.dialogId)) {
      this.openDialog(cs.dialogId, () => {
        this.bossCutscene = null;
      });
      if (this.dialogOpen) return;
    }
    this.bossCutscene = null;
  }

  /** Tutup gerbang arena saat bos aktif dan pemain sudah masuk; buka lagi saat bos kalah/nonaktif. */
  private updateBossGate(): void {
    const gate = this.gateDefs.get('gate_boss');
    if (!gate || gate.tiles.length === 0) return;
    const boss = this.enemies.find((e) => e.alive && e.isBoss);
    const bossActive =
      !!boss && (isEngaged({ targetIsPlayer: boss.targetIsPlayer, state: boss.state }) || boss.hp < boss.maxHp);
    const gateTopY = Math.min(...gate.tiles.map((t) => t.ty)) * 16;
    const shouldClose = shouldCloseBossGate({
      bossAlive: !!boss,
      bossActive,
      playerY: this.player.y,
      gateTopY,
    });
    if (shouldClose === this.bossGateClosed) return;
    this.bossGateClosed = shouldClose;
    this.setGateClosed('gate_boss', shouldClose);
    this.game.audio.playSfx('sfx_door');
    if (shouldClose) this.showToast('Gerbang terkunci! Kalahkan Penjaga Reruntuhan.', 2200);
  }

  // ================= Pickups & triggers =================

  private updatePickups(now: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]!;
      if (now - p.spawnMs < 260) continue;
      const bob = Math.sin((now - p.spawnMs) * 0.006) * 1.5;
      p.sprite.position.set(Math.round(p.x), Math.round(p.y + bob));
      if (dist(this.player.x, this.player.y - 4, p.x, p.y) > 15) continue;
      if (now < this.pickupBlockedUntilMs) continue;
      if (p.equipmentId) {
        const equipmentId = p.equipmentId;
        let eqDef: EquipmentDef;
        try {
          eqDef = this.game.content.equipment(equipmentId);
        } catch {
          continue;
        }
        equipItem(this.equipment, eqDef.slot, equipmentId);
        if (!this.worldProgress.takenPickups.includes(equipmentId)) this.worldProgress.takenPickups.push(equipmentId);
        this.game.bus.emit('equipment:equipped', { equipmentId, slot: eqDef.slot });
        const bonus = eqDef.slot === 'weapon' ? `ATK +${eqDef.atk ?? 0}` : `DEF +${eqDef.def ?? 0}`;
        const cap = eqDef.lifestealMaxPerSecond ? ` (maks ${eqDef.lifestealMaxPerSecond} HP/detik)` : '';
        const passive = eqDef.lifesteal ? `, lifesteal ${Math.round(eqDef.lifesteal * 100)}%${cap}` : '';
        this.game.audio.playSfx('sfx_pickup');
        this.showToast(`Mendapat ${eqDef.name}! (${bonus}${passive}, otomatis dipakai)`, 2600);
        if (p.sprite.parent) p.sprite.parent.removeChild(p.sprite);
        p.sprite.destroy();
        this.pickups.splice(i, 1);
        continue;
      }
      const added = this.bag.add(p.itemId, p.qty);
      if (added > 0) {
        p.qty -= added;
        const item = this.game.content.item(p.itemId);
        this.game.bus.emit('item:picked', { itemId: p.itemId, qty: added });
        this.completeIfDone(this.questLog.handleItem(p.itemId, added));
        this.game.audio.playSfx('sfx_pickup');
        this.showToast(`+${added} ${item.name}`, 1400);
        if (p.qty <= 0) {
          if (p.sprite.parent) p.sprite.parent.removeChild(p.sprite);
          p.sprite.destroy();
          this.pickups.splice(i, 1);
        }
      } else {
        this.pickupBlockedUntilMs = now + 1600;
        this.game.bus.emit('item:pickupFailed', { itemId: p.itemId });
        this.showToast('Tas penuh! Buang item dulu (I).', 1800);
        this.game.audio.playSfx('sfx_error');
      }
    }
  }

  private updateTriggers(now: number): void {
    if (!this.portalTrigger || this.dialogOpen || this.riftCutscene || this.fadeState !== 'none') return;
    if (now < this.portalCooldownUntilMs) return;
    const t = this.portalTrigger;
    if (Math.abs(this.player.x - t.x) < 18 && Math.abs(this.player.y - 8 - t.y) < 20) {
      this.portalCooldownUntilMs = now + 5000;
      if (this.flags.isSet('quest_first_hunt_done')) {
        // fallback save lama: quest selesai tapi cutscene belum pernah terpicu
        this.startRiftCutscene();
      } else {
        this.openDialog('dlg_portal_locked');
      }
    }
  }

  /** Cutscene celah sekali jalan: dialog portal lalu Regara tertarik masuk ke celah. */
  private startRiftCutscene(): void {
    if (this.riftCutscene || this.dialogOpen || !this.portalTrigger) return;
    if (this.flags.isSet('rift_consumed')) return;
    this.flags.set('rift_consumed', true);
    this.openDialog('dlg_portal_forest', () => {
      this.riftCutscene = { phase: 'pull', speed: 70, suckT: 0 };
      this.playerMoving = false;
    });
  }

  private updateRiftCutscene(dtSec: number): void {
    const cs = this.riftCutscene;
    const t = this.portalTrigger;
    if (!cs || !t) {
      this.riftCutscene = null;
      return;
    }
    const p = this.player;
    if (cs.phase === 'pull') {
      const tx = t.x;
      const ty = t.y + 8;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      cs.speed = Math.min(420, cs.speed + 280 * dtSec);
      const step = cs.speed * dtSec;
      p.facing = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'down' : 'up';
      this.playerMoving = true;
      if (dist <= Math.max(10, step)) {
        p.x = tx;
        p.y = ty;
        cs.phase = 'suck';
        cs.suckT = 0;
        this.addShake(300, 4);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
      return;
    }
    // fase tersedot: menyusut sambil berputar sekali di pusat celah
    cs.suckT += dtSec / 0.45;
    const k = Math.min(1, cs.suckT);
    this.playerMoving = false;
    if (this.playerContainer) {
      this.playerContainer.scale.set(1 - k * 0.92);
      this.playerContainer.rotation = k * Math.PI * 2;
    }
    if (k >= 1) {
      if (this.playerContainer) {
        this.playerContainer.scale.set(1);
        this.playerContainer.rotation = 0;
      }
      this.riftCutscene = null;
      this.requestTransition('demon_1', 'from_forest');
    }
  }

  /** Coba aktifkan skill yang terpasang (dipanggil saat input 'skill' ditekan). */
  private tryActivateSkill(now: number): void {
    const equippedId = this.skills.snapshot().equipped;
    if (!equippedId) return;

    // Cek apakah player bisa bertindak (lock umum). Paralisis diputuskan oleh plan/canActivate
    // agar Iron Stand Lv3 tetap bisa aktif saat lumpuh.
    if (this.dead || this.dialogOpen || this.overlayOpen || this.riftCutscene || this.bossCutscene) return;
    if (this.transient.actionLockUntilMs > now) return;

    const fv = facingVector(this.player.facing);
    const ctx: SkillActivationContext = {
      now,
      simNow: now,
      stamina: this.player.stamina,
      playerAtk: this.playerAtk(),
      facing: this.player.facing,
      dirX: fv.x,
      dirY: fv.y,
      lastParryAt: this.transient.lastParryAtMs,
      lastPerfectDodgeAt: this.transient.lastPerfectDodgeAtMs ?? null,
      isParalyzed: this.isParalyzed(),
    };

    const result = this.skillRuntime.plan(this.skills, equippedId, ctx);
    if (!result.ok) {
      const reasons: Record<string, string> = {
        locked: 'Skill terkunci.',
        unequipped: 'Skill tidak terpasang.',
        cooldown: 'Masih cooldown.',
        stamina: 'Stamina tidak cukup.',
        paralyzed: 'Tidak bisa bergerak.',
        unknown: 'Skill tidak dikenal.',
      };
      const reason = result.reason ?? 'unknown';
      if (reasons[reason]) this.showToast(reasons[reason], 1200);
      return;
    }

    // Kurangi stamina (plan sudah menghitung staminaCost aktual, termasuk Echo Lv3 perfect).
    this.player.stamina = Math.max(0, this.player.stamina - result.staminaCost);

    // Konfirmasi aktivasi (state/buff; Iron Stand cooldown dimulai saat window selesai).
    this.skillRuntime.confirmActivated(equippedId, now, result.plan, result.cooldownMs, result.level);

    // Terapkan efek skill
    this.applySkillPlan(equippedId, result.plan, now, result.level);

    // SFX
    this.game.audio.playSfx('sfx_skill');
  }

  /** Terapkan efek dari SkillPlan. */
  private applySkillPlan(_skillId: string, plan: SkillPlan, now: number, level: 1 | 2 | 3): void {
    switch (plan.kind) {
      case 'echo_slash':
        this.applyEchoSlash(plan, now, level);
        break;
      case 'acid_spray':
        this.applyAcidSpray(plan, now, level);
        break;
      case 'iron_stand':
        this.spawnSkillFx({
          kind: 'iron_shield',
          x: this.player.x,
          y: this.player.y - 8,
          dirX: 0,
          dirY: 0,
          startMs: now,
          durationMs: plan.holdMs,
          width: plan.radiusPx,
          range: plan.radiusPx,
          color: COLORS.accent,
          alpha: 0.35,
        });
        this.showToast('Tahan Banting aktif!', 1500);
        break;
      case 'shadow_step':
        this.applyShadowStep(plan, now, level);
        break;
      case 'war_cry':
        this.applyWarCry(plan, now, level);
        break;
    }
  }

  private spawnSkillFx(fx: SkillFx): void {
    this.skillFxs.push(fx);
    if (this.skillFxs.length > 48) this.skillFxs.splice(0, this.skillFxs.length - 48);
  }

  private skillDir(): { dirX: number; dirY: number } {
    const fv = facingVector(this.player.facing);
    return { dirX: fv.x, dirY: fv.y };
  }

  private resolveIronBurst(burst: IronBurstResult, now: number): void {
    const cx = this.player.x;
    const cy = this.player.y - 6;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - cx;
      const dy = (e.y - 6) - cy;
      const d = Math.hypot(dx, dy);
      if (d > burst.radiusPx) continue;
      const ndx = d > 0 ? dx / d : 0;
      const ndy = d > 0 ? dy / d : -1;
      this.damageEnemy(e, Math.max(1, burst.damage), now, {
        staggerMs: burst.staggerMs,
        knockbackPx: burst.knockbackPx,
        dirX: ndx,
        dirY: ndy,
        applySkillBuffs: false,
      });
    }
    if (burst.heal && burst.heal > 0 && this.player.hp > 0) {
      const healed = this.player.heal(burst.heal);
      if (healed > 0) {
        this.addDamageText(`+${healed} HP`, this.player.x, this.player.y - 30, COLORS.ok);
        this.spawnHealFx();
      }
    }
    this.spawnSkillFx({
      kind: 'iron_burst',
      x: cx,
      y: cy,
      dirX: 0,
      dirY: 0,
      startMs: now,
      durationMs: 320,
      width: burst.radiusPx,
      range: burst.radiusPx,
      color: COLORS.accent,
      alpha: 0.55,
    });
    this.addShake(120, 2.5);
    this.showToast('Tahan Banting: Ledakan!', 1200);
  }

  private updatePendingSkillBlasts(now: number): void {
    for (let i = this.pendingSkillBlasts.length - 1; i >= 0; i--) {
      const b = this.pendingSkillBlasts[i]!;
      if (now < b.triggerAtMs) continue;
      this.pendingSkillBlasts.splice(i, 1);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - b.x, e.y - b.y);
        if (d > b.radius) continue;
        this.damageEnemy(e, b.damage, now, { staggerMs: 200, knockbackPx: 20, dirX: e.x - b.x, dirY: e.y - b.y, applySkillBuffs: false });
      }
      this.spawnSkillFx({
        kind: 'shadow_afterimage',
        x: b.x,
        y: b.y - 6,
        dirX: 0,
        dirY: 0,
        startMs: now,
        durationMs: 260,
        width: b.radius,
        range: b.radius,
        color: COLORS.accent,
        alpha: 0.5,
      });
    }
  }

  /** Tebasan Gema (Echo Slash): tebasan gelombang di arah hadap (4 arah). */
  private applyEchoSlash(plan: SkillPlan, now: number, _level: 1 | 2 | 3): void {
    if (plan.kind !== 'echo_slash') return;
    const { dirX, dirY } = this.skillDir();
    const isPerfect = plan.isPerfect;
    const baseAtk = this.playerAtk();
    const damage = Math.round(baseAtk * plan.damageMul);

    const originX = this.player.x;
    const originY = this.player.y - 6;
    const halfW = plan.widthPx / 2;

    const targets = this.enemies.filter((e) => {
      if (!e.alive) return false;
      const dx = e.x - originX;
      const dy = (e.y - 6) - originY;
      const forward = dx * dirX + dy * dirY;
      if (forward < -4 || forward > plan.rangePx) return false;
      const side = Math.abs(dx * -dirY + dy * dirX);
      return side <= halfW;
    });

    for (const e of targets) {
      this.damageEnemy(e, damage, now, {
        staggerMs: plan.staggerMs,
        knockbackPx: 30,
        dirX,
        dirY,
        applySkillBuffs: true,
      });
    }

    this.spawnSkillFx({
      kind: 'echo_arc',
      x: originX,
      y: originY,
      dirX,
      dirY,
      startMs: now,
      durationMs: 220,
      width: plan.widthPx,
      range: plan.rangePx,
      color: isPerfect ? COLORS.accent : 0x93c5fd,
      alpha: isPerfect ? 0.7 : 0.5,
      perfect: isPerfect,
    });

    this.showToast(isPerfect ? 'Tebasan Gema Sempurna!' : 'Tebasan Gema!', isPerfect ? 1800 : 1200);
  }

  /** Semburan Asam (Acid Spray): kerucut damage + poison di arah hadap (4 arah). */
  private applyAcidSpray(plan: SkillPlan, now: number, level: 1 | 2 | 3): void {
    if (plan.kind !== 'acid_spray') return;
    const { dirX, dirY } = this.skillDir();
    const baseAtk = this.playerAtk();
    const damage = Math.round(baseAtk * plan.damageMul);
    const originX = this.player.x;
    const originY = this.player.y - 6;
    const halfAngleRad = (plan.halfAngleDeg * Math.PI) / 180;
    const cosLimit = Math.cos(halfAngleRad);

    const targets = this.enemies.filter((e) => {
      if (!e.alive) return false;
      const dx = e.x - originX;
      const dy = (e.y - 6) - originY;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0.001 || dist > plan.rangePx) return dist <= 0.001;
      const dot = (dx * dirX + dy * dirY) / dist;
      return dot >= cosLimit;
    });

    for (const e of targets) {
      this.damageEnemy(e, damage, now, { staggerMs: 0, knockbackPx: 14, dirX, dirY, applySkillBuffs: true });
      e.statuses.apply('poison', plan.poisonDurationMs);
    }

    this.spawnSkillFx({
      kind: 'acid_cone',
      x: originX,
      y: originY,
      dirX,
      dirY,
      startMs: now,
      durationMs: 280,
      width: plan.halfAngleDeg,
      range: plan.rangePx,
      color: COLORS.ok,
      alpha: 0.55,
    });

    // Lv3: genangan asam yang memberi damage berkala.
    if (level === 3 && plan.puddleDurationMs) {
      const poolX = originX + dirX * plan.rangePx * 0.55;
      const poolY = originY + dirY * plan.rangePx * 0.55;
      const radius = Math.max(20, Math.round(plan.rangePx * 0.28));
      this.acidPools.push({
        x: poolX,
        y: poolY,
        radius,
        dps: plan.poisonDps,
        endMs: now + plan.puddleDurationMs,
        lastTickMs: now,
      });
      this.spawnSkillFx({
        kind: 'acid_pool',
        x: poolX,
        y: poolY,
        dirX: 0,
        dirY: 0,
        startMs: now,
        durationMs: plan.puddleDurationMs,
        width: radius,
        range: radius,
        color: COLORS.ok,
        alpha: 0.22,
      });
    }

    this.showToast('Semburan Asam!', 1200);
  }

  /** Langkah Bayang (Shadow Step): blink 4-arah + iframe + buff serangan berikutnya. */
  private applyShadowStep(plan: SkillPlan, now: number, level: 1 | 2 | 3): void {
    if (plan.kind !== 'shadow_step') return;
    const { dirX, dirY } = this.skillDir();
    const startX = this.player.x;
    const startY = this.player.y;

    const target = { x: this.player.x, y: this.player.y };
    this.moveEntity(target, dirX * plan.distancePx, dirY * plan.distancePx, 6, 5);
    this.player.x = target.x;
    this.player.y = target.y;
    this.syncSprites();

    this.transient.iframesUntilMs = Math.max(this.transient.iframesUntilMs, now + plan.iframesMs);

    if (level >= 2 && plan.afterimageBlastPx && plan.afterimageBlastMs) {
      this.pendingSkillBlasts.push({
        x: startX,
        y: startY,
        radius: plan.afterimageBlastPx,
        triggerAtMs: now + plan.afterimageBlastMs,
        damage: Math.max(1, Math.round(this.playerAtk() * 0.5 * plan.nextDamageMul)),
      });
      this.spawnSkillFx({
        kind: 'shadow_afterimage',
        x: startX,
        y: startY - 6,
        dirX,
        dirY,
        startMs: now,
        durationMs: plan.afterimageBlastMs,
        width: plan.afterimageBlastPx,
        range: plan.afterimageBlastPx,
        color: COLORS.accent,
        alpha: 0.35,
      });
    }

    this.spawnSkillFx({
      kind: 'shadow_trail',
      x: startX,
      y: startY - 6,
      dirX,
      dirY,
      startMs: now,
      durationMs: 260,
      width: 10,
      range: plan.distancePx,
      color: 0xc4b5fd,
      alpha: 0.7,
    });

    this.showToast(plan.perfectReset ? 'Langkah Bayang (Reset)!' : 'Langkah Bayang!', 1200);
  }

  /** Seruan Perang (War Cry): stagger musuh + ATK buff diri + vuln debuff Lv3. */
  private applyWarCry(plan: SkillPlan, now: number, level: 1 | 2 | 3): void {
    if (plan.kind !== 'war_cry') return;
    const cx = this.player.x;
    const cy = this.player.y - 6;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.x - cx, (e.y - 6) - cy);
      if (dist > plan.radiusPx) continue;
      e.staggerUntilMs = Math.max(e.staggerUntilMs, now + plan.staggerMs);
      const dx = e.x - cx;
      const dy = (e.y - 6) - cy;
      const d = Math.hypot(dx, dy) || 1;
      const impulse = 8 / 0.15;
      e.knockVx = (dx / d) * impulse;
      e.knockVy = (dy / d) * impulse;
      e.hitFlashUntilMs = now + 90;
      if (level === 3 && plan.vulnDurationMs) {
        e.statuses.apply('vuln', plan.vulnDurationMs);
      }
    }

    this.spawnSkillFx({
      kind: 'war_cry_ring',
      x: cx,
      y: cy,
      dirX: 0,
      dirY: 0,
      startMs: now,
      durationMs: 420,
      width: plan.radiusPx,
      range: plan.radiusPx,
      color: COLORS.danger,
      alpha: 0.6,
    });

    this.showToast('Seruan Perang!', 1500);
  }

  private updateInteraction(now: number): void {
    let best: Interactable | null = null;
    let bestDist = Infinity;
    for (const it of this.interactables) {
      if (it.removed) continue;
      const d = dist(this.player.x, this.player.y - 8, it.x, it.y - 8);
      if (d <= it.radius && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    this.promptTarget = best;
    if (best) {
      const locked = best.kind === 'locked_gate';
      this.prompt = promptFor(best.kind, locked);
    } else {
      this.prompt = null;
    }
    if (best && this.fadeState === 'none' && !this.isParalyzed() && this.game.input.wasPressed('interact')) {
      best.onInteract();
    }
    void now;
  }

  // ================= Interaction handlers =================

  readonly dimensionalStorage: ({ itemId: string; qty: number } | null)[] = Array.from({ length: 12 }, () => null);
  static readonly POUCH_SLOT_COUNT = 12;
  static readonly POUCH_STACK_MAX = 72;

  hasDimensionalPouch(): boolean {
    return this.flags.isSet('dimensional_pouch_unlocked');
  }

  depositToPouch(bagIndex: number): string {
    const slot = this.bag.slots[bagIndex];
    if (!slot) return 'Slot tas kosong.';
    const existing = this.dimensionalStorage.find(
      (s) => s !== null && s.itemId === slot.itemId && s.qty < WorldScene.POUCH_STACK_MAX,
    );
    if (existing) {
      const space = WorldScene.POUCH_STACK_MAX - existing.qty;
      const move = Math.min(space, slot.qty);
      existing.qty += move;
      this.bag.remove(bagIndex, move);
      this.game.audio.playSfx('sfx_ui');
      return `${this.game.content.item(slot.itemId).name} ×${move} disimpan.`;
    }
    const emptyIdx = this.dimensionalStorage.findIndex((s) => s === null);
    if (emptyIdx < 0) return 'Kantong Dimensi penuh (12/12).';
    const move = Math.min(WorldScene.POUCH_STACK_MAX, slot.qty);
    this.dimensionalStorage[emptyIdx] = { itemId: slot.itemId, qty: move };
    this.bag.remove(bagIndex, move);
    this.game.audio.playSfx('sfx_ui');
    return `${this.game.content.item(slot.itemId).name} ×${move} disimpan.`;
  }

  withdrawFromPouch(pouchIndex: number): string {
    const slot = this.dimensionalStorage[pouchIndex];
    if (!slot) return 'Slot dimensi kosong.';
    const item = this.game.content.item(slot.itemId);
    const take = Math.min(slot.qty, item.stackMax);
    const added = this.bag.add(slot.itemId, take);
    if (added <= 0) return 'Tas penuh (3/3).';
    slot.qty -= added;
    if (slot.qty <= 0) this.dimensionalStorage[pouchIndex] = null;
    this.game.audio.playSfx('sfx_ui');
    return `${item.name} ×${added} diambil.`;
  }

  /** Apakah item di slot tas bisa dipakai (Pakai tidak disable). */
  canUseBagItem(index: number): boolean {
    const slot = this.bag.slots[index];
    if (!slot) return false;
    if (slot.itemId === 'item_dimensional_pouch') return !this.hasDimensionalPouch();
    try {
      const item = this.game.content.item(slot.itemId);
      return !!item.use && item.use.length > 0;
    } catch {
      return false;
    }
  }

  useBagItem(index: number): string {
    const slot = this.bag.slots[index];
    if (!slot) return 'Slot kosong.';
    if (slot.itemId === 'item_dimensional_pouch') {
      this.flags.set('dimensional_pouch_unlocked');
      this.bag.remove(index, 1);
      this.game.audio.playSfx('sfx_levelup');
      this.showToast('Kantong Dimensi terbuka! (12 slot)', 2600);
      return 'Kantong Dimensi terbuka! Slot ke-4 tersedia.';
    }
    let item: import('@/content/schema').ItemDef;
    try {
      item = this.game.content.item(slot.itemId);
    } catch {
      return 'Item tidak dikenal.';
    }
    if (!item.use || item.use.length === 0) return `${item.name} tidak bisa dipakai.`;
    const effects = item.use;
    let removed = false;
    // hanya konsumsi item bila efek bisa diterapkan
    for (const eff of effects) {
      if (eff.type === 'heal') {
        if (this.player.hp >= this.player.maxHp()) return 'HP sudah penuh.';
      }
    }
    const msgs: string[] = [];
    for (const eff of effects) {
      if (eff.type === 'heal') {
        const healed = this.player.heal(eff.amount);
        msgs.push(`HP +${healed}`);
        this.addDamageText(`+${healed}`, this.player.x, this.player.y - 26, COLORS.ok);
      } else if (eff.type === 'status') {
        const def = this.game.content.status(eff.id);
        this.statusStore.apply(eff.id, def.durationMs);
        if (eff.id === 'poison') msgs.push('Keracunan!');
      }
    }
    if (!removed) {
      this.bag.remove(index, 1);
      removed = true;
    }
    this.game.bus.emit('item:used', { itemId: slot.itemId });
    // Emit skill event: raw meat eaten (T10)
    if (slot.itemId === 'item_strange_meat') {
      this.game.bus.emit('item:raw_meat_eaten', { itemId: slot.itemId });
    }
    this.game.audio.playSfx('sfx_eat');
    const result = `${item.name}: ${msgs.join(', ')}`;
    this.showToast(result, 1800);
    return result;
  }

  /** Equipment yang pernah dimiliki: pedang pinjaman guild selalu ada; sisanya dari peti yang sudah dibuka. */
  ownedEquipmentIds(): Set<string> {
    const owned = new Set<string>();
    if (this.questLog.has('quest_first_hunt')) owned.add('equip_rusty_sword');
    if (this.equipment.weapon) owned.add(this.equipment.weapon);
    if (this.equipment.armor) owned.add(this.equipment.armor);
    const byChest: Record<string, string> = {
      chest_d1_sword: 'equip_iron_sword',
      chest_cave_armor: 'equip_leather_armor',
      chest_d2_armor: 'equip_demon_plate',
    };
    for (const chestId of this.worldProgress.openedChests) {
      const id = byChest[chestId];
      if (id) owned.add(id);
    }
    for (const id of this.worldProgress.takenPickups) {
      if (id.startsWith('equip_')) owned.add(id);
    }
    return owned;
  }

  equipEquipment(slot: 'weapon' | 'armor', id: string): string {
    let def: EquipmentDef;
    try {
      def = this.game.content.equipment(id);
    } catch {
      return 'Peralatan tidak dikenal.';
    }
    if (def.slot !== slot) return 'Slot tidak cocok.';
    if (!this.ownedEquipmentIds().has(id)) return 'Belum dimiliki.';
    if (this.equipment[slot] === id) return `${def.name} sudah dipakai.`;
    equipItem(this.equipment, slot, id);
    this.game.bus.emit('equipment:equipped', { equipmentId: id, slot });
    this.game.audio.playSfx('sfx_confirm');
    return `${def.name} dipakai.`;
  }

  /** Pasang/lepas skill aktif. Mengembalikan pesan untuk UI. */
  equipSkill(id: string | null): string {
    if (id === null) {
      this.skills.equip(null);
      this.game.audio.playSfx('sfx_ui');
      this.autosave.trigger('manual');
      return 'Skill dilepas.';
    }
    const def = this.game.content.skills.find((s) => s.id === id);
    if (!def) return 'Skill tidak dikenal.';
    const result = this.skills.equip(id);
    if (!result.ok) {
      if (result.reason === 'locked') return `${def.name} belum terkunci.`;
      return 'Skill tidak dikenal.';
    }
    this.game.audio.playSfx('sfx_confirm');
    this.autosave.trigger('manual');
    return `${def.name} dipasang.`;
  }

  /** Accessor untuk panel Kemampuan. */
  get skillProgression() {
    return this.skills;
  }

  discardBagItem(index: number): string {
    const slot = this.bag.slots[index];
    if (!slot) return 'Slot kosong.';
    const item = this.game.content.item(slot.itemId);
    this.bag.remove(index, 1);
    this.game.audio.playSfx('sfx_ui');
    this.showToast(`Dibuang: ${item.name}`, 1400);
    return `Dibuang: ${item.name} (sisa ${this.bag.count(slot.itemId)}).`;
  }

  private useCampfire(obj: TiledObjectDef, container: Container | null): void {
    const areaDef = this.game.content.area(this.areaId);
    if (!areaDef.safe) {
      this.showToast('Api unggun hanya bisa dinyalakan di tempat aman.', 2000);
      this.game.audio.playSfx('sfx_error');
      return;
    }
    const lit = this.worldProgress.litCampfires.includes(this.areaId);
    if (!lit) {
      this.worldProgress.litCampfires.push(this.areaId);
      this.flags.set(`campfire_lit:${this.areaId}`, true);
      this.swapCampfireLit(container);
      this.game.bus.emit('campfire:lit', { areaId: this.areaId });
      this.game.audio.playSfx('sfx_cook');
      const prevParry = this.transient.actionLockUntilMs;
      void prevParry;
      // beri jeda singkat agar pemain melihat api menyala sebelum panel terbuka
      this.pendingCampfirePanelAtMs = this.simMs + 350;
      this.completeIfDone(this.questLog.handleCampfire());
      this.showToast('Api unggun menyala.', 1600);
    } else {
      this.openOverlay(PausePanel.open(this, 'campfire'));
    }
    void obj;
  }

  private pendingCampfirePanelAtMs = -1;

  cookAtCampfire(): string {
    const content = this.game.content;
    const recipe = content.recipes.find((r) => r.station === 'campfire');
    if (!recipe) return 'Tidak ada resep.';
    if (!this.bag.has(recipe.input.itemId, recipe.input.qty)) {
      this.game.audio.playSfx('sfx_error');
      return 'Tidak ada daging aneh untuk dimasak.';
    }
    const item = content.item(recipe.input.itemId);
    const outItem = content.item(recipe.output.itemId);
    // ruang pasti cukup: kurangi input dulu, lalu tambahkan output
    this.bag.removeItem(recipe.input.itemId, recipe.input.qty);
    const added = this.bag.add(recipe.output.itemId, recipe.output.qty);
    if (added < recipe.output.qty) {
      // kembalikan input bila output tidak muat
      this.bag.removeItem(recipe.output.itemId, added);
      this.bag.add(recipe.input.itemId, recipe.input.qty);
      this.game.audio.playSfx('sfx_error');
      return 'Tas penuh!';
    }
    this.game.bus.emit('food:cooked', { itemId: recipe.output.itemId });
    this.game.audio.playSfx('sfx_cook');
    this.showToast(`${item.name} dibakar menjadi ${outItem.name}.`, 1800);
    return `${outItem.name} siap (${this.bag.count(recipe.output.itemId)}).`;
  }

  restAtCampfire(): string {
    if (!this.game.content.area(this.areaId).safe) return 'Tidak bisa beristirahat di sini.';
    this.player.refill();
    this.autosave.trigger('rest');
    this.game.audio.playSfx('sfx_confirm');
    this.showToast('Beristirahat... HP dan stamina pulih.', 2000);
    return 'HP dan stamina pulih penuh. Progres disimpan.';
  }

  private collectNote(noteId: string, it: Interactable): void {
    const note = this.game.content.note(noteId);
    if (!this.journal.collect(noteId)) return;
    it.removed = true;
    if (it.container) {
      if (it.container.parent) it.container.parent.removeChild(it.container);
      it.container.destroy({ children: true });
      it.container = null;
    }
    this.game.bus.emit('note:collected', { noteId });
    this.game.audio.playSfx('sfx_pickup');
    this.completeIfDone(this.questLog.handleNote(noteId));
    this.journalInitialNote = noteId;
    this.showToast(`Catatan dikumpulkan: ${note.title}`, 2000);
    this.openOverlay(PausePanel.open(this, 'journal'));
  }

  private openChest(obj: TiledObjectDef, container: Container | null): void {
    const p = obj.props;
    const chestId = String(p.id ?? obj.name);
    if (this.worldProgress.openedChests.includes(chestId)) return;
    const lootKind = String(p.lootKind ?? 'item');
    const lootId = String(p.lootId ?? '');
    const lootQtyNum = Number(p.lootQty ?? 1);
    const lootQty = Number.isFinite(lootQtyNum) && lootQtyNum > 0 ? Math.floor(lootQtyNum) : 1;
    if (lootKind === 'item') {
      let item: import('@/content/schema').ItemDef;
      try {
        item = this.game.content.item(lootId);
      } catch {
        return;
      }
      if (this.bag.spaceFor(lootId) < lootQty) {
        this.showToast('Tas penuh! Peti belum bisa dibuka.', 2200);
        this.game.audio.playSfx('sfx_error');
        return;
      }
      this.bag.add(lootId, lootQty);
      this.completeIfDone(this.questLog.handleItem(lootId, lootQty));
      this.game.bus.emit('item:picked', { itemId: lootId, qty: lootQty });
      this.showToast(`Mendapat ${item.name} x${lootQty}`, 2200);
    } else if (lootKind === 'equipment') {
      let eqDef: EquipmentDef;
      try {
        eqDef = this.game.content.equipment(lootId);
      } catch {
        return;
      }
      equipItem(this.equipment, eqDef.slot, lootId);
      this.game.bus.emit('equipment:equipped', { equipmentId: lootId, slot: eqDef.slot });
      const bonus = eqDef.slot === 'weapon' ? `ATK +${eqDef.atk ?? 0}` : `DEF +${eqDef.def ?? 0}`;
      this.showToast(`Mendapat ${eqDef.name}! (${bonus}, otomatis dipakai)`, 2400);
    } else {
      return;
    }
    this.worldProgress.openedChests.push(chestId);
    this.swapObjectFrame(container, 'chest_open');
    this.game.audio.playSfx('sfx_pickup');
  }

  private useGate(it: Interactable, requires: string): void {
    const id = it.id;
    if (this.flags.isSet(`${id}_open`)) {
      this.unlockGate(it, requires);
      return;
    }
    if (this.bag.has(requires)) {
      this.openDialog('dlg_gate_open', () => {
        if (this.flags.isSet('gate_boss_open') || this.flags.isSet(`${id}_open`)) this.unlockGate(it, requires);
      });
    } else {
      this.openDialog('dlg_gate_locked');
    }
  }

  private unlockGate(it: Interactable, requires: string, consume = true): void {
    if (this.gatesUnlocked.has(it.id)) return;
    this.gatesUnlocked.add(it.id);
    this.flags.set(`${it.id}_open`, true);
    this.setGateClosed(it.id, false);
    it.removed = true;
    if (consume) this.bag.removeItem(requires, 1);
    this.game.audio.playSfx('sfx_door');
    this.showToast('Gerbang ruang bawah terbuka.', 2000);
  }

  private showSign(text: string): void {
    const def: DialogDef = {
      id: 'dlg_sign',
      start: 'n0',
      nodes: [{ id: 'n0', speaker: 'Papan', lines: [text || 'Tulisan sudah pudar.'] }],
    };
    this.openDialogDef(def);
  }

  // ================= Dialog / quest =================

  private openDialog(dialogId: string, onEnd?: () => void): void {
    if (this.dialogOpen) return;
    if (!this.game.content.hasDialog(dialogId)) return;
    this.openDialogDef(this.game.content.dialog(dialogId), onEnd);
  }

  private openDialogDef(def: DialogDef, onEnd?: () => void): void {
    if (this.dialogOpen || this.fadeState === 'out' || this.fadeState === 'loading') return;
    this.dialogOpen = true;
    this.prompt = null;
    this.updateHud();
    // dialog yang terbuka saat fade-in: tampilkan dunia langsung di belakang dialog
    if (this.fadeState === 'in') {
      this.fadeAlpha = 0;
      this.fadeState = 'none';
    }
    const scene = new DialogScene(this.game);
    const params = {
      dialog: def,
      onEffect: (eff: DialogEffect) => this.applyDialogEffect(eff),
      onEnd: () => {
        this.dialogOpen = false;
        this.completeIfDone(this.questLog.handleTalk(def.id));
        onEnd?.();
      },
    };
    void this.game.scenes.push(scene, params).catch((err) => {
      this.dialogOpen = false;
      console.error('Dialog gagal dibuka', err);
      this.showToast('Dialog gagal dibuka.', 2000);
    });
  }

  private applyDialogEffect(eff: DialogEffect): void {
    if (eff.type === 'setFlag') {
      this.flags.set(eff.flag, true);
      if (eff.flag === 'cave_found') this.refreshNotes();
      if (eff.flag === 'gate_boss_open') {
        const gate = this.interactables.find((i) => i.kind === 'locked_gate' && !i.removed);
        if (gate) this.unlockGate(gate, String(gate.object.props.requires ?? 'item_dungeon_key'));
      }
    } else if (eff.type === 'startQuest') {
      this.startQuest(eff.questId);
    } else if (eff.type === 'giveItem') {
      this.bag.add(eff.itemId, eff.qty);
    } else if (eff.type === 'giveEquipment') {
      let eqDef: EquipmentDef;
      try {
        eqDef = this.game.content.equipment(eff.equipmentId);
      } catch {
        return;
      }
      equipItem(this.equipment, eqDef.slot, eff.equipmentId);
      this.game.bus.emit('equipment:equipped', { equipmentId: eff.equipmentId, slot: eqDef.slot });
      this.game.audio.playSfx('sfx_pickup');
      const bonus = eqDef.slot === 'weapon' ? `ATK +${eqDef.atk ?? 0}` : `DEF +${eqDef.def ?? 0}`;
      this.showToast(`Mendapat ${eqDef.name}! (${bonus}, otomatis dipakai)`, 2600);
    }
  }

  private startQuest(questId: string): void {
    if (!this.questLog.start(questId)) return;
    this.flags.set(`${questId}_active`, true);
    const def = this.game.content.quest(questId);
    this.showToast(`Quest baru: ${def.title}`, 2400);
    this.game.audio.playSfx('sfx_confirm');
  }

  private completeIfDone(completed: string[]): void {
    for (const questId of completed) this.completeQuest(questId);
  }

  private completeQuest(questId: string): void {
    let def: import('@/content/schema').QuestDef;
    try {
      def = this.game.content.quest(questId);
    } catch {
      return;
    }
    this.flags.set(`${questId}_active`, false);
    this.flags.set(`${questId}_done`, true);
    if (questId === 'quest_first_hunt') this.flags.set('quest_first_hunt_done', true);
    if (def.rewards.xp) this.grantXp(def.rewards.xp);
    for (const r of def.rewards.items ?? []) {
      const added = this.bag.add(r.itemId, r.qty);
      if (added < r.qty) {
        for (let i = 0; i < r.qty - added; i++) {
          this.spawnPickup(r.itemId, 1, this.player.x + (this.rng.next() * 14 - 7), this.player.y + 8);
        }
        this.showToast('Tas penuh! Hadiah quest jatuh di dekatmu.', 2200);
      }
    }
    this.game.bus.emit('quest:completed', { questId });
    this.showToast(`Quest selesai: ${def.title}`, 2600);
    this.game.audio.playSfx('sfx_confirm');
    // slime ke-3 mati: celah langsung menarik Regara (tanpa perlu mendekati portal)
    if (questId === 'quest_first_hunt' && this.areaId === 'forest') this.startRiftCutscene();
  }

  // ================= Pause / overlay =================

  private openOverlay(panel: import('./UiScene').UiPanel, modal = false): void {
    if (this.overlayOpen) return;
    this.overlayOpen = true;
    this.prompt = null;
    this.updateHud();
    const scene = new UiScene(this.game);
    void this.game.scenes
      .push(scene, {
        panel,
        modal,
        onCloseRequest: modal ? undefined : () => this.closeOverlay(),
      })
      .catch((err) => {
        this.overlayOpen = false;
        console.error('Overlay gagal dibuka', err);
      });
  }

  closeOverlay(): void {
    const top = this.game.scenes.top();
    if (top instanceof UiScene) this.game.scenes.pop();
    this.overlayOpen = false;
  }

  private requestTransition(areaId: string, spawnId: string, sfx?: string): void {
    if (this.fadeState !== 'none') return;
    if (!this.game.content.hasArea(areaId)) return;
    if (sfx) this.game.audio.playSfx(sfx);
    this.pendingTransition = { areaId, spawnId };
    try {
      this.loadingAreaName = this.game.content.area(areaId).name;
    } catch {
      this.loadingAreaName = areaId;
    }
    this.loadingAnimSec = 0;
    this.fadeState = 'out';
    this.fadeAlpha = 0;
    this.inputBuffer.clear();
  }

  private async finishTransition(t: { areaId: string; spawnId: string }): Promise<void> {
    try {
      await this.loadArea(t.areaId, t.spawnId, null);
      this.autosave.trigger('area');
      this.fadeState = 'in';
      this.fadeAlpha = 1;
      this.postAreaEnter(false, false);
    } catch (e) {
      const msg = e instanceof AssetLoadError ? e.message : 'Gagal memuat area.';
      this.showToast(msg, 3600);
      this.fadeState = 'in';
      this.fadeAlpha = 1;
    }
  }

  // ================= Presentation sync =================

  private playerVisualAnim(anim: string): string {
    const armor =
      this.equipment.armor === 'equip_leather_armor'
        ? 'leather'
        : this.equipment.armor === 'equip_demon_plate'
          ? 'demon'
          : 'none';
    const weapon =
      this.equipment.weapon === 'equip_iron_sword'
        ? 'iron'
        : this.equipment.weapon === 'equip_warden_blade'
          ? 'warden'
          : 'rusty';
    if (armor === 'none' && weapon === 'rusty') return anim;
    return `${armor}_${weapon}_${anim}`;
  }

  private setPlayerAnim(anim: string): void {
    const sprite = this.playerSprite;
    if (!sprite) return;
    const key = this.playerVisualAnim(anim);
    if (this.playerAnim === key) return;
    let textures: import('pixi.js').Texture[];
    try {
      textures = this.game.assets.animationTextures('player', key);
    } catch {
      try {
        textures = this.game.assets.animationTextures('player', anim);
      } catch {
        return;
      }
    }
    this.playerAnim = key;
    sprite.textures = textures;
    const loop = anim.startsWith('idle') || anim.startsWith('walk');
    sprite.loop = loop;
    if (anim.startsWith('walk')) sprite.animationSpeed = 0.14;
    else if (anim.startsWith('attack')) sprite.animationSpeed = 0.16;
    else if (anim.startsWith('parry')) sprite.animationSpeed = 0.08;
    else if (anim.startsWith('dash')) sprite.animationSpeed = 0.12;
    else sprite.animationSpeed = 0.045;
    sprite.gotoAndPlay(0);
  }

  private syncSprites(): void {
    const now = this.simMs;
    this.updateBuildingTransparency();
    const p = this.player;
    if (this.playerContainer) {
      this.playerContainer.position.set(Math.round(p.x), Math.round(p.y));
      this.playerContainer.zIndex = Math.round(p.y);
    }
    if (this.playerSprite) {
      const sprite = this.playerSprite;
      let anim: string;
      if (this.dead) anim = `idle_${p.facing}`;
      else if (this.playerAction === 'attack' && now < this.playerActionUntilMs) anim = `attack_${this.attackFacing}`;
      else if (this.playerAction === 'parry' && now < this.playerActionUntilMs) anim = `parry_${this.attackFacing}`;
      else if (this.playerAction === 'dash' && now < this.playerActionUntilMs) anim = `dash_${this.dashFacing}`;
      else if (now < this.hurtAnimUntilMs) anim = `idle_${p.facing}`;
      else anim = this.playerMoving ? `walk_${p.facing}` : `idle_${p.facing}`;
      this.setPlayerAnim(anim);
      sprite.tint = now < this.transient.hurtUntilMs
        ? 0xff8a8a
        : now < this.transient.iframesUntilMs
          ? 0xa8d8ff
          : this.statusStore.has('paralyze')
            ? 0xd8a8ff
            : 0xffffff;
      sprite.alpha = this.dead ? 0.7 : 1;
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.container.position.set(Math.round(e.x), Math.round(e.y));
      e.container.zIndex = Math.round(e.y);
      if (e.def.id === 'enemy_boss_wyvern') {
        const enraged = !!e.def.enrage && isEnragedHp(e.hp, e.maxHp, e.def.enrage.hpThreshold);
        if (enraged) {
          if (e.wyvernNextLandMs === undefined) e.wyvernNextLandMs = now + 30000;
          if (now >= e.wyvernNextLandMs) {
            e.wyvernLandUntilMs = now + 2000;
            e.wyvernNextLandMs = now + 32000;
          }
          e.airborne = !(e.wyvernLandUntilMs !== undefined && now < e.wyvernLandUntilMs);
        }
        const targetY = e.airborne ? -22 + Math.round(Math.sin(now * 0.008) * 3) : 0;
        e.sprite.position.y += (targetY - e.sprite.position.y) * 0.25;
      }
      const movingState = e.state === 'chase' || e.state === 'patrol';
      let animName: string;
      if (movingState) animName = `${e.def.sprite}_move`;
      else {
        try {
          this.game.assets.animationTextures('actors', `${e.def.sprite}_idle`);
          animName = `${e.def.sprite}_idle`;
        } catch {
          animName = `${e.def.sprite}_move`;
        }
      }
      if (e.currentAnim !== animName) {
        try {
          const texs = this.game.assets.animationTextures('actors', animName);
          e.sprite.textures = texs;
          e.sprite.animationSpeed = movingState ? 0.14 : 0.06;
          e.sprite.gotoAndPlay(0);
          e.currentAnim = animName;
        } catch {
          // biarkan animasi sebelumnya
        }
      }
      e.sprite.tint = now < e.hitFlashUntilMs ? 0xffffff : e.statuses.has('slow') ? 0x88aaff : 0xffffff;
      if (now < e.hitFlashUntilMs) e.sprite.tint = 0xffb0b0;
    }
  }

  private addShake(durationMs: number, amplitude: number): void {
    if (amplitude >= this.shakeAmp || this.simMs > this.shakeStartMs + this.shakeDurationMs) {
      this.shakeStartMs = this.simMs;
      this.shakeDurationMs = durationMs;
      this.shakeAmp = amplitude;
    }
  }

  private addDamageText(text: string, x: number, y: number, color: number): void {
    let d = this.damageTexts.find((t) => !t.active);
    if (!d) {
      if (this.damageTexts.length >= 28) return;
      const t = makeText('', 'micro', COLORS.fg);
      t.anchor.set(0.5, 0.5);
      t.visible = false;
      this.fxLayer.addChild(t);
      d = { text: t, x: 0, y: 0, startMs: 0, durationMs: 700, active: false };
      this.damageTexts.push(d);
    }
    d.text.text = text;
    d.text.style.fill = color;
    d.x = x;
    d.y = y;
    d.startMs = this.simMs;
    d.durationMs = 700;
    d.active = true;
    d.text.visible = true;
    d.text.position.set(Math.round(x), Math.round(y));
    d.text.alpha = 1;
  }

  private updateFx(now: number): void {
    // kilau heal lifesteal: cincin hijau kecil lalu plus yang naik dari Regara
    const hg = this.healFxG;
    hg.clear();
    if (this.healPulse) {
      const pt = (now - this.healPulse.startMs) / 240;
      if (pt >= 1) {
        this.healPulse = null;
      } else {
        const r = 7 + pt * 11;
        hg.circle(this.healPulse.x, this.healPulse.y, r).stroke({ width: 1, color: COLORS.ok, alpha: (1 - pt) * 0.8 });
      }
    }
    for (let i = this.healSparks.length - 1; i >= 0; i--) {
      const s = this.healSparks[i]!;
      const t = (now - s.startMs) / s.durationMs;
      if (t >= 1) {
        this.healSparks.splice(i, 1);
        continue;
      }
      const px = Math.round(s.x + s.drift * t);
      const py = Math.round(s.y - s.rise * t);
      const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      hg.rect(px - 1, py - 4, 2, 8).fill({ color: 0xb8ffc4, alpha });
      hg.rect(px - 4, py - 1, 8, 2).fill({ color: 0xb8ffc4, alpha });
      hg.rect(px - 1, py - 2, 2, 4).fill({ color: 0xffffff, alpha });
      hg.rect(px - 2, py - 1, 4, 2).fill({ color: 0xffffff, alpha });
    }
    // efek tebasan pedang: busur berwarna sesuai senjata yang dipakai
    const sg = this.slashFxG;
    sg.clear();
    for (let i = this.slashFxs.length - 1; i >= 0; i--) {
      const s = this.slashFxs[i]!;
      const t = (now - s.startMs) / s.durationMs;
      if (t >= 1) {
        this.slashFxs.splice(i, 1);
        continue;
      }
      const baseAng = Math.atan2(s.dirY, s.dirX);
      const sweep = 1.1;
      const start = baseAng - sweep + t * sweep * 0.8;
      const end = baseAng + sweep * (0.25 + t * 0.75);
      const radius = 13 + t * 9;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 8; k++) {
        const a = start + ((end - start) * k) / 8;
        pts.push([s.x + Math.cos(a) * radius, s.y + Math.sin(a) * radius]);
      }
      const alpha = (1 - t) * 0.9;
      const first = pts[0]!;
      sg.moveTo(first[0], first[1]);
      for (let k = 1; k < pts.length; k++) sg.lineTo(pts[k]![0], pts[k]![1]);
      sg.stroke({ width: Math.max(1, 4 * (1 - t)), color: s.color, alpha });
      const tip = pts[pts.length - 1]!;
      sg.moveTo(tip[0], tip[1]).lineTo(tip[0] + s.dirX * 5, tip[1] + s.dirY * 5).stroke({ width: 2, color: 0xffffff, alpha });
    }

    // efek skill (sim-time, world coords)
    for (let i = this.skillFxs.length - 1; i >= 0; i--) {
      const fx = this.skillFxs[i]!;
      const t = (now - fx.startMs) / fx.durationMs;
      if (t >= 1) {
        this.skillFxs.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      const a = fx.alpha * fade;
      if (fx.kind === 'echo_arc') {
        const ang = Math.atan2(fx.dirY, fx.dirX);
        const sweep = 0.75;
        const r0 = 8 + t * 4;
        const r1 = fx.range * (0.55 + t * 0.45);
        const steps = 12;
        const outer: [number, number][] = [];
        const inner: [number, number][] = [];
        for (let k = 0; k <= steps; k++) {
          const aa = ang - sweep / 2 + (sweep * k) / steps;
          outer.push([fx.x + Math.cos(aa) * r1, fx.y + Math.sin(aa) * r1]);
          inner.unshift([fx.x + Math.cos(aa) * r0, fx.y + Math.sin(aa) * r0]);
        }
        sg.moveTo(outer[0]![0], outer[0]![1]);
        for (let k = 1; k < outer.length; k++) sg.lineTo(outer[k]![0], outer[k]![1]);
        for (const p of inner) sg.lineTo(p[0], p[1]);
        sg.closePath().fill({ color: fx.color, alpha: a * 0.35 });
        sg.moveTo(outer[0]![0], outer[0]![1]);
        for (let k = 1; k < outer.length; k++) sg.lineTo(outer[k]![0], outer[k]![1]);
        sg.stroke({ width: fx.perfect ? 3 : 2, color: fx.color, alpha: a });
      } else if (fx.kind === 'acid_cone') {
        const ang = Math.atan2(fx.dirY, fx.dirX);
        const half = (fx.width * Math.PI) / 180;
        const r = fx.range * (0.75 + t * 0.25);
        const left = ang - half;
        const right = ang + half;
        sg.moveTo(fx.x, fx.y);
        sg.lineTo(fx.x + Math.cos(left) * r, fx.y + Math.sin(left) * r);
        sg.lineTo(fx.x + Math.cos(right) * r, fx.y + Math.sin(right) * r);
        sg.closePath().fill({ color: fx.color, alpha: a * 0.28 });
        sg.moveTo(fx.x, fx.y);
        sg.lineTo(fx.x + Math.cos(left) * r, fx.y + Math.sin(left) * r);
        sg.moveTo(fx.x, fx.y);
        sg.lineTo(fx.x + Math.cos(right) * r, fx.y + Math.sin(right) * r);
        sg.stroke({ width: 2, color: fx.color, alpha: a });
        for (let k = 0; k < 5; k++) {
          const rr = r * (0.35 + (k / 5) * 0.6);
          const aa = left + (right - left) * ((k + 0.5) / 5);
          sg.circle(fx.x + Math.cos(aa) * rr, fx.y + Math.sin(aa) * rr, 2).fill({ color: 0xd9f99d, alpha: a });
        }
      } else if (fx.kind === 'acid_pool') {
        const pulse = 1 + Math.sin(t * Math.PI * 4) * 0.04;
        sg.circle(fx.x, fx.y, fx.range * pulse).fill({ color: fx.color, alpha: Math.max(0.04, a) });
        sg.circle(fx.x, fx.y, fx.range * pulse).stroke({ width: 1, color: 0xd9f99d, alpha: Math.max(0.06, a * 1.2) });
      } else if (fx.kind === 'shadow_trail') {
        const x2 = fx.x + fx.dirX * fx.range;
        const y2 = fx.y + fx.dirY * fx.range;
        sg.moveTo(fx.x, fx.y).lineTo(x2, y2).stroke({ width: 8, color: fx.color, alpha: a * 0.25 });
        sg.moveTo(fx.x, fx.y).lineTo(x2, y2).stroke({ width: 2, color: 0xf5f3ff, alpha: a });
        sg.circle(fx.x, fx.y, 6).fill({ color: fx.color, alpha: a * 0.5 });
        sg.circle(x2, y2, 7).fill({ color: fx.color, alpha: a * 0.8 });
      } else if (fx.kind === 'shadow_afterimage') {
        const r = fx.range * (0.7 + t * 0.3);
        sg.circle(fx.x, fx.y, r).fill({ color: fx.color, alpha: a * 0.25 });
        sg.circle(fx.x, fx.y, r).stroke({ width: 2, color: 0xede9fe, alpha: a });
      } else if (fx.kind === 'war_cry_ring') {
        const r = 10 + fx.range * t;
        sg.circle(fx.x, fx.y, r).stroke({ width: 3, color: fx.color, alpha: a });
        sg.circle(fx.x, fx.y, Math.max(4, r - 10)).stroke({ width: 1, color: 0xfde68a, alpha: a * 0.5 });
      } else if (fx.kind === 'iron_shield') {
        const pulse = 1 + Math.sin((1 - fade) * Math.PI * 6) * 0.03;
        const r = 14 * pulse;
        sg.circle(fx.x, fx.y, r).fill({ color: fx.color, alpha: 0.12 + a * 0.2 });
        sg.circle(fx.x, fx.y, r).stroke({ width: 2, color: 0xfde68a, alpha: 0.25 + a * 0.7 });
        sg.moveTo(fx.x - 8, fx.y).lineTo(fx.x, fx.y + 8).lineTo(fx.x + 8, fx.y).lineTo(fx.x, fx.y - 8).closePath().stroke({ width: 1.5, color: 0xfff7ed, alpha: 0.25 + a * 0.6 });
      } else if (fx.kind === 'iron_burst') {
        const r = fx.range * (0.35 + t * 0.75);
        sg.circle(fx.x, fx.y, r).stroke({ width: 3, color: fx.color, alpha: a });
        sg.circle(fx.x, fx.y, r * 0.55).fill({ color: 0xfde68a, alpha: a * 0.2 });
        for (let k = 0; k < 8; k++) {
          const aa = (Math.PI * 2 * k) / 8;
          sg.moveTo(fx.x + Math.cos(aa) * r * 0.4, fx.y + Math.sin(aa) * r * 0.4)
            .lineTo(fx.x + Math.cos(aa) * r, fx.y + Math.sin(aa) * r)
            .stroke({ width: 2, color: 0xfffbeb, alpha: a * 0.7 });
        }
      }
    }

    // angka damage
    for (const d of this.damageTexts) {
      if (!d.active) continue;
      const t = (now - d.startMs) / d.durationMs;
      if (t >= 1) {
        d.active = false;
        d.text.visible = false;
        continue;
      }
      d.text.position.set(Math.round(d.x), Math.round(d.y - t * 14));
      d.text.alpha = t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1;
    }
    // telegraph serangan musuh: pola per gaya serangan, kotak aktif, lalu cincin jendela aman
    const g = this.telegraphG;
    g.clear();
    for (const a of this.transient.attacks) {
      if (a.ownerTeam === 'player' || (a.phase !== 'windup' && a.phase !== 'active')) continue;
      const def = this.game.content.attack(a.defId);
      const owner = this.enemies.find((e) => e.id === a.ownerId);
      drawEnemyAttackTelegraph(g, a, def, owner, now);
    }
  }

  /** Tick acid pools from Lv3 Acid Spray. */
  private tickAcidPools(now: number): void {
    if (this.acidPools.length === 0) return;
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const pool = this.acidPools[i]!;
      if (now >= pool.endMs) {
        this.acidPools.splice(i, 1);
        continue;
      }
      // Tick damage every 500ms.
      if (now - pool.lastTickMs >= 500) {
        pool.lastTickMs = now;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const dist = Math.hypot(e.x - pool.x, (e.y - 6) - pool.y);
          if (dist <= pool.radius) {
            this.damageEnemy(e, Math.max(1, Math.round(pool.dps / 2)), now, { staggerMs: 0, knockbackPx: 0 });
          }
        }
      }
    }
  }

  private collectBuildingSprites(container: Container): void {
    for (const child of container.children) {
      if (child instanceof Sprite) {
        const spr = child as Sprite & { isBuilding?: boolean };
        if (spr.isBuilding) this.buildingSprites.push(spr);
      } else if (child instanceof Container) {
        this.collectBuildingSprites(child);
      }
    }
  }

  private updateBuildingTransparency(): void {
    if (!this.player || this.buildingSprites.length === 0) return;
    const playerY = this.player.y;
    for (const sp of this.buildingSprites) {
      if (!sp.parent) continue;
      const container = sp.parent as Container;
      const worldTop = container.y - 6;
      const worldBottom = container.y + 18;
      const isBehind = playerY > worldTop + 6 && playerY < worldBottom - 4;
      sp.alpha = isBehind ? 0.55 : 1;
    }
  }

  private updateLighting(): void {
    const g = this.lighting;
    g.clear();
    const ov = this.game.clock.overlay();
    if (ov.alpha > 0) {
      g.rect(0, 0, INTERNAL_W, INTERNAL_H).fill({ color: ov.color, alpha: ov.alpha });
      const nightStrength = Math.min(1, ov.alpha / 0.4);
      const sx = this.player.x - this.camera.pixelX;
      const sy = this.player.y - 10 - this.camera.pixelY;
      g.circle(sx, sy, 46).fill({ color: 0xffd890, alpha: 0.07 * nightStrength });
      for (const it of this.interactables) {
        if (it.kind === 'campfire' && this.worldProgress.litCampfires.includes(this.areaId)) {
          const fx = it.x - this.camera.pixelX;
          const fy = it.y - 10 - this.camera.pixelY;
          g.circle(fx, fy, 56).fill({ color: 0xffb060, alpha: 0.1 * nightStrength });
        }
      }
    }
  }

  /** Perbarui jumlah item di tombol cepat overlay sentuh (juga saat panel jeda terbuka). */
  syncTouchSlots(): void {
    this.game.touch?.setQuickSlots(this.bag.slots);
    this.game.touch?.setAttackEnabled(this.hasWeapon());
  }

  private updateHud(): void {
    this.syncTouchSlots();
    const now = this.simMs;
    const content = this.game.content;
    const itemInfo = (id: string) => {
      try {
        const it = content.item(id);
        return { name: it.name, icon: it.icon, stackMax: it.stackMax };
      } catch {
        return undefined;
      }
    };
    const bossEntity = this.enemies.find((e) => e.alive && e.isBoss);
    const boss =
      bossEntity &&
      !this.isBossDormant(bossEntity) &&
      (isEngaged({ targetIsPlayer: bossEntity.targetIsPlayer, state: bossEntity.state }) ||
        bossEntity.hp < bossEntity.maxHp)
        ? bossEntity
        : null;
    // Build skill model for HUD (T10)
    const equippedId = this.skills.snapshot().equipped;
    let skillModelInput: HudInput['skill'] = null;
    if (equippedId) {
      const skillDef = this.game.content.skills.find((s) => s.id === equippedId);
      if (skillDef) {
        const cooldownMs = Math.max(0, (this.skillRuntime.cooldownUntil[equippedId] ?? 0) - now);
        const level = this.skills.levelOf(equippedId);
        const lvlConfig = level > 0 ? skillDef.levels[level - 1] : undefined;
        const ready = cooldownMs <= 0 && !!lvlConfig && this.player.stamina >= (lvlConfig?.staminaCost ?? 0);
        skillModelInput = {
          skillId: equippedId,
          shortName: skillDef.shortName,
          icon: skillDef.icon,
          colorToken: skillDef.colorToken,
          cooldownMs,
          ready,
          justUsed: this.skillRuntime.justActivated === equippedId,
        };
      }
    }
    // Banner (T10)
    const banner = now < this.bannerUntilMs
      ? { text: this.bannerText, colorToken: this.bannerColorToken, remainingMs: this.bannerUntilMs - now }
      : null;

    const model = buildHudModel({
      hp: this.player.hp,
      maxHp: this.player.maxHp(),
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina(),
      clock: { day: this.game.clock.day, minute: this.game.clock.dayMinutes },
      perfectDodgeCooldownRemainingMs: Math.max(0, this.transient.perfectDodgeReadyAtMs - now),
      perfectDodgeJustUsedMs: this.transient.lastPerfectDodgeAtMs > 0 ? now - this.transient.lastPerfectDodgeAtMs : 99999,
      bag: this.bag.slots,
      itemInfo,
      boss: boss ? { name: boss.def.name, hp: boss.hp, maxHp: boss.maxHp } : null,
      prompt: this.prompt,
      toast: now < this.toastUntilMs ? this.toastText : null,
      lifesteal: (() => {
        const ls = this.playerLifesteal();
        if (ls.fraction <= 0) return null;
        return {
          fraction: ls.fraction,
          maxPerSecond: ls.maxPerSecond,
          justHealed: now - this.lastLifestealHealMs < 600,
        };
      })(),
      skill: skillModelInput,
      banner,
    });
    this.hud.setPromptKey(keyLabel(this.game.input.bindings.interact[0] ?? 'KeyE'));
    this.hud.updateHud(model);
  }

  private showToast(text: string, durationMs = 1800): void {
    this.toastText = text;
    this.toastUntilMs = this.simMs + durationMs;
  }

  private showBanner(text: string, colorToken: string, durationMs: number): void {
    this.bannerText = text;
    this.bannerColorToken = colorToken;
    this.bannerUntilMs = this.simMs + durationMs;
  }

  /** Titik sambung untuk pengujian/lanjutan: info area aktif. */
  get currentAreaId(): string {
    return this.areaId;
  }

  /** Diperiksa WorldScene.update dan dipakai untuk membuka panel api unggun setelah jeda singkat. */
  private tickPendingPanels(now: number): void {
    if (this.pendingCampfirePanelAtMs > 0 && now >= this.pendingCampfirePanelAtMs) {
      this.pendingCampfirePanelAtMs = -1;
      if (!this.overlayOpen && this.fadeState === 'none') this.openOverlay(PausePanel.open(this, 'campfire'));
    }
  }

}
