import type { ImageFetcherPort } from '../modules/assets/image-fetcher.port';
import { LibraryImageReadPolicy } from '../modules/library/library-image-read-policy.service';
import { wireHousekeeping } from '../modules/housekeeping/housekeeping.plugin';
import { SuspensionEndedNoticeService } from '../modules/sanctions/suspension-ended-notice.service';
import { libraryImageDaos } from '../modules/library/library.plugin';
import { runInSnapshot, type Transaction } from '../database/transaction';
import type { MemberSeatPort } from '../modules/campaigns/member-seat.port';
import { profileChangedInOrder, removedInOrder } from './member-outlets';
import { wireAccountRealtime } from './wire-account-realtime';
import { FriendProfileNoticeService } from '../modules/friends/friend-profile-notice.service';
import type { FriendsChangedPort } from '../modules/friends/friends-changed.port';
import { FriendshipsDao } from '../modules/friends/friendships.dao';
import { createDocumentsModule, documentDaos } from '../modules/documents/documents.plugin';
import { DocumentAssetReadPolicy } from '../modules/documents/document-asset-read-policy.service';
import { CampaignMembersDao } from '../modules/campaigns/campaign-members.dao';
import { LibraryMapReadPolicy } from '../modules/library-maps/library-map-read-policy.service';
import { LibraryMapsDao } from '../modules/library-maps/library-maps.dao';
import { createLibraryMapsModule } from '../modules/library-maps/library-maps.plugin';
import cookie from '@fastify/cookie';
import { AVATAR_MAX_BYTES, type AssetPurposeDto } from '@lorkarium/contracts';
import Fastify, { type FastifyInstance } from 'fastify';
import { bindRequestRoute, loggerOptions } from './logger-options';
import { unexpectedErrorsOf, wireErrorReports } from './wire-error-reports';
import type { ErrorReportSink } from '../modules/error-reports/error-report-sink.port';
import type { ClientErrorRelay } from '../modules/error-reports/client-error-relay.port';
import { AccountVisibilityRelay } from './account-visibility-relay';
import type { Env } from '../config/env';
import type { Database } from '../database/database';
import { GuardedImageFetcher } from '../infrastructure/image-fetcher/guarded-image-fetcher';
import { SharpImageProcessor } from '../infrastructure/image-processor/sharp-image-processor';
import { createAssetsModule } from '../modules/assets/assets.plugin';
import { SharpAvatarProcessor } from '../infrastructure/avatar-processor/sharp-avatar-processor';
import type { ProfileCardPresencePort } from '../modules/profiles/profile-card-presence.port';
import { createProfilesModule } from '../modules/profiles/profiles.plugin';
import type { CustomEmojiRefsService } from '../modules/custom-emojis/custom-emoji-refs.service';
import {
  createCustomEmojiRefs,
  createCustomEmojisModule,
} from '../modules/custom-emojis/custom-emojis.plugin';
import { createBadgesModule } from '../modules/badges/badges.plugin';
import type { ProfileChangedPort } from '../modules/profiles/profile-changed.port';
import { CryptoCampaignCode } from '../infrastructure/campaign-code/crypto-campaign-code';
import { AesGcmDataCipher } from '../infrastructure/data-cipher/aes-gcm-data-cipher';
import { SystemClock } from '../infrastructure/clock/system-clock';
import { SocketIoSessionEnded } from '../infrastructure/session-ended/socket-io-session-ended';
import { Argon2PasswordHasher } from '../infrastructure/password-hasher/argon2-password-hasher';
import { CryptoSessionToken } from '../infrastructure/session-token/crypto-session-token';
import { OtpauthTotp } from '../infrastructure/totp/otpauth-totp';
import type { MailerPort } from '../modules/account-security/mailer.port';
import { createAuthModule } from '../modules/auth/auth.plugin';
import type { ClockPort } from '../modules/auth/clock.port';
import { SESSION_COOKIE, type AuthGuards } from '../modules/auth/auth.routes';
import type { MembershipReader } from '../modules/campaigns/cached-memberships';
import { createCampaignsModule } from '../modules/campaigns/campaigns.plugin';
import { InMemoryPresenceRegistry } from '../infrastructure/presence-registry/in-memory-presence-registry';
import type { CampaignChangedPort } from '../modules/campaigns/campaign-changed.port';
import type { MemberRemovedPort } from '../modules/campaigns/member-removed.port';
import type { MemberRoleChangedPort } from '../modules/campaigns/member-role-changed.port';
import { TimerScheduler } from '../infrastructure/scheduler/timer-scheduler';
import { SocketIoSessionPublisher } from '../infrastructure/session-publisher/socket-io-session-publisher';
import { SocketIoBoardPublisher } from '../infrastructure/board-publisher/socket-io-board-publisher';
import { SocketIoLibraryPublisher } from '../infrastructure/library-publisher/socket-io-library-publisher';
import { SocketIoSheetPublisher } from '../infrastructure/sheet-publisher/socket-io-sheet-publisher';
import { SocketIoCustomDicePublisher } from '../infrastructure/custom-dice-publisher/socket-io-custom-dice-publisher';
import { createCustomDiceModule } from '../modules/custom-dice/custom-dice.plugin';
import { createSheetBarsService, createSheetsModule } from '../modules/sheets/sheets.plugin';
import {
  createSheetAssetReadPolicy,
  createSheetImagesModule,
} from '../modules/sheets/sheet-images.plugin';
import {
  createSheetTemplateAssetReadPolicy,
  createSheetTemplateAssetsModule,
} from '../modules/sheets/sheet-template-assets.plugin';
import { SocketIoSceneAudience } from '../infrastructure/scene-audience/socket-io-scene-audience';
import { SocketIoGridAudience } from '../infrastructure/grid-audience/socket-io-grid-audience';
import { SocketIoPingPublisher } from '../infrastructure/ping-publisher/socket-io-ping-publisher';
import { SocketIoExplorationPublisher } from '../infrastructure/exploration-publisher/socket-io-exploration-publisher';
import { CommandRateLimitedError } from '../modules/board/board.error';
import { createBoardModule } from '../modules/board/board.plugin';
import { createDrawingsModule } from '../modules/drawings/drawings.plugin';
import { createEffectAreasModule } from '../modules/effect-areas/effect-areas.plugin';
import { createLightsModule } from '../modules/lights/lights.plugin';
import { SceneWallsService } from '../modules/walls/scene-walls.service';
import { createWallsModule } from '../modules/walls/walls.plugin';
import { createScenesModule } from '../modules/scenes/scenes.plugin';
import { createLibraryModule } from '../modules/library/library.plugin';
import { createSavedColorsModule } from '../modules/saved-colors/saved-colors.plugin';
import { createReputationModule } from '../modules/reputation/reputation.plugin';
import { createReportsModule } from '../modules/reports/reports.plugin';
import type { IssueTrackerPort } from '../modules/feedback/issue-tracker.port';
import type { HumanCheckPort } from '../modules/account-links/human-check.port';
import { createDataExportModule } from '../modules/data-export/data-export.plugin';
import { FflateArchiveWriter } from '../infrastructure/archive/fflate-archive-writer';
import { createPlansModule } from '../modules/plans/plans.plugin';
import { createSavedRollsModule } from '../modules/saved-rolls/saved-rolls.plugin';
import { createSavedTokensModule } from '../modules/saved-tokens/saved-tokens.plugin';
import { createTokensModule } from '../modules/tokens/tokens.plugin';
import { createCharactersModule } from '../modules/characters/characters.plugin';
import { SocketIoCharacterPublisher } from '../infrastructure/character-publisher/socket-io-character-publisher';
import { createPingsModule } from '../modules/pings/pings.plugin';
import { createExplorationsModule } from '../modules/explorations/explorations.plugin';
import { createConditionsModule } from '../modules/conditions/conditions.plugin';
import { createRoundCyclesModule } from '../modules/round-cycles/round-cycles.plugin';
import { SocketIoRoundCyclePublisher } from '../infrastructure/round-cycle-publisher/socket-io-round-cycle-publisher';
import { createCombatModule } from '../modules/combat/combat.plugin';
import { healthPlugin } from '../modules/health/health.plugin';
import { legalPlugin } from '../modules/legal/legal.plugin';
import { PresenceReaderService } from '../modules/sessions/presence-reader.service';
import {
  createSessionsModule,
  type SessionsModuleOptions,
} from '../modules/sessions/sessions.plugin';
import { CampaignCommandQueue } from '../realtime/campaign-command-queue';
import { CommandRateGuard } from '../realtime/command-rate-guard';
import { attachRealtime } from '../realtime/realtime-server';
import type { AccessLogArchivePort } from '../modules/access-log/access-log-archive.port';
import type { AccessLogModule } from '../modules/access-log/access-log.plugin';
import { buildPortals } from './build-portals';
import { wireAccessLog } from './wire-access-log';
import { wireAssetSweep } from './wire-asset-sweep';
import { wireAssetStorage } from './wire-asset-storage';
import { mailerOf, wireAccountSecurity } from './wire-account-security';
import { keepOutOfSearch } from './search-noindex';
import { serveClient } from './serve-client';
import { trustProxyOf } from './trust-proxy';
import { wireBackoffice } from './wire-backoffice';
import { wireBroadcasts } from './wire-broadcasts';
import { wireChat } from './wire-chat';
import { wireDice } from './wire-dice';
import { wireFeedback } from './wire-feedback';
import { wireFriends } from './wire-friends';
import { humanCheckOf } from './human-check-of';

