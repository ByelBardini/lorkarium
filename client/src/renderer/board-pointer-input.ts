import type { BoardIntentListener } from './board-renderer';
import type { BoardView } from './board-view';
import { panBy, screenToWorld, zoomAt, type Camera, type Point } from './camera';
import { endRightDrag, moveRightDrag, startRightDrag, type RightDrag } from './camera-input';
import { pointOf, type BoardPointerEvent } from './dom-input';
import type { HoveredToken, HoverReport } from './hover-report';
import { menuIntentOf, menuRouteOf, pressRouteOf } from './press-route';
import { pressPointAt } from './press-point';
import type { PressContext, PressPoint, PrimaryPress } from './primary-press';
import type { TouchGesture, TouchStep } from './touch-gesture';

const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;

/** What the pointer input reads and moves of the renderer: the last view, the camera shown (and
 *  how to apply a new one: once per frame reported), the cursor, the token under a free pointer
 *  (its name tag shown; the token answered for its card) and the hover report. */
export type BoardPointerHost = Readonly<{
  view: () => BoardView | null;
  camera: () => Camera;
  applyCamera: (next: Camera) => void;
  showCursor: () => void;
  hoveredTokenAt: (world: Point) => HoveredToken | null;
  hover: Pick<HoverReport, 'moved'>;
  onIntent: BoardIntentListener;
}>;

/** The press the primary button (or the single finger) drives. */
export type BoardPress = Pick<PrimaryPress, 'down' | 'move' | 'up' | 'pointerMoved' | 'abandon'>;

// The single finger's press: the last point it gave, and whether it is the plain pointer of a
// tool (the Régua), whose release the store waits for.
type FingerPress = Readonly<{ last: PressPoint; plain: boolean }>;

/** The pointer events of the canvas, as the board reads them: the mouse and the pen as always
 *  (right button pans, a short right click opens the menu, the primary goes to the press), a
 *  finger through the `TouchGesture` (one finger is the tool, or the camera in Selecionar on the
 *  empty board; two are pan and pinch). No DOM: it gets the fields of each event.
 *
 *  Example: `canvas.addEventListener('pointerdown', (event) => input.down(event))` */
export class BoardPointerInput {
  private rightDrag: RightDrag | null = null;
  private fingerPress: FingerPress | null = null;

  constructor(
    private readonly press: BoardPress,
    private readonly touch: TouchGesture,
    private readonly host: BoardPointerHost,
  ) {}

  /** Whether the right button is moving the camera now (the cursor shows it). */
  panning(): boolean {
    return this.rightDrag?.panning ?? false;
  }

  /** Another scene on the canvas: the right drag and the finger's press are forgotten. */
  reset(): void {
    this.rightDrag = null;
    this.fingerPress = null;
  }

  down(event: BoardPointerEvent): void {
    if (event.pointerType === 'touch') return this.fingerDown(event);
    if (event.button === SECONDARY_BUTTON) this.rightDrag = startRightDrag(pointOf(event));
    if (event.button !== PRIMARY_BUTTON) return;
    this.press.down(this.context(), this.pointOf(event));
  }

  move(event: BoardPointerEvent): void {
    if (event.pointerType === 'touch') return this.fingerMove(event);
    if (this.rightDrag) return this.dragRight(event);
    const at = this.pointOf(event);
    if (this.press.move(this.context(), at)) return;
    const pressed = event.buttons !== 0;
    const token = pressed ? null : this.host.hoveredTokenAt(at.world);
    this.host.hover.moved({ cell: at.cell, pressed, token });
    this.press.pointerMoved(this.context(), at);
  }

  up(event: BoardPointerEvent): void {
    if (event.pointerType === 'touch') return this.fingerUp(event);
    if (event.button === SECONDARY_BUTTON) return this.endRightClick(event);
    if (event.button !== PRIMARY_BUTTON) return;
    this.press.up(this.context(), this.pointOf(event));
  }

  /** `pointercancel`: the browser took the pointer, so nothing it started is confirmed. */
  cancel(event: BoardPointerEvent): void {
    if (event.pointerType === 'touch') return this.follow(this.touch.cancel(event.pointerId));
    this.rightDrag = null;
    this.host.showCursor();
    this.press.abandon();
  }

  private fingerDown(event: BoardPointerEvent): void {
    const at = this.pointOf(event);
    const view = this.host.view();
    const route = view ? pressRouteOf(view, at.world, this.host.camera().zoom).kind : 'pointer';
    const singleFingerPans = view?.tool === 'select' && route === 'marquee';
    const step = this.touch.down(event.pointerId, at.screen, { singleFingerPans });
    if (step.kind !== 'single') return this.follow(step);
    this.press.down(this.context(), at);
    this.fingerPress = { last: at, plain: route === 'pointer' };
  }

  // A finger only reports the cell it is over: no name tag and no card under a finger.
  private fingerMove(event: BoardPointerEvent): void {
    const step = this.touch.move(event.pointerId, pointOf(event));
    if (step.kind !== 'single') return this.follow(step);
    const at = this.pointOf(event);
    if (this.fingerPress) this.fingerPress = { ...this.fingerPress, last: at };
    if (this.press.move(this.context(), at)) return;
    this.host.hover.moved({ cell: at.cell, pressed: true, token: null });
    this.press.pointerMoved(this.context(), at);
  }

  private fingerUp(event: BoardPointerEvent): void {
    const step = this.touch.up(event.pointerId);
    if (step.kind !== 'single') return this.follow(step);
    this.fingerPress = null;
    this.press.up(this.context(), this.pointOf(event));
  }

  // A `single` step is handled where it happens; the others are the same for every event.
  private follow(step: TouchStep): void {
    if (step.kind === 'cancelSingle') return this.abandonFinger();
    if (step.kind !== 'camera') return;
    this.abandonFinger();
    const panned = panBy(this.host.camera(), step.dx, step.dy);
    this.host.applyCamera(zoomAt(panned, step.factor, step.at));
  }

  // The finger's press is dropped whole; a plain pointer still gets its release, or the Régua
  // would stay measuring until the next press.
  private abandonFinger(): void {
    const finger = this.fingerPress;
    if (!finger) return;
    this.fingerPress = null;
    this.press.abandon();
    if (finger.plain) this.host.onIntent({ kind: 'pointerUp', cell: finger.last.cell });
  }

  private dragRight(event: BoardPointerEvent): void {
    if (!this.rightDrag) return;
    const { drag, pan } = moveRightDrag(this.rightDrag, pointOf(event));
    this.rightDrag = drag;
    if (!pan) return;
    this.host.applyCamera(panBy(this.host.camera(), pan.dx, pan.dy));
    this.host.showCursor();
  }

  // Dragged, the right button moved the camera; a short click asks for the menu under it.
  private endRightClick(event: BoardPointerEvent): void {
    const drag = this.rightDrag;
    this.rightDrag = null;
    this.host.showCursor();
    const view = this.host.view();
    if (!drag || !view || endRightDrag(drag) !== 'context') return;
    const camera = this.host.camera();
    const menu = menuRouteOf(view, screenToWorld(camera, pointOf(event)), camera.zoom);
    const intent = menuIntentOf(menu, { x: event.clientX, y: event.clientY });
    if (intent) this.host.onIntent(intent);
  }

  private context(): PressContext {
    return { view: this.host.view(), zoom: this.host.camera().zoom };
  }

  private pointOf(event: BoardPointerEvent): PressPoint {
    return pressPointAt(event, this.host.camera(), this.host.view()?.grid.cells ?? null);
  }
}
