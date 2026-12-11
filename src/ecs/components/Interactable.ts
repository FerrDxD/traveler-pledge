export type InteractableKind = 'npc' | 'door' | 'trigger' | 'note' | 'chest' | 'campfire';

export interface Interactable {
  kind: InteractableKind;
  /** noteId / lootTable / trigger event / dialogId / areaId, by kind. */
  refId: string;
  consumed: boolean;
  areaId?: string;
  toArea?: string;
  toSpawn?: string;
}
