import type { Entity, EntityId } from './Entity';

export class World {
  private readonly entities = new Map<EntityId, Entity>();
  private nextId = 1;

  create(tags: Iterable<string> = []): EntityId {
    const id = this.nextId++;
    this.entities.set(id, { id, tags: new Set(tags), components: new Map() });
    return id;
  }

  destroy(id: EntityId): boolean {
    return this.entities.delete(id);
  }

  add<T>(id: EntityId, type: string, component: T): void {
    const entity = this.entities.get(id);
    if (!entity) throw new Error(`Cannot add component to missing entity ${id}`);
    entity.components.set(type, component);
  }

  get<T>(id: EntityId, type: string): T | undefined {
    return this.entities.get(id)?.components.get(type) as T | undefined;
  }

  getEntity(id: EntityId): Entity | undefined {
    return this.entities.get(id);
  }

  has(id: EntityId, type: string): boolean {
    return this.entities.get(id)?.components.has(type) ?? false;
  }

  query(componentTypes: readonly string[], requiredTags: readonly string[] = []): Entity[] {
    const matches: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (
        componentTypes.every((type) => entity.components.has(type)) &&
        requiredTags.every((tag) => entity.tags.has(tag))
      ) {
        matches.push(entity);
      }
    }
    return matches;
  }
}
