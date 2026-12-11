export interface ObjectPoolOptions<T> {
  /** Maximum number of live items (idle + checked out). Defaults to unbounded. */
  readonly maxSize?: number;
  /** Called when an item is released or cleared, before it is dropped or reused. */
  readonly reset?: (item: T) => void;
}

/**
 * Small fixed-capacity pool for repeated presentation objects (for example
 * placeholder tile Graphics). Exhaustion is explicit: `acquire()` returns
 * `undefined` instead of allocating past `maxSize`.
 */
export class ObjectPool<T> {
  readonly maxSize: number;
  private readonly resetItem?: (item: T) => void;
  private readonly idle: T[] = [];
  private live = 0;

  constructor(
    private readonly factory: () => T,
    options: ObjectPoolOptions<T> = {},
  ) {
    if (typeof factory !== 'function') {
      throw new Error('ObjectPool requires a factory function');
    }
    const maxSize = options.maxSize ?? Number.POSITIVE_INFINITY;
    if (maxSize !== Number.POSITIVE_INFINITY && (!Number.isInteger(maxSize) || maxSize < 0)) {
      throw new Error('ObjectPool maxSize must be a non-negative integer');
    }
    this.maxSize = maxSize;
    this.resetItem = options.reset;
  }

  get size(): number {
    return this.idle.length;
  }

  acquire(): T | undefined {
    const reused = this.idle.pop();
    if (reused !== undefined) return reused;
    if (this.live >= this.maxSize) return undefined;
    this.live += 1;
    return this.factory();
  }

  release(item: T): boolean {
    if (this.idle.includes(item)) return false;
    this.resetItem?.(item);
    this.idle.push(item);
    return true;
  }

  clear(): void {
    for (const item of this.idle) this.resetItem?.(item);
    this.live -= this.idle.length;
    this.idle.length = 0;
  }
}
