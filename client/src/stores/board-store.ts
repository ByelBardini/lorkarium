import type { BoardStateDto, TokensDraggedDto, VeiledLightsChangedDto } from '@lorkarium/contracts';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { BoardEvent } from '@/services/board-events';
import type { BoardSyncFailure, TableSessionUpdate } from '@/services/table-session-api';
import { boardWithTable, type TableLinks } from '@/lib/linked-tokens';
import { IDLE_PATROLS, patrolClockOf, type PatrolClock } from '@/lib/patrol-poses';
import { lowerOffsetOf, serverNowOf, serverOffsetOf } from '@/lib/server-time';
import { changedPatchOf } from '@/lib/state-patch';
import { NO_TELEPORTS, withTeleports, type TeleportCounts } from './board-portal-reducer';
import { applyBoardEvent } from './board-reducer';
import {
  EMPTY_EXPLORED,
  exploredOfSnapshot,
  fittedExplored,
  withExplored,
  withoutExplored,
  type ExploredState,
} from './explored-reducer';
import type { CharactersStore } from './characters-store';

export type BoardStatus = 'loading' | 'ready' | 'failed';

/** The cell each token is being dragged over by someone else, by token id. */
export type DraggedCells = Readonly<Record<string, Readonly<{ col: number; row: number }>>>;

/** The confirmed board of one grid of an open table. `held` are events that cannot apply yet:
 *  before the first snapshot, after a version gap while the resync is on its way, or of the grid
 *  the group is moving to (until its snapshot). */
export type BoardStoreState = Readonly<{
  campaignId: string;
  status: BoardStatus;
  failure: BoardSyncFailure | null;
  board: BoardStateDto | null;
  held: readonly BoardEvent[];
  resyncAsked: boolean;
  /** How many snapshots arrived: each one replaces the board, so local previews are void. */
  snapshots: number;
  /** Other people's drags: drawn over the confirmed cell until the move or the drag's end. */
  dragged: DraggedCells;
  /** The crossings of each token (`token:teleportedMany`): one that rose means the token shows up
   *  in its new cell instead of sliding there. */
  teleports: TeleportCounts;
  /** How far this wall clock runs ahead of the server's (`serverOffsetOf`): the lowest seen over
   *  the snapshots and events of this table; `null` before the first. The patrols walk by it. */
  serverOffsetMs: number | null;
  /** The running patrols at the last step (`patrolClockOf`): where they show, the veiled lights
   *  where they shine (the board's own array when none walks) and when the next step falls. */
  patrol: PatrolClock;
  /** What each player of the grid has seen so far (`explored-reducer`): from the snapshot, then
   *  `fog:explored` and `fog:explorationReset`, outside the version rule. */
  explored: ExploredState;
}>;

export type BoardStore = BoardStoreState &
  Readonly<{
    apply: (update: TableSessionUpdate) => void;
    retry: () => void;
    /** Asks the snapshot again while the board stays shown (the viewer's role changed: the
     *  server redacts it anew). Asked even with a resync on its way, which may predate the change. */
    resync: () => void;
    /** The table stream changed: the linked tokens and the table's list are read from it
     *  again. */
    relink: () => void;
    /** A patrol's step came due (the room's timer): the poses are worked out again now. */
    stepPatrols: () => void;
  }>;

/** The table stream as it stands; `null` before its first sync (or for a board of no table). */
export type LinksOf = () => TableLinks | null;

const UNLINKED: LinksOf = () => null;

/** The links of an open table's grids: its table stream's characters and condition list
 *  (`null` until the first `character:sync`), read when asked. The same object while the stream
 *  did not change, so the boards' memo holds.
 *
 *  Example: `createBoardStore(campaignId, resync, tableLinksOf(characters))` */
export function tableLinksOf(characters: StoreApi<CharactersStore>): LinksOf {
  return () => {
    const confirmed = characters.getState();
    if (confirmed.version === null) return null;
    return {
      characters: confirmed.characters,
      conditionDefinitions: confirmed.conditionDefinitions,
    };
  };
}

