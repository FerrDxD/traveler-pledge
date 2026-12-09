export type EntityId = number;

export interface Entity {
  readonly id: EntityId;
  readonly tags: Set<string>;
  readonly components: Map<string, unknown>;
}
