import { beforeEach, describe, expect, it } from 'vitest';
import { TouchGesture } from '@/renderer/touch-gesture';

const PANS = { singleFingerPans: true };
const TOOL = { singleFingerPans: false };
const A = 1;
const B = 2;
const C = 3;

function at(x: number, y: number) {
  return { x, y };
}

describe('TouchGesture with one finger that pans (Selecionar on the empty board)', () => {
  let touch: TouchGesture;

  beforeEach(() => {
    touch = new TouchGesture();
  });

  it('the press itself goes to the tool, so the hold can still ping or open a menu', () => {
    expect(touch.down(A, at(100, 100), PANS)).toEqual({ kind: 'single', at: at(100, 100) });
  });

  it('under 4 px the finger stays with the tool and the camera does not move', () => {
    touch.down(A, at(100, 100), PANS);

    expect(touch.move(A, at(103, 100))).toEqual({ kind: 'single', at: at(103, 100) });
  });

  it('from 4 px each move pans by the delta since the last point', () => {
    touch.down(A, at(100, 100), PANS);
    touch.move(A, at(103, 100));

    const first = touch.move(A, at(104, 100));
    const second = touch.move(A, at(110, 95));

    expect(first).toEqual({ kind: 'camera', dx: 4, dy: 0, factor: 1, at: at(104, 100) });
    expect(second).toEqual({ kind: 'camera', dx: 6, dy: -5, factor: 1, at: at(110, 95) });
  });

  it('lifting a finger that panned gives the tool nothing: the pan was the gesture', () => {
    touch.down(A, at(100, 100), PANS);
    touch.move(A, at(120, 100));

    expect(touch.up(A)).toEqual({ kind: 'none' });
  });

  it('lifting a finger that never left the 4 px is the tool’s release, at its last point', () => {
    touch.down(A, at(100, 100), PANS);
    touch.move(A, at(102, 101));

    expect(touch.up(A)).toEqual({ kind: 'single', at: at(102, 101) });
  });
});

describe('TouchGesture with one finger of a tool (ruler, drawing, area…)', () => {
  it('never moves the camera: every point goes to the tool', () => {
    const touch = new TouchGesture();
    touch.down(A, at(100, 100), TOOL);

    expect(touch.move(A, at(180, 140))).toEqual({ kind: 'single', at: at(180, 140) });
    expect(touch.up(A)).toEqual({ kind: 'single', at: at(180, 140) });
  });
});

