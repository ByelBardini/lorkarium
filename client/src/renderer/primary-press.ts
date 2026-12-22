import { cell, type Cell } from '@lorkarium/game-core';
import type { BoardIntentListener } from './board-renderer';
import type { BoardView } from './board-view';
import { CELL_WORLD_SIZE, type Point } from './camera';
import type { DrawingGestures } from './drawing-gestures';
import type { EffectAreaGestures } from './effect-area-gestures';
import type { LightGestures } from './light-gestures';
import type { PixiBoardOverlays } from './pixi-board-overlays';
import type { PixiFacingHandle } from './pixi-facing-handle';
import type { PixiMarquee } from './pixi-marquee';
import type { PixiResizeHandles } from './pixi-resize-handles';
import type { PixiSpawnGhost } from './pixi-spawn-ghost';
import { isAltPing, movePingHold, pingHoldDue, startPingHold, type PingHold } from './ping-hold';
import type { PixiTokenLayer } from './pixi-token-layer';
import type { PortalGestures } from './portal-gestures';
import { menuIntentOf, menuRouteOf, pressRouteOf, type PressRoute } from './press-route';
import { spawnLandingOf } from './spawn-ghost';
import {
  dropCellOf,
  grabOffsetOf,
  heldCenterOf,
  movePress,
  pressToken,
  releasePress,
  type TokenPress,
} from './token-drag';

/** What pressed: a finger reads some gestures differently (`'touch'`); the pen is a mouse. */
export type PointerKind = 'mouse' | 'pen' | 'touch';

/** The primary pointer at one instant: screen and world px, the cell under it, the modifier
 *  keys, when (`event.timeStamp`, the clock of `performance.now()`), what pressed and where in
 *  the page (`clientX`/`clientY`, where a menu is anchored). */
export type PressPoint = Readonly<{
  screen: Point;
  world: Point;
  cell: Cell | null;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  time: number;
  pointer: PointerKind;
  page: Point;
}>;

/** What the press reads of the board: the last view (`null` before the first) and the zoom. */
export type PressContext = Readonly<{ view: BoardView | null; zoom: number }>;

/** The pieces a press drives; each one draws its own gesture. */
export type PressParts = Readonly<{
  overlays: Pick<PixiBoardOverlays, 'move' | 'release' | 'cancel'> & {
    readonly facingHandle: Pick<PixiFacingHandle, 'press'>;
    readonly resizeHandles: Pick<PixiResizeHandles, 'press'>;
    readonly marquee: Pick<PixiMarquee, 'start' | 'grow' | 'end'>;
    readonly spawnGhost: Pick<PixiSpawnGhost, 'follow'>;
  };
  lights: Pick<LightGestures, 'press' | 'move' | 'release' | 'cancel'>;
  portals: Pick<PortalGestures, 'press' | 'move' | 'release' | 'cancel'>;
  sketches: Pick<DrawingGestures, 'startSketch' | 'press' | 'move' | 'release' | 'cancel'>;
  areas: Pick<EffectAreaGestures, 'startSketch' | 'press' | 'move' | 'release' | 'cancel'>;
  tokens: Pick<PixiTokenLayer, 'drag' | 'release'>;
  onIntent: BoardIntentListener;
}>;

// Holding still pings only where holding is not already part of the gesture: a token or the
// empty board of Selecionar.
const HOLD_ROUTES: ReadonlySet<PressRoute['kind']> = new Set(['token', 'marquee']);
// A finger has no right button: held on a door it opens the door's menu, so the door waits for
// the release to toggle.
const TOUCH_HOLD_ROUTES: ReadonlySet<PressRoute['kind']> = new Set([...HOLD_ROUTES, 'door']);

type Hold = Readonly<{ hold: PingHold; world: Point; page: Point; pointer: PointerKind }>;

/** The primary button from press to release: which gesture takes it (`pressRouteOf`), the token
 *  drag, the plain pointer of the other tools and the ping (Alt + press, or held still in
 *  Selecionar). Pure of DOM: the renderer hands it points, and the ticker the time (`tick`).
 *
 *  Example: `press.down({ view, zoom }, { screen, world, cell, shiftKey: event.shiftKey })` */
