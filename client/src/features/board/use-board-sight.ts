import type { BoardStateDto } from '@lorkarium/contracts';
import type { ExploredMap } from '@lorkarium/game-core';
import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  boardSightOf,
  poseShapingIdsOf,
  sightWithMovedOf,
  type BoardSight,
} from '@/lib/board-sight';
import type { TokenLanding } from '@/lib/light-sources';
import { shownVeiledLightsOf, type PatrolClock } from '@/lib/patrol-poses';
import { shownCellsOf } from '@/lib/shown-cells';
import { shownExploredOf } from '@/lib/shown-explored';
import { sightGeometryOf, type SightGeometry, type SightOutlines } from '@/lib/sight-geometry';
import {
  useBoardInteraction,
  type BoardInteractionState,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { useBoard, type BoardStore, type BoardStoreState } from '@/stores/board-store';
import { useTablePlayers } from './table-players';
import { useTableSightOutlines } from './table-sight-outlines';

const CLEAR_SIGHT: BoardSight = {
  active: false,
  mode: 'off',
  levels: new Map(),
  eyes: [],
  eyeTokenIds: [],
  noEyes: false,
  seenDoorIds: null,
  previewBlind: false,
  magicEyes: [],
};

/** The master's "Ver como os selecionados": the selected tokens are the eyes; `null` when off.
 *
 *  Example: `boardSightOf(board, { previewEyeIds: previewEyeIdsOf(interaction.getState()) })` */
export function previewEyeIdsOf(
  state: Pick<BoardInteractionState, 'sightPreview' | 'selectedTokenIds'>,
): readonly string[] | null {
  return state.sightPreview ? state.selectedTokenIds : null;
}

/** The part of a table's board store the filter reads: the confirmed board, other people's drags
 *  and the running patrols (absent: none walks). */
export type SightTable = Pick<BoardStoreState, 'board' | 'dragged'> &
  Partial<Pick<BoardStoreState, 'patrol'>>;

/** The part of the interaction the filter reads: the master's preview, this viewer's drag and the
 *  move waiting for the server. */
export type SightInteraction = Pick<
  BoardInteractionState,
  'sightPreview' | 'selectedTokenIds' | 'drag' | 'preview' | 'facingPreview'
>;

/** What this viewer sees of the board right now, for code outside React (the keys). `playerIds`
 *  are the table's players (`playerIdsOf`, `useTablePlayers`): a spectator's eyes are their
 *  tokens; `outlines` are the room's (`useTableSightOutlines`, or the store's `getState().outlines`
 *  above the room's contexts). Every caller passes both, or the consumers would disagree and redo
 *  the filter.
 *
 *  Example: `seenTokensOf(board, sightNowOf(board.getState(), interaction.getState(), players, outlines))` */
export function sightNowOf(
  table: SightTable,
  interaction: SightInteraction,
  playerIds: readonly string[],
  outlines: SightOutlines,
): BoardSight {
  if (!table.board) return CLEAR_SIGHT;
  const { drag, preview, facingPreview } = interaction;
  const { dragged, board, patrol } = table;
  const patrols = patrol?.poses;
  const { tokens } = board;
  const landing = shownCellsOf({ patrols, dragged, drag, preview, facingPreview, tokens });
  return rememberedSightOf(
    walkedBoardOf(board, patrol),
    { previewEyeIds: previewEyeIdsOf(interaction), playerIds, outlines },
    landing,
  );
}

// The veiled light of a hidden patrol shines from where the walk is now.
function walkedBoardOf(board: BoardStateDto, patrol: PatrolClock | undefined): BoardStateDto {
  const veiledLights = shownVeiledLightsOf(board.veiledLights, patrol);
  return veiledLights === board.veiledLights ? board : { ...board, veiledLights };
}

/** What the filter reads of the board: a drawing, a presence or a version bump hand a new board
 *  with these same parts, and the filter is not worked out again. */
type SightParts = Readonly<{
  vision: BoardStateDto['scene']['vision'];
  viewer: string;
  tokens: BoardStateDto['tokens'];
  walls: BoardStateDto['walls'];
  lights: BoardStateDto['lights'];
  veiledLights: BoardStateDto['veiledLights'];
  /** The sight walls and the blockers: a blocker that moves or an outline that arrives redo it. */
  geometry: SightGeometry;
  previewKey: string;
  /** The players by their ids, only for a spectator (nobody else looks through them). */
  playersKey: string;
}>;

/** Who looks, and the outlines the blockers among what they look at are cut by. */
type Watchers = Readonly<{
  previewEyeIds: readonly string[] | null;
  playerIds: readonly string[];
  outlines: SightOutlines;
}>;

type RememberedSight = Readonly<{
  parts: SightParts;
  /** Where the eyes and the lit tokens show: any change there redoes the whole filter. */
  shapingKey: string;
  landing: TokenLanding;
  sight: BoardSight;
}>;

// Six components and the keys ask for the sight, and a drag asks again at every cell: the last
// computation is kept, so each change is computed once and every consumer gets the same instance.
// A drag of a token that is nobody's eye and carries no light only works its own level out again.
// One memory per grid (its scene, replaced only by a scene change or a snapshot): the group grid
// and the tab shown asked in turn would otherwise redo each other's filter cold.
const lastSights = new WeakMap<BoardStateDto['scene'], RememberedSight>();

function rememberedSightOf(
  board: BoardStateDto,
  watchers: Watchers,
  landing: TokenLanding,
): BoardSight {
  const { previewEyeIds, playerIds, outlines } = watchers;
  const parts = partsOf(board, watchers, sightGeometryOf(board, outlines, landing));
  const shapingKey = poseKeyOf(landing, poseShapingIdsOf(board, previewEyeIds, playerIds));
  const last = lastSights.get(board.scene);
  if (last && sameParts(last.parts, parts) && last.shapingKey === shapingKey) {
    const moved = movedIdsOf(last.landing, landing);
    if (moved.length === 0) return last.sight;
    const sight = sightWithMovedOf(last.sight, board, { ...watchers, landing }, moved);
    lastSights.set(board.scene, { parts, shapingKey, landing, sight });
    return sight;
  }
  const sight = boardSightOf(board, { ...watchers, landing });
  lastSights.set(board.scene, { parts, shapingKey, landing, sight });
  return sight;
}

// The roster hands a new array of players at every absence: the key is their ids, and only a
// spectator's (a player's or the master's filter never reads them).
function partsOf(
  board: BoardStateDto,
  { previewEyeIds, playerIds }: Watchers,
  geometry: SightGeometry,
): SightParts {
  const { scene, viewer, tokens, walls, lights, veiledLights } = board;
  const spectator = viewer.role === 'spectator';
  return {
    vision: scene.vision,
    viewer: `${viewer.userId}:${viewer.role}`,
    tokens,
    walls,
    lights,
    veiledLights,
    geometry,
    previewKey: JSON.stringify(previewEyeIds),
    playersKey: spectator ? [...playerIds].sort().join(',') : '',
  };
}

function sameParts(a: SightParts, b: SightParts): boolean {
  return (
    a.vision === b.vision &&
    a.viewer === b.viewer &&
    a.tokens === b.tokens &&
    a.walls === b.walls &&
    a.lights === b.lights &&
    a.veiledLights === b.veiledLights &&
    a.geometry === b.geometry &&
    a.previewKey === b.previewKey &&
    a.playersKey === b.playersKey
  );
}

function poseKeyOf(landing: TokenLanding, ids: ReadonlySet<string>): string {
  const shaping = [...landing].filter(([id]) => ids.has(id));
  return JSON.stringify(shaping.sort(([a], [b]) => a.localeCompare(b)));
}

function movedIdsOf(before: TokenLanding, after: TokenLanding): string[] {
  const ids = new Set([...before.keys(), ...after.keys()]);
  return [...ids].filter((id) => {
    const was = before.get(id);
    const now = after.get(id);
    return was?.col !== now?.col || was?.row !== now?.row || was?.facing !== now?.facing;
  });
}

/** The sight filter of the room, recomputed when the confirmed board, a drag (this viewer's, the
 *  move waiting for the server or other people's), a patrol's step, a turn before the ack, the master's preview or
 *  the table's players (`TablePlayersContext`, for a spectator) change: the one filter the
 *  canvas, the list "Na cena" and the keys go through.
 *
 *  Example: `const sight = useBoardSight(board, interaction)` */
export function useBoardSight(
  board: StoreApi<BoardStore>,
  interaction: StoreApi<BoardInteractionStore>,
): BoardSight {
  const state = useBoard(board, (current) => current.board);
  const dragged = useBoard(board, (current) => current.dragged);
  const patrol = useBoard(board, (current) => current.patrol);
  const sightPreview = useBoardInteraction(interaction, (current) => current.sightPreview);
  const selectedTokenIds = useBoardInteraction(interaction, (current) => current.selectedTokenIds);
  const drag = useBoardInteraction(interaction, (current) => current.drag);
  const preview = useBoardInteraction(interaction, (current) => current.preview);
  const facingPreview = useBoardInteraction(interaction, (current) => current.facingPreview);
  const players = useTablePlayers();
  const outlines = useTableSightOutlines();
  return useMemo(
    () =>
      sightNowOf(
        { board: state, dragged, patrol },
        { sightPreview, selectedTokenIds, drag, preview, facingPreview },
        players,
        outlines,
      ),
    [
      state,
      dragged,
      patrol,
      sightPreview,
      selectedTokenIds,
      drag,
      preview,
      facingPreview,
      players,
      outlines,
    ],
  );
}

/** The sight for a panel that only names what is seen (the list "Na cena", the dock): read from
 *  the stores outside React, it renders the panel only when a level, an eye or the mode changes,
 *  never at each cell of a drag or a patrol step that keeps the same tokens seen. The `eyes` of
 *  what it gives may be of an earlier pose: the canvas goes through `useBoardSight`.
 *
 *  Example: `const seen = seenTokensOf(state, useBoardSeen(board, interaction))` */
export function useBoardSeen(
  board: StoreApi<BoardStore>,
  interaction: StoreApi<BoardInteractionStore>,
): BoardSight {
  const players = useTablePlayers();
  const outlines = useTableSightOutlines();
  const shown = useRef<BoardSight>(CLEAR_SIGHT);
  const subscribe = useCallback(
    (notify: () => void) => {
      const fromBoard = board.subscribe(notify);
      const fromInteraction = interaction.subscribe(notify);
      return () => {
        fromBoard();
        fromInteraction();
      };
    },
    [board, interaction],
  );
  const snapshot = useCallback((): BoardSight => {
    const now = sightNowOf(board.getState(), interaction.getState(), players, outlines);
    if (!sameSeen(shown.current, now)) shown.current = now;
    return shown.current;
  }, [board, interaction, players, outlines]);
  return useSyncExternalStore(subscribe, snapshot);
}

function sameSeen(a: BoardSight, b: BoardSight): boolean {
  if (a === b) return true;
  const sameLook = a.active === b.active && a.mode === b.mode && a.noEyes === b.noEyes;
  if (!sameLook || a.previewBlind !== b.previewBlind) return false;
  if (a.eyeTokenIds.join() !== b.eyeTokenIds.join()) return false;
  return sameLevels(a.levels, b.levels);
}

function sameLevels(a: BoardSight['levels'], b: BoardSight['levels']): boolean {
  if (a.size !== b.size) return false;
  for (const [id, level] of a) if (b.get(id) !== level) return false;
  return true;
}

/** The memory this viewer shows dimmed under the fog (`shownExploredOf`) for the sight it looks
 *  through; `null` before the first snapshot.
 *
 *  Example: `shownExploredNowOf(board.getState(), sightNowOf(board.getState(), …))` */
export function shownExploredNowOf(
  table: Pick<BoardStoreState, 'board' | 'explored'>,
  sight: BoardSight,
): ExploredMap | null {
  const { board, explored } = table;
  if (!board) return null;
  const { viewer, scene, tokens } = board;
  return shownExploredOf({ explored, viewer, scene, sight, tokens });
}

/** The memory the canvas shows under the fog, for the sight of `useBoardSight`: the same
 *  instance while the memory, the board and the sight stay.
 *
 *  Example: `buildBoardView({ …, sight, explored: useShownExplored(board, sight) })` */
export function useShownExplored(
  board: StoreApi<BoardStore>,
  sight: BoardSight,
): ExploredMap | null {
  const state = useBoard(board, (current) => current.board);
  const explored = useBoard(board, (current) => current.explored);
  return useMemo(
    () => shownExploredNowOf({ board: state, explored }, sight),
    [state, explored, sight],
  );
}
