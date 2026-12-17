// Overlay dialog: kotak dialog dengan efek mengetik, nama pembicara, pilihan jawaban, dan efek node.
import { Container, Graphics, Text } from 'pixi.js';
import type { Scene } from '@/core/Scene';
import type { Services } from '@/core/Services';
import type { DialogChoice, DialogDef, DialogEffect, DialogNode } from '@/content/schema';
import { Button, drawDim, drawPanel, makeText } from '@/ui/primitives';
import { COLORS, INTERNAL_H, INTERNAL_W } from '@/ui/tokens';

export interface DialogParams {
  dialog: DialogDef;
  onEffect?: (effect: DialogEffect) => void;
  onEnd?: () => void;
}

export class DialogScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = false;

  private dim = new Graphics();
  private panel = new Graphics();
  private speakerText: Text;
  private bodyText: Text;
  private hintText: Text;
  private choiceButtons: Button[] = [];

  private def!: DialogDef;
  private onEffect?: (e: DialogEffect) => void;
  private onEnd?: () => void;
  private node!: DialogNode;
  private lineIdx = 0;
  private charCount = 0;
  private fullText = '';
  private typingDone = false;
  private choicesBuilt = false;
  private activeChoices: DialogChoice[] = [];
  private choiceIdx = 0;
  private done = false;
  private appliedNodes = new Set<string>();

  constructor(private game: Services) {
    this.speakerText = makeText('', 'meta', COLORS.accent);
    this.bodyText = makeText('', 'body', COLORS.fg, 428);
    this.hintText = makeText('', 'micro', COLORS.meta);
    this.hintText.anchor.set(1, 1);
    this.view.addChild(this.dim, this.panel, this.speakerText, this.bodyText, this.hintText);
  }

  enter(params?: unknown): void {
    const p = params as DialogParams;
    this.def = p.dialog;
    this.onEffect = p.onEffect;
    this.onEnd = p.onEnd;
    this.done = false;
    this.appliedNodes.clear();
    this.enterNode(this.def.start);
  }

  exit(): void {
    this.view.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  private findNode(id: string): DialogNode | undefined {
    return this.def.nodes.find((n) => n.id === id);
  }

  private enterNode(id: string): void {
    const node = this.findNode(id);
    if (!node) {
      this.finish();
      return;
    }
    this.node = node;
    this.lineIdx = 0;
    this.charCount = 0;
    this.choicesBuilt = false;
    this.activeChoices = [];
    this.choiceIdx = 0;
    this.clearChoiceButtons();
    if (!this.appliedNodes.has(node.id)) {
      this.appliedNodes.add(node.id);
      for (const eff of node.effects ?? []) this.onEffect?.(eff);
    }
    this.speakerText.text = node.speaker ?? '';
    if (node.lines.length === 0) {
      this.advanceFromNode();
      return;
    }
    this.setLine();
  }

  private setLine(): void {
    this.fullText = this.node.lines[this.lineIdx] ?? '';
    this.charCount = 0;
    this.typingDone = false;
    this.bodyText.text = '';
  }

  private availableChoices(): DialogChoice[] {
    if (!this.node.choices) return [];
    return this.node.choices.filter((c) => {
      if (c.if && !c.if.every((f) => this.game.flags.isSet(f))) return false;
      if (c.ifNot && c.ifNot.some((f) => this.game.flags.isSet(f))) return false;
      return true;
    });
  }

  private atLastLine(): boolean {
    return this.lineIdx >= this.node.lines.length - 1;
  }

  private clearChoiceButtons(): void {
    for (const b of this.choiceButtons) {
      if (b.parent === this.view) this.view.removeChild(b);
      b.destroy({ children: true });
    }
    this.choiceButtons = [];
  }

  private buildChoices(choices: DialogChoice[]): void {
    this.clearChoiceButtons();
    const baseY = 160;
    choices.forEach((c, i) => {
      const btn = new Button(c.text, () => this.choose(i), { w: 430, h: 16, kind: 'micro' });
      btn.position.set(25, baseY + i * 18);
      btn.setFocused(i === this.choiceIdx);
      btn.on('pointerover', () => {
        if (this.choiceIdx !== i) {
          this.choiceIdx = i;
          this.refreshChoiceFocus();
        }
      });
      this.view.addChild(btn);
      this.choiceButtons.push(btn);
    });
    this.choicesBuilt = true;
  }

  private refreshChoiceFocus(): void {
    this.choiceButtons.forEach((b, i) => b.setFocused(i === this.choiceIdx));
  }

  private choose(i: number): void {
    const c = this.activeChoices[i];
    if (!c) return;
    this.game.audio.playSfx('sfx_confirm');
    this.enterNode(c.next);
  }

  private advanceFromNode(): void {
    if (this.node.next) {
      this.enterNode(this.node.next);
      return;
    }
    const choices = this.availableChoices();
    if (choices.length > 0) {
      this.activeChoices = choices;
      this.choiceIdx = 0;
      this.buildChoices(choices);
      return;
    }
    this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.game.bus.emit('dialog:ended', { dialogId: this.def.id });
    const cb = this.onEnd;
    this.onEnd = undefined;
    if (this.game.scenes.top() === this) this.game.scenes.pop();
    cb?.();
  }

  update(dt: number): void {
    if (this.done) return;
    const input = this.game.input;

    // efek mengetik
    if (!this.typingDone) {
      if (this.game.scenes.top() !== this) return;
      this.charCount += dt * 55;
      if (this.charCount >= this.fullText.length) {
        this.charCount = this.fullText.length;
        this.typingDone = true;
      }
      this.bodyText.text = this.fullText.slice(0, Math.floor(this.charCount));
    }

    const showChoices = this.atLastLine() && this.typingDone && this.availableChoices().length > 0;
    if (showChoices) {
      if (!this.choicesBuilt) {
        this.activeChoices = this.availableChoices();
        this.choiceIdx = 0;
        this.buildChoices(this.activeChoices);
      }
      if (input.wasPressed('move_up')) {
        this.choiceIdx = (this.choiceIdx - 1 + this.activeChoices.length) % this.activeChoices.length;
        this.refreshChoiceFocus();
      }
      if (input.wasPressed('move_down')) {
        this.choiceIdx = (this.choiceIdx + 1) % this.activeChoices.length;
        this.refreshChoiceFocus();
      }
      if (input.wasPressed('interact')) this.choose(this.choiceIdx);
    } else if (input.wasPressed('interact')) {
      if (!this.typingDone) {
        this.charCount = this.fullText.length;
        this.typingDone = true;
        this.bodyText.text = this.fullText;
      } else if (!this.atLastLine()) {
        this.lineIdx += 1;
        this.setLine();
      } else {
        this.advanceFromNode();
      }
    }
    if (this.done) return;
    this.draw();
  }

  private draw(): void {
    const g = this.dim;
    drawDim(g, 0.35);
    const choicesShown = this.choiceButtons.length > 0;
    // ukur tinggi teks dulu supaya kotak dan pilihan tidak saling menimpa
    this.bodyText.style.wordWrapWidth = 428;
    const bodyH = Math.ceil(this.bodyText.height);
    const bodyTop = 26;
    const choicesH = choicesShown ? this.choiceButtons.length * 18 + 8 : 0;
    const boxH = choicesShown ? bodyTop + bodyH + 8 + choicesH + 12 : 82;
    const boxY = INTERNAL_H - 6 - boxH;
    const p = this.panel;
    p.clear();
    drawPanel(p, 12, boxY, INTERNAL_W - 24, boxH, { accent: true, alpha: 0.97 });
    this.speakerText.position.set(24, boxY + 8);
    this.bodyText.position.set(24, boxY + bodyTop);
    if (choicesShown) {
      const startY = boxY + bodyTop + bodyH + 8;
      this.choiceButtons.forEach((b, i) => b.position.set(25, startY + i * 18));
      this.hintText.text = '↑↓ pilih · E/Enter konfirmasi';
    } else {
      this.bodyText.style.wordWrapWidth = 428;
      this.hintText.text = this.typingDone ? 'E/Enter ▼' : '';
    }
    this.hintText.position.set(INTERNAL_W - 22, boxY + boxH - 6);
    // pindahkan pilihan ke depan setelah panel digambar ulang (panel ada di bawah teks)
    for (const b of this.choiceButtons) {
      if (b.parent === this.view) this.view.setChildIndex(b, this.view.children.length - 1);
    }
  }
}
