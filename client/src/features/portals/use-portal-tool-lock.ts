import type { StoreApi } from 'zustand/vanilla';
import { useBoardFlag, useLockedToolDrop } from '@/features/board/use-grid-setup-lock';
import { OPEN_GATE, type PlanGate } from '@/features/plans/plan-gate';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';
import { portalCeilingOf, portalRoomGate } from './portal-plan-gate';

/** The lock of the portals tool: closed, with the plan that frees it, when the table's plan has no
 *  portals and the grid shown keeps none. With pairs kept from a better plan it opens, to hide and
 *  delete them. While closed the tool, from the toolbar or its key, falls back to Selecionar.
 *
 *  Example: `const portalLock = usePortalToolLock(table?.board ?? null, interaction)` */
export function usePortalToolLock(
  board: StoreApi<BoardStore> | null,
  interaction: StoreApi<BoardInteractionStore>,
): PlanGate {
  const { table: limits } = usePlanLimits();
  const kept = useBoardFlag(board, hasPortals);
  const lock = portalCeilingOf(limits) === 0 && !kept ? portalRoomGate(limits, 0) : OPEN_GATE;
  useLockedToolDrop(interaction, 'portals', lock);
  return lock;
}

function hasPortals(state: BoardStore): boolean {
  return (state.board?.portals.length ?? 0) > 0;
}