declare module 'fastify' {
  interface FastifyInstance {
    /** Decorated on the root, so every module plugin reaches it: `{ preHandler: app.authGuards.requireAuth }`. */
    authGuards: AuthGuards;
  }
}

/** `clock` defaults to the system clock, `mailer` to the one of `env.mailer`,
 *  `accessLogArchive` to the bucket of `env.accessLog`, `issueTracker` to the GitHub App of
 *  `env.issueTracker`, `humanCheck` to the Turnstile of `env.signUp`, `errorReportSink` to
 *  nowhere, `clientErrorRelay` to the ingest of `env.errorReporting` and `imageFetcher` to the
 *  SSRF-guarded download of a link; integration specs pass fakes to cross a deadline or read what
 *  was sent or recorded. */
export type AppDependencies = Readonly<{
  env: Env;
  db: Database;
  clock?: ClockPort;
  mailer?: MailerPort;
  accessLogArchive?: AccessLogArchivePort;
  issueTracker?: IssueTrackerPort;
  humanCheck?: HumanCheckPort;
  errorReportSink?: ErrorReportSink;
  clientErrorRelay?: ClientErrorRelay;
  imageFetcher?: ImageFetcherPort;
}>;

const API_PREFIX = '/api';

/** The Fastify app with every module registered under `/api`; the caller listens and closes.
 *
 *  Example: `await (await buildApp({ env, db })).listen({ port: env.port })` */
