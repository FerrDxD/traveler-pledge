export const INPUT_ACTIONS = [
  'move_up',
  'move_down',
  'move_left',
  'move_right',
  'attack',
  'dash',
  'interact',
  'use_item_1',
  'use_item_2',
  'use_item_3',
  'bag',
  'pause',
] as const;

export type InputAction = (typeof INPUT_ACTIONS)[number];

export const DEFAULT_BINDINGS: Readonly<Record<InputAction, readonly string[]>> = {
  move_up: ['KeyW', 'ArrowUp'],
  move_down: ['KeyS', 'ArrowDown'],
  move_left: ['KeyA', 'ArrowLeft'],
  move_right: ['KeyD', 'ArrowRight'],
  attack: ['KeyJ', 'KeyZ'],
  dash: ['KeyK', 'Space'],
  interact: ['KeyE', 'Enter', 'NumpadEnter'],
  use_item_1: ['Digit1'],
  use_item_2: ['Digit2'],
  use_item_3: ['Digit3'],
  bag: ['KeyI', 'Tab'],
  pause: ['Escape'],
};

export function actionForKey(
  bindings: Readonly<Record<InputAction, readonly string[]>>,
  code: string,
): InputAction | undefined {
  return INPUT_ACTIONS.find((action) => bindings[action].includes(code));
}
