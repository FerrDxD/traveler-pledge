import type { Text } from 'pixi.js';
import type { Services } from '../core/Services';
import type { SaveData } from '../save/schema';
import type { SaveService } from '../save/SaveService';
import type { SaveSummary } from '../save/SaveRepository';
import { SAVE_SLOT_COUNT, summarizeSave } from '../save/LocalSaveRepository';
import { colors, fontSizes, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { createPanel, UiButton } from '../ui/primitives';
import { UiScene } from './UiScene';

export interface SaveSlotsSceneOptions {
  save: SaveService;
  /** Provides the save payload for the selected slot; null disables saving. */
  buildSave: () => SaveData | null;
  /**
   * Starts the game from the save in the chosen slot. Loading into a live world
   * is wired later; until then the load buttons stay disabled and say so.
   */
  onLoad?: (slot: number, data: SaveData) => void;
  /** Slot autosave writes to, shown so the player knows what will be overwritten. */
  autosaveSlot?: number;
  /** Called after a successful manual save/import so autosave follows the player. */
  onSlotUsed?: (slot: number) => void;
}

const SLOT_X = [24, 180, 336] as const;
const CARD_WIDTH = 144;
const CARD_HEIGHT = 116;

/**
 * S-09 Simpan / Muat. Three slot cards with summaries, per-slot save/delete,
 * and a load button that is disabled while a slot is empty. Corrupt slots read
 * as "rusak" instead of pretending to be progress.
 */
export class SaveSlotsScene extends UiScene {
  readonly blocksRender = false;

  /** Resolves once the first summary listing has rendered. */
  readonly ready: Promise<void>;

  private readonly save: SaveService;
  private readonly options: SaveSlotsSceneOptions;
  private readonly detailText: Text;
  private readonly hintText: Text;
  private readonly saveButtons: (UiButton | null)[] = [];
  private readonly deleteButtons: (UiButton | null)[] = [];
  private readonly loadButtons: (UiButton | null)[] = [];
  private readonly exportButtons: (UiButton | null)[] = [];
  private readonly importButtons: (UiButton | null)[] = [];
  private readonly cards: Text[] = [];
  private selected = 0;
  private summaries: (SaveSummary | null)[] = [];

  constructor(services: Services, options: SaveSlotsSceneOptions) {
    super(services, { opaque: false, dimAlpha: 0.62 });
    this.save = options.save;
    this.options = options;

    const title = uiText('Simpan / Muat', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    title.position.set(24, 10);
    this.view.addChild(title);

    for (let slot = 0; slot < SAVE_SLOT_COUNT; slot += 1) {
      const x = SLOT_X[slot] ?? 24;
      const card = createPanel(CARD_WIDTH, CARD_HEIGHT);
      card.position.set(x, 32);
      this.view.addChild(card);

      const heading = uiText(`Slot ${slot + 1}`, {
        color: colors.metadata,
        size: fontSizes.meta,
      });
      heading.position.set(x + 8, 40);
      this.view.addChild(heading);

      const body = uiText('', {
        color: colors.fg,
        size: fontSizes.meta,
        width: CARD_WIDTH - 16,
      });
      body.position.set(x + 8, 58);
      this.cards.push(body);
      this.view.addChild(body);

      const saveButton = new UiButton({
        label: 'Simpan',
        width: CARD_WIDTH - 16,
        height: 20,
        onActivate: () => void this.writeSlot(slot),
      });
      saveButton.position.set(x + 8, 104);
      this.saveButtons.push(saveButton);
      this.view.addChild(saveButton);

      const deleteButton = new UiButton({
        label: 'Hapus',
        width: (CARD_WIDTH - 16) / 2 - 4,
        height: 20,
        variant: 'danger',
        onActivate: () => void this.deleteSlot(slot),
      });
      deleteButton.position.set(x + 8, 126);
      this.deleteButtons.push(deleteButton);
      this.view.addChild(deleteButton);

      const loadButton = new UiButton({
        label: 'Muat',
        width: (CARD_WIDTH - 16) / 2 - 4,
        height: 20,
        onActivate: () => void this.loadSlot(slot),
      });
      loadButton.position.set(x + 8 + (CARD_WIDTH - 16) / 2 + 4, 126);
      this.loadButtons.push(loadButton);
      this.view.addChild(loadButton);

      const exportButton = new UiButton({
        label: 'Ekspor',
        width: (CARD_WIDTH - 16) / 2 - 4,
        height: 20,
        onActivate: () => void this.exportSlot(slot),
      });
      exportButton.position.set(x + 8, 150);
      this.exportButtons.push(exportButton);
      this.view.addChild(exportButton);

      const importButton = new UiButton({
        label: 'Impor',
        width: (CARD_WIDTH - 16) / 2 - 4,
        height: 20,
        onActivate: () => void this.importSlot(slot),
      });
      importButton.position.set(x + 8 + (CARD_WIDTH - 16) / 2 + 4, 150);
      this.importButtons.push(importButton);
      this.view.addChild(importButton);
    }

    this.detailText = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
      width: 432,
    });
    this.detailText.position.set(24, 168);
    this.view.addChild(this.detailText);

    this.hintText = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    this.hintText.position.set(24, viewport.height - 14);
    this.view.addChild(this.hintText);

    this.ready = this.refresh();
  }

  /** Writes the selected slot from `options.buildSave()`; used by ENTER. */
  async saveSelectedSlot(): Promise<void> {
    await this.writeSlot(this.selected);
  }

  private get selectedSummary(): SaveSummary | null {
    return this.summaries[this.selected] ?? null;
  }

  override update(): void {
    const input = this.services.input;
    if (input?.wasPressed('move_left')) this.select(this.selected - 1);
    if (input?.wasPressed('move_right')) this.select(this.selected + 1);
    if (input?.wasPressed('interact')) {
      if (this.selectedSummary) this.loadSlot(this.selected);
      else void this.writeSlot(this.selected);
    }
    if (this.escapePressed()) this.close();
  }

  private select(index: number): void {
    const next = (index + SAVE_SLOT_COUNT) % SAVE_SLOT_COUNT;
    if (next === this.selected) return;
    this.selected = next;
    this.services.audio?.playSfx('uiMove');
    this.refreshFocus();
  }

  private async refresh(): Promise<void> {
    this.summaries = await this.save.list();
    this.summaries.forEach((summary, slot) => {
      const card = this.cards[slot];
      if (!card) return;
      card.text = summary
        ? `Lvl ${summary.level} · ${Math.round(summary.playTimeSec / 60)} mnt\n${formatTime(summary.savedAt)}`
        : '— Slot kosong —';
    });
    this.refreshFocus();
  }

  private refreshFocus(): void {
    const loadEnabled = this.options.onLoad !== undefined;
    const autosaveSlot = this.options.autosaveSlot;
    this.hintText.text = [
      '← → pilih slot · ENTER simpan · ESC tutup',
      loadEnabled
        ? undefined
        : 'Muat menyusul (M7.6)',
      autosaveSlot === undefined
        ? undefined
        : `Autosave (pindah area / api unggun) → Slot ${autosaveSlot + 1}`,
    ]
      .filter(Boolean)
      .join('  ·  ');
    this.cards.forEach((_, slot) => {
      this.saveButtons[slot]?.setVariant(slot === this.selected ? 'focus' : 'default');
      this.deleteButtons[slot]?.setVariant('danger');
      const filled = this.summaries[slot] !== null;
      this.loadButtons[slot]?.setVariant(filled && loadEnabled ? 'default' : 'disabled');
    });
    const summary = this.selectedSummary;
    this.detailText.text = summary
      ? `Slot ${this.selected + 1}: area ${summary.areaId} · level ${summary.level}`
      : `Slot ${this.selected + 1} kosong — ENTER untuk menyimpan di sini.`;
  }

  private async writeSlot(slot: number): Promise<void> {
    const data = this.options.buildSave();
    if (!data) {
      this.detailText.text = 'Belum ada state game untuk disimpan.';
      return;
    }
    const summary = await this.save.write(slot, data);
    this.summaries[slot] = summary;
    this.refreshFocus();
    const card = this.cards[slot];
    if (card && summary) {
      card.text = `Lvl ${summary.level} · ${Math.round(summary.playTimeSec / 60)} mnt\n${formatTime(summary.savedAt)}`;
    }
    this.detailText.text = summary ? 'Permainan disimpan.' : 'Gagal menyimpan.';
    this.services.audio?.playSfx(summary ? 'save' : 'uiConfirm');
    if (summary) this.options.onSlotUsed?.(slot);
  }

  private async deleteSlot(slot: number): Promise<void> {
    const ok = await this.save.remove(slot);
    this.summaries[slot] = null;
    const card = this.cards[slot];
    if (card) card.text = '— Slot kosong —';
    this.refreshFocus();
    this.detailText.text = ok ? 'Slot dikosongkan.' : 'Gagal menghapus slot.';
  }

  private async loadSlot(slot: number): Promise<void> {
    if (!this.options.onLoad) {
      this.detailText.text = 'Muat menyusul di M7.6.';
      return;
    }
    const data = await this.save.load(slot);
    if (!data) {
      this.detailText.text = 'Slot rusak atau kosong — muat dibatalkan.';
      return;
    }
    this.options.onLoad(slot, data);
  }

  /** Downloads the slot's save as a JSON file. */
  async exportSlot(slot: number): Promise<boolean> {
    const started = await this.save.exportToFile(slot);
    if (!started) {
      this.detailText.text =
        this.summaries[slot] === null
          ? `Slot ${slot + 1} kosong — tidak ada yang diekspor.`
          : 'Ekspor gagal di browser ini.';
      return false;
    }
    this.detailText.text = 'Save diekspor.';
    this.services.audio?.playSfx('save');
    return true;
  }

  /** Imports a JSON file into the slot; an invalid file changes nothing. */
  async importSlot(slot: number): Promise<boolean> {
    const imported = await this.save.importFromFile(slot);
    if (!imported) {
      this.detailText.text = 'Berkas bukan save yang valid — slot tidak diubah.';
      return false;
    }
    this.summaries[slot] = summarizeSave(imported, slot);
    const card = this.cards[slot];
    if (card) {
      card.text = `Lvl ${imported.player.level} · ${Math.round(imported.meta.playTimeSec / 60)} mnt\n${formatTime(imported.meta.savedAt)}`;
    }
    this.refreshFocus();
    this.detailText.text = 'Save diimpor.';
    this.services.audio?.playSfx('save');
    this.options.onSlotUsed?.(slot);
    return true;
  }
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit' });
}