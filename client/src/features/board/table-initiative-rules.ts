import type { CampaignInfoDto } from '@lorkarium/contracts';
import { INITIATIVE_FORMULA_DEFAULT } from '@lorkarium/game-core';
import { createContext, useContext, useMemo } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  useOpenTables,
  type OpenTablesStore,
  type TableInitiativeRules,
} from '@/stores/open-tables-store';

export type { TableInitiativeRules } from '@/stores/open-tables-store';

/** Outside a room: the master types every initiative, the formula is the default d20. */
export const NO_INITIATIVE_RULES: TableInitiativeRules = {
  playersRoll: false,
  formula: INITIATIVE_FORMULA_DEFAULT,
};

/** The initiative rules of the room's table, given once by the room (live by
 *  `session:campaignUpdated`), for the combat tracker and the player's roll prompt. */
export const TableInitiativeRulesContext = createContext<TableInitiativeRules>(NO_INITIATIVE_RULES);

/** The rules of the room around this component.
 *
 *  Example: `const { playersRoll, formula } = useTableInitiativeRules()` */
export function useTableInitiativeRules(): TableInitiativeRules {
  return useContext(TableInitiativeRulesContext);
}

/** The rules in force on the room's table: live from the open tables store once a
 *  `session:campaignUpdated` came, the route's campaign before that.
 *
 *  Example: `<RoomContexts initiativeRules={useRoomInitiativeRules(openTables, campaign)} …>` */
export function useRoomInitiativeRules(
  openTables: StoreApi<OpenTablesStore>,
  campaign: Pick<CampaignInfoDto, 'id' | 'playersRollInitiative' | 'initiativeFormula'>,
): TableInitiativeRules {
  const live = useOpenTables(
    openTables,
    (state) => state.tables.find(({ campaignId }) => campaignId === campaign.id)?.initiativeRules,
  );
  const playersRoll = live?.playersRoll ?? campaign.playersRollInitiative;
  const formula = live?.formula ?? campaign.initiativeFormula;
  return useMemo(() => ({ playersRoll, formula }), [playersRoll, formula]);
}
