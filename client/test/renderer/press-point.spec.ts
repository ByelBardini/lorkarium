import { cell } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { pressPointAt, type PointerFields } from '@/renderer/press-point';

const SCENE = { widthCells: 10, heightCells: 10 };
const PLAIN: PointerFields = {
  offsetX: 0,
  offsetY: 0,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  timeStamp: 0,
};

describe('pressPointAt', () => {
  it('maps the screen point through the camera to the world and the cell under it', () => {
    const camera = { offsetX: 100, offsetY: 50, zoom: 2 };

    const point = pressPointAt({ ...PLAIN, offsetX: 260, offsetY: 210 }, camera, SCENE);

    expect(point.screen).toEqual({ x: 260, y: 210 });
    expect(point.world).toEqual({ x: 80, y: 80 });
    expect(point.cell).toEqual(cell(1, 1));
  });

  it('keeps the modifier keys and the time of the event', () => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };
    const event = { ...PLAIN, shiftKey: true, metaKey: true, timeStamp: 1234 };

    const point = pressPointAt(event, camera, SCENE);

    expect(point).toMatchObject({ shiftKey: true, altKey: false, metaKey: true, time: 1234 });
  });

  it('no cell off the scene or before the first view', () => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };

    expect(pressPointAt({ ...PLAIN, offsetX: -5 }, camera, SCENE).cell).toBeNull();
    expect(pressPointAt(PLAIN, camera, null).cell).toBeNull();
  });
});
