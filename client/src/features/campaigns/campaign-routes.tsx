import { Suspense, useState } from 'react';
import {
  Outlet,
  redirect,
  useLoaderData,
  useMatch,
  useNavigate,
  type ActionFunction,
  type LoaderFunction,
  type RouteObject,
  type ShouldRevalidateFunction,
} from 'react-router';
import type { AppDependencies } from '@/app/router';
import { redirectIfSignedOut, valueOrThrow } from '@/app/shell/api-loader';
import { COMPACT_RAIL_HANDLE } from '@/app/shell/rail-handle';
import { cn } from '@/lib/utils';
import { useSession } from '@/stores/session-store';
import { CampaignDetailDialog, CampaignDetailErrorRoute } from './campaign-detail-dialog';
import { LazyPlayRoomPage } from '@/features/board/lazy-play-room-page';
import { RoomMapFocus } from '@/features/maps/room-map-focus';
import { MainMapReaderContext } from '@/features/maps/use-map-home';
import { MemberRoleProvider } from '@/features/sessions/member-role-provider';
import { SheetRoomProvider } from '@/features/sheets/sheet-room';
import type { SheetRoomServices } from '@/features/sheets/sheet-room-context';
import { LIBRARY_PATH, libraryRoute, TABLE_ROUTE_ID } from '@/features/library/library-route';
import { CONDITIONS_PATH, conditionsRoute } from '@/features/conditions/conditions-route';
import { CUSTOM_DICE_PATH, customDiceRoute } from '@/features/custom-dice/custom-dice-route';
import { CampaignOverview } from './campaign-overview';
import { CAMPAIGN_SETTINGS_PATH, campaignSettingsRoute } from './campaign-settings-route';
import { CampaignTableErrorPage } from './campaign-table-page';
import type { CampaignLoaderData } from './campaign-loader-data';
import type { EnterCampaignResult } from './enter-campaign-button';
import { TablePlanLimitsProvider } from '@/features/plans/plan-limits-providers';

export type CampaignDetailPlace = Readonly<{ path: string; closeTo: string }>;

const HOME_DETAIL: CampaignDetailPlace = { path: 'campaigns/:campaignId', closeTo: '/' };

/** The detail modal, a child of the home at `/campaigns/:campaignId` (or of another page, by
 *  `place`): a shareable link, and closing it goes back to `place.closeTo`. Its action is
 *  "Entrar na mesa".
 *
 *  Example: `{ id: 'home', path: '/', children: [index, campaignDetailRoute(deps)] }` */
export function campaignDetailRoute(
  deps: AppDependencies,
  place: CampaignDetailPlace = HOME_DETAIL,
): RouteObject {
  return {
    path: place.path,
    loader: campaignLoader(deps),
    action: enterCampaignAction(deps),
    Component: detailRoute(deps, place.closeTo),
    ErrorBoundary: CampaignDetailErrorRoute,
  };
}

/** The play room at `/campaigns/:campaignId/table`, with the rail compact around it, the
 *  library (`…/table/library`) as a drawer over its board and the settings (`…/table/settings`)
 *  the conditions (`…/table/conditions`) and the custom dice (`…/table/custom-dice`), master only,
 *  as child pages covering it: the room
 *  stays mounted, so the table stays open.
 *
 *  Example: `{ id: 'shell', children: [...homeRoutes(deps), campaignTableRoute(deps)] }` */
export function campaignTableRoute(deps: AppDependencies): RouteObject {
  return {
    id: TABLE_ROUTE_ID,
    path: 'campaigns/:campaignId/table',
    handle: { ...COMPACT_RAIL_HANDLE, place: 'Mesa' },
    loader: campaignLoader(deps),
    shouldRevalidate: keepCampaignUnderLibrary,
    Component: tableRoute(deps),
    ErrorBoundary: CampaignTableErrorPage,
    children: [
      { index: true, element: null },
      libraryRoute(deps),
      campaignSettingsRoute(deps),
      conditionsRoute(deps),
      customDiceRoute(deps),
    ],
  };
}

// The library's actions and `library:changed` read the library again, not the campaign.
const keepCampaignUnderLibrary: ShouldRevalidateFunction = (args) => {
  const sameTable = args.currentParams.campaignId === args.nextParams.campaignId;
  if (sameTable && args.nextUrl.pathname.endsWith('/table/library')) return false;
  return args.defaultShouldRevalidate;
};

function campaignLoader({ campaignsApi, sessionStore }: AppDependencies): LoaderFunction {
  return async ({ request, params }): Promise<CampaignLoaderData> => {
    const result = await campaignsApi.detail(params.campaignId ?? '');
    return { campaign: valueOrThrow(result, request, sessionStore) };
  };
}

