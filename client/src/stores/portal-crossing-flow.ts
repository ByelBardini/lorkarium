import type { BoardStateDto } from '@lorkarium/contracts';
import {
  enteredPortal,
  touchedPortal,
  type PortalEnd,
  type PortalPair,
  type TokenBox,
} from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import type { TokenMove } from '@/lib/edit-history';
import { posedTokenOf } from '@/lib/patrol-poses';
import { watchesOnly } from '@/lib/table-role';
import type { BoardCommandFailure } from '@/services/board-command-sender';
import type { BoardInteractionDeps, BoardInteractionStore } from './board-interaction-store';
import type { BoardStore, BoardStoreState } from './board-store';

/** Tokens standing on one end of a pair, to cross together. */
export type PortalGroup = PortalEnd & Readonly<{ tokenIds: readonly string[] }>;

/** "Atravessar?" to this viewer, until it is answered or the tokens leave the end. */
export type PortalQuestion = PortalGroup &
  Readonly<{
    /** Tells its own answer from the one of an earlier question. */
    serial: number;
    sending: boolean;
    /** Why the last try was refused. */
    failure: BoardCommandFailure | null;
  }>;

/** A move of this viewer the server confirmed; `anchorId` is the token dragged (`null`: none). */
export type ConfirmedMove = Readonly<{ moves: readonly TokenMove[]; anchorId: string | null }>;

export type PortalCrossingSlice = Readonly<{
  /** The last one, which `watchPortalCrossing` reads against the board. */
  confirmedMove: ConfirmedMove | null;
  portalQuestion: PortalQuestion | null;
  /** Called by the move flows after the server's ok: never by undo, a patrol or a crossing. */
  noteConfirmedMove: (moves: readonly TokenMove[], anchorId: string | null) => void;
  askToCross: (group: PortalGroup) => void;
  /** "Atravessar": the question open, or `group` right away (the token menu). */
  crossPortal: (group?: PortalGroup) => Promise<void>;
  /** "Ficar" or Esc: nothing is sent, and it is not asked again until a token enters again. */
  stayOnPortal: () => void;
}>;

type StoreAccess = Pick<StoreApi<BoardInteractionStore>, 'getState' | 'setState'>;
type Stepped = Readonly<{ tokenId: string; before: TokenBox; after: TokenBox }>;

/** The part of the interaction store that asks "Atravessar?" and sends the crossing. While the
 *  command is on its way or the table is disconnected, neither answer does anything.
 *
 *  Example: `...portalCrossingOf(deps, store)` */
export function portalCrossingOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
): PortalCrossingSlice {
  let serial = 0;
  const askToCross = (group: PortalGroup): void => {
    serial += 1;
    store.setState({ portalQuestion: { ...group, serial, sending: false, failure: null } });
  };
  return {
    confirmedMove: null,
    portalQuestion: null,
    noteConfirmedMove: (moves, anchorId) => {
      if (moves.length > 0) store.setState({ confirmedMove: { moves, anchorId } });
    },
    askToCross,
    crossPortal: async (group) => {
      const { readOnly, portalQuestion } = store.getState();
      if (readOnly || portalQuestion?.sending) return;
      if (group) askToCross(group);
      await sendCrossing(deps, store);
    },
    stayOnPortal: () => store.setState(stayedOnPortal(store.getState())),
  };
}

/** The question taken off by "Ficar" or Esc; no change while neither answer works.
 *
 *  Example: `set({ ...NO_SELECTION, ...stayedOnPortal(get()) })` */
export function stayedOnPortal({
  portalQuestion,
  readOnly,
}: Pick<BoardInteractionStore, 'portalQuestion' | 'readOnly'>): Partial<PortalCrossingSlice> {
  return !portalQuestion || portalQuestion.sending || readOnly ? {} : { portalQuestion: null };
}

async function sendCrossing(deps: BoardInteractionDeps, store: StoreAccess): Promise<void> {
  const asked = store.getState().portalQuestion;
  if (!asked) return;
  store.setState({ portalQuestion: { ...asked, sending: true, failure: null } });
  const result = await deps.commands.crossPortal(deps.scopeOf(), asked.portalId, asked.tokenIds);
  // Another portal may have been entered meanwhile: that question is not this answer's.
  const now = store.getState().portalQuestion;
  if (now?.serial !== asked.serial) return;
  const refused = result.ok ? null : { ...now, sending: false, failure: result.failure };
  store.setState({ portalQuestion: refused });
}

