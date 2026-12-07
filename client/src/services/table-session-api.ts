import type {
  RoundCyclesAnnouncedDto,
  RoundCyclesChangedDto,
  BoardPingedDto,
  BoardStateDto,
  CharacterChangedEventDto,
  CharacterRemovedEventDto,
  CharacterSyncDto,
  ChatSentDto,
  ConditionDefaultsRestoredDto,
  ConditionDefinedDto,
  ConditionDefinitionDeletedDto,
  ConditionDefinitionUpdatedDto,
  DiceChosenDto,
  DiceRolledDto,
  DiceRolledSecretlyDto,
  DocumentTabChangedDto,
  FogExplorationResetEventDto,
  FogExploredEventDto,
  SessionCampaignDeletedDto,
  SessionRemovedFromTableDto,
  SessionCampaignUpdatedDto,
  LibraryChangedDto,
  LibraryMapChangedDto,
  LibraryMapRegionShownDto,
  ImagePresentationChangedDto,
  SceneActivatedDto,
  SceneClosedDto,
  SessionMemberActivityDto,
  SessionMemberJoinedDto,
  SessionMemberLeftDto,
  SessionMemberUpdatedDto,
  SessionStateDto,
  SheetChangedEventDto,
  TokensDraggedDto,
  VeiledLightsChangedDto,
} from '@lorkarium/contracts';
import type { BoardEvent } from './board-events';
import type { RealtimeTransport } from './realtime-transport';
import { TableVisit } from './table-visit';

export type TableSessionStatus = 'connecting' | 'live' | 'reconnecting';

export type TableSessionFailure =
  'not_found' | 'unauthenticated' | 'too_many_tables' | 'unexpected' | 'offline';

export type BoardSyncFailure = 'not_found' | 'unauthenticated' | 'unexpected' | 'offline';

export type TableSessionUpdate =
  | Readonly<{ kind: 'state'; state: SessionStateDto }>
  | Readonly<{ kind: 'memberJoined'; event: SessionMemberJoinedDto }>
  | Readonly<{ kind: 'memberLeft'; event: SessionMemberLeftDto }>
  | Readonly<{ kind: 'memberActivity'; event: SessionMemberActivityDto }>
  /** A member saved nickname, color, bio or photo: the whole member, read again by the server. */
  | Readonly<{ kind: 'memberUpdated'; event: SessionMemberUpdatedDto }>
  /** The master saved the campaign settings or a new code: the campaign as stored, versioned. */
  | Readonly<{ kind: 'campaignUpdated'; event: SessionCampaignUpdatedDto }>
  /** The master deleted the campaign; the server already took this socket out of its room. */
  | Readonly<{ kind: 'campaignDeleted'; event: SessionCampaignDeletedDto }>
  /** The reader left the table without it being deleted (a juggernaut who was not a member
   *  turned the mode off); the server already took this socket out of its rooms. */
  | Readonly<{ kind: 'removedFromTable'; event: SessionRemovedFromTableDto }>
  | Readonly<{ kind: 'status'; status: TableSessionStatus }>
  | Readonly<{ kind: 'failed'; failure: TableSessionFailure }>
  | Readonly<{ kind: 'board'; state: BoardStateDto }>
  | Readonly<{ kind: 'boardEvent'; event: BoardEvent }>
  /** Someone else's drag preview (one token or a group): unversioned, so it never goes through
   *  the version check. */
  | Readonly<{ kind: 'tokensDragged'; drag: TokensDraggedDto }>
  /** The lights of the hidden tokens this viewer does not receive, the whole list: unversioned
   *  like a drag, it replaces the one the board has. */
  | Readonly<{ kind: 'veiledLights'; event: VeiledLightsChangedDto }>
  /** One player saw more of the grid: unversioned (the union is idempotent), it joins the memory
   *  beside the board. */
  | Readonly<{ kind: 'fogExplored'; event: FogExploredEventDto }>
  /** The master erased one player's memory of the grid, or everyone's. */
  | Readonly<{ kind: 'fogExplorationReset'; event: FogExplorationResetEventDto }>
  /** A roll of the table this viewer may see (the result and the throw); nothing is saved, so
   *  no version. */
  | Readonly<{ kind: 'diceRolled'; event: DiceRolledDto }>
  /** A masters-only roll this viewer may not see: who rolled and when it settles, no value. */
  | Readonly<{ kind: 'diceRolledSecretly'; event: DiceRolledSecretlyDto }>
  /** The pick of a roll's mixed faces: the final tally of each part, to the roll's audience. */
  | Readonly<{ kind: 'diceChosen'; event: DiceChosenDto }>
  /** A chat message this viewer may read (the Table, or a whisper, direct or group they are
   *  in); nothing is saved, so no version. */
  | Readonly<{ kind: 'chatSent'; event: ChatSentDto }>
  /** Someone else pointed at a spot of the grid: ephemeral, never board state. */
  | Readonly<{ kind: 'pinged'; event: BoardPingedDto }>
  | Readonly<{ kind: 'boardFailed'; failure: BoardSyncFailure }>
  /** The master took the group to another grid; the group grid syncs again on its own. */
  | Readonly<{ kind: 'sceneActivated'; event: SceneActivatedDto }>
  /** The server took this tab out of a grid (it became private or was deleted). */
  | Readonly<{ kind: 'sceneClosed'; event: SceneClosedDto }>
  /** Something in the library changed: read it again by its route. */
  | Readonly<{ kind: 'libraryChanged'; event: LibraryChangedDto }>
  /** A map of the library was written (no content): whoever shows it reads it again by its route. */
  | Readonly<{ kind: 'mapChanged'; event: LibraryMapChangedDto }>
  /** The master took whoever is in the room to a place on a map (nothing of its content). */
  | Readonly<{ kind: 'mapRegionShown'; event: LibraryMapRegionShownDto }>
  /** A sheet of the table changed (no values): whoever shows it reads it again by its route. */
  | Readonly<{ kind: 'sheetChanged'; event: SheetChangedEventDto }>
  /** The body of one document tab was saved (no content): whoever has that tab open at an older
   *  version reads it again by its route. */
  | Readonly<{ kind: 'documentTabChanged'; event: DocumentTabChangedDto }>
  | Readonly<{ kind: 'imagePresentationChanged'; event: ImagePresentationChangedDto }>;