describe('TouchGesture with two fingers', () => {
  let touch: TouchGesture;

  beforeEach(() => {
    touch = new TouchGesture();
  });

  it('a second finger landing during a one-finger gesture cancels it, once', () => {
    touch.down(A, at(100, 100), TOOL);
    touch.move(A, at(150, 100));

    expect(touch.down(B, at(250, 100), TOOL)).toEqual({ kind: 'cancelSingle' });
    expect(touch.move(A, at(150, 100))).not.toEqual({ kind: 'cancelSingle' });
  });

  it('a second finger landing after the one-finger pan has nothing left to cancel', () => {
    touch.down(A, at(100, 100), PANS);
    touch.move(A, at(120, 100));

    expect(touch.down(B, at(250, 100), PANS)).toEqual({ kind: 'none' });
  });

  it('after the second finger, moves of either finger drive the camera, even in a tool', () => {
    touch.down(A, at(100, 100), TOOL);
    touch.down(B, at(200, 100), TOOL);

    expect(touch.move(A, at(100, 130)).kind).toBe('camera');
    expect(touch.move(B, at(200, 130)).kind).toBe('camera');
  });

  it('spreading from 100 px apart to 200 px zooms ×2 at the midpoint', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);

    expect(touch.move(B, at(300, 100))).toEqual({
      kind: 'camera',
      dx: 50,
      dy: 0,
      factor: 2,
      at: at(200, 100),
    });
  });

  // The browser reports the fingers one at a time: the two steps together are the gesture.
  it('both fingers moving 30 px right pan 30 in all, with no zoom in all', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);

    const steps = [touch.move(A, at(130, 100)), touch.move(B, at(230, 100))];
    const moves = steps.flatMap((step) => (step.kind === 'camera' ? [step] : []));

    expect(moves.reduce((sum, { dx }) => sum + dx, 0)).toBeCloseTo(30);
    expect(moves.reduce((product, { factor }) => product * factor, 1)).toBeCloseTo(1);
    expect(moves.at(-1)?.at).toEqual(at(180, 100));
  });

  it('two fingers landing on the same point do not divide by zero', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(100, 100), PANS);

    expect(touch.move(B, at(150, 100))).toMatchObject({ kind: 'camera', factor: 1 });
  });

  it('lifting one of the two stops the camera until the last one is out', () => {
    touch.down(A, at(100, 100), TOOL);
    touch.down(B, at(200, 100), TOOL);

    expect(touch.up(B)).toEqual({ kind: 'none' });
    expect(touch.move(A, at(300, 300))).toEqual({ kind: 'none' });
    expect(touch.up(A)).toEqual({ kind: 'none' });
  });

  it('the finger left over never becomes a new gesture, and a finger put back is ignored', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);
    touch.up(B);

    expect(touch.down(B, at(200, 100), PANS)).toEqual({ kind: 'none' });
    expect(touch.move(B, at(260, 100))).toEqual({ kind: 'none' });
  });

  it('once every finger is out, the next one starts fresh', () => {
    touch.down(A, at(100, 100), TOOL);
    touch.down(B, at(200, 100), TOOL);
    touch.up(A);
    touch.up(B);

    expect(touch.down(C, at(50, 50), TOOL)).toEqual({ kind: 'single', at: at(50, 50) });
  });

  it('a third finger is ignored: the pinch goes on with the first two', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);

    expect(touch.down(C, at(400, 400), PANS)).toEqual({ kind: 'none' });
    expect(touch.move(C, at(500, 500))).toEqual({ kind: 'none' });
    expect(touch.move(B, at(300, 100))).toMatchObject({ kind: 'camera', factor: 2 });
  });

  it('the third finger leaving does not stop the pinch of the first two', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);
    touch.down(C, at(400, 400), PANS);

    expect(touch.up(C)).toEqual({ kind: 'none' });
    expect(touch.move(B, at(300, 100))).toMatchObject({ kind: 'camera', factor: 2 });
  });
});

describe('TouchGesture pointercancel and unknown fingers', () => {
  let touch: TouchGesture;

  beforeEach(() => {
    touch = new TouchGesture();
  });

  // The browser took the touch: nothing the finger started may be committed half way.
  it('cancelling the only finger of a tool gesture cancels it instead of releasing it', () => {
    touch.down(A, at(100, 100), TOOL);

    expect(touch.cancel(A)).toEqual({ kind: 'cancelSingle' });
  });

  it('cancelling one of two fingers is like lifting it: the camera waits for the last', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);

    expect(touch.cancel(A)).toEqual({ kind: 'none' });
    expect(touch.move(B, at(260, 100))).toEqual({ kind: 'none' });
  });

  it('cancelling every finger clears the state', () => {
    touch.down(A, at(100, 100), PANS);
    touch.down(B, at(200, 100), PANS);
    touch.cancel(A);
    touch.cancel(B);

    expect(touch.down(C, at(10, 10), PANS)).toEqual({ kind: 'single', at: at(10, 10) });
  });

  it('a move, release or cancel of an unknown finger changes nothing', () => {
    touch.down(A, at(100, 100), TOOL);

    expect(touch.move(B, at(0, 0))).toEqual({ kind: 'none' });
    expect(touch.up(B)).toEqual({ kind: 'none' });
    expect(touch.cancel(B)).toEqual({ kind: 'none' });
    expect(touch.move(A, at(120, 100))).toEqual({ kind: 'single', at: at(120, 100) });
  });
});
