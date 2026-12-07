import { ImagePresentationApiFake } from './image-presentation-api-fake';
import { LibraryMapsApiFake } from './library-maps-api-fake';
import { DocumentsApiFake } from './documents-api-fake';
import { createDocumentWorkspaceStore } from '@/stores/document-workspace-store';
import { createSheetViewStore } from '@/stores/sheet-view-store';
import type { AppDependencies } from '@/app/router';
import { tabInteractionFactory } from '@/features/board/tab-interaction';
import { createDrawingStyleStore } from '@/stores/drawing-style-store';
import { createEffectAreaStyleStore } from '@/stores/effect-area-style-store';
import { createWallStyleStore } from '@/stores/wall-style-store';
import { createLightColorStore } from '@/stores/light-color-store';
import { createAuraMotionStore } from '@/stores/aura-motion-store';
import { createFogLookStore } from '@/stores/fog-look-store';
import { createLightReachStore } from '@/stores/light-reach-store';
import { createOpenTablesStore } from '@/stores/open-tables-store';
import { createRailStore } from '@/stores/rail-store';
import { createRoomLayoutStore } from '@/stores/room-layout-store';
import { createSessionStore } from '@/stores/session-store';
import { createAppUpdateStore } from '@/stores/app-update-store';
import { createDicePreferencesStore } from '@/stores/dice-preferences-store';
import { createChatPreferencesStore } from '@/stores/chat-preferences-store';
import { AccountLinksApiFake } from './account-links-api-fake';
import { SignUpApiFake } from './sign-up-api-fake';
import { AccountPlanApiFake } from './account-plan-api-fake';
import { BillingApiFake, BillingWaitsFake, CheckoutNavigationFake } from './billing-api-fake';
import { DataExportApiFake } from './data-export-api-fake';
import { AccountSecurityApiFake } from './account-security-api-fake';
import { UserAdminApiFake } from './user-admin-api-fake';
import { UserReportsApiFake } from './user-reports-api-fake';
import { FeedbackAdminApiFake, FeedbackApiFake } from './feedback-api-fake';
import { ErrorReportsApiFake } from './error-reports-api-fake';
import { SanctionsApiFake } from './sanctions-api-fake';
import { BroadcastsApiFake } from './broadcasts-api-fake';
import { BadgesAdminApiFake } from './badges-admin-api-fake';
import { AssetsApiFake } from './assets-api-fake';
import { AuthApiFake } from './auth-api-fake';
import { BoardRenderersFake } from './board-renderer-fake';
import { CallJournal } from './call-journal';
import { CampaignsApiFake } from './campaigns-api-fake';
import { ChatCommandsFake } from './chat-commands-fake';
import { ChatSoundsFake } from './chat-sound-fake';
import { ChatWindowHostFake } from './chat-window-host-fake';
import { CustomDiceApiFake, CustomDiceEventsFake } from './custom-dice-fakes';
import { DiceCommandsFake } from './dice-commands-fake';
import { SheetCommandsFake } from './sheet-commands-fake';
import { SheetsApiFake } from './sheets-api-fake';
import { SheetTemplatesApiFake } from './sheet-templates-api-fake';
import { DiceRenderersFake } from './dice-renderer-fake';
import { DiceSoundsFake } from './dice-sound-fake';
import { ClipboardFake } from './clipboard-fake';
import { FileDownloadFake } from './file-download-fake';
import { FieldEditingFake } from './field-editing-fake';
import { InteractionClockFake } from './interaction-clock-fake';
import { LibraryApiFake } from './library-api-fake';
import { SceneActivationFake } from './scene-activation-fake';
import { StorageFake } from './storage-fake';
import { PingCommandsFake } from './ping-commands-fake';
import { ProfileApiFake } from './profile-api-fake';
import { PageReloadFake, PublishedBuildFake } from './published-build-fake';
import { RetryWaitFake } from './retry-wait-fake';
import { SavedColorsApiFake } from './saved-colors-api-fake';
import { CustomEmojisApiFake } from './custom-emojis-api-fake';
import { SavedRollsApiFake } from './saved-rolls-api-fake';
import { SavedTokensApiFake } from './saved-tokens-api-fake';
import { TableBoardCommandsFake } from './table-board-commands-fake';
import { TableSessionApiFake } from './table-session-api-fake';
import { storedSheetEditorLayout } from '@/lib/sheet-editor-layout';
import { AccountRealtime } from '@/services/account-realtime';
import { linkPresenceChoice } from '@/app/presence-link';
import { RealtimePresenceCommands } from '@/services/presence-commands';
import { createPresenceChoiceStore } from '@/stores/presence-choice-store';
import { createDirectMessagesStore } from '@/stores/direct-messages-store';
import { createFriendsStore } from '@/stores/friends-store';
import { DirectMessageCommandsFake } from './direct-message-commands-fake';
import { FriendsApiFake } from './friends-api-fake';
import { ProfileCardApiFake } from './profile-card-api-fake';
import { RealtimeTransportFake } from './realtime-transport-fake';

