// DOM tiruan minimal untuk menguji TouchInputAdapter di Node tanpa dependensi browser.

export interface FakeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FakeEvent {
  type: string;
  pointerId?: number;
  pointerType?: string;
  button?: number;
  clientX?: number;
  clientY?: number;
  preventDefault(): void;
}

type Listener = (event: FakeEvent) => void;

export class FakeElement {
  id = '';
  textContent = '';
  tabIndex = 0;
  type = '';
  style: Record<string, string> = {};
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  ownerDocument: FakeDocument | null = null;
  rect: FakeRect = { left: 0, top: 0, width: 0, height: 0 };
  clientWidth = 0;
  clientHeight = 0;
  private attrs = new Map<string, string>();
  private classes = new Set<string>();
  private listeners = new Map<string, Set<Listener>>();

  constructor(readonly tagName: string) {}

  get className(): string {
    return [...this.classes].join(' ');
  }

  set className(value: string) {
    this.classes = new Set(value.split(/\s+/).filter(Boolean));
  }

  get classList() {
    return {
      add: (...names: string[]): void => {
        for (const name of names) this.classes.add(name);
      },
      remove: (...names: string[]): void => {
        for (const name of names) this.classes.delete(name);
      },
      contains: (name: string): boolean => this.classes.has(name),
    };
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) this.appendChild(node);
  }

  appendChild(node: FakeElement): FakeElement {
    if (node.parent) node.parent.removeChild(node);
    node.parent = this;
    node.setOwnerDocument(this.ownerDocument);
    this.children.push(node);
    return node;
  }

  removeChild(node: FakeElement): void {
    const idx = this.children.indexOf(node);
    if (idx >= 0) this.children.splice(idx, 1);
    node.parent = null;
  }

  remove(): void {
    this.parent?.removeChild(this);
  }

  addEventListener(type: string, listener: Listener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  setPointerCapture(): void {}
  releasePointerCapture(): void {}

  getBoundingClientRect(): DOMRect {
    const { left, top, width, height } = this.rect;
    return {
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({ left, top, width, height }),
    } as DOMRect;
  }

  /** Event naik ke induk, document, lalu window (fase capture disederhanakan). */
  dispatchEvent(event: FakeEvent): void {
    let node: FakeElement | null = this;
    while (node) {
      this.invoke(node, event);
      node = node.parent;
    }
    this.ownerDocument?.dispatchEvent(event);
    this.ownerDocument?.defaultView.dispatchEvent(event);
  }

  private invoke(target: FakeElement, event: FakeEvent): void {
    for (const listener of [...(target.listeners.get(event.type) ?? [])]) listener(event);
  }

  private setOwnerDocument(doc: FakeDocument | null): void {
    this.ownerDocument = doc;
    for (const child of this.children) child.setOwnerDocument(doc);
  }
}

export class FakeWindow {
  navigator = { maxTouchPoints: 0 };
  private listeners = new Map<string, Set<Listener>>();

  constructor(readonly pointerCoarse: boolean) {}

  matchMedia(query: string): { matches: boolean } {
    return { matches: query.includes('coarse') ? this.pointerCoarse : false };
  }

  addEventListener(type: string, listener: Listener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: FakeEvent): void {
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener(event);
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

export class FakeDocument {
  body = new FakeElement('body');
  defaultView: FakeWindow;
  visibilityState: 'visible' | 'hidden' = 'visible';
  private listeners = new Map<string, Set<Listener>>();

  constructor(touch: boolean | { coarse?: boolean; maxTouchPoints?: number; ontouchstart?: boolean } = false) {
    this.defaultView = new FakeWindow(touch === true || (typeof touch === 'object' && !!touch.coarse));
    if (typeof touch === 'object') {
      this.defaultView.navigator.maxTouchPoints = touch.maxTouchPoints ?? 0;
      if (touch.ontouchstart) (this.defaultView as unknown as Record<string, unknown>).ontouchstart = null;
    } else if (touch) {
      this.defaultView.navigator.maxTouchPoints = 5;
    }
    this.body.ownerDocument = this;
  }

  createElement(tag: string): FakeElement {
    const el = new FakeElement(tag);
    el.ownerDocument = this;
    return el;
  }

  addEventListener(type: string, listener: Listener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: FakeEvent): void {
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener(event);
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }

  getElementById(id: string): FakeElement | null {
    return this.findAll((el) => el.id === id)[0] ?? null;
  }

  findByClass(className: string): FakeElement | null {
    return this.findAll((el) => el.classList.contains(className))[0] ?? null;
  }

  findByText(text: string): FakeElement | null {
    return this.findAll((el) => el.textContent === text)[0] ?? null;
  }

  findAll(predicate: (el: FakeElement) => boolean): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (el: FakeElement): void => {
      if (predicate(el)) out.push(el);
      for (const child of el.children) walk(child);
    };
    walk(this.body);
    return out;
  }
}

export function makePointerEvent(
  type: string,
  init: Partial<Omit<FakeEvent, 'type' | 'preventDefault'>> = {},
): FakeEvent {
  return {
    type,
    pointerId: 1,
    pointerType: 'touch',
    button: 0,
    clientX: 0,
    clientY: 0,
    preventDefault() {},
    ...init,
  };
}
