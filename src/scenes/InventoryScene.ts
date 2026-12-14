import { type Text } from 'pixi.js';
import type { ContentRepository } from '../content/ContentRepository';
import type { Services } from '../core/Services';
import type { Bag } from '../game/Bag';
import type { Equipment } from '../game/Equipment';
import { colors, fontSizes, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { createPanel, BagSlotView } from '../ui/primitives';
import { UiScene } from './UiScene';

export interface InventorySceneOptions {
  bag: Bag;
  equipment: Equipment;
  content: ContentRepository;
}

/**
 * S-07 Inventori. Read-only MVP panel: bag slots, equipment summary, and item
 * detail. Using/eating/cooking items is M7 content, so the campfire strip says
 * so instead of pretending to work.
 */
export class InventoryScene extends UiScene {
  readonly blocksRender = false;
  private readonly slotViews: BagSlotView[] = [];
  private readonly nameText: Text;
  private readonly descriptionText: Text;
  private readonly warningText: Text;
  private readonly metaText: Text;
  private selected = 0;

  constructor(
    services: Services,
    private readonly options: InventorySceneOptions,
  ) {
    super(services, { opaque: false, dimAlpha: 0.5 });

    const title = uiText('Tas — tekan I / Tab', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    title.position.set(24, 10);
    this.view.addChild(title);

    const body = createPanel(432, 160);
    body.position.set(24, 32);
    this.view.addChild(body);

    for (let index = 0; index < 3; index += 1) {
      const slot = new BagSlotView(40);
      slot.position.set(12 + index * 48, 12);
      this.slotViews.push(slot);
      body.addChild(slot);
    }

    const equipmentLabel = uiText('Perlengkapan', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    equipmentLabel.position.set(12, 64);
    body.addChild(equipmentLabel);

    const weapon = this.equipmentLabel('weapon');
    weapon.position.set(12, 84);
    body.addChild(weapon);
    const armor = this.equipmentLabel('armor');
    armor.position.set(12, 104);
    body.addChild(armor);

    const detail = createPanel(220, 136);
    detail.position.set(200, 12);
    body.addChild(detail);

    this.nameText = uiText('', { color: colors.metadata, size: fontSizes.meta });
    this.nameText.position.set(8, 8);
    detail.addChild(this.nameText);

    this.descriptionText = uiText('', {
      color: colors.fg,
      size: fontSizes.body,
      width: 200,
    });
    this.descriptionText.position.set(8, 28);
    detail.addChild(this.descriptionText);

    this.warningText = uiText('', {
      color: colors.danger,
      size: fontSizes.meta,
      width: 200,
    });
    this.warningText.position.set(8, 94);
    detail.addChild(this.warningText);

    this.metaText = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
      width: 200,
    });
    this.metaText.position.set(8, 112);
    detail.addChild(this.metaText);

    const campfire = createPanel(432, 48);
    campfire.position.set(24, 200);
    this.view.addChild(campfire);
    const campfireTitle = uiText('▲ Api Unggun Gua', {
      color: colors.accent,
      size: fontSizes.body,
    });
    campfireTitle.position.set(8, 7);
    campfire.addChild(campfireTitle);
    const campfireNote = uiText('Masak · Istirahat · Simpan — tersedia di M7', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    campfireNote.position.set(8, 27);
    campfire.addChild(campfireNote);

    const hint = uiText('← → pilih slot · I / TAB / ESC — tutup', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    hint.position.set(24, viewport.height - 14);
    this.view.addChild(hint);

    this.refresh();
  }

  override update(): void {
    const input = this.services.input;
    if (input?.wasPressed('move_left')) this.select(this.selected - 1);
    if (input?.wasPressed('move_right')) this.select(this.selected + 1);
    if (input?.wasPressed('bag') || this.escapePressed()) this.close();
  }

  private select(index: number): void {
    this.selected = (index + 3) % 3;
    this.services.audio?.playSfx('uiMove');
    this.refresh();
  }

  private refresh(): void {
    const slot = this.options.bag.slots[this.selected];
    for (let index = 0; index < this.slotViews.length; index += 1) {
      const entry = this.options.bag.slots[index];
      const max = entry ? this.stackMax(entry.itemId) : 1;
      this.slotViews[index]?.update(
        { empty: !entry, qty: entry?.qty ?? 0, max },
        index === this.selected,
      );
    }

    if (!slot) {
      this.nameText.text = 'Slot kosong';
      this.descriptionText.text = 'Tidak ada item di slot ini.';
      this.warningText.text = '';
      this.metaText.text = 'Tiga slot tas · M6';
      return;
    }

    try {
      const item = this.options.content.item(slot.itemId);
      this.nameText.text = item.name;
      this.descriptionText.text = item.description;
      this.warningText.text =
        item.use?.some((effect) => effect.type === 'status' && effect.id === 'poison') ?? false
          ? '⚠ Peringatan: keracunan bila mentah'
          : '';
      this.metaText.text = `Jenis: ${item.type} · Maks ${item.stackMax}`;
    } catch {
      this.nameText.text = slot.itemId;
      this.descriptionText.text = 'Data item tidak ditemukan.';
      this.warningText.text = '';
      this.metaText.text = '';
    }
  }

  private stackMax(itemId: string): number {
    try {
      return this.options.content.item(itemId).stackMax;
    } catch {
      return 1;
    }
  }

  private equipmentLabel(slot: 'weapon' | 'armor'): Text {
    const id = this.options.equipment.equippedId(slot);
    let name = '— kosong —';
    if (id) {
      try {
        name = this.options.content.equipment(id).name;
      } catch {
        name = id;
      }
    }
    return uiText(`${slot === 'weapon' ? 'Senjata' : 'Baju'}: ${name}`, {
      color: id ? colors.fg : colors.metadata,
      size: fontSizes.body,
    });
  }
}