export type TestDependencies = AppDependencies & {
  authApi: AuthApiFake;
  campaignsApi: CampaignsApiFake;
  profileApi: ProfileApiFake;
  savedColorsApi: SavedColorsApiFake;
  customEmojisApi: CustomEmojisApiFake;
  accountSecurityApi: AccountSecurityApiFake;
  accountPlanApi: AccountPlanApiFake;
  billingApi: BillingApiFake;
  dataExportApi: DataExportApiFake;
  checkoutNavigation: CheckoutNavigationFake;
  /** The `sessionStorage` under `checkoutStorage`. */
  checkoutStorage: StorageFake;
  billingWaits: BillingWaitsFake;
  userAdminApi: UserAdminApiFake;
  userReportsApi: UserReportsApiFake;
  sanctionsApi: SanctionsApiFake;
  broadcastsApi: BroadcastsApiFake;
  badgesAdminApi: BadgesAdminApiFake;
  accountLinksApi: AccountLinksApiFake;
  signUpApi: SignUpApiFake;
  libraryApi: LibraryApiFake;
  libraryMapsApi: LibraryMapsApiFake;
  documentsApi: DocumentsApiFake;
  sheetsApi: SheetsApiFake;
  sheetTemplatesApi: SheetTemplatesApiFake;
  /** The `localStorage` under `sheetEditorLayout` (the person is "test-user"). */
  sheetEditorLayoutStorage: StorageFake;
  sheetCommands: SheetCommandsFake;
  imagePresentationApi: ImagePresentationApiFake;
  sceneActivation: SceneActivationFake;
  assets: AssetsApiFake;
  clipboard: ClipboardFake;
  fileDownload: FileDownloadFake;
  fieldEditing: FieldEditingFake;
  /** The session api under `openTables`, for specs to play the server. */
  tableSessionApi: TableSessionApiFake;
  /** The `sessionStorage` under `openTables`. */
  tabStorage: StorageFake;
  /** The `localStorage` under `roomLayout`. */
  roomLayoutStorage: StorageFake;
  /** The `localStorage` under `drawingStyle`. */
  drawingStyleStorage: StorageFake;
  /** The `localStorage` under `effectAreaStyle`. */
  effectAreaStyleStorage: StorageFake;
  /** The `localStorage` under `wallStyle`. */
  wallStyleStorage: StorageFake;
  /** The `localStorage` under `lightReach`. */
  lightReachStorage: StorageFake;
  /** The `localStorage` under `lightColor`. */
  lightColorStorage: StorageFake;
  /** The `localStorage` under `auraMotion`. */
  auraMotionStorage: StorageFake;
  /** The `localStorage` under `fogLook`. */
  fogLookStorage: StorageFake;
  /** Every board renderer the room created, behind `createBoardRenderer`. */
  boardRenderers: BoardRenderersFake;
  boardCommands: TableBoardCommandsFake;
  pings: PingCommandsFake;
  dice: DiceCommandsFake;
  chat: ChatCommandsFake;
  /** The chat's own window: every `open` and the window handed out (`windows`). */
  chatWindowHost: ChatWindowHostFake;
  /** The same fake as `interactionClock`: moving it reveals the rolls of the history. */
  diceClock: InteractionClockFake;
  savedRolls: SavedRollsApiFake;
  /** The table's custom dice: the catalog by table (`api.catalogs`) and the events to play. */
  customDice: Readonly<{ api: CustomDiceApiFake; events: CustomDiceEventsFake }>;
  savedTokens: SavedTokensApiFake;
  /** The `localStorage` under `dicePreferences`. */
  dicePreferencesStorage: StorageFake;
  /** Every dice renderer the room created, behind `createDiceRenderer`. */
  diceRenderers: DiceRenderersFake;
  /** Every dice sound the room created, behind `createDiceSound`. */
  diceSounds: DiceSoundsFake;
  /** The `localStorage` under `chatPreferences`. */
  chatPreferencesStorage: StorageFake;
  /** Every chat sound the room created, behind `createChatSound`. */
  chatSounds: ChatSoundsFake;
  /** The board's own time (the hover card's delay), moved by hand. */
  interactionClock: InteractionClockFake;
  /** Where the auth and table session fakes write, in call order. */
  journal: CallJournal;
  /** The boot retry pauses behind `waitBeforeRetry`, released by hand. */
  retryWaits: RetryWaitFake;
  /** The build the server publishes, under `appUpdate` (the page runs `TEST_BUILD`). */
  publishedBuild: PublishedBuildFake;
  /** The reloads asked through `reloadPage`. */
  pageReloads: PageReloadFake;
  /** The socket under `accountRealtime`, for specs to play the connection. */
  accountTransport: RealtimeTransportFake;
  friendsApi: FriendsApiFake;
  profileCardApi: ProfileCardApiFake;
  feedbackApi: FeedbackApiFake;
  feedbackAdminApi: FeedbackAdminApiFake;
  errorReportsApi: ErrorReportsApiFake;
  /** The commands under `directMessages`. */
  directMessageCommands: DirectMessageCommandsFake;
  /** The `localStorage` under `directMessages`. */
  directMessagesStorage: StorageFake;
  /** The `localStorage` under `presenceChoice`. */
  presenceChoiceStorage: StorageFake;
};

