import type { GameEvents } from './Events';

export class EventBus<Events extends object = GameEvents> {
  private readonly listeners = new Map<keyof Events, Set<(payload: never) => void>>();

  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void {
    let eventListeners = this.listeners.get(event);
    if (!eventListeners) {
      eventListeners = new Set();
      this.listeners.set(event, eventListeners);
    }

    const typedListener = listener as (payload: never) => void;
    eventListeners.add(typedListener);

    return () => {
      eventListeners?.delete(typedListener);
      if (eventListeners?.size === 0) this.listeners.delete(event);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const snapshot = [...(this.listeners.get(event) ?? [])];
    for (const listener of snapshot) listener(payload as never);
  }
}