export class PrimaryPress {
  private primaryDown = false;
  private tokenPress: TokenPress | null = null;
  private dragCellKey: string | null = null;
  private hold: Hold | null = null;
  // The door a finger pressed: toggled on the release, unless the hold opened its menu.
  private touchedDoorId: string | null = null;
  // Once a hold became a ping, the rest of that press (moves and the release) means nothing.
  private pinged = false;
  private lastTickAt: number | null = null;

  constructor(private readonly parts: PressParts) {}

  down(context: PressContext, at: PressPoint): void {
    const { view, zoom } = context;
    if (isAltPing({ button: 0, ...at })) return this.ping(view, at.world);
    const route: PressRoute = view ? pressRouteOf(view, at.world, zoom) : { kind: 'pointer' };
    const touch = at.pointer === 'touch';
    if (touch && route.kind === 'door') this.touchedDoorId = route.wallId;
    else this.take(route, context, at);
    const holds = touch ? TOUCH_HOLD_ROUTES : HOLD_ROUTES;
    if (view?.tool !== 'select' || !holds.has(route.kind)) return;
    const { world, page, pointer } = at;
    this.hold = { hold: startPingHold(at.screen, at.time), world, page, pointer };
  }

  /** Called every frame: a hold that lasted 500 ms in place becomes a ping — or, by a finger on a
   *  token, door or light, the menu a right click opens there (on touch the hold is the right
   *  click) — and what the press had started (a token press, a marquee) is dropped without a
   *  pick or a selection.
   *
   *  Example: `press.tick(context, performance.now())` */
  tick(context: PressContext, now: number): void {
    // Judged at the previous frame: the moves queued during a slow frame are handled before this
    // one, and a press handled late (its timeStamp long gone) is not a ping on its first frame.
    const settledAt = this.lastTickAt;
    this.lastTickAt = now;
    if (!this.hold || settledAt === null || !pingHoldDue(this.hold.hold, settledAt)) return;
    const held = this.hold;
    this.dropPress();
    this.pinged = true;
    const menu = held.pointer === 'touch' ? holdMenuOf(context, held) : null;
    if (menu) return this.parts.onIntent(menu);
    this.ping(context.view, held.world);
  }

  /** Whether a gesture took the move; if not, the renderer reports the hover. */
  move(context: PressContext, at: PressPoint): boolean {
    if (this.pinged) return true;
    if (this.hold) this.hold = { ...this.hold, hold: movePingHold(this.hold.hold, at.screen) };
    const { overlays, lights, portals, sketches, areas } = this.parts;
    const { screen, world, shiftKey } = at;
    if (overlays.move(world, shiftKey)) return true;
    if (lights.move(screen, world, shiftKey)) return true;
    if (portals.move(screen, world)) return true;
    if (this.tokenPress) return this.dragToken(context.view, at, this.tokenPress);
    if (sketches.move(screen, world, shiftKey)) return true;
    if (areas.move(screen, world, shiftKey)) return true;
    return overlays.marquee.grow(screen, world, context.zoom);
  }

  /** The plain pointer of a held button that no gesture took. */
  /** A move no gesture took: the ruler's pointer and, with a saved token armed, its preview.
   *
   *  Example: `press.pointerMoved(context, at)` */
  pointerMoved({ view }: PressContext, at: PressPoint): void {
    if (view) this.parts.overlays.spawnGhost.follow(view.grid.cells, at.world);
    if (this.primaryDown) this.parts.onIntent({ kind: 'pointerMove', cell: at.cell });
  }