export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const trustProxy = trustProxyOf(deps.env.trustProxyHops);
  const clock = deps.clock ?? new SystemClock();
  const unexpectedErrors = unexpectedErrorsOf(deps.errorReportSink, clock);
  const app = Fastify({ logger: loggerOptions(deps.env, unexpectedErrors), trustProxy });
  bindRequestRoute(app);
  keepOutOfSearch(app);
  await app.register(cookie);
  const hasher = new Argon2PasswordHasher();
  const tokens = new CryptoSessionToken();
  const sessionEnded = new SocketIoSessionEnded();
  const cipher = new AesGcmDataCipher(deps.env.dataEncryptionKey);
  const totp = new OtpauthTotp();
  const authOptions = { db: deps.db, env: deps.env, hasher, tokens, clock, sessionEnded, cipher };
  const auth = await createAuthModule({ ...authOptions, totp });
  app.decorate('authGuards', auth.guards);
  await app.register(auth.plugin, { prefix: API_PREFIX });
  const { env } = deps;
  const mailer = deps.mailer ?? mailerOf(app, env.mailer);
  const accountSecurity = { ...authOptions, totp, twoFactorCheck: auth.twoFactorCheck, mailer };
  const { appPublicUrl } = env;
  const security = await wireAccountSecurity(app, { ...accountSecurity, appPublicUrl }, API_PREFIX);
  const codes = new CryptoCampaignCode();
  // One registry for both: the live session writes it, the campaign detail reads who is online.
  const registry = new InMemoryPresenceRegistry();
  const presence = new PresenceReaderService(registry);
  const visibility = new AccountVisibilityRelay();
  const campaignsOptions = { db: deps.db, hasher, codes, clock, presence, visibility };
  const campaigns = createCampaignsModule(campaignsOptions);
  await app.register(healthPlugin, { prefix: API_PREFIX, db: deps.db });
  await app.register(legalPlugin, { prefix: API_PREFIX, sitePublicUrl: env.sitePublicUrl });
  await wireErrorReports(app, { env, relay: deps.clientErrorRelay }, API_PREFIX);
  const storage = wireAssetStorage(app, deps.env, clock);
  // After the asset bucket is ensured: dev and CI keep the access log in that same bucket.
  const accessLog = wireAccessLog(app, { env, clock, archive: deps.accessLogArchive });
  const processor = new SharpImageProcessor();
  const fetcher = deps.imageFetcher ?? new GuardedImageFetcher();
  // The membership the asset read already warmed: a policy does not read it again.
  const { memberships } = campaigns;
  const libraryReadPolicy = new LibraryImageReadPolicy((work) =>
    runInSnapshot(deps.db, (tx) => work({ ...libraryImageDaos(tx), members: memberships })),
  );
  const documentReadPolicy = new DocumentAssetReadPolicy((work) =>
    runInSnapshot(deps.db, (tx) => work({ ...documentDaos(tx), members: memberships })),
  );
  const mapReadPolicy = new LibraryMapReadPolicy((work) =>
    runInSnapshot(deps.db, (tx) =>
      work({ members: new CampaignMembersDao(tx), maps: new LibraryMapsDao(tx) }),
    ),
  );
  const sheetReadPolicy = createSheetAssetReadPolicy(deps.db);
  const templateAssetReadPolicy = createSheetTemplateAssetReadPolicy(deps.db);
  const readPolicy = {
    canRead: async (
      userId: string,
      campaignId: string,
      assetId: string,
      purpose: AssetPurposeDto,
    ): Promise<boolean> => {
      // The asset read already checked the membership: every member reads a chat picture.
      if (purpose === 'chat_image') return true;
      if (purpose === 'library_map') return mapReadPolicy.canRead(userId, campaignId, assetId);
      if (purpose === 'sheet_image')
        return sheetReadPolicy.canRead(userId, campaignId, assetId, purpose);
      if (purpose === 'sheet_template_asset')
        return templateAssetReadPolicy.canRead(userId, campaignId, assetId, purpose);
      if (purpose === 'document_image')
        return documentReadPolicy.canRead(userId, campaignId, assetId);
      return (
        (await libraryReadPolicy.canRead(userId, campaignId, assetId)) ||
        (await documentReadPolicy.canRead(userId, campaignId, assetId))
      );
    },
  };
  const assetsOptions = { db: deps.db, members: memberships, storage, processor, fetcher };
  const assets = createAssetsModule({ ...assetsOptions, clock, readPolicy });
  await app.register(assets.plugin, { prefix: API_PREFIX });
  wireAssetSweep(app, { db: deps.db, storage, clock });
  const emojiRefs = createCustomEmojiRefs({ db: deps.db, clock });
  const realtimeModules = {
    emojiRefs,
    campaigns: campaigns.service,
    clock,
    db: deps.db,
    sessionEnded,
    memberships,
    registry,
    accessLog,
  };
  const outlets = wireRealtime(app, auth.guards, realtimeModules);
  visibility.attach(outlets.accountPresence);
  // Registered once the live session exists: each saved campaign change reaches its room.
  const { campaignChanged: changed, memberRoleChanged: roleChanged, memberRemoved } = outlets;
  const campaignOutlets = { changed, roleChanged, removed: memberRemoved, seatIn: outlets.seatIn };
  await app.register(campaigns.pluginWith(campaignOutlets), {
    prefix: API_PREFIX,
  });
  const friendsWiring = { db: deps.db, clock, removed: memberRemoved, memberships };
  await wireFriends(app, { ...friendsWiring, changed: outlets.friendsChanged }, API_PREFIX);
  const { audience, libraryPublisher: publisher, boardPublisher: grids } = outlets;
  const library = createLibraryModule({ db: deps.db, publisher, audience, grids, clock });
  await app.register(library.plugin, { prefix: API_PREFIX });
  const libraryMaps = createLibraryMapsModule({ db: deps.db, publisher, clock });
  await app.register(libraryMaps.plugin, { prefix: API_PREFIX });
  const documents = createDocumentsModule({
    db: deps.db,
    assets: assets.service,
    clock,
    publisher,
  });
  await app.register(documents.plugin, { prefix: API_PREFIX });
  const { sheetPublisher, characterPublisher } = outlets;
  const sheets = createSheetsModule({
    db: deps.db,
    clock,
    libraryPublisher: publisher,
    sheetPublisher,
    characterPublisher,
    boardPublisher: grids,
  });
  await app.register(sheets.plugin, { prefix: API_PREFIX });
  const sheetImages = createSheetImagesModule({ db: deps.db, assets: assets.service });
  await app.register(sheetImages.plugin, { prefix: API_PREFIX });
  const templateAssets = createSheetTemplateAssetsModule({ db: deps.db, assets: assets.service });
  await app.register(templateAssets.plugin, { prefix: API_PREFIX });
  const diceCatalog = { db: deps.db, members: memberships, clock };
  const customDice = createCustomDiceModule({ ...diceCatalog, publisher: outlets.customDice });
  await app.register(customDice.plugin, { prefix: API_PREFIX });
  await app.register(createSavedRollsModule({ db: deps.db }).plugin, { prefix: API_PREFIX });
  await app.register(createSavedTokensModule({ db: deps.db }).plugin, { prefix: API_PREFIX });
  await app.register(createSavedColorsModule({ db: deps.db }).plugin, { prefix: API_PREFIX });
  const reputation = createReputationModule({ db: deps.db });
  await app.register(reputation.plugin, { prefix: API_PREFIX });
  const reportsOptions = { db: deps.db, storage, processor, cipher, appPublicUrl };
  const reports = createReportsModule({ ...reportsOptions, notices: security.notices });
  await app.register(reports.plugin, { prefix: API_PREFIX });
  const feedbackOptions = { ...reportsOptions, notices: security.notices, clock };
  const github = { github: env.issueTracker, tracker: deps.issueTracker };
  await wireFeedback(app, { ...feedbackOptions, ...github }, API_PREFIX);
  await app.register(createPlansModule({ db: deps.db, clock }).plugin, { prefix: API_PREFIX });
  const exportOptions = { db: deps.db, storage, cipher, clock };
  const dataExport = createDataExportModule({
    ...exportOptions,
    archives: new FflateArchiveWriter(),
  });
  await app.register(dataExport.plugin, { prefix: API_PREFIX });
  const { profileChanged } = outlets;
  const avatars = new SharpAvatarProcessor();
  const badges = createBadgesModule({ db: deps.db, storage, processor: avatars });
  // Capped at the photo's limit: a larger link is cut while it downloads, not after.
  const avatarFetcher = new GuardedImageFetcher({ maxBytes: AVATAR_MAX_BYTES });
  const profilesOptions = {
    db: deps.db,
    storage,
    processor: avatars,
    profileChanged,
    fetcher: avatarFetcher,
    reputation: reputation.service,
    presence: outlets.accountPresence,
    badges: badges.service,
  };
  const profiles = createProfilesModule(profilesOptions);
  await app.register(profiles.plugin, { prefix: API_PREFIX });
  const emojiOptions = { db: deps.db, storage, processor: avatars, refs: emojiRefs };
  await app.register(createCustomEmojisModule(emojiOptions).plugin, { prefix: API_PREFIX });
  const { notices, recovery } = security;
  const humanCheck = deps.humanCheck ?? humanCheckOf(app, env.signUp.humanCheck);
  const signUp = { signUp: env.signUp, humanCheck };
  const links = {
    ...authOptions,
    sessions: auth.sessions,
    notices,
    recovery,
    appPublicUrl,
    ...signUp,
  };
  const juggernauts = campaigns.juggernaut();
  const planOutlets = { profiles: profileChanged, ownedTables: campaigns.settings() };
  const backoffice = {
    ...links,
    memberships,
    juggernauts,
    ...planOutlets,
    mailer,
    tables: changed,
  };
  const measuresMailing = { sitePublicUrl: env.sitePublicUrl, mailReplyTo: env.mailReplyTo };
  const backofficeWiring = { ...backoffice, ...measuresMailing, badges };
  const { sanctionFollowUp } = await wireBackoffice(app, backofficeWiring, API_PREFIX);
  const restoredNotice = { notices: security.notices, cipher, appPublicUrl };
  const suspensionEnded = new SuspensionEndedNoticeService(restoredNotice);
  const scheduler = new TimerScheduler();
  wireHousekeeping(app, { db: deps.db, clock, scheduler, suspensionEnded, sanctionFollowUp });
  const replyTo = env.mailReplyTo;
  const broadcastMailing = { db: deps.db, cipher, mailer, clock, appPublicUrl, replyTo };
  await wireBroadcasts(app, { ...broadcastMailing, twoFactor: auth.twoFactorCheck }, API_PREFIX);
  // After every /api route: its not-found handler answers the SPA for the rest.
  if (env.clientDistDir) await serveClient(app, env.clientDistDir);
  return app;
}