function enterCampaignAction({ campaignsApi, sessionStore }: AppDependencies): ActionFunction {
  return async ({ request, params }): Promise<EnterCampaignResult | Response> => {
    const campaignId = params.campaignId ?? '';
    const result = await campaignsApi.enter(campaignId);
    if (result.ok) return redirect(`/campaigns/${campaignId}/table`);
    redirectIfSignedOut(result.failure, request, sessionStore);
    return { failure: result.failure.kind };
  };
}

function detailRoute(
  { clipboard, now, sessionStore }: AppDependencies,
  closeTo: string,
): () => React.JSX.Element {
  return function DetailRoute(): React.JSX.Element {
    const { campaign } = useLoaderData<CampaignLoaderData>();
    const session = useSession(sessionStore);
    const navigate = useNavigate();
    // Fixed once per visit, so "Último acesso" does not move while the modal is open.
    const [visitNow] = useState(now);
    const close = (): void => void navigate(closeTo);
    return (
      <CampaignDetailDialog
        campaign={campaign}
        readerId={session.status === 'authenticated' ? session.user.id : null}
        onClose={close}
      >
        <CampaignOverview
          campaign={campaign}
          clipboard={clipboard}
          now={visitNow}
          onClose={close}
        />
      </CampaignDetailDialog>
    );
  };
}

function tableRoute({
  openTables,
  roomLayout,
  drawingStyle,
  effectAreaStyle,
  wallStyle,
  lightReach,
  lightColor,
  auraMotion,
  fogLook,
  clipboard,
  createBoardRenderer,
  boardCommands,
  pings,
  sessionStore,
  assets,
  interactionClock,
  campaignsApi,
  dicePreferences,
  createDiceRenderer,
  createDiceSound,
  dice,
  savedRolls,
  savedTokens,
  customDice: customDiceSources,
  diceClock,
  chat,
  chatWindowHost,
  chatPreferences,
  createChatSound,
  chatAttention,
  documentWorkspace,
  sheetsApi,
  libraryApi,
  libraryMapsApi,
}: AppDependencies): () => React.JSX.Element {
  const sheetServices: SheetRoomServices = {
    sheetsApi,
    libraryApi,
    workspace: documentWorkspace,
    openTables,
  };
  return function TableRoute(): React.JSX.Element {
    const { campaign } = useLoaderData<CampaignLoaderData>();
    // The settings, conditions and custom dice pages cover the room instead of replacing it: the board and the live session
    // stay up underneath (the master stays online). `invisible`, not `hidden`: the board keeps its
    // size (the renderer measures it), while nothing in it is seen, read or focused.
    const settings = useMatch(CAMPAIGN_SETTINGS_PATH);
    const conditions = useMatch(CONDITIONS_PATH);
    const customDice = useMatch(CUSTOM_DICE_PATH);
    const covered = settings !== null || conditions !== null || customDice !== null;
    // The library is drawn inside the room, over its board; the pages are drawn over the room.
    const library = useMatch(LIBRARY_PATH) !== null;
    // Another table is another screen: its own pending presence, not the previous one's.
    return (
      <TablePlanLimitsProvider openTables={openTables} campaign={campaign}>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className={cn('flex min-h-0 flex-1 flex-col', covered && 'invisible')}>
            <MainMapReaderContext value={libraryMapsApi}>
              <MemberRoleProvider changer={campaignsApi}>
                <SheetRoomProvider campaign={campaign} services={sheetServices}>
                  <Suspense fallback={null}>
                    <LazyPlayRoomPage
                      key={campaign.id}
                      campaign={campaign}
                      openTables={openTables}
                      roomLayout={roomLayout}
                      drawingStyle={drawingStyle}
                      effectAreaStyle={effectAreaStyle}
                      wallStyle={wallStyle}
                      lightReach={lightReach}
                      lightColor={lightColor}
                      auraMotion={auraMotion}
                      fogLook={fogLook}
                      clipboard={clipboard}
                      createBoardRenderer={createBoardRenderer}
                      boardCommands={boardCommands}
                      pings={pings}
                      sessionStore={sessionStore}
                      assets={assets}
                      interactionClock={interactionClock}
                      dicePreferences={dicePreferences}
                      createDiceRenderer={createDiceRenderer}
                      createDiceSound={createDiceSound}
                      dice={dice}
                      savedRolls={savedRolls}
                      savedTokens={savedTokens}
                      customDice={customDiceSources}
                      diceClock={diceClock}
                      chat={chat}
                      chatWindowHost={chatWindowHost}
                      chatPreferences={chatPreferences}
                      createChatSound={createChatSound}
                      chatAttention={chatAttention}
                      documentWorkspace={documentWorkspace}
                      covered={covered}
                      libraryDrawer={library ? <Outlet /> : null}
                    />
                  </Suspense>
                </SheetRoomProvider>
              </MemberRoleProvider>
            </MainMapReaderContext>
            <RoomMapFocus
              campaign={campaign}
              openTables={openTables}
              workspace={documentWorkspace}
              covered={covered}
            />
          </div>
          {!library && <Outlet />}
        </div>
      </TablePlanLimitsProvider>
    );
  };
}
