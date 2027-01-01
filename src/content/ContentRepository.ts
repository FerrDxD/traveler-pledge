// Repositori konten: memuat, memvalidasi (Zod), memeriksa integritas referensi, lalu membekukan data.
import itemsJson from '@/data/items.json';
import equipmentJson from '@/data/equipment.json';
import enemiesJson from '@/data/enemies.json';
import attacksJson from '@/data/attacks.json';
import statusEffectsJson from '@/data/status-effects.json';
import skillsJson from '@/data/skills.json';
import recipesJson from '@/data/recipes.json';
import questsJson from '@/data/quests.json';
import notesJson from '@/data/notes.json';
import areasJson from '@/data/areas.json';
import combatJson from '@/data/combat.json';
import guildDialogsJson from '@/data/dialogs/guild.json';
import worldDialogsJson from '@/data/dialogs/world.json';
import {
  AreaDefSchema,
  AttackDefSchema,
  CombatConfigSchema,
  DialogDefSchema,
  EnemyDefSchema,
  EquipmentDefSchema,
  ItemDefSchema,
  NoteDefSchema,
  QuestDefSchema,
  RecipeDefSchema,
  SkillDefSchema,
  StatusEffectDefSchema,
  type AreaDef,
  type AttackDef,
  type CombatConfig,
  type DialogDef,
  type EnemyDef,
  type EquipmentDef,
  type ItemDef,
  type NoteDef,
  type QuestDef,
  type RecipeDef,
  type SkillDef,
  type StatusEffectDef,
} from './schema';
import { z } from 'zod';

export class ContentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentValidationError';
  }
}

function parseAll<T>(name: string, schema: z.ZodType<T>, raw: unknown): T[] {
  const arr = z.array(schema).safeParse(raw);
  if (!arr.success) {
    const issue = arr.error.issues[0];
    throw new ContentValidationError(
      `Data konten "${name}" tidak valid di ${issue?.path.join('.') ?? '?'}: ${issue?.message ?? 'unknown'}`,
    );
  }
  return arr.data;
}

export class ContentRepository {
  readonly items: readonly ItemDef[];
  readonly equipmentList: readonly EquipmentDef[];
  readonly enemies: readonly EnemyDef[];
  readonly attacks: readonly AttackDef[];
  readonly statuses: readonly StatusEffectDef[];
  readonly skills: readonly SkillDef[];
  readonly recipes: readonly RecipeDef[];
  readonly quests: readonly QuestDef[];
  readonly notes: readonly NoteDef[];
  readonly areas: readonly AreaDef[];
  readonly dialogs: readonly DialogDef[];
  readonly combat: CombatConfig;

  private itemMap = new Map<string, ItemDef>();
  private equipmentMap = new Map<string, EquipmentDef>();
  private enemyMap = new Map<string, EnemyDef>();
  private attackMap = new Map<string, AttackDef>();
  private statusMap = new Map<string, StatusEffectDef>();
  private skillMap = new Map<string, SkillDef>();
  private recipeMap = new Map<string, RecipeDef>();
  private questMap = new Map<string, QuestDef>();
  private noteMap = new Map<string, NoteDef>();
  private areaMap = new Map<string, AreaDef>();
  private dialogMap = new Map<string, DialogDef>();