/** The client build every spec's page runs, and the server publishes until a spec deploys. */
// The play room is a lazy chunk in the app: its cold import (the whole board graph) takes more
// than the 1 s of a `findBy`, so the specs that render the router load it while collecting.
await import('@/features/board/play-room-page');

/** The action id of every `presence:setVisibility` the page sends. */
export const PRESENCE_ACTION_ID = '6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d';

export const TEST_BUILD = '/assets/index-test.js';

// Wednesday, 14 October 2026, local time: the date the overline is written against.
export const TEST_NOW = new Date(2026, 9, 14, 20, 0);

/** Every dependency of the router as a fake, with a fixed clock and the first greeting drawn.
 *
 *  Example: `const deps = testDependencies(); createMemoryRouter(buildRoutes(deps), …)` */
export function testDependencies(): TestDependencies {
  const journal = new CallJournal();
  const tableSessionApi = new TableSessionApiFake(journal);
  const imagePresentationApi = new ImagePresentationApiFake();
  const tabStorage = new StorageFake();
  const roomLayoutStorage = new StorageFake();
  const drawingStyleStorage = new StorageFake();
  const effectAreaStyleStorage = new StorageFake();
  const wallStyleStorage = new StorageFake();
  const lightReachStorage = new StorageFake();
  const lightColorStorage = new StorageFake();
  const auraMotionStorage = new StorageFake();
  const fogLookStorage = new StorageFake();
  const dicePreferencesStorage = new StorageFake();
  const interactionClock = new InteractionClockFake();
  const documentsApi = new DocumentsApiFake();
  const sheetsApi = new SheetsApiFake();
  const sheetTemplatesApi = new SheetTemplatesApiFake();
  const libraryMapsApi = new LibraryMapsApiFake();
  const sheetEditorLayoutStorage = new StorageFake();
  const boardRenderers = new BoardRenderersFake();
  const diceRenderers = new DiceRenderersFake();
  const diceSounds = new DiceSoundsFake();
  const chatPreferencesStorage = new StorageFake();
  const chatSounds = new ChatSoundsFake();
  const boardCommands = new TableBoardCommandsFake();
  const retryWaits = RetryWaitFake.held();
  const publishedBuild = new PublishedBuildFake(TEST_BUILD);
  const pageReloads = new PageReloadFake();
  const accountTransport = new RealtimeTransportFake();
  const sessionStore = createSessionStore();
  const friendsApi = new FriendsApiFake();
  const directMessageCommands = new DirectMessageCommandsFake();
  const directMessagesStorage = new StorageFake();
  const presenceChoiceStorage = new StorageFake();
  const presenceChoice = createPresenceChoiceStore(presenceChoiceStorage);
  const accountRealtime = new AccountRealtime(accountTransport, () =>
    sessionStore.getState().signedOut(),
  );
  linkPresenceChoice(
    accountRealtime,
    presenceChoice,
    new RealtimePresenceCommands(accountTransport, () => PRESENCE_ACTION_ID),
  );
  const checkoutNavigation = new CheckoutNavigationFake();
  const billingWaits = new BillingWaitsFake();
  const userAdminApi = new UserAdminApiFake(TEST_NOW);
  return {
    journal,
    retryWaits,
    waitBeforeRetry: retryWaits.wait,
    authApi: new AuthApiFake(journal),
    campaignsApi: new CampaignsApiFake(),
    profileApi: new ProfileApiFake(),
    savedColorsApi: new SavedColorsApiFake(),
    customEmojisApi: new CustomEmojisApiFake(),
    accountSecurityApi: new AccountSecurityApiFake(TEST_NOW),
    accountPlanApi: new AccountPlanApiFake(),
    billingApi: new BillingApiFake(),
    dataExportApi: new DataExportApiFake(),
    checkoutNavigation,
    goToCheckout: checkoutNavigation.goTo,
    checkoutStorage: new StorageFake(),
    billingWaits,
    waitBeforeBillingCheck: billingWaits.wait,
    userAdminApi,
    userReportsApi: new UserReportsApiFake(),
    sanctionsApi: new SanctionsApiFake(TEST_NOW, userAdminApi),
    broadcastsApi: new BroadcastsApiFake(),
    badgesAdminApi: new BadgesAdminApiFake(),
    accountLinksApi: new AccountLinksApiFake(),
    signUpApi: new SignUpApiFake(),
    libraryApi: new LibraryApiFake(),
    libraryMapsApi,
    documentsApi,
    documentWorkspace: createDocumentWorkspaceStore({
      api: documentsApi,
      sheetsApi,
      sheetTemplatesApi,
      mapsApi: libraryMapsApi,
      clock: interactionClock,
    }),
    sheetsApi,
    sheetTemplatesApi,
    sheetEditorLayoutStorage,
    sheetEditorLayout: storedSheetEditorLayout(sheetEditorLayoutStorage, () => 'test-user'),
    sheetCommands: new SheetCommandsFake(),
    sheetViews: createSheetViewStore(),
    imagePresentationApi,
    sceneActivation: new SceneActivationFake(),
    assets: new AssetsApiFake(),
    clipboard: new ClipboardFake(),
    fileDownload: new FileDownloadFake(),
    // The browser by default: specs of the desktop field menu turn it on.
    isDesktop: false,
    // No title bar of our own: specs of the desktop title bar pass a `DesktopWindowFake`.
    desktopWindow: null,
    fieldEditing: new FieldEditingFake(),
    tableSessionApi,
    tabStorage,
    roomLayoutStorage,
    drawingStyleStorage,
    effectAreaStyleStorage,
    wallStyleStorage,
    lightReachStorage,
    lightColorStorage,
    auraMotionStorage,
    fogLookStorage,
    boardRenderers,
    createBoardRenderer: boardRenderers.create,
    boardCommands,
    pings: new PingCommandsFake(),
    dice: new DiceCommandsFake(),
    chat: new ChatCommandsFake(),
    chatWindowHost: new ChatWindowHostFake(),
    // One fake clock for the board and the dice: a spec reveals a roll by `advance`.
    diceClock: interactionClock,
    savedRolls: new SavedRollsApiFake(),
    customDice: { api: new CustomDiceApiFake(), events: new CustomDiceEventsFake() },
    savedTokens: new SavedTokensApiFake(),
    dicePreferencesStorage,
    dicePreferences: createDicePreferencesStore(dicePreferencesStorage),
    diceRenderers,
    createDiceRenderer: diceRenderers.create,
    diceSounds,
    createDiceSound: diceSounds.create,
    chatPreferencesStorage,
    chatPreferences: createChatPreferencesStore(chatPreferencesStorage),
    chatSounds,
    createChatSound: chatSounds.create,
    chatAttention: null,
    interactionClock,
    openTables: createOpenTablesStore({
      api: tableSessionApi,
      imagePresentationApi,
      storage: tabStorage,
      createInteraction: tabInteractionFactory(boardCommands),
      wallClock: interactionClock.now,
    }),
    sessionStore,
    railStore: createRailStore(new StorageFake()),
    roomLayout: createRoomLayoutStore(roomLayoutStorage),
    drawingStyle: createDrawingStyleStore(drawingStyleStorage),
    effectAreaStyle: createEffectAreaStyleStore(effectAreaStyleStorage),
    wallStyle: createWallStyleStore(wallStyleStorage),
    lightReach: createLightReachStore(lightReachStorage),
    lightColor: createLightColorStore(lightColorStorage),
    auraMotion: createAuraMotionStore(auraMotionStorage),
    fogLook: createFogLookStore(fogLookStorage),
    now: () => TEST_NOW,
    random: () => 0,
    publishedBuild,
    pageReloads,
    appUpdate: createAppUpdateStore({ running: TEST_BUILD, published: publishedBuild }),
    reloadPage: pageReloads.reload,
    accountTransport,
    accountRealtime,
    presenceChoiceStorage,
    presenceChoice,
    friendsApi,
    profileCardApi: new ProfileCardApiFake(),
    feedbackApi: new FeedbackApiFake(),
    feedbackWhere: { platform: 'browser', appVersion: 'Chrome 142' },
    feedbackAdminApi: new FeedbackAdminApiFake(),
    errorReportsApi: new ErrorReportsApiFake(),
    friends: createFriendsStore(friendsApi),
    directMessageCommands,
    directMessagesStorage,
    directMessages: createDirectMessagesStore({
      commands: directMessageCommands,
      storage: directMessagesStorage,
      clock: interactionClock,
    }),
  };
}