type RealtimeModules = Pick<SessionsModuleOptions, 'campaigns' | 'clock' | 'registry'> & {
  db: Database;
  sessionEnded: SocketIoSessionEnded;
  memberships: MembershipReader;
  accessLog: AccessLogModule | null;
  /** The senders' custom emojis on chat and direct messages (shared with the HTTP module). */
  emojiRefs: CustomEmojiRefsService;
};

// What the HTTP modules that announce changes or move sockets use, over the same Socket.IO server.
type RealtimeOutlets = Readonly<{
  audience: SocketIoSceneAudience;
  libraryPublisher: SocketIoLibraryPublisher;
  boardPublisher: SocketIoBoardPublisher;
  /** `sheet:changed` to the table's room, after each sheet write over HTTP. */
  sheetPublisher: SocketIoSheetPublisher;
  /** `character:changed` to the table, after a write over HTTP changes a character. */
  characterPublisher: SocketIoCharacterPublisher;
  /** `customDice:changed` to the table, after each write of its custom dice. */
  customDice: SocketIoCustomDicePublisher;
  /** The live session service: a saved profile reaches every live table of the person. */
  profileChanged: ProfileChangedPort;
  /** The same service: a saved or deleted campaign reaches its live table. */
  campaignChanged: CampaignChangedPort;
  /** The same service: a member's saved role reaches the live table and moves their rooms. */
  memberRoleChanged: MemberRoleChangedPort;
  /** The same service, then the characters: a member taken out of a table leaves it live and
   *  their character goes nobody's. */
  memberRemoved: MemberRemovedPort;
  /** The character of a member, written in the transaction of their new role. */
  seatIn: (tx: Transaction) => MemberSeatPort;
  /** The friends' online/invisible status, read by the profile card. */
  accountPresence: ProfileCardPresencePort;
  /** `friends:changed` to each account's `user:<id>` room, once the direct messages forget. */
  friendsChanged: FriendsChangedPort;
}>;

