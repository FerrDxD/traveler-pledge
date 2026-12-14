import type { Text } from 'pixi.js';
import type { ContentRepository } from '../content/ContentRepository';
import type { Services } from '../core/Services';
import type { QuestLog } from '../game/QuestLog';
import { colors, fontSizes, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import { QuestRowView, createPanel, type QuestRowModel } from '../ui/primitives';
import { UiScene } from './UiScene';

export interface QuestLogSceneOptions {
  questLog: QuestLog;
  content: ContentRepository;
}

const ROW_HEIGHT = 28;
const PREFIX: Record<QuestRowModel['mode'], string> = {
  active: 'Aktif',
  available: 'Baru',
  done: 'Selesai',
  locked: 'Terkunci',
};

/**
 * S-08 Quest Log. Rows use shape + prefix text (◇/◆/✓/⊘, Baru/Aktif/Selesai/
 * Terkunci) so state never depends on colour alone.
 */
export class QuestLogScene extends UiScene {
  readonly blocksRender = false;
  private readonly rows: QuestRowView[] = [];
  private readonly models: QuestRowModel[] = [];
  private readonly descriptions: string[] = [];
  private readonly detailText: Text;
  private selected = 0;

  constructor(
    services: Services,
    private readonly options: QuestLogSceneOptions,
  ) {
    super(services, { opaque: false, dimAlpha: 0.5 });

    const title = uiText('Quest Log', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    title.position.set(24, 10);
    this.view.addChild(title);

    const list = createPanel(432, 196);
    list.position.set(24, 30);
    this.view.addChild(list);

    const quests = this.options.content.quests();
    for (let index = 0; index < quests.length; index += 1) {
      const def = quests[index]!;
      const entry = this.options.questLog.entry(def.id);
      const mode: QuestRowModel['mode'] = entry?.completed
        ? 'done'
        : entry
          ? 'active'
          : 'available';
      const progress = entry
        ? entry.objectives
            .map((objective) => `${objective.progress}/${objective.requiredCount}`)
            .join(' ')
        : '';
      const label =
        mode === 'active' && progress
          ? `${PREFIX[mode]}: ${def.title} — ${progress}`
          : `${PREFIX[mode]}: ${def.title}`;
      const model: QuestRowModel = { mode, label, selected: index === this.selected };
      this.models.push(model);
      this.descriptions.push(def.description);
      const row = new QuestRowView(432);
      row.position.set(8, 8 + index * ROW_HEIGHT);
      row.update(model);
      this.rows.push(row);
      list.addChild(row);
    }

    this.detailText = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
      width: 408,
    });
    this.detailText.position.set(24, 234);
    this.view.addChild(this.detailText);

    const hint = uiText('↑↓ pilih · ESC — tutup', {
      color: colors.metadata,
      size: fontSizes.meta,
    });
    hint.position.set(24, viewport.height - 14);
    this.view.addChild(hint);

    this.refresh();
  }

  override update(): void {
    const input = this.services.input;
    if (input?.wasPressed('move_up')) this.select(this.selected - 1);
    if (input?.wasPressed('move_down')) this.select(this.selected + 1);
    if (this.escapePressed()) this.close();
  }

  private select(index: number): void {
    if (this.descriptions.length === 0) return;
    this.selected = (index + this.descriptions.length) % this.descriptions.length;
    this.services.audio?.playSfx('uiMove');
    this.refresh();
  }

  private refresh(): void {
    for (let index = 0; index < this.rows.length; index += 1) {
      const row = this.rows[index]!;
      const model = this.models[index]!;
      model.selected = index === this.selected;
      row.update(model);
    }
    this.detailText.text = this.descriptions[this.selected] ?? '';
  }
}
