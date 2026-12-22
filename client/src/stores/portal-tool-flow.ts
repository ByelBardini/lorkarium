import type { DrawingColorDto, PortalDto, PortalEndDto } from '@lorkarium/contracts';
import {
  footprintFits,
  portalPairFits,
  type Cell,
  type PortalSide,
  type SceneSize,
} from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import type { BoardIntent } from '@/renderer/board-renderer';
import type { PortalDraft, PortalMovePreview } from '@/renderer/portal-view';
import type { BoardCommandFailure } from '@/services/board-command-sender';
import { portalContentOf, type PortalContent } from '@/services/portal-commands';
import type { BoardInteractionDeps, BoardInteractionStore } from './board-interaction-store';

/** The status line of the portals tool with no A put. */
export const PORTAL_HINT = 'Clique onde fica o primeiro portal.';
/** The status line with a pair picked. */
export const PORTAL_PICKED_HINT = 'Arraste um portal para movê-lo; Delete exclui o par.';
/** The status line while the A is put and the B is not. */
export const PORTAL_B_HINT = 'Clique onde fica o portal B; Esc desiste.';

/** The A put on this screen only, waiting for the click of the B. */
export type PendingPortal = PortalDraft &
  Readonly<{
    /** The grid the A was put on: it does not follow the group to another. */
    sceneId: string;
    /** Both ends clicked and the server not answered yet: the B stays where it was clicked. */
    sending: boolean;
  }>;

/** What this viewer does to the portals. */
export type PortalToolState = Readonly<{
  /** The pair the master picked with the portals tool. */
  selectedPortalId: string | null;
  /** Where one end is dragged here and not yet confirmed. */
  portalPreview: PortalMovePreview | null;
  portalDraft: PendingPortal | null;
  /** The color of the next pair: the last one the master put on a pair. */
  portalColor: DrawingColorDto;
}>;

export type PortalToolActions = Readonly<{
  /** The portals tool clicked on an empty cell: the A stays here, the B sends the pair. */
  putPortalEnd: (spot: Cell, scene: SceneSize) => Promise<void>;
  /** An end dropped: one edit of the pair, one undo entry; over the other end it goes back. */
  movePortalEnd: (portal: PortalDto, side: PortalSide, to: Cell, scene: SceneSize) => Promise<void>;
  /** The panel of the pair picked: one edit, one undo entry. Answers whether the pair has the
   *  changes now (a refusal goes to the status line and to `refusal`). */
  changePortal: (portal: PortalDto, changes: Partial<PortalContent>) => Promise<boolean>;
  /** The color of the next pair, picked in the panel; an A already put takes it too. */
  setPortalColor: (color: DrawingColorDto) => void;
  /** Delete on the pair picked, or "Excluir par". */
  deletePortal: (portal: PortalDto) => Promise<void>;
  /** The master left the grid: the A put and not paired goes. */
  dropPortalDraft: () => void;
}>;

/** A change on this side of the portals, with what the status line says after it. */
type PortalStateChange = Partial<PortalToolState & Readonly<{ notice: string | null }>>;

type StoreAccess = Pick<StoreApi<BoardInteractionStore>, 'getState' | 'setState'>;

/** No pair picked, no A put; the first pair is violet. */
export const PORTAL_TOOL_START: PortalToolState = {
  selectedPortalId: null,
  portalPreview: null,
  portalDraft: null,
  portalColor: 'violet',
};

/** The actions of the portals tool over the interaction store: nothing is sent while read only,
 *  each confirmed one goes on the undo stack and a refusal goes to the status line.
 *
 *  Example: `...portalToolActionsOf(deps, store)` */
export function portalToolActionsOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
): PortalToolActions {
  return {
    putPortalEnd: (spot, scene) => putPortalEndOf(deps, store, spot, scene),
    movePortalEnd: (portal, side, to, scene) =>
      movePortalEndOf(deps, store, { portal, side, to }, scene),
    changePortal: (portal, changes) => changePortalOf(deps, store, portal, changes),
    setPortalColor: (portalColor) => setPortalColorOf(store, portalColor),
    deletePortal: (portal) => deletePortalOf(deps, store, portal),
    dropPortalDraft: () => store.setState(withoutPortalDraft(store.getState())),
  };
}