/** A board store for one open table. A snapshot always replaces the board; an event applies only
 *  at `version + 1`, is a duplicate at or below it, and a gap asks `requestResync` once. With
 *  `linksOf`, the board shown is the grid's over the table (`boardWithTable`): the linked tokens
 *  wearing their characters, the conditions defined from the table stream's version. `wallClock`
 *  (`Date.now` when absent) stamps when each snapshot and event arrived, for the server clock.
 *
 *  Example: `const board = createBoardStore(campaignId, () => handle.resync(), tableLinksOf(characters))` */
export function createBoardStore(
  campaignId: string,
  requestResync: () => void,
  linksOf: LinksOf = UNLINKED,
  wallClock: () => number = Date.now,
): StoreApi<BoardStore> {
  return createStore<BoardStore>()((set, get) => {
    const resyncOnce = (): Partial<BoardStoreState> => {
      if (!get().resyncAsked) requestResync();
      return { resyncAsked: true };
    };
    // The patrols follow every change of the tokens, the veiled lights or the server clock.
    const settled = (next: Partial<BoardStoreState>, forced = false): Partial<BoardStoreState> => {
      const before = get();
      const patrol = patrolAfter(before, { ...before, ...next }, wallClock(), forced);
      return patrol === before.patrol ? next : { ...next, patrol };
    };
    return {
      campaignId,
      status: 'loading',
      failure: null,
      board: null,
      held: [],
      resyncAsked: false,
      snapshots: 0,
      dragged: {},
      teleports: NO_TELEPORTS,
      serverOffsetMs: null,
      patrol: IDLE_PATROLS,
      explored: EMPTY_EXPLORED,
      apply: (update) => {
        const serverOffsetMs = offsetAfter(get(), update, wallClock());
        const next = withFittedExplored(
          get(),
          withLinks(nextState(get(), update, resyncOnce), linksOf),
        );
        const patch = changedPatchOf(get(), settled({ ...next, serverOffsetMs }));
        if (patch) set(patch);
      },
      retry: () => {
        set({ status: 'loading', failure: null });
        requestResync();
      },
      resync: () => {
        set({ resyncAsked: true });
        requestResync();
      },
      relink: () => {
        const { board } = get();
        const linked = board && boardWithTable(board, linksOf());
        if (linked !== board) set(settled({ board: linked }));
      },
      stepPatrols: () => {
        const next = settled({}, true);
        if (next.patrol) set(next);
      },
    };
  });
}

/** React view of a slice of the board store (re-renders when the slice changes).
 *
 *  Example: `const scene = useBoard(store, (state) => state.board?.scene)` */
export function useBoard<T>(store: StoreApi<BoardStore>, selector: (state: BoardStore) => T): T {
  return useStore(store, selector);
}

function nextState(
  state: BoardStoreState,
  update: TableSessionUpdate,
  resyncOnce: () => Partial<BoardStoreState>,
): Partial<BoardStoreState> {
  if (update.kind === 'board') return snapshotState(state, update.state, resyncOnce);
  if (update.kind === 'boardFailed') return failedState(state, update.failure);
  if (update.kind === 'tokensDragged') return groupDraggedState(state, update.drag);
  if (update.kind === 'veiledLights') return veiledLightsState(state, update.event);
  if (update.kind === 'fogExplored' || update.kind === 'fogExplorationReset') {
    return exploredState(state, update);
  }
  if (update.kind !== 'boardEvent') return {};
  if (update.event.payload.campaignId !== state.campaignId) return {};
  // An event of another grid is the group grid moving there: it waits for that grid's snapshot.
  if (!state.board || update.event.payload.sceneId !== state.board.scene.id) {
    return { held: [...state.held, update.event] };
  }
  const dragged = withoutDragOf(state.dragged, update.event);
  return { ...eventState(state, state.board, update.event, resyncOnce), dragged };
}

