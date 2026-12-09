import {
  AreaSchema,
  AttackSchema,
  CombatConfigSchema,
  DialogSchema,
  EnemySchema,
  EquipmentSchema,
  ItemSchema,
  NoteSchema,
  QuestSchema,
  RecipeSchema,
  StatusEffectSchema,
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
  type StatusEffectDef,
} from './schema';

export interface ContentInput {
  items: unknown;
  equipment: unknown;
  enemies: unknown;
  attacks: unknown;
  statuses: unknown;
  recipes: unknown;
  quests: unknown;
  notes: unknown;
  dialogs: unknown;
  areas: unknown;
  combat: unknown;
}

export class ContentLookupError extends Error {
  constructor(collection: string, id: string) {
    super(`Content ${collection} record "${id}" was not found.`);
    this.name = 'ContentLookupError';
  }
}

export class ContentValidationError extends Error {
  constructor(
    message: string,
    readonly source: string,
    readonly path: string,
    readonly recordId?: string,
  ) {
    super(`${source}${recordId ? ` (${recordId})` : ''}${path ? ` at ${path}` : ''}: ${message}`);
    this.name = 'ContentValidationError';
  }
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

function parseCollection<T>(
  name: string,
  value: unknown,
  schema: {
    safeParse(
      input: unknown,
    ):
      | { success: true; data: T }
      | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  },
): T[] {
  if (!Array.isArray(value))
    throw new ContentValidationError('Expected an array.', `${name}.json`, '');
  return value.map((entry, index) => {
    const parsed = schema.safeParse(entry);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = [index, ...(issue?.path ?? [])].join('.');
      const record =
        entry && typeof entry === 'object' && 'id' in entry ? String(entry.id) : undefined;
      throw new ContentValidationError(
        issue?.message ?? 'Invalid content.',
        `${name}.json`,
        path,
        record,
      );
    }
    return parsed.data;
  });
}

function indexById<T extends { id: string }>(collection: string, records: T[]): Map<string, T> {
  const result = new Map<string, T>();
  for (const record of records) {
    if (result.has(record.id))
      throw new ContentValidationError('Duplicate ID.', `${collection}.json`, 'id', record.id);
    result.set(record.id, record);
  }
  return result;
}

function requireRef(
  index: Map<string, unknown>,
  source: string,
  recordId: string,
  path: string,
  targetId: string,
): void {
  if (!index.has(targetId))
    throw new ContentValidationError(
      `Referenced ID "${targetId}" was not found.`,
      source,
      path,
      recordId,
    );
}

function freezeMap<T>(map: Map<string, T>): ReadonlyMap<string, T> {
  return Object.freeze(map);
}

export class ContentRepository {
  private constructor(
    private readonly itemIndex: ReadonlyMap<string, ItemDef>,
    private readonly equipmentIndex: ReadonlyMap<string, EquipmentDef>,
    private readonly enemyIndex: ReadonlyMap<string, EnemyDef>,
    private readonly attackIndex: ReadonlyMap<string, AttackDef>,
    private readonly statusIndex: ReadonlyMap<string, StatusEffectDef>,
    private readonly recipeIndex: ReadonlyMap<string, RecipeDef>,
    private readonly questIndex: ReadonlyMap<string, QuestDef>,
    private readonly noteIndex: ReadonlyMap<string, NoteDef>,
    private readonly dialogIndex: ReadonlyMap<string, DialogDef>,
    private readonly areaIndex: ReadonlyMap<string, AreaDef>,
    readonly combat: CombatConfig,
    readonly provisional = true,
  ) {}

