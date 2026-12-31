// Event bus bertipe. Handler dipanggil sinkron di dalam update.
export interface GameEvents {
  'enemy:killed': { enemyId: string; defId: string; isBoss: boolean; x: number; y: number };
  'item:picked': { itemId: string; qty: number };
  'item:pickupFailed': { itemId: string };
  'item:used': { itemId: string };
  'equipment:equipped': { equipmentId: string; slot: string };
  'area:entered': { areaId: string; first: boolean };
  'dialog:ended': { dialogId: string };
  'note:collected': { noteId: string };
  'player:perfectDodge': { enemiesSlowed: number };
  'player:parry': { attackerId: string };
  'player:died': { areaId: string };
  'campfire:lit': { areaId: string };
  'food:cooked': { itemId: string };
  'quest:completed': { questId: string };
  'player:levelUp': { level: number };
  'save:written': { slot: number };
  'save:deleted': { slot: number };
  'save:failed': { slot: number; message: string };
  'save:loaded': { slot: number };
  // Skill events (T10)
  'player:damaged': { amount: number; source: string };
  'skill:unlocked': { skillId: string; skillName: string };
  'item:raw_meat_eaten': { itemId: string };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<never>>>();

  on<K extends keyof GameEvents>(key: K, fn: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(key);
    if (!set) {
      set = new Set();
      this.handlers.set(key, set);
    }
    set.add(fn as Handler<never>);
    return () => {
      set?.delete(fn as Handler<never>);
    };
  }

  off<K extends keyof GameEvents>(key: K, fn: Handler<GameEvents[K]>): void {
    this.handlers.get(key)?.delete(fn as Handler<never>);
  }

  emit<K extends keyof GameEvents>(key: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(key);
    if (!set) return;
    // salin ke array agar handler boleh berubah saat iterasi
    for (const fn of [...set]) (fn as Handler<GameEvents[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}
