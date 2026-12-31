// Pemetaan tombol default. Setiap aksi bisa di-remap lewat pengaturan.
export const INPUT_ACTIONS = [
  'move_up',
  'move_down',
  'move_left',
  'move_right',
  'attack',
  'dash',
  'skill',
  'interact',
  'use_item_1',
  'use_item_2',
  'use_item_3',
  'bag',
  'equipment',
  'skills',
  'pause',
] as const;

export type InputAction = (typeof INPUT_ACTIONS)[number];

export type Bindings = Record<InputAction, string[]>;

export function defaultBindings(): Bindings {
  return {
    move_up: ['KeyW', 'ArrowUp'],
    move_down: ['KeyS', 'ArrowDown'],
    move_left: ['KeyA', 'ArrowLeft'],
    move_right: ['KeyD', 'ArrowRight'],
    attack: ['KeyJ', 'KeyZ'],
    dash: ['KeyK', 'Space'],
    skill: ['KeyQ'],
    interact: ['KeyE', 'Enter'],
    use_item_1: ['Digit1'],
    use_item_2: ['Digit2'],
    use_item_3: ['Digit3'],
    bag: ['KeyB'],
    equipment: ['KeyI'],
    skills: ['KeyN'],
    pause: ['Escape'],
  };
}

/** Label ramah untuk kode KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[code] ?? code;
  if (code === 'Space') return 'Spasi';
  if (code === 'Escape') return 'Esc';
  if (code === 'Enter') return 'Enter';
  if (code === 'Tab') return 'Tab';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
  return code.replace('Key', '').replace('Digit', '');
}

export function actionLabel(action: InputAction): string {
  const labels: Record<InputAction, string> = {
    move_up: 'Gerak atas',
    move_down: 'Gerak bawah',
    move_left: 'Gerak kiri',
    move_right: 'Gerak kanan',
    attack: 'Serang / Parry',
    dash: 'Dash / Dodge',
    skill: 'Skill',
    interact: 'Interaksi',
    use_item_1: 'Item slot 1',
    use_item_2: 'Item slot 2',
    use_item_3: 'Item slot 3',
    bag: 'Tas',
    equipment: 'Perlengkapan',
    skills: 'Kemampuan',
    pause: 'Jeda',
  };
  return labels[action];
}
