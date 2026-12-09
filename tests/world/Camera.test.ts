import { describe, expect, it } from 'vitest';
import { Camera } from '../../src/world/Camera';

describe('Camera', () => {
  it('follows a target while clamping to the map boundaries and rounding pixels', () => {
    const camera = new Camera(1600, 900, 480, 270);

    expect(camera.follow(240.6, 135.4)).toEqual({ x: 1, y: 0 });
    expect(camera.follow(20, 20)).toEqual({ x: 0, y: 0 });
    expect(camera.follow(800, 20)).toEqual({ x: 560, y: 0 });
    expect(camera.follow(800, 880)).toEqual({ x: 560, y: 630 });
    expect(camera.follow(20, 450)).toEqual({ x: 0, y: 315 });
    expect(camera.follow(1580, 450)).toEqual({ x: 1120, y: 315 });
    expect(camera.follow(1580, 880)).toEqual({ x: 1120, y: 630 });
  });

  it('centers maps smaller than the viewport without exposing overscroll', () => {
    const camera = new Camera(320, 200, 480, 270);

    expect(camera.follow(160, 100)).toEqual({ x: -80, y: -35 });
  });

  it('smooths toward the target deterministically when a smoothing rate is supplied', () => {
    const camera = new Camera(1600, 900, 480, 270, 4);

    expect(camera.follow(480, 270, 0.25)).toEqual({ x: 152, y: 85 });
    expect(camera.follow(480, 270, 0.25)).toEqual({ x: 208, y: 117 });

    const closeCamera = new Camera(1600, 900, 480, 270, 0.1);
    closeCamera.follow(241, 136, 0.01);
    for (let i = 0; i < 1000; i += 1) closeCamera.follow(241, 136, 0.01);

    expect(closeCamera.position).toEqual({ x: 1, y: 1 });
  });
});
