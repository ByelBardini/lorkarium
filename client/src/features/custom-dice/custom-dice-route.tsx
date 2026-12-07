import { useMemo } from 'react';
import { Navigate, useRouteLoaderData, type RouteObject } from 'react-router';
import type { AppDependencies } from '@/app/router';
import { RoomCoverPage } from '@/components/room-cover-page';
import type { CampaignLoaderData } from '@/features/campaigns/campaign-loader-data';
import { UNEXPECTED_MESSAGE } from '@/features/campaigns/campaign-messages';
import { TABLE_ROUTE_ID } from '@/features/library/library-route';
import { useLibraryTable } from '@/features/library/use-library-table';
import { customDiceStoreOf } from '@/stores/custom-dice-store';
import type { CustomDiceLink } from './custom-dice-link';
import { CustomDiceCatalogPage } from './custom-dice-page';

/** The full pattern of the custom dice page, which the play room matches to step aside. */
export const CUSTOM_DICE_PATH = '/campaigns/:campaignId/table/custom-dice';

const PAGE_TITLE = 'Dados da mesa';

/** "Dados da mesa", a child of the play room at `/campaigns/:campaignId/table/custom-dice`, under
 *  the room's loader: the room stays mounted under the page, so the table stays open and its
 *  connection says whether the commands may go. A player who lands here goes back to the room.
 *  No loader: the page reads the table's catalog store, which follows `customDice:changed`.
 *
 *  Example: `{ id: TABLE_ROUTE_ID, children: [index, conditionsRoute(deps), customDiceRoute(deps)] }` */
export function customDiceRoute(deps: AppDependencies): RouteObject {
  return {
    path: 'custom-dice',
    handle: { place: PAGE_TITLE },
    Component: customDiceScreen(deps),
    ErrorBoundary: customDiceErrorScreen(),
  };
}

function customDiceScreen(deps: AppDependencies): () => React.JSX.Element | null {
  return function CustomDiceScreen(): React.JSX.Element | null {
    const data = useRouteLoaderData<CampaignLoaderData>(TABLE_ROUTE_ID);
    const link = useCustomDiceLink(deps, data?.campaign.id ?? '');
    if (!data) return null;
    const { campaign } = data;
    if (campaign.myRole !== 'master') {
      return <Navigate replace to={`/campaigns/${encodeURIComponent(campaign.id)}/table`} />;
    }
    return (
      <RoomCoverPage campaignId={campaign.id} campaignName={campaign.name} title={PAGE_TITLE}>
        <CustomDiceCatalogPage key={campaign.id} link={link} />
      </RoomCoverPage>
    );
  };
}

function useCustomDiceLink(
  { customDice, openTables, assets }: AppDependencies,
  campaignId: string,
): CustomDiceLink {
  // The room under the page holds the table open: its connection is the page's.
  const online = useLibraryTable(openTables, campaignId).live;
  const store = useMemo(() => customDiceStoreOf(customDice, campaignId), [customDice, campaignId]);
  return useMemo(
    () => ({ campaignId, store, api: customDice.api, assets, online }),
    [campaignId, store, customDice.api, assets, online],
  );
}

// Still over the room, so the table stays open: the failure says so inside the page's frame.
function customDiceErrorScreen(): () => React.JSX.Element | null {
  return function CustomDiceErrorScreen(): React.JSX.Element | null {
    const data = useRouteLoaderData<CampaignLoaderData>(TABLE_ROUTE_ID);
    if (!data) return null;
    return (
      <RoomCoverPage
        campaignId={data.campaign.id}
        campaignName={data.campaign.name}
        title={PAGE_TITLE}
      >
        <p role="alert" className="px-4 pt-6 text-sm text-destructive-text sm:px-8">
          {UNEXPECTED_MESSAGE}
        </p>
      </RoomCoverPage>
    );
  };
}