  constructor(raw: {
    items: unknown;
    equipment: unknown;
    enemies: unknown;
    attacks: unknown;
    statuses: unknown;
    skills: unknown;
    recipes: unknown;
    quests: unknown;
    notes: unknown;
    areas: unknown;
    combat: unknown;
    dialogs: unknown[];
  }) {
    this.items = Object.freeze(parseAll('items', ItemDefSchema, raw.items));
    this.equipmentList = Object.freeze(parseAll('equipment', EquipmentDefSchema, raw.equipment));
    this.enemies = Object.freeze(parseAll('enemies', EnemyDefSchema, raw.enemies));
    this.attacks = Object.freeze(parseAll('attacks', AttackDefSchema, raw.attacks));
    this.statuses = Object.freeze(parseAll('status-effects', StatusEffectDefSchema, raw.statuses));
    this.skills = Object.freeze(parseAll('skills', SkillDefSchema, raw.skills));
    this.recipes = Object.freeze(parseAll('recipes', RecipeDefSchema, raw.recipes));
    this.quests = Object.freeze(parseAll('quests', QuestDefSchema, raw.quests));
    this.notes = Object.freeze(parseAll('notes', NoteDefSchema, raw.notes));
    this.areas = Object.freeze(parseAll('areas', AreaDefSchema, raw.areas));

    const combatParsed = CombatConfigSchema.safeParse(raw.combat);
    if (!combatParsed.success) {
      const issue = combatParsed.error.issues[0];
      throw new ContentValidationError(
        `Data konten "combat" tidak valid di ${issue?.path.join('.') ?? '?'}: ${issue?.message ?? 'unknown'}`,
      );
    }
    this.combat = Object.freeze(combatParsed.data);

    const dialogs: DialogDef[] = [];
    for (const file of raw.dialogs) dialogs.push(...parseAll('dialogs', DialogDefSchema, file));
    this.dialogs = Object.freeze(dialogs);

    const fill = <T extends { id: string }>(map: Map<string, T>, list: readonly T[], label: string) => {
      for (const item of list) {
        if (map.has(item.id)) throw new ContentValidationError(`ID duplikat di ${label}: ${item.id}`);
        map.set(item.id, item);
      }
    };
    fill(this.itemMap, this.items, 'items');
    fill(this.equipmentMap, this.equipmentList, 'equipment');
    fill(this.enemyMap, this.enemies, 'enemies');
    fill(this.attackMap, this.attacks, 'attacks');
    fill(this.statusMap, this.statuses, 'status-effects');
    fill(this.skillMap, this.skills, 'skills');
    fill(this.recipeMap, this.recipes, 'recipes');
    fill(this.questMap, this.quests, 'quests');
    fill(this.noteMap, this.notes, 'notes');
    fill(this.areaMap, this.areas, 'areas');
    fill(this.dialogMap, this.dialogs, 'dialogs');

    this.checkIntegrity();
    Object.freeze(this);
  }

  private checkIntegrity(): void {
    const need = (cond: boolean, msg: string) => {
      if (!cond) throw new ContentValidationError(`Integritas konten: ${msg}`);
    };
    for (const item of this.items) {
      for (const use of item.use ?? []) {
        if (use.type === 'status') need(this.statusMap.has(use.id), `item ${item.id} merujuk status hilang ${use.id}`);
      }
    }
    need(this.skills.length === 5, `jumlah skill harus 5, ditemukan ${this.skills.length}`);
    const seenTriggers = new Set<string>();
    for (const s of this.skills) {
      need(!seenTriggers.has(s.trigger), `trigger duplikat di skill ${s.id}: ${s.trigger}`);
      seenTriggers.add(s.trigger);
      need(this.skillMap.has(s.icon), `skill ${s.id} icon tidak dikenal: ${s.icon}`);
    }
    for (const eq of this.equipmentList) {
      if (eq.slot === 'weapon') need(!!eq.attackId && this.attackMap.has(eq.attackId), `equipment ${eq.id} merujuk serangan hilang ${eq.attackId}`);
    }
    for (const enemy of this.enemies) {
      for (const a of enemy.attacks) need(this.attackMap.has(a), `enemy ${enemy.id} merujuk serangan hilang ${a}`);
      for (const d of enemy.drops) need(this.itemMap.has(d.itemId), `enemy ${enemy.id} merujuk item hilang ${d.itemId}`);
      for (const d2 of enemy.drops) need(d2.qty[0] <= d2.qty[1], `enemy ${enemy.id} drop qty terbalik`);
      if (enemy.defeatDialog) need(this.dialogMap.has(enemy.defeatDialog), `enemy ${enemy.id} merujuk dialog hilang ${enemy.defeatDialog}`);
      for (const d3 of enemy.equipmentDrops ?? []) {
        need(this.equipmentMap.has(d3.equipmentId), `enemy ${enemy.id} merujuk equipment hilang ${d3.equipmentId}`);
      }
    }
    for (const recipe of this.recipes) {
      need(this.itemMap.has(recipe.input.itemId), `recipe ${recipe.id} input hilang ${recipe.input.itemId}`);
      need(this.itemMap.has(recipe.output.itemId), `recipe ${recipe.id} output hilang ${recipe.output.itemId}`);
    }
    for (const quest of this.quests) {
      for (const obj of quest.objectives) {
        if (obj.type === 'kill') need(this.enemyMap.has(obj.enemyId), `quest ${quest.id} enemy hilang ${obj.enemyId}`);
        if (obj.type === 'reach') need(this.areaMap.has(obj.areaId), `quest ${quest.id} area hilang ${obj.areaId}`);
        if (obj.type === 'collect_note') need(this.noteMap.has(obj.noteId), `quest ${quest.id} note hilang ${obj.noteId}`);
        if (obj.type === 'collect') need(this.itemMap.has(obj.itemId), `quest ${quest.id} item hilang ${obj.itemId}`);
        if (obj.type === 'talk') need(this.dialogMap.has(obj.dialogId), `quest ${quest.id} dialog hilang ${obj.dialogId}`);
      }
      for (const r of quest.rewards.items ?? []) {
        need(this.itemMap.has(r.itemId), `quest ${quest.id} hadiah item hilang ${r.itemId}`);
      }
    }
    for (const note of this.notes) need(this.areaMap.has(note.areaId), `note ${note.id} area hilang ${note.areaId}`);
    for (const area of this.areas) need(area.map.endsWith('.tmj'), `area ${area.id} map bukan .tmj`);
    for (const dlg of this.dialogs) {
      const ids = new Set(dlg.nodes.map((n) => n.id));
      need(ids.has(dlg.start), `dialog ${dlg.id} start node hilang ${dlg.start}`);
      for (const node of dlg.nodes) {
        for (const target of [node.next, ...(node.choices ?? []).map((c) => c.next)]) {
          if (target) need(ids.has(target), `dialog ${dlg.id} node ${node.id} merujuk node hilang ${target}`);
        }
        for (const eff of node.effects ?? []) {
          if (eff.type === 'startQuest') need(this.questMap.has(eff.questId), `dialog ${dlg.id} quest hilang ${eff.questId}`);
          if (eff.type === 'giveItem') need(this.itemMap.has(eff.itemId), `dialog ${dlg.id} item hilang ${eff.itemId}`);
          if (eff.type === 'giveEquipment') need(this.equipmentMap.has(eff.equipmentId), `dialog ${dlg.id} equipment hilang ${eff.equipmentId}`);
        }
      }
    }
  }

