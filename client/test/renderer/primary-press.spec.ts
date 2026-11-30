import { spawnGhostOf } from '@/renderer/spawn-ghost';
import { zombieSaved } from '../support/saved-token-fixtures';
import { cell } from '@lorkarium/game-core';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DRAWING_STYLE } from '@/lib/drawing-style';
import { buildBoardView, type BoardView } from '@/renderer/board-view';
import { CELL_WORLD_SIZE } from '@/renderer/camera';
import { PrimaryPress, type PressContext, type PressPoint } from '@/renderer/primary-press';
import { PressPartsFake } from '../support/press-parts-fake';
import { BIA_AT_TABLE, LYRA_ID, VHARN_SCENE, lyra } from '../support/table-session-fixtures';

const T0 = 1000;

function boardView(overrides: Partial<Parameters<typeof buildBoardView>[0]> = {}): BoardView {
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
    tool: 'select',
    currentTokenIds: [],
    drawings: [],
    viewer: { userId: BIA_AT_TABLE.userId, isMaster: false },
    selectedDrawingIds: [],
    drawingPreview: [],
    drawingStyle: DEFAULT_DRAWING_STYLE,
    ...overrides,
  });
}

// The pointer over (col, row) in cells, at zoom 1 with no offset: screen = world.
function pointAt(col: number, row: number, extra: Partial<PressPoint> = {}): PressPoint {
  const world = { x: col * CELL_WORLD_SIZE, y: row * CELL_WORLD_SIZE };
  const keys = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
  return { screen: world, world, cell: null, time: T0, ...keys, ...extra };
}

describe('PrimaryPress ping', () => {
  let parts: PressPartsFake;
  let press: PrimaryPress;
  const select: PressContext = { view: boardView(), zoom: 1 };
  const draw: PressContext = { view: boardView({ tool: 'draw', drawMode: 'draw' }), zoom: 1 };

  beforeEach(() => {
    parts = new PressPartsFake();
    press = new PrimaryPress(parts);
  });

  it('Alt + press in Desenhar pings the point in cells and starts no stroke', () => {
    press.down(draw, pointAt(5.5, 2.25, { altKey: true }));

    expect(parts.intents).toEqual([{ kind: 'pingRequested', x: 5.5, y: 2.25 }]);
    expect(parts.log).toEqual([]);
  });

  it('Alt + press in Selecionar starts no marquee, and releasing says nothing more', () => {
    press.down(select, pointAt(8.5, 8.5, { altKey: true }));
    press.up(select, pointAt(8.5, 8.5));

    expect(parts.kinds()).toEqual(['pingRequested']);
    expect(parts.log).toEqual([]);
  });

  it('Alt + press off the scene pings nothing', () => {
    press.down(select, pointAt(-1, 2, { altKey: true }));

    expect(parts.intents).toEqual([]);
  });

  it('Alt with Ctrl is not a ping: the press is the usual one', () => {
    press.down(select, pointAt(8.5, 8.5, { altKey: true, ctrlKey: true }));

    expect(parts.kinds()).toEqual(['pointerDown']);
  });

  // The frame past the 500 ms pings: the one before it saw the deadline go by.
  it('Selecionar held still for 500 ms over the empty board pings and the release draws no marquee', () => {
    press.down(select, pointAt(8.5, 8.5));
    press.tick(select, T0 + 499);
    press.tick(select, T0 + 500);
    const before = parts.kinds();
    press.tick(select, T0 + 516);
    press.move(select, pointAt(9.5, 8.5));
    press.up(select, pointAt(9.5, 8.5));

    expect(before).toEqual(['pointerDown']);
    expect(parts.intents.slice(1)).toEqual([{ kind: 'pingRequested', x: 8.5, y: 8.5 }]);
    expect(parts.log).toEqual(['marquee:start', 'marquee:end']);
  });

  it('Selecionar held still for 500 ms over a token pings and the release neither picks nor drags', () => {
    press.down(select, pointAt(3.5, 4.5));
    press.tick(select, T0 + 500);
    press.tick(select, T0 + 516);
    press.up(select, pointAt(3.5, 4.5));

    expect(parts.kinds()).toEqual(['pingRequested']);
    expect(parts.log).toEqual(['token:release']);
  });

  it('moving 4 px before the 500 ms keeps the drag and never pings', () => {
    press.down(select, pointAt(3.5, 4.5));
    press.move(select, pointAt(3.5 + 4 / CELL_WORLD_SIZE, 4.5));
    press.tick(select, T0 + 900);

    expect(parts.kinds()).not.toContain('pingRequested');
    expect(parts.log).toContain(`token:drag:${LYRA_ID}`);
  });

  // Regression: on a busy page the press is handled long after its timeStamp, and the first
  // tick already saw 500 ms gone: the e2e drag of Lyra became a ping before its first move came.
  it('the first tick after a press handled late never pings: the move still waiting drags', () => {
    press.down(select, pointAt(3.5, 4.5));
    press.tick(select, T0 + 700);
    press.move(select, pointAt(5.5, 4.5));
    press.tick(select, T0 + 1400);

    expect(parts.kinds()).not.toContain('pingRequested');
    expect(parts.log).toContain(`token:drag:${LYRA_ID}`);
  });

  it('a short click on a token still picks it', () => {
    press.down(select, pointAt(3.5, 4.5));
    press.up(select, pointAt(3.5, 4.5));

    expect(parts.intents).toEqual([{ kind: 'tokenPicked', tokenId: LYRA_ID, additive: false }]);
  });

  it('Desenhar held still for 500 ms is no ping: holding is part of the stroke', () => {
    press.down(draw, pointAt(5.5, 2.5));
    press.tick(select, T0 + 900);

    expect(parts.kinds()).toEqual([]);
    expect(parts.log).toEqual(['drawing:sketch']);
  });

  it('Desenhar in its Selecionar mode held still over the empty board is no ping either', () => {
    const drawSelect = { view: boardView({ tool: 'draw', drawMode: 'select' }), zoom: 1 };

    press.down(drawSelect, pointAt(8.5, 8.5));
    press.tick(drawSelect, T0 + 900);

    expect(parts.kinds()).not.toContain('pingRequested');
    expect(parts.log).toEqual(['marquee:start']);
  });

  it('a hold already released never pings late', () => {
    press.down(select, pointAt(8.5, 8.5));
    press.up(select, pointAt(8.5, 8.5));
    press.tick(select, T0 + 900);

    expect(parts.kinds()).toEqual(['pointerDown', 'pointerUp']);
  });
});

