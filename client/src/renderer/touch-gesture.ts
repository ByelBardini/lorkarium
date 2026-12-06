import type { Point } from './camera';
import { moveRightDrag, startRightDrag, type RightDrag } from './camera-input';

/** What one touch event means for the board: nothing, a point for the tool of the single finger,
 *  the end of that finger's gesture (like Esc), or a camera move — pan by `dx`/`dy` (screen px)
 *  then zoom by `factor` at `at`. A `camera` step also ends the single finger's gesture when it
 *  became a pan, so the press that finger started is dropped. */
export type TouchStep =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'single'; at: Point }>
  | Readonly<{ kind: 'cancelSingle' }>
  | Readonly<{ kind: 'camera'; dx: number; dy: number; factor: number; at: Point }>;

/** How the first finger is read: in Selecionar on the empty board, dragging it moves the view. */
export type FingerOptions = Readonly<{ singleFingerPans: boolean }>;

// One finger: its point goes to the tool, or, past 4 px when it pans, to the camera.
type Single = Readonly<{ id: number; last: Point; pan: RightDrag | null }>;

type Pinch = Readonly<{ kind: 'pinch'; first: number; second: number }>;

type Phase =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'single'; finger: Single }>
  | Pinch
  // A finger of the pinch is out: the camera waits until every finger is.
  | Readonly<{ kind: 'draining' }>;

const NONE: TouchStep = { kind: 'none' };

/** The fingers on the board by `pointerId`: one finger is the tool's (or the camera's, where it
 *  pans), two are the camera — pan and pinch at their midpoint. Pure: no DOM and no clock.
 *
 *  Example: `const step = touch.down(event.pointerId, point, { singleFingerPans: true })` */
export class TouchGesture {
  private readonly fingers = new Map<number, Point>();
  private phase: Phase = { kind: 'idle' };

  down(id: number, at: Point, options: FingerOptions): TouchStep {
    const count = this.fingers.size;
    this.fingers.set(id, at);
    if (count === 0) return this.startSingle(id, at, options);
    if (this.phase.kind !== 'single') return NONE;
    const stillTheTools = this.phase.finger.pan?.panning !== true;
    this.phase = { kind: 'pinch', first: this.phase.finger.id, second: id };
    return stillTheTools ? { kind: 'cancelSingle' } : NONE;
  }

  move(id: number, at: Point): TouchStep {
    const before = this.fingers.get(id);
    if (!before) return NONE;
    this.fingers.set(id, at);
    if (this.phase.kind === 'single' && this.phase.finger.id === id) return this.moveSingle(at);
    if (this.phase.kind !== 'pinch') return NONE;
    return this.movePinch(this.phase, id, before);
  }

  up(id: number): TouchStep {
    return this.lift(id, false);
  }

  /** `pointercancel`: like lifting the finger, but a tool gesture is cancelled, never released. */
  cancel(id: number): TouchStep {
    return this.lift(id, true);
  }

  private startSingle(id: number, at: Point, options: FingerOptions): TouchStep {
    const pan = options.singleFingerPans ? startRightDrag(at) : null;
    this.phase = { kind: 'single', finger: { id, last: at, pan } };
    return { kind: 'single', at };
  }

  private moveSingle(at: Point): TouchStep {
    if (this.phase.kind !== 'single') return NONE;
    const { finger } = this.phase;
    if (!finger.pan) return this.keepSingle({ ...finger, last: at }, at);
    const { drag, pan } = moveRightDrag(finger.pan, at);
    this.phase = { kind: 'single', finger: { ...finger, last: at, pan: drag } };
    if (!pan) return { kind: 'single', at };
    return { kind: 'camera', dx: pan.dx, dy: pan.dy, factor: 1, at };
  }

  private keepSingle(finger: Single, at: Point): TouchStep {
    this.phase = { kind: 'single', finger };
    return { kind: 'single', at };
  }

  // The midpoint before and after the move of one finger: its shift pans, the change in the
  // fingers' distance zooms at the new midpoint.
  private movePinch(pinch: Pinch, id: number, before: Point): TouchStep {
    if (!isPinchFinger(pinch, id)) return NONE;
    const partner = this.fingers.get(id === pinch.first ? pinch.second : pinch.first);
    const after = this.fingers.get(id);
    if (!partner || !after) return NONE;
    const from = midpointOf(before, partner);
    const to = midpointOf(after, partner);
    const factor = factorOf(distanceOf(before, partner), distanceOf(after, partner));
    return { kind: 'camera', dx: to.x - from.x, dy: to.y - from.y, factor, at: to };
  }

  private lift(id: number, cancelled: boolean): TouchStep {
    if (!this.fingers.delete(id)) return NONE;
    const phase = this.phase;
    // A third finger leaving does not end the pinch of the first two.
    if (phase.kind === 'pinch' && !isPinchFinger(phase, id)) return NONE;
    this.phase = this.fingers.size === 0 ? { kind: 'idle' } : { kind: 'draining' };
    if (phase.kind !== 'single' || phase.finger.pan?.panning) return NONE;
    return cancelled ? { kind: 'cancelSingle' } : { kind: 'single', at: phase.finger.last };
  }
}

function isPinchFinger(pinch: Pinch, id: number): boolean {
  return id === pinch.first || id === pinch.second;
}

function midpointOf(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distanceOf(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Two fingers on the same point have no distance to compare: no zoom, only the pan.
function factorOf(before: number, after: number): number {
  return before === 0 || after === 0 ? 1 : after / before;
}