// Worked out again only when what it reads changed (or a step came due); an idle board keeps
// its very clock, so no timer is asked again.
function patrolAfter(
  before: BoardStoreState,
  after: BoardStoreState,
  wallNowMs: number,
  forced: boolean,
): PatrolClock {
  const { board, serverOffsetMs } = after;
  if (!board || serverOffsetMs === null) return IDLE_PATROLS;
  const same =
    before.board?.tokens === board.tokens &&
    before.board.veiledLights === board.veiledLights &&
    before.serverOffsetMs === serverOffsetMs;
  if (same && !forced) return before.patrol;
  const { tokens, veiledLights } = board;
  const serverNowMs = serverNowOf(serverOffsetMs, wallNowMs);
  const patrol = patrolClockOf({ tokens, veiledLights, serverNowMs }, before.patrol);
  return idleAgain(before.patrol, patrol) ? before.patrol : patrol;
}

function idleAgain(before: PatrolClock, after: PatrolClock): boolean {
  const idle = before.nextChangeInMs === null && after.nextChangeInMs === null;
  return idle && before.poses === after.poses && before.veiledLights === after.veiledLights;
}

// Only what this table's server stamped counts: a snapshot or one of its events.
function offsetAfter(
  state: BoardStoreState,
  update: TableSessionUpdate,
  receivedAtMs: number,
): number | null {
  const at = stampOf(state.campaignId, update);
  if (at === null) return state.serverOffsetMs;
  return lowerOffsetOf(state.serverOffsetMs, serverOffsetOf(at, receivedAtMs));
}

function stampOf(campaignId: string, update: TableSessionUpdate): string | null {
  if (update.kind === 'board')
    return update.state.campaignId === campaignId ? update.state.at : null;
  if (update.kind !== 'boardEvent') return null;
  const { payload } = update.event;
  return payload.campaignId === campaignId ? payload.at : null;
}

function withLinks(next: Partial<BoardStoreState>, linksOf: LinksOf): Partial<BoardStoreState> {
  return next.board ? { ...next, board: boardWithTable(next.board, linksOf()) } : next;
}

function groupDraggedState(
  state: BoardStoreState,
  drag: TokensDraggedDto,
): Partial<BoardStoreState> {
  if (drag.campaignId !== state.campaignId) return {};
  if (drag.sceneId !== undefined && drag.sceneId !== state.board?.scene.id) return {};
  const others = withoutTokens(
    state.dragged,
    drag.drags.map(({ tokenId }) => tokenId),
  );
  const over = drag.drags.flatMap(({ tokenId, cell }) => (cell ? [[tokenId, cell] as const] : []));
  return { dragged: { ...others, ...Object.fromEntries(over) } };
}

// Like a drag, outside the version rule: the list replaces the board's whole. Before the first
// snapshot there is nothing to replace (the snapshot brings its own). Empty over empty keeps the
// very board, so the filter, the fog and the tint are not worked out again.
function veiledLightsState(
  state: BoardStoreState,
  event: VeiledLightsChangedDto,
): Partial<BoardStoreState> {
  const { board } = state;
  if (!board || event.campaignId !== state.campaignId || event.sceneId !== board.scene.id) {
    return {};
  }
  if (event.lights.length === 0 && board.veiledLights.length === 0) return {};
  return { board: { ...board, veiledLights: event.lights } };
}

function exploredState(
  state: BoardStoreState,
  update: Extract<TableSessionUpdate, { kind: 'fogExplored' | 'fogExplorationReset' }>,
): Partial<BoardStoreState> {
  const { board } = state;
  const { event } = update;
  if (!board || event.campaignId !== state.campaignId || event.sceneId !== board.scene.id) {
    return {};
  }
  if (update.kind === 'fogExplored') {
    return { explored: withExplored(state.explored, update.event, board.scene) };
  }
  return { explored: withoutExplored(state.explored, update.event.userId) };
}

