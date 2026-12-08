import type { TableTokenRights } from '@lorkarium/game-core';
import type { StoreApi } from 'zustand/vanilla';
import { useSightOutlines, type SightOutlineStore } from '@/stores/sight-outline-store';
import {
  NO_INITIATIVE_RULES,
  TableInitiativeRulesContext,
  type TableInitiativeRules,
} from './table-initiative-rules';
import { TablePlayersContext } from './table-players';
import { TableSightOutlineRequestContext, TableSightOutlinesContext } from './table-sight-outlines';
import { TableTokenKeysContext } from './table-token-rights';

export type RoomContextsProps = Readonly<{
  players: readonly string[];
  tokenKeys: TableTokenRights;
  /** Absent: the rules outside a room (`NO_INITIATIVE_RULES`). */
  initiativeRules?: TableInitiativeRules;
  sightOutlines: StoreApi<SightOutlineStore>;
  children: React.ReactNode;
}>;

/** What the room gives every component inside it once: the table's players (the spectator's
 *  sight), the players' token keys (who creates, edits and deletes tokens), the initiative rules
 *  (who rolls it, by which formula) and the outlines known of the blockers
 *  (`useTableSightOutlines`), and the way to ask for others (`useAssetOutline`).
 *
 *  Example: `<RoomContexts players={players} tokenKeys={tokenKeys} initiativeRules={rules} sightOutlines={sightOutlines}>…</RoomContexts>` */
export function RoomContexts(props: RoomContextsProps) {
  const { players, tokenKeys, sightOutlines, children } = props;
  const initiativeRules = props.initiativeRules ?? NO_INITIATIVE_RULES;
  const outlines = useSightOutlines(sightOutlines, (state) => state.outlines);
  const request = useSightOutlines(sightOutlines, (state) => state.request);
  return (
    <TablePlayersContext value={players}>
      <TableTokenKeysContext value={tokenKeys}>
        <TableInitiativeRulesContext value={initiativeRules}>
          <TableSightOutlinesContext value={outlines}>
            <TableSightOutlineRequestContext value={request}>
              {children}
            </TableSightOutlineRequestContext>
          </TableSightOutlinesContext>
        </TableInitiativeRulesContext>
      </TableTokenKeysContext>
    </TablePlayersContext>
  );
}