  static create(input: ContentInput): ContentRepository {
    const items = parseCollection('items', input.items, ItemSchema);
    const equipment = parseCollection('equipment', input.equipment, EquipmentSchema);
    const enemies = parseCollection('enemies', input.enemies, EnemySchema);
    const attacks = parseCollection('attacks', input.attacks, AttackSchema);
    const statuses = parseCollection('status-effects', input.statuses, StatusEffectSchema);
    const recipes = parseCollection('recipes', input.recipes, RecipeSchema);
    const quests = parseCollection('quests', input.quests, QuestSchema);
    const notes = parseCollection('notes', input.notes, NoteSchema);
    const dialogs = parseCollection('dialogs', input.dialogs, DialogSchema);
    const areas = parseCollection('areas', input.areas, AreaSchema);
    const combatResult = CombatConfigSchema.safeParse(input.combat);
    if (!combatResult.success) {
      const issue = combatResult.error.issues[0];
      throw new ContentValidationError(
        issue?.message ?? 'Invalid combat configuration.',
        'combat.json',
        issue?.path.join('.') ?? '',
      );
    }

    const itemIndex = indexById('items', items);
    const equipmentIndex = indexById('equipment', equipment);
    const enemyIndex = indexById('enemies', enemies);
    const attackIndex = indexById('attacks', attacks);
    const statusIndex = indexById('status-effects', statuses);
    const recipeIndex = indexById('recipes', recipes);
    const questIndex = indexById('quests', quests);
    const noteIndex = indexById('notes', notes);
    const dialogIndex = indexById('dialogs', dialogs);
    const areaIndex = indexById('areas', areas);

    equipment.forEach((record) => {
      if (record.attackId)
        requireRef(attackIndex, 'equipment.json', record.id, 'attackId', record.attackId);
    });
    items.forEach((record) =>
      record.use?.forEach((effect, index) => {
        if (effect.type === 'status')
          requireRef(statusIndex, 'items.json', record.id, `use.${index}.id`, effect.id);
      }),
    );
    enemies.forEach((record) => {
      record.attacks.forEach((ref, index) =>
        requireRef(attackIndex, 'enemies.json', record.id, `attacks.${index}`, ref),
      );
      record.drops.forEach((drop, index) =>
        requireRef(itemIndex, 'enemies.json', record.id, `drops.${index}.itemId`, drop.itemId),
      );
    });
    requireRef(
      statusIndex,
      'combat.json',
      'combat',
      'perfectDodge.slow.statusId',
      combatResult.data.perfectDodge.slow.statusId,
    );
    recipes.forEach((record) => {
      requireRef(itemIndex, 'recipes.json', record.id, 'input.itemId', record.input.itemId);
      requireRef(itemIndex, 'recipes.json', record.id, 'output.itemId', record.output.itemId);
    });
    quests.forEach((record) => {
      record.objectives.forEach((objective, index) => {
        const path = `objectives.${index}`;
        if (objective.type === 'kill')
          requireRef(enemyIndex, 'quests.json', record.id, `${path}.enemyId`, objective.enemyId);
        if (objective.type === 'reach')
          requireRef(areaIndex, 'quests.json', record.id, `${path}.areaId`, objective.areaId);
        if (objective.type === 'talk')
          requireRef(dialogIndex, 'quests.json', record.id, `${path}.dialogId`, objective.dialogId);
        if (objective.type === 'collect_note')
          requireRef(noteIndex, 'quests.json', record.id, `${path}.noteId`, objective.noteId);
        if (objective.type === 'collect' || objective.type === 'deliver')
          requireRef(itemIndex, 'quests.json', record.id, `${path}.itemId`, objective.itemId);
      });
      record.rewards.items?.forEach((reward, index) =>
        requireRef(
          itemIndex,
          'quests.json',
          record.id,
          `rewards.items.${index}.itemId`,
          reward.itemId,
        ),
      );
      if (record.giver) requireRef(dialogIndex, 'quests.json', record.id, 'giver', record.giver);
    });
    notes.forEach((record) =>
      requireRef(areaIndex, 'notes.json', record.id, 'areaId', record.areaId),
    );
    dialogs.forEach((dialog) => {
      const nodes = new Map<string, (typeof dialog.nodes)[number]>();
      dialog.nodes.forEach((node, index) => {
        if (nodes.has(node.id)) {
          throw new ContentValidationError(
            'Duplicate dialog node ID.',
            'dialogs.json',
            `nodes.${index}.id`,
            dialog.id,
          );
        }
        nodes.set(node.id, node);
      });
      if (!nodes.has(dialog.start))
        throw new ContentValidationError(
          `Dialog start node "${dialog.start}" was not found.`,
          'dialogs.json',
          'start',
          dialog.id,
        );
      dialog.nodes.forEach((node, index) => {
        if (node.next)
          requireRef(nodes, 'dialogs.json', dialog.id, `nodes.${index}.next`, node.next);
        node.choices?.forEach((choice, choiceIndex) =>
          requireRef(
            nodes,
            'dialogs.json',
            dialog.id,
            `nodes.${index}.choices.${choiceIndex}.next`,
            choice.next,
          ),
        );
        node.choices?.forEach((choice, choiceIndex) =>
          choice.if?.forEach((condition, conditionIndex) => {
            if (condition.type === 'item')
              requireRef(
                itemIndex,
                'dialogs.json',
                dialog.id,
                `nodes.${index}.choices.${choiceIndex}.if.${conditionIndex}.itemId`,
                condition.itemId,
              );
          }),
        );
      });
    });

    const areaBundleNames = new Set<string>();
    areas.forEach((area) => {
      const expected = `area:${area.id}`;
      if (area.bundle !== expected)
        throw new ContentValidationError(
          `Area bundle must be "${expected}".`,
          'areas.json',
          'bundle',
          area.id,
        );
      if (areaBundleNames.has(area.bundle))
        throw new ContentValidationError(
          'Duplicate area bundle name.',
          'areas.json',
          'bundle',
          area.id,
        );
      areaBundleNames.add(area.bundle);
    });

    deepFreeze([
      items,
      equipment,
      enemies,
      attacks,
      statuses,
      recipes,
      quests,
      notes,
      dialogs,
      areas,
      combatResult.data,
    ]);
    return new ContentRepository(
      freezeMap(itemIndex),
      freezeMap(equipmentIndex),
      freezeMap(enemyIndex),
      freezeMap(attackIndex),
      freezeMap(statusIndex),
      freezeMap(recipeIndex),
      freezeMap(questIndex),
      freezeMap(noteIndex),
      freezeMap(dialogIndex),
      freezeMap(areaIndex),
      combatResult.data,
    );
  }