/** Asks "Atravessar?" when a confirmed move of this viewer enters a portal of `board`, and takes
 *  the question off once nobody asked about stands on that end any more. The returned function
 *  stops it and takes the question off (the room shows another grid).
 *
 *  Example: `useEffect(() => watchPortalCrossing(board, interaction), [board, interaction])` */
export function watchPortalCrossing(
  board: StoreApi<BoardStore>,
  interaction: StoreApi<BoardInteractionStore>,
): () => void {
  const review = (): void => reviewQuestion(board.getState(), interaction);
  const stopInteraction = interaction.subscribe((now, before) => {
    if (before.readOnly && !now.readOnly) forgetFailure(interaction);
    if (!now.confirmedMove || now.confirmedMove === before.confirmedMove) return;
    const { board: state, resyncAsked } = board.getState();
    const group = state && groupEntering(state, now.confirmedMove, now.selectedTokenIds);
    if (!group) return;
    interaction.getState().askToCross(group);
    // With events missing the board may not show the move yet: the snapshot will.
    if (!resyncAsked) review();
  });
  const stopBoard = board.subscribe(review);
  return () => {
    stopInteraction();
    stopBoard();
    interaction.setState({ portalQuestion: null });
  };
}

/** Which of `tokenIds` this viewer may take across from `end` now, in the order given.
 *
 *  Example: `crossersOf(board.getState(), { portalId, side: 'a' }, selectedTokenIds)` */
export function crossersOf(
  { board, patrol }: Pick<BoardStoreState, 'board' | 'patrol'>,
  end: PortalEnd,
  tokenIds: readonly string[],
): string[] {
  const pair = board?.portals.find(({ id }) => id === end.portalId);
  if (!board || !pair || watchesOnly(board.viewer.role)) return [];
  return tokenIds.filter((tokenId) => {
    const token = board.tokens.find(({ id }) => id === tokenId);
    return !!token?.canControl && standsOn(posedTokenOf(token, patrol.poses), end, pair);
  });
}

function reviewQuestion(
  state: BoardStoreState,
  interaction: StoreApi<BoardInteractionStore>,
): void {
  const { portalQuestion } = interaction.getState();
  if (!portalQuestion || !state.board) return;
  const tokenIds = crossersOf(state, portalQuestion, portalQuestion.tokenIds);
  if (tokenIds.length === portalQuestion.tokenIds.length) return;
  const left = tokenIds.length > 0 ? { ...portalQuestion, tokenIds } : null;
  interaction.setState({ portalQuestion: left });
}

function forgetFailure(interaction: StoreApi<BoardInteractionStore>): void {
  const { portalQuestion } = interaction.getState();
  if (!portalQuestion?.failure) return;
  interaction.setState({ portalQuestion: { ...portalQuestion, failure: null } });
}

// The first to enter decides which portal; whoever moved and stands on that end goes along.
function groupEntering(
  { tokens, portals }: BoardStateDto,
  move: ConfirmedMove,
  selectedTokenIds: readonly string[],
): PortalGroup | null {
  const stepped = inChoiceOrder(move, selectedTokenIds).flatMap(({ tokenId, from, to }) => {
    const token = tokens.find(({ id }) => id === tokenId);
    if (!token) return [];
    const { width, height } = token;
    return [{ tokenId, before: { ...from, width, height }, after: { ...to, width, height } }];
  });
  const end = firstEntered(stepped, portals);
  const pair = portals.find(({ id }) => id === end?.portalId);
  if (!end || !pair) return null;
  const crossing = stepped.filter(({ after }) => standsOn(after, end, pair));
  return { ...end, tokenIds: crossing.map(({ tokenId }) => tokenId) };
}

function firstEntered(
  stepped: readonly Stepped[],
  portals: readonly PortalPair[],
): PortalEnd | null {
  for (const { before, after } of stepped) {
    const end = enteredPortal(before, after, portals);
    if (end) return end;
  }
  return null;
}

// The dragged token first, then the order they were selected in.
function inChoiceOrder(
  { moves, anchorId }: ConfirmedMove,
  selectedTokenIds: readonly string[],
): TokenMove[] {
  const rankOf = ({ tokenId }: TokenMove): number => {
    if (tokenId === anchorId) return -1;
    const at = selectedTokenIds.indexOf(tokenId);
    return at < 0 ? selectedTokenIds.length : at;
  };
  return moves.toSorted((one, other) => rankOf(one) - rankOf(other));
}

// The rule of the server: of the two ends of the pair, the one the token covers most.
function standsOn(token: TokenBox, { side }: PortalEnd, pair: PortalPair): boolean {
  return touchedPortal(token, [pair])?.side === side;
}
