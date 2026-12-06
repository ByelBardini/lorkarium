import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DRAWING_STYLE } from '@/lib/drawing-style';
import { BoardPointerInput } from '@/renderer/board-pointer-input';
import { buildBoardView, type BoardView } from '@/renderer/board-view';
import { CELL_WORLD_SIZE } from '@/renderer/camera';
import { PrimaryPress } from '@/renderer/primary-press';
import { TouchGesture } from '@/renderer/touch-gesture';
import { BoardPointerHostFake, pointerAt } from '../support/board-pointer-host-fake';
import { PressPartsFake } from '../support/press-parts-fake';
import { BIA_AT_TABLE, LYRA_ID, VHARN_SCENE, lyra } from '../support/table-session-fixtures';

// Lyra stands at cell (3, 4): her center in canvas px at zoom 1 with no offset.
const LYRA = { x: 3.5 * CELL_WORLD_SIZE, y: 4.5 * CELL_WORLD_SIZE };
const EMPTY = { x: 8.5 * CELL_WORLD_SIZE, y: 8.5 * CELL_WORLD_SIZE };
// Where her card would anchor, in viewport px (the host fake answers it as given).
const LYRA_RECT = { x: 0, y: 0, width: 64, height: 64 };
const A = 1;
const B = 2;
const RIGHT = { button: 2, buttons: 2 };

function boardView(tool: BoardView['tool']): BoardView {
  return buildBoardView({
    scene: VHARN_SCENE,
    localGridVisible: true,
    ruler: null,
    tokens: [lyra()],
    selectedTokenIds: [],
    activeLayer: 'tokens',
    canChooseLayer: false,
    preview: [],
    facingPreview: {},
    resizePreview: {},
    drag: null,
    dragged: {},
    readOnly: false,
    tool,
    currentTokenIds: [],
    drawings: [],
    viewer: { userId: BIA_AT_TABLE.userId, isMaster: false },
    selectedDrawingIds: [],
    drawingPreview: [],
    drawingStyle: DEFAULT_DRAWING_STYLE,
  });
}

let parts: PressPartsFake;
let host: BoardPointerHostFake;
let input: BoardPointerInput;

function boardIn(tool: BoardView['tool']): void {
  parts = new PressPartsFake();
  host = new BoardPointerHostFake(boardView(tool), parts.onIntent, {
    tokenId: LYRA_ID,
    rect: LYRA_RECT,
  });
  input = new BoardPointerInput(new PrimaryPress(parts), new TouchGesture(), host);
}

function finger(id: number, x: number, y: number): ReturnType<typeof pointerAt> {
  return pointerAt('touch', x, y, { id });
}

describe('BoardPointerInput with the mouse (unchanged)', () => {
  beforeEach(() => boardIn('select'));

  it('the right button dragged 40 px moves the camera 40 px and opens no menu', () => {
    input.down(pointerAt('mouse', 100, 100, RIGHT));
    input.move(pointerAt('mouse', 140, 100, RIGHT));
    input.up(pointerAt('mouse', 140, 100, RIGHT));

    expect(host.shown).toEqual({ offsetX: 40, offsetY: 0, zoom: 1 });
    expect(parts.kinds()).toEqual([]);
  });

  it('a short right click on a token asks for its menu where the click is in the page', () => {
    input.down(pointerAt('mouse', LYRA.x, LYRA.y, RIGHT));
    input.up(pointerAt('mouse', LYRA.x, LYRA.y, RIGHT));

    expect(parts.intents).toEqual([
      { kind: 'tokenMenuRequested', tokenId: LYRA_ID, x: LYRA.x + 100, y: LYRA.y + 50 },
    ]);
  });

  it('the mouse moving with no button over a token reports that token for its card', () => {
    input.move(pointerAt('mouse', LYRA.x, LYRA.y, { buttons: 0 }));

    expect(host.hovers).toEqual([
      expect.objectContaining({
        pressed: false,
        token: { tokenId: LYRA_ID, rect: LYRA_RECT },
      }),
    ]);
  });

  it('the left button dragged on the empty board in Selecionar draws the marquee', () => {
    input.down(pointerAt('mouse', EMPTY.x, EMPTY.y));
    input.move(pointerAt('mouse', EMPTY.x + 40, EMPTY.y));

    expect(parts.log).toEqual(['marquee:start', 'marquee:grow']);
    expect(host.cameras).toEqual([]);
  });
});

