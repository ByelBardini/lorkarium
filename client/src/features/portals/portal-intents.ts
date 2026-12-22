import type { PlanLimits } from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import type { BoardIntent } from '@/renderer/board-renderer';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';
import { PORTAL_PICKED_HINT } from '@/stores/portal-tool-flow';
import { portalCreateGate, portalEditGate } from './portal-plan-gate';

export type PortalIntentContext = Readonly<{
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  /** The table's limits (`null`: not known, nothing is stopped here). */
  limits: PlanLimits | null;
}>;

/** Routes what the board says about portals: a click on an empty cell (the A, then the B, unless
 *  the plan takes no other pair), a click on an end (the pair picked), a drag (the local preview)
 *  and a drop (one edit). Answers whether the intent was one of these.
 *
 *  Example: `if (routePortalIntent({ board, interaction, limits }, intent)) return;` */
export function routePortalIntent(context: PortalIntentContext, intent: BoardIntent): boolean {
  switch (intent.kind) {
    case 'portalSpotPicked':
      putEnd(context, intent);
      return true;
    case 'portalDropped':
      dropEnd(context, intent);
      return true;
    case 'portalPicked':
      pickPortal(context.interaction, intent.portalId);
      return true;
    case 'portalMovePreviewed':
      context.interaction.getState().pointer(intent);
      return true;
    default:
      return false;
  }
}

/** The pair picked with the portals tool, its two gestures on the status line.
 *
 *  Example: `local.setTool('portals'); pickPortal(interaction, portal.id)` */
export function pickPortal(interaction: StoreApi<BoardInteractionStore>, portalId: string): void {
  interaction.getState().pointer({ kind: 'portalPicked', portalId });
  interaction.getState().say(PORTAL_PICKED_HINT);
}

function putEnd(
  { board, interaction, limits }: PortalIntentContext,
  { col, row }: Extract<BoardIntent, { kind: 'portalSpotPicked' }>,
): void {
  const state = board.getState().board;
  if (!state) return;
  const gate = portalCreateGate(limits, state);
  if (!gate.open) return interaction.getState().say(gate.hint);
  void interaction.getState().putPortalEnd({ col, row }, state.scene);
}

// Not moved (the pair is gone, or read only): the end goes back to where the board has it.
function dropEnd(
  { board, interaction, limits }: PortalIntentContext,
  { portalId, side, col, row }: Extract<BoardIntent, { kind: 'portalDropped' }>,
): void {
  const state = board.getState().board;
  const portal = state?.portals.find(({ id }) => id === portalId);
  const local = interaction.getState();
  const goBack = (): void =>
    local.pointer({ kind: 'portalMovePreviewed', portalId, side, cell: null });
  if (!state || !portal) return goBack();
  const gate = portalEditGate(limits, state, portalId);
  if (gate.open) return void local.movePortalEnd(portal, side, { col, row }, state.scene);
  goBack();
  local.say(gate.hint);
}