/** What reaches the store of one grid: its snapshot, its events and the drags over it. */
export type GridUpdate = Extract<
  TableSessionUpdate,
  Readonly<{
    kind:
      | 'board'
      | 'boardEvent'
      | 'tokensDragged'
      | 'veiledLights'
      | 'fogExplored'
      | 'fogExplorationReset'
      | 'pinged'
      | 'boardFailed';
  }>
>;

export type GridListener = (update: GridUpdate) => void;

/** An extra grid tab of an open table. */
export type GridWatchHandle = Readonly<{
  /** Stops watching (`scene:unwatch`); nothing of that grid reaches the tab after. */
  close: () => void;
  /** Asks for a fresh snapshot of that grid; it arrives as a `board` update. */
  resync: () => void;
}>;

/** What reaches the table stream: its snapshot (`character:sync`, after every join: the
 *  characters and the table's condition list), its failure, and its versioned events — the
 *  characters' and the condition list's share one version. */
export type CharacterUpdate =
  | Readonly<{ kind: 'characters'; sync: CharacterSyncDto }>
  | Readonly<{ kind: 'charactersFailed'; failure: BoardSyncFailure }>
  | Readonly<{ kind: 'characterChanged'; event: CharacterChangedEventDto }>
  | Readonly<{ kind: 'characterRemoved'; event: CharacterRemovedEventDto }>
  | Readonly<{ kind: 'conditionDefined'; event: ConditionDefinedDto }>
  | Readonly<{ kind: 'conditionDefinitionUpdated'; event: ConditionDefinitionUpdatedDto }>
  | Readonly<{ kind: 'conditionDefinitionDeleted'; event: ConditionDefinitionDeletedDto }>
  | Readonly<{ kind: 'conditionDefaultsRestored'; event: ConditionDefaultsRestoredDto }>
  | Readonly<{ kind: 'roundCyclesChanged'; event: RoundCyclesChangedDto }>
  // Ephemeral (no version): the phases a new round brought, to everyone in that grid.
  | Readonly<{ kind: 'roundCyclesAnnounced'; event: RoundCyclesAnnouncedDto }>;

export type CharacterListener = (update: CharacterUpdate) => void;

/** The table's characters followed by an open table. */
export type CharactersHandle = Readonly<{
  /** Asks for a fresh `character:sync`; it arrives as a `characters` update. */
  resync: () => void;
}>;

export type TableSessionListener = (update: TableSessionUpdate) => void;

/** Starts fetching an image the board is about to draw (a grid's background, from its snapshot). */
export type BoardImagePrefetch = (url: string) => void;

export type TableSessionHandle = Readonly<{
  close: () => void;
  /** Asks for a fresh board snapshot; it arrives as a `board` update. */
  resync: () => void;
  /** This tab stood still for a while (`true`) or moved again; kept across reconnections. */
  setAway: (away: boolean) => void;
  /** Opens an extra tab of one grid of this table: its snapshot and events go to `listener`
   *  (the group grid's keep going to the table's), again after every reconnection. */
  watch: (sceneId: string, listener: GridListener) => GridWatchHandle;
  /** Follows the table stream: a `character:sync` after the join (and after every
   *  reconnection), then the `character:*` and condition-list events, to `listener`. */
  followCharacters: (listener: CharacterListener) => CharactersHandle;
}>;

/** The live session of one table, as the screen sees it: validated updates, never raw packets.
 *
 *  Example: `const handle = tableSessionApi.open(campaignId, (update) => store.apply(update))` */
export interface TableSessionApi {
  open(campaignId: string, listener: TableSessionListener): TableSessionHandle;
}

/** `TableSessionApi` over the realtime transport; rejoins and syncs the board on every
 *  reconnection, since the snapshot (not the socket's own recovery) is the source of truth
 *  (spec §5.6). Every open table shares the account's connection (`AccountRealtime` connects
 *  and disconnects it); a table opened before it is up joins on its `connected`.
 *
 *  `prefetchImage` gets each snapshot's background url before the board does.
 *
 *  Example: `new RealtimeTableSessionApi(new SocketIoRealtimeTransport(), () => crypto.randomUUID())` */
export class RealtimeTableSessionApi implements TableSessionApi {
  private readonly visits = new Set<TableVisit>();

  constructor(
    private readonly transport: RealtimeTransport,
    private readonly newActionId: () => string,
    private readonly prefetchImage: BoardImagePrefetch = () => undefined,
  ) {}

  open(campaignId: string, listener: TableSessionListener): TableSessionHandle {
    const { transport, newActionId, prefetchImage } = this;
    const visit = new TableVisit(transport, newActionId, campaignId, listener, prefetchImage);
    this.visits.add(visit);
    visit.start(this.transport.isConnected());
    return {
      close: () => this.close(visit),
      resync: () => void visit.syncBoard(),
      setAway: (away) => visit.setAway(away),
      watch: (sceneId, listener) => visit.watch(sceneId, listener),
      followCharacters: (listener) => visit.followCharacters(listener),
    };
  }

  private close(visit: TableVisit): void {
    if (!this.visits.delete(visit)) return;
    visit.close();
  }
}
