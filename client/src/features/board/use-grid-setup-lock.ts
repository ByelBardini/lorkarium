import { useEffect, useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { usePlanLock } from '@/features/plans/use-plan-limits';
import type { PlanGate } from '@/features/plans/plan-gate';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';
import type { BoardTool } from '@/stores/board-tool-state';

/** The setup lock of the grid shown: closed, with the readOnly sentence, when the server marked
 *  its scene `planLocked` (past the owner's plan). While closed the walls editor cannot stay
 *  picked: Paredes, from the toolbar or its key, falls back to Selecionar and says why. Doors,
 *  vision and play stay free.
 *
 *  Example: `const setupLock = useGridSetupLock(table?.board ?? null, interaction)` */
export function useGridSetupLock(
  board: StoreApi<BoardStore> | null,
  interaction: StoreApi<BoardInteractionStore>,
): PlanGate {
  const lock = usePlanLock('scenes', { planLocked: useBoardFlag(board, isPlanLocked) });
  useLockedToolDrop(interaction, 'walls', lock);
  return lock;
}

/** Keeps `tool` from staying picked while its `lock` is closed: from the toolbar or its key, it
 *  falls back to Selecionar and the status line says why.
 *
 *  Example: `useLockedToolDrop(interaction, 'portals', lock)` */
export function useLockedToolDrop(
  interaction: StoreApi<BoardInteractionStore>,
  tool: BoardTool,
  lock: PlanGate,
): void {
  const { hint } = lock;
  useEffect(() => {
    if (hint === null) return;
    const drop = (): void => {
      const state = interaction.getState();
      if (state.tool !== tool) return;
      state.setTool('select');
      state.say(hint);
    };
    drop();
    return interaction.subscribe(drop);
  }, [interaction, tool, hint]);
}

/** A yes or no about the board shown (`false` with none), read by a function that stays the same.
 *  A boolean, not the scene: a token moving on the board does not render the room again.
 *
 *  Example: `useBoardFlag(board, isPlanLocked)` */
export function useBoardFlag(
  board: StoreApi<BoardStore> | null,
  read: (state: BoardStore) => boolean,
): boolean {
  const [flag, setFlag] = useState(false);
  useEffect(() => {
    const follow = (): void => setFlag(board ? read(board.getState()) : false);
    follow();
    return board?.subscribe(follow);
  }, [board, read]);
  return flag;
}

function isPlanLocked(state: BoardStore): boolean {
  return state.board?.scene.planLocked ?? false;
}