describe('BoardPointerInput with one finger', () => {
  it('in Selecionar, dragged 40 px over the empty board, moves the camera 40 px and draws no marquee', () => {
    boardIn('select');
    input.down(finger(A, EMPTY.x, EMPTY.y));
    input.move(finger(A, EMPTY.x + 3, EMPTY.y));
    input.move(finger(A, EMPTY.x + 40, EMPTY.y));
    input.up(finger(A, EMPTY.x + 40, EMPTY.y));

    expect(host.shown).toEqual({ offsetX: 40, offsetY: 0, zoom: 1 });
    expect(parts.log).not.toContain('marquee:start');
    expect(parts.kinds()).not.toContain('tokensMarqueed');
  });

  it('with the Régua, dragged, measures and leaves the camera still', () => {
    boardIn('ruler');
    input.down(finger(A, EMPTY.x, EMPTY.y));
    input.move(finger(A, EMPTY.x + 2 * CELL_WORLD_SIZE, EMPTY.y));
    input.up(finger(A, EMPTY.x + 2 * CELL_WORLD_SIZE, EMPTY.y));

    expect(parts.kinds()).toEqual(['pointerDown', 'pointerMove', 'pointerUp']);
    expect(parts.intents.at(-1)).toEqual({ kind: 'pointerUp', cell: { col: 10, row: 8 } });
    expect(host.cameras).toEqual([]);
  });

  it('over a token never asks for the hovered token (no card under a finger)', () => {
    boardIn('ruler');
    input.down(finger(A, EMPTY.x, EMPTY.y));
    input.move(finger(A, LYRA.x, LYRA.y));

    expect(host.tokenLookups).toEqual([]);
    expect(host.hovers).toEqual([{ cell: { col: 3, row: 4 }, pressed: true, token: null }]);
  });

  it('on a token, dragged, drags the token and not the camera', () => {
    boardIn('select');
    input.down(finger(A, LYRA.x, LYRA.y));
    input.move(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.up(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));

    expect(parts.kinds()).toEqual(['tokenDragged', 'tokenDropped']);
    expect(host.cameras).toEqual([]);
  });
});

describe('BoardPointerInput with two fingers', () => {
  beforeEach(() => boardIn('select'));

  it('moving apart zooms by the distance ratio at the new midpoint, after the midpoint pan', () => {
    input.down(finger(A, 100, 100));
    input.down(finger(B, 200, 100));
    input.move(finger(B, 300, 100));

    // Pan by 50 (midpoint 150 → 200), then zoom ×2 keeping the world point under (200, 100).
    expect(host.shown).toEqual({ offsetX: -100, offsetY: -100, zoom: 2 });
  });

  it('a pinch past the zoom limit stops at the 4× of ZOOM_LIMITS', () => {
    input.down(finger(A, 100, 100));
    input.down(finger(B, 110, 100));
    input.move(finger(B, 1100, 100));

    expect(host.shown.zoom).toBe(4);
  });

  it('a second finger landing on a token being dragged puts it back once, and lifting drops nothing', () => {
    input.down(finger(A, LYRA.x, LYRA.y));
    input.move(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.down(finger(B, EMPTY.x, EMPTY.y));
    input.move(finger(B, EMPTY.x + 30, EMPTY.y));
    input.move(finger(A, LYRA.x + 3 * CELL_WORLD_SIZE, LYRA.y));
    input.up(finger(A, LYRA.x + 3 * CELL_WORLD_SIZE, LYRA.y));
    input.up(finger(B, EMPTY.x + 30, EMPTY.y));

    expect(parts.kinds()).toEqual(['tokenDragged', 'tokenDragCancelled']);
    expect(host.cameras).not.toEqual([]);
  });

  it('the finger left after a pinch starts no new gesture until both are up', () => {
    input.down(finger(A, 100, 100));
    input.down(finger(B, 200, 100));
    input.up(finger(B, 200, 100));
    const before = host.cameras.length;
    input.move(finger(A, 400, 100));

    expect(host.cameras.length).toBe(before);
    expect(parts.kinds()).toEqual(['pointerDown']);
  });

  // Phase 1 left it open (2026-12-06): the abandoned press never sent the ruler its release.
  it('a second finger landing while the Régua measures ends the measure where the finger was', () => {
    boardIn('ruler');
    input.down(finger(A, EMPTY.x, EMPTY.y));
    input.move(finger(A, EMPTY.x + 2 * CELL_WORLD_SIZE, EMPTY.y));
    input.down(finger(B, 100, 100));

    expect(parts.intents.at(-1)).toEqual({ kind: 'pointerUp', cell: { col: 10, row: 8 } });
  });
});

describe('BoardPointerInput when the browser takes the touch (pointercancel)', () => {
  beforeEach(() => boardIn('select'));

  it('in the middle of a token drag, the token goes back and is never dropped', () => {
    input.down(finger(A, LYRA.x, LYRA.y));
    input.move(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.cancel(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.up(finger(A, LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));

    expect(parts.kinds()).toEqual(['tokenDragged', 'tokenDragCancelled']);
  });

  it('a mouse drag of a token cancelled by the browser also puts it back', () => {
    input.down(pointerAt('mouse', LYRA.x, LYRA.y));
    input.move(pointerAt('mouse', LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.cancel(pointerAt('mouse', LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));
    input.up(pointerAt('mouse', LYRA.x + 2 * CELL_WORLD_SIZE, LYRA.y));

    expect(parts.kinds()).toEqual(['tokenDragged', 'tokenDragCancelled']);
  });
});