  private get<T>(map: Map<string, T>, id: string, kind: string): T {
    const v = map.get(id);
    if (!v) throw new ContentValidationError(`${kind} tidak dikenal: ${id}`);
    return v;
  }

  item(id: string): ItemDef {
    return this.get(this.itemMap, id, 'Item');
  }
  equipment(id: string): EquipmentDef {
    return this.get(this.equipmentMap, id, 'Equipment');
  }
  enemy(id: string): EnemyDef {
    return this.get(this.enemyMap, id, 'Musuh');
  }
  attack(id: string): AttackDef {
    return this.get(this.attackMap, id, 'Serangan');
  }
  status(id: string): StatusEffectDef {
    return this.get(this.statusMap, id, 'Status');
  }
  skill(id: string): SkillDef {
    return this.get(this.skillMap, id, 'Skill');
  }
  recipe(id: string): RecipeDef {
    return this.get(this.recipeMap, id, 'Resep');
  }
  quest(id: string): QuestDef {
    return this.get(this.questMap, id, 'Quest');
  }
  note(id: string): NoteDef {
    return this.get(this.noteMap, id, 'Catatan');
  }
  area(id: string): AreaDef {
    return this.get(this.areaMap, id, 'Area');
  }
  dialog(id: string): DialogDef {
    return this.get(this.dialogMap, id, 'Dialog');
  }
  hasDialog(id: string): boolean {
    return this.dialogMap.has(id);
  }
  hasItem(id: string): boolean {
    return this.itemMap.has(id);
  }
  hasEquipment(id: string): boolean {
    return this.equipmentMap.has(id);
  }
  hasArea(id: string): boolean {
    return this.areaMap.has(id);
  }
  cookRecipe(itemId: string): RecipeDef | undefined {
    return this.recipes.find((r) => r.input.itemId === itemId);
  }
}

export function loadContent(): ContentRepository {
  return new ContentRepository({
    items: itemsJson,
    equipment: equipmentJson,
    enemies: enemiesJson,
    attacks: attacksJson,
    statuses: statusEffectsJson,
    recipes: recipesJson,
    quests: questsJson,
    skills: skillsJson,
    notes: notesJson,
    areas: areasJson,
    combat: combatJson,
    dialogs: [guildDialogsJson, worldDialogsJson],
  });
}
