import type { BoardIntentListener } from '@/renderer/board-renderer';
import type { BoardPointerEvent } from '@/renderer/dom-input';
import type { BoardPointerHost } from '@/renderer/board-pointer-input';
import type { BoardView } from '@/renderer/board-view';
import type { Camera, Point } from '@/renderer/camera';
import type { HoveredToken, HoverSample } from '@/renderer/hover-report';

// Where the canvas sits in the page: menus are anchored in page px, the board reads canvas px.
export const CANVAS_PAGE_OFFSET = { x: 100, y: 50 };

/** The renderer as `BoardPointerInput` sees it, without PixiJS: `cameras` keeps every camera
 *  applied, `hovers` every hover sample, `tokenLookups` every point asked for the hovered token.
 *
 *  Example: `const host = new BoardPointerHostFake(view, parts.onIntent)` */
export class BoardPointerHostFake implements BoardPointerHost {
  shown: Camera = { offsetX: 0, offsetY: 0, zoom: 1 };
  readonly cameras: Camera[] = [];
  readonly hovers: HoverSample[] = [];
  readonly tokenLookups: Point[] = [];
  readonly hover = { moved: (sample: HoverSample): void => void this.hovers.push(sample) };

  constructor(
    private readonly current: BoardView | null,
    readonly onIntent: BoardIntentListener,
    private readonly hoveredToken: HoveredToken | null = null,
  ) {}

  readonly view = (): BoardView | null => this.current;
  readonly camera = (): Camera => this.shown;
  readonly showCursor = (): void => undefined;

  readonly applyCamera = (next: Camera): void => {
    this.shown = next;
    this.cameras.push(next);
  };

  readonly hoveredTokenAt = (world: Point): HoveredToken | null => {
    this.tokenLookups.push(world);
    return this.hoveredToken;
  };
}

type PointerShape = Readonly<{ id?: number; button?: number; buttons?: number }>;

/** A pointer event at (x, y) canvas px, as the browser hands it (only the fields the board reads).
 *
 *  Example: `input.down(pointerAt('touch', 100, 100, { id: 1 }))` */
export function pointerAt(
  pointerType: 'mouse' | 'touch' | 'pen',
  x: number,
  y: number,
  shape: PointerShape = {},
): BoardPointerEvent {
  return {
    pointerId: shape.id ?? 1,
    pointerType,
    button: shape.button ?? 0,
    buttons: shape.buttons ?? 1,
    offsetX: x,
    offsetY: y,
    clientX: x + CANVAS_PAGE_OFFSET.x,
    clientY: y + CANVAS_PAGE_OFFSET.y,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    timeStamp: 1000,
  };
}
