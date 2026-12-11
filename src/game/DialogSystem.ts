import type { DialogDef } from '../content/schema';

type DialogNode = DialogDef['nodes'][number];
type DialogCondition = NonNullable<NonNullable<DialogNode['choices']>[number]['if']>[number];
import type { Bag } from './Bag';
import type { FlagStore } from './FlagStore';

export interface DialogChoiceView {
  text: string;
  /** Index into the currently available (condition-filtered) choices. */
  index: number;
}

export interface DialogView {
  dialogId: string;
  nodeId: string;
  speaker?: string;
  line: string;
  choices: DialogChoiceView[];
}

export interface DialogSystemOptions {
  bag?: Bag;
  /** Simulation time provider for time-gated choices; unset means time conditions fail. */
  nowMs?: () => number;
  onEnded?: (dialogId: string) => void;
}

type DialogParams = Readonly<Record<string, string | number>>;

/**
 * Pure dialog state machine over content dialogs: lines advance in order,
 * choices are filtered by flag/item/time conditions, node effects apply on
 * entry, and `{param}` tokens in text interpolate start() parameters.
 */
export class DialogSystem {
  private readonly defsById: ReadonlyMap<string, DialogDef>;
  private active:
    { def: DialogDef; node: DialogNode; lineIndex: number; params: DialogParams } | undefined;
  private endedDialogId: string | undefined;

  constructor(
    defsById: ReadonlyMap<string, DialogDef>,
    private readonly flags: FlagStore,
    private readonly options: DialogSystemOptions = {},
  ) {
    this.defsById = defsById;
  }

  isActive(): boolean {
    return this.active !== undefined;
  }

  get lastEndedDialogId(): string | undefined {
    return this.endedDialogId;
  }

  start(dialogId: string, params: DialogParams = {}): DialogView {
    const def = this.defsById.get(dialogId);
    if (!def) throw new Error(`Unknown dialog "${dialogId}".`);
    this.endedDialogId = undefined;
    this.enterNode(def, def.start, params);
    return this.currentView()!;
  }

  currentView(): DialogView | undefined {
    if (!this.active) return undefined;
    const { def, node, lineIndex, params } = this.active;
    const view: DialogView = {
      dialogId: def.id,
      nodeId: node.id,
      ...(node.speaker === undefined ? {} : { speaker: this.interpolate(node.speaker, params) }),
      line: this.interpolate(node.lines[lineIndex] ?? '', params),
      choices: this.availableChoices(node).map((choice, index) => ({
        text: this.interpolate(choice.text, params),
        index,
      })),
    };
    return view;
  }

  /** Advance one line; follows `next` at line end, stays put while choices await, ends the dialog at a terminal node. */
  advance(): DialogView | undefined {
    if (!this.active) return undefined;
    const { def, node, params } = this.active;
    if (this.active.lineIndex < node.lines.length - 1) {
      this.active.lineIndex += 1;
      return this.currentView();
    }
    if (this.availableChoices(node).length > 0) return this.currentView();
    if (node.next) {
      this.enterNode(def, node.next, params);
      return this.currentView();
    }
    return this.end();
  }

  choose(choiceIndex: number): DialogView | undefined {
    if (!this.active) throw new Error('Cannot choose: no dialog is active.');
    const choices = this.availableChoices(this.active.node);
    if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= choices.length) {
      throw new RangeError(`Choice index ${choiceIndex} is out of range.`);
    }
    const { def, params } = this.active;
    this.enterNode(def, choices[choiceIndex]!.next, params);
    return this.currentView();
  }

  private enterNode(def: DialogDef, nodeId: string, params: DialogParams): void {
    const node = def.nodes.find((candidate) => candidate.id === nodeId);
    if (!node) throw new Error(`Dialog "${def.id}" has no node "${nodeId}".`);
    this.active = { def, node, lineIndex: 0, params };
    for (const effect of node.effects ?? []) {
      if (effect.type === 'setFlag') this.flags.set(effect.flag);
    }
  }

  private end(): undefined {
    const endedId = this.active?.def.id;
    this.active = undefined;
    if (endedId !== undefined) {
      this.endedDialogId = endedId;
      this.options.onEnded?.(endedId);
    }
    return undefined;
  }

  private availableChoices(node: DialogNode) {
    return (node.choices ?? []).filter((choice) =>
      (choice.if ?? []).every((condition) => this.conditionMet(condition)),
    );
  }

  private conditionMet(condition: DialogCondition): boolean {
    switch (condition.type) {
      case 'flag':
        return this.flags.has(condition.flag);
      case 'item':
        return (this.options.bag?.countOf(condition.itemId) ?? 0) >= (condition.qty ?? 1);
      case 'time': {
        const now = this.options.nowMs?.();
        if (now === undefined) return false;
        if (condition.afterMs !== undefined && now < condition.afterMs) return false;
        if (condition.beforeMs !== undefined && now >= condition.beforeMs) return false;
        return true;
      }
    }
  }

  private interpolate(text: string, params: DialogParams): string {
    return text.replace(/\{(\w+)\}/g, (token, key: string) => {
      const value = params[key];
      return value === undefined ? token : String(value);
    });
  }
}