  up(context: PressContext, at: PressPoint): void {
    this.hold = null;
    if (this.pinged) return void (this.pinged = false);
    if (this.touchedDoorId) return this.releaseTouchedDoor(this.touchedDoorId);
    const { overlays, lights, portals, sketches, areas } = this.parts;
    const { screen, world, shiftKey } = at;
    if (overlays.release()) return;
    if (lights.release(screen, world, shiftKey)) return;
    if (portals.release()) return;
    if (sketches.release(world, shiftKey)) return;
    if (areas.release(screen, world, shiftKey)) return;
    if (this.tokenPress) return this.releaseToken(context.view, at, this.tokenPress);
    if (!this.primaryDown) return;
    this.primaryDown = false;
    overlays.marquee.end(context.view, shiftKey);
    this.parts.onIntent({ kind: 'pointerUp', cell: at.cell });
  }

  /** Escape: drops whatever gesture is under way; `false` when there was none. */
  cancel(): boolean {
    this.hold = null;
    if (this.tokenPress?.dragging) return this.cancelTokenDrag(this.tokenPress);
    const { overlays, lights, portals, sketches, areas } = this.parts;
    if (sketches.cancel() || areas.cancel() || overlays.cancel()) return true;
    return lights.cancel() || portals.cancel();
  }

  /** A second finger landed: the press is dropped whole, like Esc, and its release (if the
   *  renderer still sends one) says nothing — no pick, no toggle, no ping later.
   *
   *  Example: `if (step.kind === 'cancelSingle') press.abandon()` */
  abandon(): void {
    this.cancel();
    this.dropPress();
    this.pinged = false;
  }

  // What a press started and has not released: the token press, the marquee, the door, the hold.
  private dropPress(): void {
    this.hold = null;
    this.touchedDoorId = null;
    if (this.tokenPress) this.endTokenPress();
    if (this.primaryDown) this.parts.overlays.marquee.end(null, false);
    this.primaryDown = false;
  }

  private releaseTouchedDoor(wallId: string): void {
    this.touchedDoorId = null;
    this.parts.onIntent({ kind: 'doorPressed', wallId });
  }

  // The route is decided by `pressRouteOf`; this only starts what it names.
  private take(route: PressRoute, { view, zoom }: PressContext, at: PressPoint): void {
    const { overlays, lights, sketches, areas, onIntent } = this.parts;
    const { screen, world } = at;
    if (view && route.kind === 'sketch') return sketches.startSketch(view, world);
    if (route.kind === 'door') return onIntent({ kind: 'doorPressed', wallId: route.wallId });
    if (route.kind === 'wallErase') {
      const { wallId, segmentIndex } = route;
      return onIntent({ kind: 'wallErased', wallId, segmentIndex });
    }
    if (view && route.kind === 'areaSketch') return areas.startSketch(view, world);
    if (route.kind === 'conditionTarget') {
      return onIntent({ kind: 'conditionStamped', tokenId: route.tokenId, removes: at.shiftKey });
    }
    if (view && route.kind === 'light') {
      return lights.press(view.grid.cells, screen, world, route.lightId);
    }
    if (view && route.kind === 'portal') {
      return this.parts.portals.press(view.grid.cells, screen, world, route.end);
    }
    if (view && route.kind === 'facingHandle') return void overlays.facingHandle.press(view, world);
    if (view && route.kind === 'resizeHandle') {
      return void overlays.resizeHandles.press(view, world, zoom);
    }
    if (route.kind === 'token') return this.pressToken(route.token, at);
    if (view && route.kind === 'drawing') return void sketches.press(view, screen, world);
    if (view && route.kind === 'effectArea') return void areas.press(view, screen, world);
    if (view && route.kind === 'patrolPoint') return this.pickPatrolPoint(view, world);
    if (view && route.kind === 'spawnPoint') return this.pickSpawnPoint(view, world);
    this.pressPointer(route, at);
  }

  // The token lands centered on the press, snapped like a drop; off the scene there is no point.
  private pickPatrolPoint(view: BoardView, world: Point): void {
    const size = view.patrolPath?.size;
    const landing = size ? dropCellOf(view.grid.cells, size, world) : null;
    if (landing) this.parts.onIntent({ kind: 'patrolPointPicked', cell: landing });
  }