describe('PrimaryPress dragging on a free-movement grid', () => {
  const STEP = 1 / 64;
  const scene = { ...VHARN_SCENE, freeMovement: true };
  let parts: PressPartsFake;
  let press: PrimaryPress;
  const free: PressContext = { view: boardView({ scene }), zoom: 1 };

  beforeEach(() => {
    parts = new PressPartsFake();
    press = new PrimaryPress(parts);
    press.down(free, pointAt(3.5, 4.5));
  });

  const reported = () =>
    parts.intents.flatMap((intent) => (intent.kind === 'tokenDragged' ? [intent.cell] : []));

  it('two moves over different fine positions report both', () => {
    press.move(free, pointAt(4.5 + STEP, 4.5));
    press.move(free, pointAt(4.5 + 3 * STEP, 4.5));

    expect(reported()).toEqual([cell(4 + STEP, 4), cell(4 + 3 * STEP, 4)]);
  });

  it('moves inside the same 1/64 of a cell report once', () => {
    press.move(free, pointAt(4.5 + STEP, 4.5));
    press.move(free, pointAt(4.5 + STEP + 0.001, 4.5));
    press.move(free, pointAt(4.5 + STEP - 0.001, 4.5));

    expect(reported()).toHaveLength(1);
  });

  it('the drop lands on the fine position', () => {
    press.move(free, pointAt(4.5 + STEP, 4.5));
    press.up(free, pointAt(4.5 + STEP, 4.5));

    expect(parts.intents.at(-1)).toEqual({
      kind: 'tokenDropped',
      tokenId: LYRA_ID,
      cell: cell(4 + STEP, 4),
    });
  });

  it('a patrol point picked on the free grid is still born snapped', () => {
    const viewer = { userId: BIA_AT_TABLE.userId, isMaster: true };
    const patrolDraft = { tokenId: LYRA_ID, path: [cell(3, 4)], repeat: 'loop' as const };
    const editing = { view: boardView({ scene, viewer, patrolDraft }), zoom: 1 };
    const picking = new PrimaryPress(parts);

    picking.down(editing, pointAt(8.4, 4.6));

    expect(parts.intents.at(-1)).toEqual({ kind: 'patrolPointPicked', cell: cell(8, 4) });
  });
});

describe('PrimaryPress on a grid that snaps', () => {
  it('moves inside one cell report once', () => {
    const parts = new PressPartsFake();
    const press = new PrimaryPress(parts);
    const select: PressContext = { view: boardView(), zoom: 1 };
    press.down(select, pointAt(3.5, 4.5));

    press.move(select, pointAt(5.5 + 1 / 64, 4.5));
    press.move(select, pointAt(5.5 + 3 / 64, 4.5));

    const dragged = parts.intents.filter(({ kind }) => kind === 'tokenDragged');
    expect(dragged).toEqual([
      { kind: 'tokenDragged', tokenId: LYRA_ID, origin: cell(3, 4), cell: cell(5, 4) },
    ]);
  });
});

