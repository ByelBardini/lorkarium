import type { PortalDto } from '@lorkarium/contracts';
import { useMemo } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import type { PortalContent } from '@/services/portal-commands';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import type { BoardStore } from '@/stores/board-store';

/** How a command of the panel ended: `refusal` says why not, when the server (or the rule) said. */
export type PortalAttempt = Readonly<{ done: boolean; refusal: string | null }>;

/** What changes on a pair, from the pair as it is when the command goes. */
export type PortalChange = (portal: PortalDto) => Partial<PortalContent>;

export type PortalPairActions = Readonly<{
  change: (change: PortalChange) => Promise<PortalAttempt>;
  setHidden: (hidden: boolean) => Promise<PortalAttempt>;
  remove: () => Promise<PortalAttempt>;
}>;

type PairStores = Readonly<{
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
}>;

/** The commands of the pair open in the panel. Edits go one at a time, each over the pair the one
 *  before it left: two fields left in a row would otherwise refuse the second one as stale.
 *
 *  Example: `const actions = usePortalPairActions(stores, portal.id); await actions.setHidden(true)` */
export function usePortalPairActions(
  { board, interaction }: PairStores,
  portalId: string,
): PortalPairActions {
  return useMemo(
    () => portalPairActionsOf({ board, interaction }, portalId),
    [board, interaction, portalId],
  );
}

function portalPairActionsOf(stores: PairStores, portalId: string): PortalPairActions {
  const { board, interaction } = stores;
  let last: Promise<unknown> = Promise.resolve();
  const onPair = (send: (portal: PortalDto) => Promise<boolean>): Promise<PortalAttempt> => {
    const attempt = last.then(() => {
      const portal = board.getState().board?.portals.find(({ id }) => id === portalId);
      return portal ? attemptOf(interaction, () => send(portal)) : { done: false, refusal: null };
    });
    last = attempt;
    return attempt;
  };
  return {
    change: (change) =>
      onPair((portal) => interaction.getState().changePortal(portal, change(portal))),
    setHidden: (hidden) => onPair(() => setPortalHidden(interaction, portalId, hidden)),
    remove: () => onPair((portal) => deletePortal(interaction, portal)),
  };
}

// The store does not say whether it went; the refusal does.
async function deletePortal(
  interaction: StoreApi<BoardInteractionStore>,
  portal: PortalDto,
): Promise<boolean> {
  await interaction.getState().deletePortal(portal);
  return true;
}

/** Hides the whole pair from the players or shows it (never on the undo stack). Answers whether it
 *  was confirmed; a refusal goes to the status line.
 *
 *  Example: `void setPortalHidden(interaction, portal.id, !portal.hidden)` */
export function setPortalHidden(
  interaction: StoreApi<BoardInteractionStore>,
  portalId: string,
  hidden: boolean,
): Promise<boolean> {
  return interaction
    .getState()
    .command((commands, scope) => commands.setPortalHidden(scope, portalId, hidden));
}

// Every refusal is a new object in the store, so the one there before is never taken for this one.
async function attemptOf(
  interaction: StoreApi<BoardInteractionStore>,
  send: () => Promise<boolean>,
): Promise<PortalAttempt> {
  const before = interaction.getState().refusal;
  const done = await send();
  const after = interaction.getState().refusal;
  return { done, refusal: after === before ? null : (after?.text ?? null) };
}