  // Snapped like a drop, the saved token centered on the press; off the scene nothing spawns.
  private pickSpawnPoint(view: BoardView, world: Point): void {
    const landing = spawnLandingOf(view, world);
    if (landing) this.parts.onIntent({ kind: 'spawnPointPicked', cell: landing });
  }

  // Only a point of the scene: off it there is nothing to point at (and the server refuses it).
  private ping(view: BoardView | null, world: Point): void {
    const scene = view?.sceneSize;
    if (!scene || world.x < 0 || world.y < 0) return;
    if (world.x > scene.width || world.y > scene.height) return;
    const x = world.x / CELL_WORLD_SIZE;
    this.parts.onIntent({ kind: 'pingRequested', x, y: world.y / CELL_WORLD_SIZE });
  }

  private pressToken(token: Extract<PressRoute, { kind: 'token' }>['token'], at: PressPoint): void {
    const grab = grabOffsetOf(token, at.world);
    this.tokenPress = pressToken(token.id, token.draggable, at.screen, grab);
  }

  private pressPointer(route: PressRoute, at: PressPoint): void {
    this.primaryDown = true;
    // No marquee by finger: dragging the empty board moves the view (the touch input decides).
    const marquee = route.kind === 'marquee' && at.pointer !== 'touch';
    if (marquee) this.parts.overlays.marquee.start(at.screen, at.world);
    // Shift keeps the selection: the marquee about to be drawn adds to it.
    if (route.kind === 'marquee' && at.shiftKey) return;
    this.parts.onIntent({ kind: 'pointerDown', cell: at.cell });
  }

  private dragToken(view: BoardView | null, at: PressPoint, current: TokenPress): true {
    const { press, dragging } = movePress(current, at.screen);
    this.tokenPress = press;
    if (!dragging) return true;
    this.parts.tokens.drag(press.tokenId, heldCenterOf(press, at.world));
    this.reportDragCell(view, press.tokenId, dropCellAt(view, press, at.world));
    return true;
  }

  // Only a new position is news: the pointer moves many times inside one cell, or one 1/64 of a
  // cell on a free-movement grid, and each report rebuilds the view.
  private reportDragCell(view: BoardView | null, tokenId: string, over: Cell | null): void {
    const key = over ? `${over.col},${over.row}` : 'off';
    if (key === this.dragCellKey) return;
    this.dragCellKey = key;
    const token = view?.tokens.find(({ id }) => id === tokenId);
    if (!token) return;
    const origin = cell(token.col, token.row);
    this.parts.onIntent({ kind: 'tokenDragged', tokenId, origin, cell: over });
  }

  private cancelTokenDrag(press: TokenPress): true {
    this.endTokenPress();
    this.parts.onIntent({ kind: 'tokenDragCancelled', tokenId: press.tokenId });
    return true;
  }

  private releaseToken(view: BoardView | null, at: PressPoint, press: TokenPress): void {
    this.endTokenPress();
    const { tokenId } = press;
    if (releasePress(press) === 'pick') {
      return this.parts.onIntent({ kind: 'tokenPicked', tokenId, additive: at.shiftKey });
    }
    this.parts.onIntent({ kind: 'tokenDropped', tokenId, cell: dropCellAt(view, press, at.world) });
  }

  private endTokenPress(): void {
    this.tokenPress = null;
    this.dragCellKey = null;
    this.parts.tokens.release();
  }
}

// The menu the right click would open where the finger was held, anchored where it is in the page.
function holdMenuOf({ view, zoom }: PressContext, held: Hold): ReturnType<typeof menuIntentOf> {
  return view ? menuIntentOf(menuRouteOf(view, held.world, zoom), held.page) : null;
}

function dropCellAt(view: BoardView | null, press: TokenPress, world: Point): Cell | null {
  const token = view?.tokens.find(({ id }) => id === press.tokenId);
  if (!view || !token) return null;
  return dropCellOf(view.grid.cells, token, heldCenterOf(press, world), view.grid.freeMovement);
}
