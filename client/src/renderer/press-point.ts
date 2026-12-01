import type { SceneSize } from '@lorkarium/game-core';
import { screenToWorld, type Camera } from './camera';
import { cellAtWorld } from './grid-geometry';
import type { PressPoint } from './primary-press';

/** The fields of a pointer event the board reads (a `PointerEvent` fits). */
export type PointerFields = Readonly<
  Pick<PointerEvent, 'offsetX' | 'offsetY' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'> & {
    timeStamp: number;
  }
>;

/** Where a pointer event lands on the board: on screen, in the world through `camera`, and the
 *  cell of `scene` under it (`null` off the scene or with no scene yet).
 *
 *  Example: `press.down(context, pressPointAt(event, camera, view?.grid.cells ?? null))` */
export function pressPointAt(
  event: PointerFields,
  camera: Camera,
  scene: SceneSize | null,
): PressPoint {
  const { shiftKey, altKey, ctrlKey, metaKey, timeStamp: time } = event;
  const screen = { x: event.offsetX, y: event.offsetY };
  const world = screenToWorld(camera, screen);
  const cell = scene ? cellAtWorld(scene, world) : null;
  return { screen, world, cell, shiftKey, altKey, ctrlKey, metaKey, time };
}
