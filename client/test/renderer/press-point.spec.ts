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
  pointerType: 'mouse',
  clientX: 0,
  clientY: 0,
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

  it.each(['touch', 'pen', 'mouse'] as const)('a %s press says so', (pointerType) => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };

    expect(pressPointAt({ ...PLAIN, pointerType }, camera, SCENE).pointer).toBe(pointerType);
  });

  it('a pointer type the board does not know counts as the mouse', () => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };

    expect(pressPointAt({ ...PLAIN, pointerType: '' }, camera, SCENE).pointer).toBe('mouse');
  });

  // The menu a hold opens is anchored in the page, not on the board.
  it('keeps the point in the page apart from the point on the board', () => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };
    const event = { ...PLAIN, offsetX: 20, offsetY: 30, clientX: 320, clientY: 230 };

    expect(pressPointAt(event, camera, SCENE).page).toEqual({ x: 320, y: 230 });
  });

  it('no cell off the scene or before the first view', () => {
    const camera = { offsetX: 0, offsetY: 0, zoom: 1 };

    expect(pressPointAt({ ...PLAIN, offsetX: -5 }, camera, SCENE).cell).toBeNull();
    expect(pressPointAt(PLAIN, camera, null).cell).toBeNull();
  });
});
