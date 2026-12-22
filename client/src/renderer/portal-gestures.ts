import { cell, type Cell, type SceneSize, type TokenBox } from '@lorkarium/game-core';
import type { BoardIntentListener } from './board-renderer';
import { CELL_WORLD_SIZE, type Point } from './camera';
import { cellAtWorld } from './grid-geometry';
import type { PickablePortalEnd } from './portal-view';

// Past this many screen px a press is a drag, not a click.
const DRAG_THRESHOLD = 4;

type PortalPress = Readonly<{
  scene: SceneSize;
  screen: Point;
  world: Point;
  end: PickablePortalEnd | null;
  /** The corner the dragged end shows at; `null` until the press becomes a drag. */
  corner: Cell | null;
  dragging: boolean;
}>;

/** The press of the portals tool, without PixiJS. On the empty board a click picks the cell where
 *  an end goes; a drag that starts there picks nothing. On an end a click picks the pair and a drag
 *  from 4 px walks the end from cell to cell, always whole inside the grid, and drops it there. Esc
 *  puts a dragged end back.
 *
 *  Example: `gestures.press(view.grid.cells, screen, world, end); gestures.release()` */
export class PortalGestures {
  private held: PortalPress | null = null;

  constructor(private readonly onIntent: BoardIntentListener) {}

  /** `scene` in cells (the view's `grid.cells`); `end` is the one under the press, if any. */
  press(scene: SceneSize, screen: Point, world: Point, end: PickablePortalEnd | null): void {
    this.held = { scene, screen, world, end, corner: null, dragging: false };
  }

  /** Answers whether a held press took the pointer. */
  move(screen: Point, world: Point): boolean {
    const held = this.held;
    if (!held) return false;
    const moved = Math.hypot(screen.x - held.screen.x, screen.y - held.screen.y);
    if (!held.dragging && moved < DRAG_THRESHOLD) return true;
    const corner = held.end && cornerUnder(held, held.end.area, world);
    this.held = { ...held, dragging: true, corner };
    if (held.end && corner) this.preview(held.end, held.corner, corner);
    return true;
  }

  /** Answers whether a held press took the pointer. */
  release(): boolean {
    const held = this.held;
    this.held = null;
    if (!held) return false;
    if (!held.end) this.pickSpot(held);
    else if (held.corner) this.drop(held.end, held.corner);
    else this.onIntent({ kind: 'portalPicked', portalId: held.end.portalId });
    return true;
  }

  cancel(): boolean {
    const held = this.held;
    this.held = null;
    if (held?.end && held.corner) {
      const { portalId, side } = held.end;
      this.onIntent({ kind: 'portalMovePreviewed', portalId, side, cell: null });
    }
    return held !== null;
  }

  // Only a new cell is news: each preview builds the view again.
  private preview({ portalId, side }: PickablePortalEnd, before: Cell | null, corner: Cell): void {
    if (before?.col === corner.col && before.row === corner.row) return;
    this.onIntent({ kind: 'portalMovePreviewed', portalId, side, cell: corner });
  }

  private drop({ portalId, side }: PickablePortalEnd, { col, row }: Cell): void {
    this.onIntent({ kind: 'portalDropped', portalId, side, col, row });
  }

  private pickSpot({ scene, world, dragging }: PortalPress): void {
    const spot = dragging ? null : cellAtWorld(scene, world);
    if (spot) this.onIntent({ kind: 'portalSpotPicked', col: spot.col, row: spot.row });
  }
}

// The end walks as many cells as the pointer did, so it keeps the place it was held by.
function cornerUnder({ scene, world: from }: PortalPress, area: TokenBox, world: Point): Cell {
  const col = area.col + cellsBetween(from.x, world.x);
  const row = area.row + cellsBetween(from.y, world.y);
  return cell(
    keptWithin(col, scene.widthCells - area.width),
    keptWithin(row, scene.heightCells - area.height),
  );
}

function cellsBetween(from: number, to: number): number {
  return Math.floor(to / CELL_WORLD_SIZE) - Math.floor(from / CELL_WORLD_SIZE);
}

function keptWithin(value: number, last: number): number {
  return Math.max(0, Math.min(value, last));
}