// A resized scene (its event, or a snapshot replayed over held events) cuts the maps to it.
function withFittedExplored(
  state: BoardStoreState,
  next: Partial<BoardStoreState>,
): Partial<BoardStoreState> {
  const scene = next.board?.scene;
  if (!scene || scene === state.board?.scene) return next;
  const explored = fittedExplored(next.explored ?? state.explored, scene);
  return explored === state.explored ? next : { ...next, explored };
}

// The confirmed move (or the token's end) closes its drag, whatever its version did.
function withoutDragOf(dragged: DraggedCells, event: BoardEvent): DraggedCells {
  if (event.type === 'tokensMoved' || event.type === 'tokensTeleported') {
    return withoutTokens(
      dragged,
      event.payload.moves.map(({ tokenId }) => tokenId),
    );
  }
  if (event.type !== 'tokenMoved' && event.type !== 'tokenDeleted') return dragged;
  return withoutToken(dragged, event.payload.tokenId);
}

function withoutToken(dragged: DraggedCells, tokenId: string): DraggedCells {
  return withoutTokens(dragged, [tokenId]);
}

// Nobody dragging any of them keeps the very cells: the drag layer is not drawn again.
function withoutTokens(dragged: DraggedCells, tokenIds: readonly string[]): DraggedCells {
  if (!tokenIds.some((id) => id in dragged)) return dragged;
  return Object.fromEntries(Object.entries(dragged).filter(([id]) => !tokenIds.includes(id)));
}

function snapshotState(
  state: BoardStoreState,
  snapshot: BoardStateDto,
  resyncOnce: () => Partial<BoardStoreState>,
): Partial<BoardStoreState> {
  const explored = exploredOfSnapshot(snapshot.explored, snapshot.scene);
  const ofThisGrid = state.held.filter(({ payload }) => payload.sceneId === snapshot.scene.id);
  const teleports = teleportsInside(state.teleports, snapshot, ofThisGrid);
  const cleared = { held: [], resyncAsked: false, dragged: {} };
  const fresh = { ...state, ...cleared, board: snapshot, explored, teleports };
  const replayed = ofThisGrid.reduce<BoardStoreState>((current, event) => {
    if (!current.board) return current;
    return { ...current, ...eventState(current, current.board, event, resyncOnce) };
  }, fresh);
  return { ...replayed, status: 'ready', failure: null, snapshots: state.snapshots + 1 };
}

// The replay skips what the snapshot already brings, but a crossing among it still has to show
// with no slide: the token would cross the map to the exit and give the way away.
function teleportsInside(
  teleports: TeleportCounts,
  snapshot: BoardStateDto,
  held: readonly BoardEvent[],
): TeleportCounts {
  return held
    .filter(({ payload }) => payload.version <= snapshot.version)
    .reduce((counts, event) => withTeleports(counts, snapshot.tokens, event), teleports);
}

function eventState(
  state: BoardStoreState,
  board: BoardStateDto,
  event: BoardEvent,
  resyncOnce: () => Partial<BoardStoreState>,
): Partial<BoardStoreState> {
  if (isPhaseImagesOfThisVersion(board, event)) return { board: applyBoardEvent(board, event) };
  if (event.payload.version <= board.version) return {};
  if (event.payload.version > board.version + 1) {
    return { ...resyncOnce(), held: [...state.held, event] };
  }
  const teleports = withTeleports(state.teleports, board.tokens, event);
  return { board: applyBoardEvent(board, event), teleports };
}

// A failed resync keeps the board already shown; only a board that never loaded fails.
function failedState(state: BoardStoreState, failure: BoardSyncFailure): Partial<BoardStoreState> {
  if (state.board) return { resyncAsked: false };
  return { status: 'failed', failure };
}

// The phase images go out after the write that moved them, in its version (or the grid's, when
// a character's bar moved them): at the board's own version they still apply.
function isPhaseImagesOfThisVersion(board: BoardStateDto, event: BoardEvent): boolean {
  return event.type === 'tokenPhaseImagesChanged' && event.payload.version === board.version;
}
