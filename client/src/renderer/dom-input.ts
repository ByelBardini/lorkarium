import type { Point } from './camera';
import type { wheelIntent } from './camera-input';
import type { PointerFields } from './press-point';

/** What the board reads of a pointer event: where (canvas and page px), the keys, the time, what
 *  pressed (`pointerType`), which finger (`pointerId`) and which buttons. A `PointerEvent` fits.
 *
 *  Example: `input.down(event)` with the `PointerEvent` of the canvas */
export type BoardPointerEvent = PointerFields &
  Readonly<Pick<PointerEvent, 'pointerId' | 'button' | 'buttons'>>;

/** Whether the viewer asked the system for less motion: tokens jump instead of gliding. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The pointer on the canvas, in screen px from its top-left corner. */
export function pointOf(event: Readonly<Pick<PointerEvent, 'offsetX' | 'offsetY'>>): Point {
  return { x: event.offsetX, y: event.offsetY };
}

/** The fields of a wheel event that `wheelIntent` reads (without the point). */
export function wheelFields(event: WheelEvent): Omit<Parameters<typeof wheelIntent>[0], 'x' | 'y'> {
  const { deltaX, deltaY, deltaMode, ctrlKey, metaKey, shiftKey } = event;
  return { deltaX, deltaY, deltaMode, ctrlKey, metaKey, shiftKey };
}

/** Adds `listener` to `target` and answers how to take it away again.
 *
 *  Example: `disposers.push(listenTo(canvas, 'pointerdown', onDown))` */
export function listenTo<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  listener: (event: HTMLElementEventMap[K]) => void,
  options?: AddEventListenerOptions,
): () => void {
  target.addEventListener(type, listener, options);
  return () => target.removeEventListener(type, listener, options);
}
