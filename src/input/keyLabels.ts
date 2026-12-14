import type { InputAction } from './bindings';

const SPECIAL_LABELS: Readonly<Record<string, string>> = {
  Space: 'SPASI',
  Escape: 'ESC',
  Tab: 'TAB',
  Enter: 'ENTER',
  NumpadEnter: 'ENTER',
  Backspace: 'HAPUS',
  Delete: 'DEL',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  AltLeft: 'ALT',
  AltRight: 'ALT',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};

/** Human-readable label for a KeyboardEvent.code, used by HUD prompts and remapping. */
export function keyLabel(code: string): string {
  if (!code) return '—';
  const special = SPECIAL_LABELS[code];
  if (special) return special;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6)}`;
  return code;
}

/** Renders a binding set as one short label, e.g. `W` or `W/↑`. */
export function bindingLabel(codes: readonly string[]): string {
  return codes.map(keyLabel).join('/') || '—';
}

export const ACTION_LABELS: Readonly<Record<InputAction, string>> = {
  move_up: 'Atas',
  move_down: 'Bawah',
  move_left: 'Kiri',
  move_right: 'Kanan',
  attack: 'Serang / Parry',
  dash: 'Dodge',
  interact: 'Interaksi',
  use_item_1: 'Item 1',
  use_item_2: 'Item 2',
  use_item_3: 'Item 3',
  bag: 'Tas',
  pause: 'Jeda',
};

export function actionLabel(action: InputAction): string {
  return ACTION_LABELS[action];
}
