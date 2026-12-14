import type { Text } from 'pixi.js';
import type { Services } from '../core/Services';
import { INPUT_ACTIONS, type InputAction } from '../input/bindings';
import { actionLabel, bindingLabel } from '../input/keyLabels';
import type { KeyCapture } from '../input/KeyboardInputAdapter';
import { SettingsStore } from '../save/SettingsStore';
import { colors, fontSizes, fonts, viewport } from '../ui/tokens';
import { uiText } from '../ui/text';
import {
  KeybindRowView,
  SliderView,
  ToggleView,
  UiButton,
  createPanel,
} from '../ui/primitives';
import { UiScene } from './UiScene';

export interface FullscreenController {
  isActive(): boolean;
  toggle(): void;
}

export interface SettingsSceneOptions {
  /** Browser key-capture adapter; remapping is disabled without one. */
  keyCapture?: KeyCapture;
  fullscreen?: FullscreenController;
}

const MUSIC_ROW = 0;
const SFX_ROW = 1;
const FULLSCREEN_ROW = 2;
const SHAKE_ROW = 3;
const KEYBIND_ROW_START = 4;
const RESET_ROW = KEYBIND_ROW_START + INPUT_ACTIONS.length;
const ROW_COUNT = RESET_ROW + 1;
const COLUMN_X = [24, 246] as const;
const KEYBIND_ROW_HEIGHT = 20;
const KEYBIND_ROW_GAP = 0;
const VOLUME_STEP = 5;

/**
 * S-10 Pengaturan. Music/SFX sliders, fullscreen and reduce-shake toggles, a
 * two-column keybind grid, and reset. Settings persist under `atp:settings`,
 * separately from save slots (ARCHITECT §14.2). Key conflicts are refused and
 * explained on screen instead of silently overwriting another action.
 */
export class SettingsScene extends UiScene {
  readonly blocksRender = true;
  private readonly settings: SettingsStore;
  private readonly sliders: SliderView[] = [];
  private readonly toggles: ToggleView[] = [];
  private readonly keybindRows = new Map<InputAction, KeybindRowView>();
  private readonly resetButton: UiButton;
  private readonly notice: Text;
  private focusIndex = 0;
  private listeningAction: InputAction | undefined;
  private conflictAction: InputAction | undefined;
  private alive = true;

  constructor(
    services: Services,
    private readonly options: SettingsSceneOptions = {},
  ) {
    super(services);
    this.settings = services.settings ?? new SettingsStore();

    const title = uiText('Pengaturan', {
      color: colors.accent,
      size: fontSizes.display,
      font: fonts.display,
    });
    title.position.set(24, 4);
    this.view.addChild(title);

    for (let index = 0; index < 2; index += 1) {
      const slider = new SliderView(432);
      slider.position.set(24, 30 + index * 24);
      this.sliders.push(slider);
      this.view.addChild(slider);
    }

    const toggleRow = createPanel(432, 26);
    toggleRow.position.set(24, 78);
    this.view.addChild(toggleRow);
    for (let index = 0; index < 2; index += 1) {
      const toggle = new ToggleView(210);
      toggle.position.set(index === 0 ? 0 : 222, 0);
      this.toggles.push(toggle);
      toggleRow.addChild(toggle);
    }

    for (let index = 0; index < INPUT_ACTIONS.length; index += 1) {
      const action = INPUT_ACTIONS[index]!;
      const row = new KeybindRowView(210, KEYBIND_ROW_HEIGHT);
      const column = index % 2;
      const line = Math.floor(index / 2);
      row.position.set(
        COLUMN_X[column]!,
        106 + line * (KEYBIND_ROW_HEIGHT + KEYBIND_ROW_GAP),
      );
      this.keybindRows.set(action, row);
      this.view.addChild(row);
    }

    this.resetButton = new UiButton({
      label: 'Reset Defaults',
      width: 432,
      height: 24,
      variant: 'danger',
      onActivate: () => this.resetDefaults(),
      onHover: () => this.focusRow(RESET_ROW),
    });
    this.resetButton.position.set(24, 230);
    this.view.addChild(this.resetButton);

    this.notice = uiText('', {
      color: colors.metadata,
      size: fontSizes.meta,
      width: 432,
    });
    this.notice.position.set(24, 254);
    this.view.addChild(this.notice);

    this.setNotice('↑↓ pilih · ←→ ubah · ENTER ubah kontrol · ESC tutup');
    this.refresh();
  }