describe('PrimaryPress with the condition tool', () => {
  let parts: PressPartsFake;
  let press: PrimaryPress;
  const conditions: PressContext = { view: boardView({ tool: 'conditions' }), zoom: 1 };

  beforeEach(() => {
    parts = new PressPartsFake();
    press = new PrimaryPress(parts);
  });

  it('a press on a token stamps the condition on it', () => {
    press.down(conditions, pointAt(3.5, 4.5));

    expect(parts.intents).toEqual([{ kind: 'conditionStamped', tokenId: LYRA_ID, removes: false }]);
  });

  it('Shift + press on a token asks to take the condition off', () => {
    press.down(conditions, pointAt(3.5, 4.5, { shiftKey: true }));

    expect(parts.intents).toEqual([{ kind: 'conditionStamped', tokenId: LYRA_ID, removes: true }]);
  });

  it('a press on the empty board stamps nothing', () => {
    press.down(conditions, pointAt(8.5, 8.5));

    expect(parts.kinds()).not.toContain('conditionStamped');
  });

  it('the stamp neither drags nor picks the token', () => {
    press.down(conditions, pointAt(3.5, 4.5));
    press.move(conditions, pointAt(5.5, 4.5));
    press.up(conditions, pointAt(5.5, 4.5));

    expect(parts.kinds()).toEqual(['conditionStamped']);
    expect(parts.log).toEqual([]);
  });
});

describe('PrimaryPress with the patrol editor open', () => {
  let parts: PressPartsFake;
  let press: PrimaryPress;
  const master = { userId: BIA_AT_TABLE.userId, isMaster: true };
  const patrolDraft = { tokenId: LYRA_ID, path: [cell(3, 4)], repeat: 'loop' as const };

  function editing(token = lyra()): PressContext {
    return { view: boardView({ viewer: master, tokens: [token], patrolDraft }), zoom: 1 };
  }

  beforeEach(() => {
    parts = new PressPartsFake();
    press = new PrimaryPress(parts);
  });

  it('a press on (8.4, 4.6) adds the point (8, 4) for Lyra, picks no token and starts no marquee', () => {
    press.down(editing(), pointAt(8.4, 4.6));

    expect(parts.intents).toEqual([{ kind: 'patrolPointPicked', cell: cell(8, 4) }]);
    expect(parts.log).toEqual([]);
  });

  it('a press over Lyra herself adds her own cell instead of grabbing her', () => {
    press.down(editing(), pointAt(3.5, 4.5));

    expect(parts.intents).toEqual([{ kind: 'patrolPointPicked', cell: cell(3, 4) }]);
  });

  it('a half-cell token snaps the point to half cells', () => {
    press.down(editing(lyra({ width: 0.5, height: 0.5 })), pointAt(8.6, 4.6));

    expect(parts.intents).toEqual([{ kind: 'patrolPointPicked', cell: cell(8.5, 4.5) }]);
  });

  it('a press off the scene adds nothing', () => {
    press.down(editing(), pointAt(25, 4));

    expect(parts.intents).toEqual([]);
  });
});

describe('PrimaryPress with a saved token armed to spawn', () => {
  let parts: PressPartsFake;
  let press: PrimaryPress;
  const zombieGhost = spawnGhostOf(zombieSaved({}).token);
  const bigZombie = { token: { ...zombieGhost.token, width: 2, height: 2 } };

  function aiming(): PressContext {
    return { view: boardView({ tokens: [lyra()], spawnGhost: bigZombie }), zoom: 1 };
  }

  beforeEach(() => {
    parts = new PressPartsFake();
    press = new PrimaryPress(parts);
  });

  it('a press at (5.2, 6.1) spawns the 2×2 zombie centered there, at (4, 5), and starts no marquee', () => {
    press.down(aiming(), pointAt(5.2, 6.1));

    expect(parts.intents).toEqual([{ kind: 'spawnPointPicked', cell: cell(4, 5) }]);
    expect(parts.log).toEqual([]);
  });

  it('a press over Lyra spawns there instead of grabbing her', () => {
    press.down(aiming(), pointAt(3.5, 4.5));

    expect(parts.intents).toEqual([{ kind: 'spawnPointPicked', cell: cell(3, 4) }]);
  });

  it('a free move of the pointer takes the preview along', () => {
    press.pointerMoved(aiming(), pointAt(5.2, 6.1));

    expect(parts.log).toEqual(['spawn:follow']);
  });

  it('a press whose footprint leaves the scene spawns nothing', () => {
    press.down(aiming(), pointAt(0.2, 0.2));

    expect(parts.intents).toEqual([]);
  });
});
