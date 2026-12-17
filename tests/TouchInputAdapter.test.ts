import { describe, it, expect } from 'vitest';
import { JOYSTICK_DEADZONE_PX, joystickActions } from '@/input/TouchInputAdapter';

describe('TouchInputAdapter joystickActions', () => {
  it('tidak menghasilkan aksi di dalam deadzone', () => {
    expect(joystickActions(0, 0)).toEqual([]);
    expect(joystickActions(JOYSTICK_DEADZONE_PX - 1, -(JOYSTICK_DEADZONE_PX - 1))).toEqual([]);
  });

  it('mendukung empat arah utama', () => {
    expect(joystickActions(-20, 0)).toEqual(['move_left']);
    expect(joystickActions(20, 0)).toEqual(['move_right']);
    expect(joystickActions(0, -20)).toEqual(['move_up']);
    expect(joystickActions(0, 20)).toEqual(['move_down']);
  });

  it('mendukung diagonal', () => {
    expect(joystickActions(-20, -20)).toEqual(['move_left', 'move_up']);
    expect(joystickActions(20, 20)).toEqual(['move_right', 'move_down']);
    expect(joystickActions(-20, 20)).toEqual(['move_left', 'move_down']);
    expect(joystickActions(20, -20)).toEqual(['move_right', 'move_up']);
  });
});