  override update(): void {
    const input = this.services.input;
    if (this.listeningAction) return; // Raw capture resolves asynchronously.
    if (this.escapePressed()) {
      this.close();
      return;
    }
    if (input?.wasPressed('move_up')) this.focusRow(this.focusIndex - 1);
    if (input?.wasPressed('move_down')) this.focusRow(this.focusIndex + 1);

    const adjust = input?.wasPressed('move_left') ? -1 : input?.wasPressed('move_right') ? 1 : 0;
    if (adjust !== 0) this.adjust(adjust);
    if (input?.wasPressed('interact')) this.activate();
  }

  override exit(): void {
    this.alive = false;
    this.options.keyCapture?.cancelKeyCapture();
    super.exit();
  }

  /** Focus row index, exposed for tests. */
  get focusedRow(): number {
    return this.focusIndex;
  }

  private adjust(direction: number): void {
    if (this.focusIndex === MUSIC_ROW || this.focusIndex === SFX_ROW) {
      const current =
        this.focusIndex === MUSIC_ROW
          ? this.settings.get().musicVolume
          : this.settings.get().sfxVolume;
      const next = clamp(current + direction * VOLUME_STEP, 0, 100);
      if (this.focusIndex === MUSIC_ROW) {
        this.settings.setMusicVolume(next);
        this.services.audio?.setMusicVolume(next);
      } else {
        this.settings.setSfxVolume(next);
        this.services.audio?.setSfxVolume(next);
      }
      this.services.audio?.playSfx('uiMove');
      this.refresh();
      return;
    }
    if (this.focusIndex === SHAKE_ROW) {
      this.settings.setReduceScreenShake(!this.settings.get().reduceScreenShake);
      this.services.audio?.playSfx('uiMove');
      this.refresh();
      return;
    }
    if (this.focusIndex === FULLSCREEN_ROW) {
      this.toggleFullscreen();
      return;
    }
    const action = this.actionForRow(this.focusIndex);
    if (action) this.startListening(action);
  }

  private activate(): void {
    if (this.focusIndex === SHAKE_ROW) {
      this.settings.setReduceScreenShake(!this.settings.get().reduceScreenShake);
      this.services.audio?.playSfx('uiConfirm');
      this.refresh();
      return;
    }
    if (this.focusIndex === FULLSCREEN_ROW) {
      this.toggleFullscreen();
      return;
    }
    const action = this.actionForRow(this.focusIndex);
    if (action) {
      this.startListening(action);
      return;
    }
    if (this.focusIndex === RESET_ROW) this.resetDefaults();
  }

  private startListening(action: InputAction): void {
    const capture = this.options.keyCapture;
    this.conflictAction = undefined;
    if (!capture) {
      this.setNotice('Remap kontrol memerlukan browser.');
      this.refresh();
      return;
    }
    this.listeningAction = action;
    this.setNotice('Tekan tombol… (Esc batal)');
    this.refresh();
    void capture.captureNextKey().then((code) => {
      if (!this.alive) return;
      this.finishListening(action, code);
    });
  }

