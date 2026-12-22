import type { BoardStateDto, CampaignRoleDto } from '@lorkarium/contracts';
import { useEffect } from 'react';
import { seenTokensOf, type BoardSight } from '@/lib/board-sight';
import { canRunEntry, entryLabelOf, OUT_OF_SIGHT_LABEL } from '@/lib/combat-entries';
import { playerIdsOf, watchesOnly } from '@/lib/table-role';
import type { StoreApi } from 'zustand/vanilla';
import type { SightOutlineStore } from '@/stores/sight-outline-store';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';
import type { TablePresenceStore } from '@/stores/table-presence-store';
import { sightNowOf } from './use-board-sight';

export type FollowedTable = Readonly<{
  presence: StoreApi<TablePresenceStore>;
  board: StoreApi<BoardStore>;
}>;

/** Keeps the local interaction in step with the table: read only unless the connection is live
 *  (no command queue, spec §5.6) and always for a spectator (`role`), every new snapshot voids the move preview, a scene back to
 *  vision off ends the master's sight preview, and a turn that moves is said on the status line
 *  (by the entry's label, through the sight filter) and, when it lands on one token this viewer
 *  runs, selects it (its detail opens; the board centers it when out of view). Leaving the grid
 *  takes off the first end of a pair of portals not finished.
 *
 *  Example: `useInteractionFollowsTable(view.kind === 'open' ? view : null, interaction, campaign.myRole)` */
export function useInteractionFollowsTable(
  table: FollowedTable | null,
  interaction: StoreApi<BoardInteractionStore>,
  role: CampaignRoleDto,
  sightOutlines: StoreApi<SightOutlineStore>,
): void {
  const presence = table?.presence;
  const board = table?.board;
  useEffect(() => {
    if (!presence || !board) return;
    // Every command already stops at `readOnly`: a spectator is held there, live or not.
    const followStatus = (): void =>
      interaction
        .getState()
        .setReadOnly(presence.getState().status !== 'live' || watchesOnly(role));
    followStatus();
    const stopStatus = presence.subscribe(followStatus);
    const stopSnapshots = board.subscribe((next, previous) => {
      interaction.getState().followVision(next.board?.scene.vision);
      if (next.snapshots !== previous.snapshots) return interaction.getState().dropPreview();
      // Only a turn that moves is said: any other event works no filter out.
      if (turnOf(next.board) === turnOf(previous.board)) return;
      const players = playerIdsOf(presence.getState().members);
      const { outlines } = sightOutlines.getState();
      const sight = sightNowOf(next, interaction.getState(), players, outlines);
      const announcement = turnAnnouncement(previous.board, next.board, sight);
      if (!announcement) return;
      interaction.getState().say(announcement);
      selectTurnToken(next.board, interaction);
    });
    return () => {
      stopStatus();
      stopSnapshots();
      interaction.getState().dropPortalDraft();
    };
  }, [presence, board, interaction, role, sightOutlines]);
}

function turnOf(board: BoardStateDto | null): string | null {
  return board?.combat?.currentCombatantId ?? null;
}

// Never while something is dragged: the selection would jump under the pointer.
function selectTurnToken(
  board: BoardStateDto | null,
  interaction: StoreApi<BoardInteractionStore>,
): void {
  const combat = board?.combat;
  const entry = combat?.combatants.find(({ id }) => id === combat.currentCombatantId);
  const [tokenId] = entry?.tokenIds ?? [];
  if (!board || !entry || !tokenId || entry.tokenIds.length !== 1) return;
  if (interaction.getState().drag) return;
  if (canRunEntry(entry, board.tokens, board.viewer.role === 'master')) {
    interaction.getState().select(tokenId);
  }
}

// "Vez de Inimigos." when a confirmed event (not a snapshot) moves the turn to another entry; an
// entry whose tokens this viewer does not see is announced without naming them.
function turnAnnouncement(
  before: BoardStateDto | null,
  after: BoardStateDto | null,
  sight: BoardSight,
): string | null {
  const now = after?.combat?.currentCombatantId;
  if (!after || !now || now === before?.combat?.currentCombatantId) return null;
  const entry = after.combat?.combatants.find(({ id }) => id === now);
  if (!entry) return null;
  const label = entryLabelOf(entry, seenTokensOf(after, sight));
  return label === OUT_OF_SIGHT_LABEL ? 'Vez de alguém fora de vista.' : `Vez de ${label}.`;
}
