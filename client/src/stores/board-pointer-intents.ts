import type { Cell } from '@lorkarium/game-core';
import type { BoardIntent, BoardPointerIntent } from '@/renderer/board-renderer';
import type { BoardInteractionState } from './board-interaction-store';
import { afterPortalIntent, portalDraftUnder } from './portal-tool-flow';

/** Nothing selected: no tokens, drawings, areas nor any piece of the master. */
export const NO_SELECTION = {
  selectedTokenIds: [],
  selectedDrawingIds: [],
  selectedEffectAreaIds: [],
  selectedWallIds: [],
  selectedLightIds: [],
  selectedPortalId: null,
} as const;

/** No preview waiting for the server: the very same empty values each time, so dropping the
 *  previews twice changes nothing. */
export const NO_PREVIEWS = {
  preview: [],
  drawingPreview: [],
  facingPreview: {},
  resizePreview: {},
  effectAreaPreview: {},
  lightPreview: {},
  lightAimPreview: {},
  portalPreview: null,
} as const;

/** The cell under the pointer, kept beside the state and not in it: the pointer crosses cells
 *  many times a second and nothing draws it (the paste reads it, when it lands; the B of a pair
 *  being created keeps its own cell in the state). */
export type HoverCellRef = { current: Cell | null };

/** A fresh ref, off the board.
 *
 *  Example: `const state = { ..., hover: hoverCellRef() }` */
export function hoverCellRef(): HoverCellRef {
  return { current: null };
}

/** The ids picked, added to the current ones (`additive`) or in their place, without repeats. */
export function joined(
  current: readonly string[],
  tokenIds: readonly string[],
  additive: boolean,
): string[] {
  return [...new Set([...(additive ? current : []), ...tokenIds])];
}

/** The ids with `tokenId` taken out when present, added when not. */
export function toggled(ids: readonly string[], tokenId: string): string[] {
  return ids.includes(tokenId) ? ids.filter((id) => id !== tokenId) : [...ids, tokenId];
}

// A plain click or marquee replaces the whole selection (tokens and drawings); Shift adds to it.
function selectionAfter(
  state: BoardInteractionState,
  intent: BoardIntent,
): Partial<BoardInteractionState> | null {
  const kept = (additive: boolean) => (additive ? {} : NO_SELECTION);
  switch (intent.kind) {
    case 'tokenPicked': {
      const { tokenId, additive } = intent;
      const tokens = additive ? toggled(state.selectedTokenIds, tokenId) : [tokenId];
      return { ...kept(additive), selectedTokenIds: tokens };
    }
    case 'drawingPicked': {
      const { drawingId, additive } = intent;
      const drawings = additive ? toggled(state.selectedDrawingIds, drawingId) : [drawingId];
      return { ...kept(additive), selectedDrawingIds: drawings };
    }
    case 'tokensMarqueed': {
      const tokens = joined(state.selectedTokenIds, intent.tokenIds, intent.additive);
      return { ...kept(intent.additive), selectedTokenIds: tokens };
    }
    // Always right after its tokensMarqueed, which already dropped the old drawings.
    case 'drawingsMarqueed':
      return { selectedDrawingIds: joined(state.selectedDrawingIds, intent.drawingIds, true) };
    case 'effectAreaPicked': {
      const { effectAreaId, additive } = intent;
      const areas = additive ? toggled(state.selectedEffectAreaIds, effectAreaId) : [effectAreaId];
      return { ...kept(additive), selectedEffectAreaIds: areas };
    }
    // Walls are picked with their own tool: a click replaces the walls only.
    case 'wallPicked': {
      const { wallId, additive } = intent;
      return { selectedWallIds: additive ? toggled(state.selectedWallIds, wallId) : [wallId] };
    }
    // Lights are picked with their own tool: a click replaces the lights only.
    case 'lightPicked': {
      const { lightId, additive } = intent;
      return { selectedLightIds: additive ? toggled(state.selectedLightIds, lightId) : [lightId] };
    }
    // Right after its tokensMarqueed too: only adds.
    case 'effectAreasMarqueed': {
      const areas = joined(state.selectedEffectAreaIds, intent.effectAreaIds, true);
      return { selectedEffectAreaIds: areas };
    }
    default:
      return null;
  }
}

// A dragged or dropped token is routed to its own action by the board area, not here.
function isPointerIntent(intent: BoardIntent): intent is BoardPointerIntent {
  return (
    intent.kind === 'pointerDown' || intent.kind === 'pointerMove' || intent.kind === 'pointerUp'
  );
}

/** What the local board state becomes after one intent of the canvas: the camera, the selection,
 *  the ruler of the ruler tool and the portals. The hovered cell only moves the `hover` ref (no
 *  change), unless the B of a pair being created follows it.
 *
 *  Example: `set(afterIntent(get(), intent))` */
export function afterIntent(
  state: BoardInteractionState,
  intent: BoardIntent,
): Partial<BoardInteractionState> {
  if (intent.kind === 'cameraChanged') return { zoom: intent.zoom };
  if (intent.kind === 'pointerHovered') return hovered(state, intent.cell);
  const portals = afterPortalIntent(state, intent);
  if (portals) return portals;
  const selection = selectionAfter(state, intent);
  if (selection) return selection;
  if (!isPointerIntent(intent)) return {};
  if (picksOnPress(state) && intent.kind === 'pointerDown') return NO_SELECTION;
  if (state.tool !== 'ruler' || !intent.cell) return {};
  if (intent.kind === 'pointerDown') {
    return { ruler: { from: intent.cell, to: intent.cell }, measuring: true };
  }
  if (!state.measuring || !state.ruler) return {};
  const ruler = { ...state.ruler, to: intent.cell };
  return { ruler, measuring: intent.kind === 'pointerMove' };
}

// A press on the empty board drops the selection where it picks: Selecionar, or Desenhar in its
// Selecionar mode (the other draw mode starts a stroke there).
function picksOnPress(state: BoardInteractionState): boolean {
  return state.tool === 'select' || (state.tool === 'draw' && state.drawMode === 'select');
}

function hovered(state: BoardInteractionState, cell: Cell | null): Partial<BoardInteractionState> {
  state.hover.current = cell;
  return portalDraftUnder(state, cell);
}
