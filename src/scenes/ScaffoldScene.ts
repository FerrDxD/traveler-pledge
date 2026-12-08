import { Container, Graphics, Text } from 'pixi.js';
import type { Scene } from '../core/Scene';
import type { Services } from '../core/Services';

export abstract class ScaffoldScene implements Scene {
  readonly view = new Container();
  abstract readonly blocksUpdate: boolean;
  abstract readonly blocksRender: boolean;

  protected constructor(
    protected readonly services: Services,
    title: string,
    subtitle: string,
  ) {
    const panel = new Graphics().rect(48, 42, 384, 186).fill({ color: 0x1b1b26 });
    this.view.addChild(panel);
    const heading = new Text({
      text: title,
      style: { fill: 0xf2eadb, fontFamily: 'sans-serif', fontSize: 24 },
    });
    heading.anchor.set(0.5);
    heading.position.set(240, 94);
    this.view.addChild(heading);
    const detail = new Text({
      text: subtitle,
      style: { fill: 0xc8c0b4, fontFamily: 'sans-serif', fontSize: 11 },
    });
    detail.anchor.set(0.5);
    detail.position.set(240, 145);
    this.view.addChild(detail);
  }

  enter(): void {}
  exit(): void {
    this.view.destroy({ children: true });
  }
  update(): void {}
  render(): void {}
}