/** What an intent of the canvas changes on this side of the portals: a pair picked (the A put and
 *  not paired goes) or an end being dragged; `null` for any other intent.
 *
 *  Example: `const change = afterPortalIntent(state, intent); if (change) return change;` */
export function afterPortalIntent(
  state: PortalToolState,
  intent: BoardIntent,
): PortalStateChange | null {
  if (intent.kind === 'portalPicked') {
    return { selectedPortalId: intent.portalId, ...withoutPortalDraft(state) };
  }
  if (intent.kind !== 'portalMovePreviewed') return null;
  const { portalId, side, cell } = intent;
  return { portalPreview: cell && { portalId, side, cell } };
}

/** The B under the pointer while the A waits for it: nowhere off the grid or over the A, and still
 *  once clicked. With no A put, nothing changes.
 *
 *  Example: `return portalDraftUnder(state, intent.cell)` */
export function portalDraftUnder(
  { portalDraft }: Pick<PortalToolState, 'portalDraft'>,
  over: Cell | null,
): PortalStateChange {
  if (!portalDraft || portalDraft.sending) return {};
  const b = over && !sameCell(over, portalDraft.a) ? over : null;
  return { portalDraft: { ...portalDraft, b } };
}

/** The A put and not paired taken off, with the status line back to `notice`; no change with none.
 *
 *  Example: `set({ canChooseLayer: false, ...withoutPortalDraft(get(), null) })` */
export function withoutPortalDraft(
  { portalDraft }: Pick<PortalToolState, 'portalDraft'>,
  notice: string | null = PORTAL_HINT,
): PortalStateChange {
  return portalDraft ? { portalDraft: null, notice } : {};
}

/** `withoutPortalDraft` when the store now looks at another grid (the group's one moved).
 *
 *  Example: `change({ ...NO_PREVIEWS, ...portalDraftOn(deps.scopeOf().sceneId, get()) })` */
export function portalDraftOn(
  sceneId: string,
  state: Pick<PortalToolState, 'portalDraft'>,
): PortalStateChange {
  return state.portalDraft?.sceneId === sceneId ? {} : withoutPortalDraft(state);
}

async function putPortalEndOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  spot: Cell,
  scene: SceneSize,
): Promise<void> {
  const { readOnly, portalDraft, portalColor } = store.getState();
  if (readOnly || portalDraft?.sending) return;
  if (portalDraft) return sendPortal(deps, store, { ...portalDraft, b: spot }, scene);
  const { sceneId } = deps.scopeOf();
  store.setState({
    selectedPortalId: null,
    // A copy: `sendPortal` knows its own draft by the identity of the A.
    portalDraft: { color: portalColor, a: { ...spot }, b: null, sceneId, sending: false },
    notice: PORTAL_B_HINT,
  });
}

// Esc or another tool may come before the answer: the pair stays undoable, but only the draft that
// was sent is let go, and only its pair is picked.
async function sendPortal(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  draft: PendingPortal & Readonly<{ b: Cell }>,
  scene: SceneSize,
): Promise<void> {
  const portal = { name: null, color: draft.color, a: smallEndAt(draft.a), b: smallEndAt(draft.b) };
  if (!endsFit(deps, store, portal, scene)) return;
  store.setState({ portalDraft: { ...draft, sending: true } });
  const result = await deps.commands.createPortal(deps.scopeOf(), portal, false);
  const waiting = store.getState().portalDraft?.a === draft.a;
  if (!result.ok) {
    if (waiting) store.setState({ portalDraft: { ...draft, sending: false } });
    return sayRefusal(deps, store, result.failure);
  }
  const [id] = result.createdIds ?? [];
  if (id) deps.recordEdit?.([{ kind: 'portalAdded', id, portal, hidden: false }]);
  if (!waiting) return;
  const notice = id ? PORTAL_PICKED_HINT : PORTAL_HINT;
  store.setState({ portalDraft: null, selectedPortalId: id ?? null, notice });
}

