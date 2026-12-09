import { Container, Graphics, Text } from 'pixi.js';
import type { Services } from '../core/Services';
import { ScaffoldScene } from './ScaffoldScene';

const PREVIEW_SCALE = 2;
const TILE_SIZE = 16;

function addLabel(view: Container, text: string, x: number, y: number): void {
  const label = new Text({
    text,
    style: { fill: 0xc8c0b4, fontFamily: 'monospace', fontSize: 8 },
  });
  label.position.set(x, y);
  view.addChild(label);
}

function addPlaceholderCharacter(view: Container): void {
  const sprite = new Graphics();
  const colors = {
    outline: 0x282431,
    skin: 0xf0bf91,
    hair: 0x765047,
    tunic: 0x547c68,
    belt: 0xd2a85c,
    trousers: 0x495266,
    boots: 0x40343a,
  };
  const pixel = (x: number, y: number, color: number): void => {
    sprite.rect(x, y, 1, 1).fill(color);
  };

  // 16x24 authored placeholder; all marks snap to the source pixel grid.
  for (let y = 2; y < 8; y++) {
    for (let x = 5; x < 11; x++) pixel(x, y, colors.outline);
  }
  for (let y = 3; y < 7; y++) {
    for (let x = 6; x < 10; x++) pixel(x, y, colors.hair);
  }
  for (let y = 5; y < 11; y++) {
    for (let x = 5; x < 11; x++) pixel(x, y, colors.outline);
  }
  for (let y = 6; y < 10; y++) {
    for (let x = 6; x < 10; x++) pixel(x, y, colors.skin);
  }
  pixel(6, 7, colors.outline);
  pixel(9, 7, colors.outline);
  for (let y = 10; y < 17; y++) {
    for (let x = 4; x < 12; x++) pixel(x, y, colors.outline);
  }
  for (let y = 11; y < 16; y++) {
    for (let x = 5; x < 11; x++) pixel(x, y, colors.tunic);
  }
  for (let x = 5; x < 11; x++) pixel(x, 15, colors.belt);
  for (let y = 17; y < 22; y++) {
    for (let x = 5; x < 11; x++) pixel(x, y, colors.outline);
  }
  for (let y = 18; y < 21; y++) {
    pixel(6, y, colors.trousers);
    pixel(9, y, colors.trousers);
  }
  for (let x = 4; x < 8; x++) pixel(x, 22, colors.boots);
  for (let x = 9; x < 13; x++) pixel(x, 22, colors.boots);

  sprite.scale.set(PREVIEW_SCALE);
  sprite.position.set(134, 153);
  view.addChild(sprite);
}

function addPlaceholderTile(view: Container): void {
  const tile = new Graphics();
  tile.rect(0, 0, TILE_SIZE, TILE_SIZE).fill(0x66845a);
  tile.rect(2, 3, 2, 1).fill(0x7f9860);
  tile.rect(10, 2, 1, 2).fill(0x7f9860);
  tile.rect(6, 10, 2, 1).fill(0x526f4e);
  tile.rect(12, 12, 2, 1).fill(0x526f4e);
  tile.rect(3, 13, 1, 1).fill(0x8d8a61);
  tile.rect(0, 0, TILE_SIZE, TILE_SIZE).stroke({ color: 0xb3a978, width: 1 });
  tile.scale.set(PREVIEW_SCALE);
  tile.position.set(278, 153);
  view.addChild(tile);
}

export class WorldScene extends ScaffoldScene {
  readonly blocksUpdate = true;
  readonly blocksRender = true;
  constructor(
    services: Services,
    private readonly openPause: () => void = () => {},
    private readonly openDialog: () => void = () => {},
    private readonly returnToMenu: () => void = () => {},
  ) {
    super(services, 'World — Scaffold', 'ESC: jeda  •  E: dialog  •  I: menu');
    addLabel(this.view, 'PROTOTIPE M0.7 — PLACEHOLDER, BUKAN ASET FINAL', 64, 66);
    addPlaceholderCharacter(this.view);
    addPlaceholderTile(this.view);
    addLabel(this.view, 'REGARA 16×24', 121, 207);
    addLabel(this.view, 'TILE 16×16', 272, 207);
  }
  override update(): void {
    if (this.services.input?.wasPressed('pause')) this.openPause();
    if (this.services.input?.wasPressed('interact')) this.openDialog();
    if (this.services.input?.wasPressed('bag')) this.returnToMenu();
  }
}
