export interface GameEvents {
  'enemy:killed': { enemyId: string; defId: string };
  'item:picked': { itemId: string; qty: number };
  'item:pickupFailed': { itemId: string };
  'item:used': { itemId: string };
  'area:entered': { areaId: string; first: boolean };
  'dialog:ended': { dialogId: string };
  'note:collected': { noteId: string };
  'player:perfectDodge': { enemiesSlowed: number };
  'player:parry': { attackerId: string };
  'player:died': Record<string, never>;
  'quest:accepted': { questId: string };
  'quest:progress': { questId: string; objectiveIndex: number; progress: number; required: number };
  'quest:completed': { questId: string };
  'campfire:lit': { areaId: string };
  'food:cooked': { itemId: string };
  'save:written': { slot: number };
  'save:deleted': { slot: number };
  'save:failed': { slot: number; reason: string };
  'save:loaded': { slot: number };
}