  private get<T>(collection: string, index: ReadonlyMap<string, T>, id: string): T {
    const record = index.get(id);
    if (!record) throw new ContentLookupError(collection, id);
    return record;
  }

  item(id: string): ItemDef {
    return this.get('item', this.itemIndex, id);
  }
  equipment(id: string): EquipmentDef {
    return this.get('equipment', this.equipmentIndex, id);
  }
  enemy(id: string): EnemyDef {
    return this.get('enemy', this.enemyIndex, id);
  }
  attack(id: string): AttackDef {
    return this.get('attack', this.attackIndex, id);
  }
  status(id: string): StatusEffectDef {
    return this.get('status', this.statusIndex, id);
  }
  recipe(id: string): RecipeDef {
    return this.get('recipe', this.recipeIndex, id);
  }
  quest(id: string): QuestDef {
    return this.get('quest', this.questIndex, id);
  }
  note(id: string): NoteDef {
    return this.get('note', this.noteIndex, id);
  }
  dialog(id: string): DialogDef {
    return this.get('dialog', this.dialogIndex, id);
  }
  area(id: string): AreaDef {
    return this.get('area', this.areaIndex, id);
  }
  items(): readonly ItemDef[] {
    return Object.freeze([...this.itemIndex.values()]);
  }
  equipmentList(): readonly EquipmentDef[] {
    return Object.freeze([...this.equipmentIndex.values()]);
  }
  enemies(): readonly EnemyDef[] {
    return Object.freeze([...this.enemyIndex.values()]);
  }
  attacks(): readonly AttackDef[] {
    return Object.freeze([...this.attackIndex.values()]);
  }
  statuses(): readonly StatusEffectDef[] {
    return Object.freeze([...this.statusIndex.values()]);
  }
  recipes(): readonly RecipeDef[] {
    return Object.freeze([...this.recipeIndex.values()]);
  }
  quests(): readonly QuestDef[] {
    return Object.freeze([...this.questIndex.values()]);
  }
  notes(): readonly NoteDef[] {
    return Object.freeze([...this.noteIndex.values()]);
  }
  dialogs(): readonly DialogDef[] {
    return Object.freeze([...this.dialogIndex.values()]);
  }
  areas(): readonly AreaDef[] {
    return Object.freeze([...this.areaIndex.values()]);
  }
}