function wireRealtime(
  app: FastifyInstance,
  guards: AuthGuards,
  modules: RealtimeModules,
): RealtimeOutlets {
  const {
    db,
    sessionEnded,
    memberships: members,
    accessLog,
    emojiRefs,
    ...sessionModules
  } = modules;
  const { clock } = modules;
  const authenticate = guards.authenticateConnection;
  const realtime = attachRealtime(app, { authenticate, sessionCookie: SESSION_COOKIE, clock });
  sessionEnded.attach(realtime);
  // First listener: the connection is recorded before any gateway can drop it.
  if (accessLog) realtime.onConnection(accessLog.gateway);
  const rate = new CommandRateGuard(clock, (socketId, retryAfterSeconds) => {
    return new CommandRateLimitedError(socketId, retryAfterSeconds);
  });
  const scheduler = new TimerScheduler();
  app.addHook('onClose', async () => scheduler.cancelAll());
  // Before the table session: every connection is already in its own room and counted online.
  const accountWiring = { db, clock, scheduler, rate, emojis: emojiRefs, log: app.log };
  const account = wireAccountRealtime(realtime, accountWiring);
  const publisher = new SocketIoBoardPublisher(realtime.io);
  const shared = { db, publisher, clock, members };
  const outlets = {
    audience: new SocketIoSceneAudience(realtime.io),
    libraryPublisher: new SocketIoLibraryPublisher(realtime.io),
    boardPublisher: publisher,
    sheetPublisher: new SocketIoSheetPublisher(realtime.io),
    characterPublisher: new SocketIoCharacterPublisher(realtime.io),
    customDice: new SocketIoCustomDicePublisher(realtime.io),
  };
  const { audience, libraryPublisher } = outlets;
  const scenesModule = createScenesModule({ ...shared, audience, libraryPublisher });
  const { service: scenes, watch: sceneWatch, activation: sceneActivation } = scenesModule;
  const sessions = createSessionsModule({
    ...sessionModules,
    groupGrid: sceneWatch,
    scheduler,
    publisher: new SocketIoSessionPublisher(realtime.io),
    tables: account.presence,
    realtime,
    rate,
    log: app.log,
  });
  realtime.onConnection(sessions.gateway);
  const { service: campaignChanged } = sessions;
  const friendNotice = new FriendProfileNoticeService({
    friendships: new FriendshipsDao(db),
    changed: account.friendsChanged,
    clock,
  });
  const profileChanged = profileChangedInOrder(sessions.service, friendNotice);
  const { service: memberRoleChanged } = sessions;
  const sceneWalls = new SceneWallsService();
  const { characterPublisher } = outlets;
  const tokensModule = createTokensModule({ ...shared, sceneWalls, characterPublisher });
  const { service: tokens, batch: tokenBatch, appearance: tokenAppearance } = tokensModule;
  const { link: tokenLink, visibility: tokenVisibility } = tokensModule;
  const { form: tokenForm, patrol: tokenPatrol, stack: tokenStack } = tokensModule;
  const conditionsModule = createConditionsModule({ ...shared, characterPublisher });
  const { service: conditions, catalog: conditionCatalog } = conditionsModule;
  const roundCyclePublisher = new SocketIoRoundCyclePublisher(realtime.io);
  const roundCycles = createRoundCyclesModule({ ...shared, publisher: roundCyclePublisher });
  // Before the board, whose edge rolls the initiative with the dice and drains their bucket.
  const dice = wireDice(realtime, { db, members, clock, log: app.log });
  const combatModule = createCombatModule({
    ...shared,
    characterPublisher,
    roundCyclePublisher,
    initiativeDice: dice.rolls,
  });
  const { service: combat, initiativeRoll } = combatModule;
  const drawings = createDrawingsModule(shared).service;
  const effectAreas = createEffectAreasModule(shared).service;
  const walls = createWallsModule({ ...shared, sceneWalls }).service;
  const lights = createLightsModule(shared).service;
  const portals = buildPortals({ ...shared, sceneWalls });
  const characters = createCharactersModule({ ...shared, publisher: characterPublisher });
  const pings = createPingsModule({
    members,
    audience: new SocketIoGridAudience(realtime.io),
    publisher: new SocketIoPingPublisher(realtime.io),
    clock,
  }).service;
  const explorations = createExplorationsModule({
    db,
    members,
    publisher: new SocketIoExplorationPublisher(realtime.io),
  }).service;
  const sheetBars = createSheetBarsService({
    db,
    members,
    tokens,
    characters: characters.service,
  });
  const board = createBoardModule({
    db,
    members,
    scenes,
    sceneWatch,
    sceneActivation,
    tokens,
    tokenBatch,
    tokenAppearance,
    tokenForm,
    tokenVisibility,
    tokenLink,
    tokenPatrol,
    tokenStack,
    characters: characters.service,
    pings,
    explorations,
    conditions,
    conditionCatalog,
    roundCycles: roundCycles.service,
    sheetBars,
    combat,
    initiativeRoll,
    diceRate: dice.rate,
    drawings,
    effectAreas,
    walls,
    lights,
    portals,
    clock,
    realtime,
    rate,
    queue: new CampaignCommandQueue(),
    log: app.log,
  });
  realtime.onConnection(board.gateway);
  wireChat(realtime, { db, members, clock, emojis: emojiRefs, log: app.log });
  const memberRemoved = removedInOrder(sessions.service, characters.seats);
  const { seatIn } = characters;
  const { friendsChanged } = account;
  const live = { profileChanged, campaignChanged, memberRoleChanged, memberRemoved, seatIn };
  return { ...outlets, ...live, friendsChanged, accountPresence: account.presence };
}