type EndMove = Readonly<{ portal: PortalDto; side: PortalSide; to: Cell }>;

async function movePortalEndOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  { portal, side, to }: EndMove,
  scene: SceneSize,
): Promise<void> {
  const end = { ...portal[side], col: to.col, row: to.row };
  const ends = { a: portal.a, b: portal.b, [side]: end };
  if (sameCell(portal[side], to) || !endsFit(deps, store, ends, scene)) {
    return store.setState({ portalPreview: null });
  }
  const portalPreview = { portalId: portal.id, side, cell: to };
  store.setState({ portalPreview });
  await changePortalOf(deps, store, portal, { [side]: end });
  // Another drag may have started meanwhile: only this one is let go.
  if (store.getState().portalPreview === portalPreview) store.setState({ portalPreview: null });
}

async function changePortalOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  portal: PortalDto,
  changes: Partial<PortalContent>,
): Promise<boolean> {
  if (store.getState().readOnly) return false;
  const from = portalContentOf(portal);
  const to = { ...from, ...changes };
  if (samePortalContent(from, to)) return true;
  const result = await deps.commands.updatePortal(deps.scopeOf(), portal.id, to, from);
  if (!result.ok) {
    sayRefusal(deps, store, result.failure);
    return false;
  }
  deps.recordEdit?.([{ kind: 'portalChanged', id: portal.id, from, to }]);
  if (from.color !== to.color) store.setState({ portalColor: to.color });
  return true;
}

// The draft keeps its A, by which `sendPortal` knows it; one already sent went in its color.
function setPortalColorOf(store: StoreAccess, portalColor: DrawingColorDto): void {
  const { portalDraft } = store.getState();
  if (!portalDraft || portalDraft.sending) return store.setState({ portalColor });
  store.setState({ portalColor, portalDraft: { ...portalDraft, color: portalColor } });
}

async function deletePortalOf(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  { id, hidden, ...content }: PortalDto,
): Promise<void> {
  if (store.getState().readOnly) return;
  const portal = portalContentOf(content);
  const result = await deps.commands.deletePortal(deps.scopeOf(), id, portal);
  if (!result.ok) return sayRefusal(deps, store, result.failure);
  if (store.getState().selectedPortalId === id) {
    store.setState({ selectedPortalId: null, notice: PORTAL_HINT });
  }
  deps.recordEdit?.([{ kind: 'portalRemoved', id, portal, hidden }]);
}

// The server refuses it too; checked here first, nothing is sent.
function endsFit(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  { a, b }: Pick<PortalContent, 'a' | 'b'>,
  scene: SceneSize,
): boolean {
  if (portalPairFits(a, b, scene)) return true;
  const inside = footprintFits(scene, a, a) && footprintFits(scene, b, b);
  sayRefusal(deps, store, inside ? 'portal_ends_overlap' : 'out_of_scene');
  return false;
}

function smallEndAt({ col, row }: Cell): PortalEndDto {
  return { col, row, width: 1, height: 1, imageAssetId: null };
}

function sameCell(one: Cell, other: Cell): boolean {
  return one.col === other.col && one.row === other.row;
}

const END_FIELDS = ['col', 'row', 'width', 'height', 'imageAssetId'] as const;

function samePortalContent(one: PortalContent, other: PortalContent): boolean {
  const sameEnd = (side: PortalSide): boolean =>
    END_FIELDS.every((field) => one[side][field] === other[side][field]);
  return one.name === other.name && one.color === other.color && sameEnd('a') && sameEnd('b');
}

function sayRefusal(
  deps: BoardInteractionDeps,
  store: StoreAccess,
  failure: BoardCommandFailure,
): void {
  store.setState({ notice: deps.describeRefusal(failure) });
}