  private finishListening(action: InputAction, code: string): void {
    this.listeningAction = undefined;
    if (code === 'Escape') {
      this.releaseConflict();
      this.setNotice('Remap dibatalkan.');
      this.refresh();
      return;
    }
    const result = this.settings.setBinding(action, [code]);
    if (!result.ok) {
      this.conflictAction = action;
      this.setNotice(
        result.conflict
          ? `Sudah dipakai: ${actionLabel(result.conflict)}`
          : 'Tombol itu tidak bisa dipakai.',
        true,
      );
      this.refresh();
      return;
    }
    this.releaseConflict();
    this.applyBindings();
    this.setNotice(`Kontrol ${actionLabel(action)} → ${bindingLabel([code])}`);
    this.refresh();
  }

  private toggleFullscreen(): void {
    const fullscreen = this.options.fullscreen;
    if (!fullscreen) {
      this.setNotice('Layar penuh tidak tersedia di lingkungan ini.');
      return;
    }
    try {
      fullscreen.toggle();
      this.services.audio?.playSfx('uiConfirm');
    } catch {
      this.setNotice('Layar penuh ditolak browser.');
    }
    this.refresh();
  }

  private resetDefaults(): void {
    const defaults = this.settings.reset();
    this.applyBindings();
    this.services.audio?.setMusicVolume(defaults.musicVolume);
    this.services.audio?.setSfxVolume(defaults.sfxVolume);
    this.releaseConflict();
    this.setNotice('Pengaturan dikembalikan ke default.');
    this.services.audio?.playSfx('uiConfirm');
    this.refresh();
  }

  private applyBindings(): void {
    try {
      this.services.input?.replaceBindings(this.settings.get().bindings);
    } catch {
      // Sanitized settings never conflict; guard anyway so the panel stays open.
      this.setNotice('Kontrol bentrok — default dipakai.', true);
    }
  }

  private focusRow(index: number): void {
    this.focusIndex = (index + ROW_COUNT) % ROW_COUNT;
    this.services.audio?.playSfx('uiMove');
    this.refresh();
  }

  private actionForRow(index: number): InputAction | undefined {
    const offset = index - KEYBIND_ROW_START;
    if (offset < 0 || offset >= INPUT_ACTIONS.length) return undefined;
    return INPUT_ACTIONS[offset];
  }

  private releaseConflict(): void {
    this.conflictAction = undefined;
  }

  private setNotice(message: string, danger = false): void {
    this.notice.text = message;
    this.notice.style.fill = danger ? colors.danger : colors.metadata;
  }

  private refresh(): void {
    const settings = this.settings.get();
    this.sliders[0]?.update({
      label: 'Volume Musik',
      value: settings.musicVolume,
      focused: this.focusIndex === MUSIC_ROW,
    });
    this.sliders[1]?.update({
      label: 'Volume SFX',
      value: settings.sfxVolume,
      focused: this.focusIndex === SFX_ROW,
    });
    this.toggles[0]?.update({
      label: 'Layar Penuh',
      on: this.fullscreenActive(),
      focused: this.focusIndex === FULLSCREEN_ROW,
    });
    this.toggles[1]?.update({
      label: 'Kurangi Guncangan',
      on: settings.reduceScreenShake,
      focused: this.focusIndex === SHAKE_ROW,
    });

    INPUT_ACTIONS.forEach((action, index) => {
      const row = this.keybindRows.get(action);
      if (!row) return;
      const listening = this.listeningAction === action;
      row.update({
        action: actionLabel(action),
        key: bindingLabel(settings.bindings[action]),
        mode: listening
          ? 'listening'
          : this.conflictAction === action
            ? 'conflict'
            : 'default',
        focused: this.focusIndex === KEYBIND_ROW_START + index,
      });
    });

    this.resetButton.setVariant(this.focusIndex === RESET_ROW ? 'focus' : 'danger');
  }

  private fullscreenActive(): boolean {
    try {
      return this.options.fullscreen?.isActive() ?? false;
    } catch {
      return false;
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Keeps the settings screen from ever rendering outside the viewport. */
export const SETTINGS_LAYOUT = {
  width: viewport.width,
  height: viewport.height,
  resetRow: RESET_ROW,
} as const;
