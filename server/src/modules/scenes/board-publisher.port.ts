import type {
  CombatDto,
  CombatEndedDto,
  CombatStartedDto,
  CombatTurnChangedDto,
  CombatUpdatedDto,
  ConditionAppliedDto,
  ConditionsAppliedDto,
  ConditionDefinedDto,
  ConditionDefinitionUpdatedDto,
  ConditionDefinitionDeletedDto,
  ConditionDefaultsRestoredDto,
  ConditionRemovedDto,
  DrawingsCreatedDto,
  DrawingsDeletedDto,
  DrawingsMovedDto,
  EffectAreasCreatedDto,
  EffectAreasDeletedDto,
  EffectAreasReshapedDto,
  DoorChangedDto,
  LightColorsChangedDto,
  LightConesChangedDto,
  LightRangesChangedDto,
  LightsCreatedDto,
  LightsDeletedDto,
  LightsLitChangedDto,
  LightsMovedDto,
  PortalCreatedDto,
  PortalDeletedDto,
  PortalUpdatedDto,
  WallSegmentErasedDto,
  WallAreaErasedDto,
  WallKindsChangedDto,
  WallsCreatedDto,
  WallsDeletedDto,
  WallsMovedDto,
  SceneUpdatedDto,
  TokenCreatedDto,
  TokenDeletedDto,
  TokenLayerChangedDto,
  TokensRestackedDto,
  TokenMovedDto,
  TokenDto,
  TokenFormChangedDto,
  TokenPhaseImagesChangedDto,
  TokenUpdatedDto,
  TokensDeletedDto,
  TokensResizedDto,
  TokensDraggedDto,
  TokensFacedDto,
  TokensMovedDto,
  TokensTeleportedDto,
  TokensRestyledDto,
  TokensCreatedDto,
  TokensHiddenChangedDto,
  TokenPatrolsChangedDto,
  VeiledLightDto,
} from '@lorkarium/contracts';

/** An event of one grid: the publisher sends it to that grid's rooms, so `sceneId` is required
 *  here even while the DTO keeps it optional. */
export type GridEvent<Event> = Event & Readonly<{ sceneId: string }>;

/** A token event in its two versions: whole for the masters and the token's controllers,
 *  redacted for everyone else at the table (spec §3.9). */
export type TokenChange = Readonly<{
  name: 'token:created' | 'token:updated';
  campaignId: string;
  sceneId: string;
  controllerIds: readonly string[];
  privileged: GridEvent<TokenCreatedDto | TokenUpdatedDto>;
  others: GridEvent<TokenCreatedDto | TokenUpdatedDto>;
}>;

/** A paste of tokens: each one whole for the masters and its controllers, redacted for the rest. */
export type TokensCreation = Readonly<{
  campaignId: string;
  sceneId: string;
  version: number;
  at: string;
  tokens: ReadonlyArray<
    Readonly<{ controllerIds: readonly string[]; privileged: TokenDto; others: TokenDto }>
  >;
  combat: CombatDto | null;
}>;

/** Who one cut of a veiled event goes to, inside the event's grid: the masters; one controller of
 *  a hidden token (their room, without the masters); or everyone else (the grid without the
 *  masters and those controllers). */
export type VeilAudience =
  | Readonly<{ kind: 'masters' }>
  | Readonly<{ kind: 'controller'; userId: string }>
  // Controls a token with magic sight in the grid: every hidden token, redacted as others.
  | Readonly<{ kind: 'seer'; userId: string }>
  // `controllerIds`: everyone with a cut of their own (controllers and seers), left out of it.
  | Readonly<{ kind: 'rest'; controllerIds: readonly string[] }>;

/** What one audience receives of an event that touched a hidden token; `null` = nothing of it is
 *  theirs: they get `board:advanced` (an event without version, a drag, gets nothing). */
export type VeiledCut<Event> = Readonly<{ audience: VeilAudience; event: Event | null }>;

/** One cut per audience; none (`NO_VEIL`) = the event touched no hidden token and goes whole to
 *  the grid, exactly as before the veil. */
export type VeilCuts<Event> = readonly VeiledCut<Event>[];

/** A token change of a hidden token: the cuts (the redacted version is never sent), and the
 *  `token:deleted` of each one who stopped controlling it. */
export type TokenChangeVeil = Readonly<{
  cuts: VeilCuts<GridEvent<TokenCreatedDto | TokenUpdatedDto>>;
  lost: ReadonlyArray<Readonly<{ userId: string; event: GridEvent<TokenDeletedDto> }>>;
}>;

/** What one audience receives when tokens hide or show: the flag, to who keeps seeing them; the
 *  tokens leaving or arriving, to who stops or starts. */
export type HiddenCut = Readonly<{ audience: VeilAudience }> &
  (
    | Readonly<{ name: 'token:hiddenChanged'; event: GridEvent<TokensHiddenChangedDto> }>
    | Readonly<{ name: 'token:deletedMany'; event: GridEvent<TokensDeletedDto> }>
    | Readonly<{ name: 'token:createdMany'; event: GridEvent<TokensCreatedDto> }>
  );

export type TokensHiddenChange = Readonly<{
  campaignId: string;
  sceneId: string;
  cuts: readonly HiddenCut[];
}>;

/** What one member receives when they start or stop seeing through magic sight: the hidden
 *  tokens arriving (as others) or leaving, with the combat as they now see it. */
export type SeerCut = Readonly<{ userId: string }> &
  (
    | Readonly<{ name: 'token:createdMany'; event: GridEvent<TokensCreatedDto> }>
    | Readonly<{ name: 'token:deletedMany'; event: GridEvent<TokensDeletedDto> }>
  );

/** The seers of a grid changed, in a version of its own: each one who started or stopped gets
 *  their cut, everyone else `board:advanced`. */
export type SeersChange = Readonly<{
  campaignId: string;
  sceneId: string;
  version: number;
  at: string;
  cuts: readonly SeerCut[];
}>;

/** The whole list of veiled lights of each audience whose list changed. */
export type VeiledLightsChange = Readonly<{
  campaignId: string;
  sceneId: string;
  at: string;
  cuts: ReadonlyArray<Readonly<{ audience: VeilAudience; lights: readonly VeiledLightDto[] }>>;
}>;

/** A change of a portal pair. Only the masters are told of a hidden one: the rest of the grid gets
 *  `board:advanced`, or sees the pair go and come when it is hidden and shown (`visibility`). */
export type PortalChange =
  | Readonly<{ kind: 'created'; event: GridEvent<PortalCreatedDto> }>
  | Readonly<{ kind: 'updated'; event: GridEvent<PortalUpdatedDto> }>
  | Readonly<{ kind: 'visibility'; event: GridEvent<PortalUpdatedDto> }>
  | Readonly<{ kind: 'deleted'; event: GridEvent<PortalDeletedDto>; wasHidden: boolean }>;

/** Sends a confirmed board change to who has its grid open; called only after the commit. Every
 *  event that may name a token takes its veil: the cuts of who may not see some of it. */
export interface BoardPublisherPort {
  sceneUpdated(event: SceneUpdatedDto): void;
  tokenChanged(change: TokenChange, veil: TokenChangeVeil): void;
  tokenMoved(event: GridEvent<TokenMovedDto>, veil: VeilCuts<GridEvent<TokenMovedDto>>): void;
  tokensMoved(event: GridEvent<TokensMovedDto>, veil: VeilCuts<GridEvent<TokensMovedDto>>): void;
  /** Tokens that crossed a portal: cut like `tokensMoved`, and it never names the pair. */
  tokensTeleported(
    event: GridEvent<TokensTeleportedDto>,
    veil: VeilCuts<GridEvent<TokensTeleportedDto>>,
  ): void;
  /** A drag preview (one token is a group of one): nothing was saved. `exceptConnectionId` is
   *  the dragger, who draws it locally. */
  tokensDragged(
    event: GridEvent<TokensDraggedDto>,
    exceptConnectionId: string,
    veil: VeilCuts<GridEvent<TokensDraggedDto>>,
  ): void;
  tokenDeleted(event: GridEvent<TokenDeletedDto>, veil: VeilCuts<GridEvent<TokenDeletedDto>>): void;
  /** Without a veil each controller gets their own mix (see the adapter); with one, the cuts are
   *  that mix already, without what each audience may not see. */
  tokensCreated(creation: TokensCreation, veil: VeilCuts<GridEvent<TokensCreatedDto>>): void;
  tokensDeleted(
    event: GridEvent<TokensDeletedDto>,
    veil: VeilCuts<GridEvent<TokensDeletedDto>>,
  ): void;
  /** Hidden or shown tokens: always cut (see `HiddenCut`). */
  tokensHiddenChanged(change: TokensHiddenChange): void;
  /** No version, like a drag: each audience gets its whole new list. */
  veiledLightsChanged(change: VeiledLightsChange): void;
  /** Who started or stopped seeing through magic sight (see `SeersChange`). */
  seersChanged(change: SeersChange): void;
  tokenLayerChanged(
    event: GridEvent<TokenLayerChangedDto>,
    veil: VeilCuts<GridEvent<TokenLayerChangedDto>>,
  ): void;
  tokensRestacked(
    event: GridEvent<TokensRestackedDto>,
    veil: VeilCuts<GridEvent<TokensRestackedDto>>,
  ): void;
  /** The facing and the look are not secrets: the whole table gets the same events. */
  tokensFaced(event: GridEvent<TokensFacedDto>, veil: VeilCuts<GridEvent<TokensFacedDto>>): void;
  tokensRestyled(
    event: GridEvent<TokensRestyledDto>,
    veil: VeilCuts<GridEvent<TokensRestyledDto>>,
  ): void;
  /** The size is not a secret either. */
  tokensResized(
    event: GridEvent<TokensResizedDto>,
    veil: VeilCuts<GridEvent<TokensResizedDto>>,
  ): void;
  /** A form switch: the image and the form are not secrets either (the list of forms is, and it
   *  is not in the event). */
  tokenFormChanged(
    event: GridEvent<TokenFormChangedDto>,
    veil: VeilCuts<GridEvent<TokenFormChangedDto>>,
  ): void;
  /** The tokens that moved into another phase of the main bar: the image is no secret (the
   *  thresholds are, and they are not in the event); a hidden token's goes only to who sees it. */
  tokenPhaseImagesChanged(
    event: GridEvent<TokenPhaseImagesChangedDto>,
    veil: VeilCuts<GridEvent<TokenPhaseImagesChangedDto>>,
  ): void;
  /** A route saved or taken away, patrols started or paused: the patrol is not a secret, but a
   *  hidden token's goes only to who sees the token (the veil). */
  tokenPatrolsChanged(
    event: GridEvent<TokenPatrolsChangedDto>,
    veil: VeilCuts<GridEvent<TokenPatrolsChangedDto>>,
  ): void;
  /** Drawings have no secret: the whole table gets the same events. */
  drawingsCreated(event: GridEvent<DrawingsCreatedDto>): void;
  drawingsMoved(event: GridEvent<DrawingsMovedDto>): void;
  drawingsDeleted(event: GridEvent<DrawingsDeletedDto>): void;
  /** Areas of effect have no secret either. */
  effectAreasCreated(event: GridEvent<EffectAreasCreatedDto>): void;
  effectAreasReshaped(event: GridEvent<EffectAreasReshapedDto>): void;
  effectAreasDeleted(event: GridEvent<EffectAreasDeletedDto>): void;
  /** Walls go to the whole table: the player's client needs them for the fog and the route. */
  wallsCreated(event: GridEvent<WallsCreatedDto>): void;
  wallsMoved(event: GridEvent<WallsMovedDto>): void;
  wallsDeleted(event: GridEvent<WallsDeletedDto>): void;
  wallKindsChanged(event: GridEvent<WallKindsChangedDto>): void;
  doorChanged(event: GridEvent<DoorChangedDto>): void;
  wallSegmentErased(event: GridEvent<WallSegmentErasedDto>): void;
  wallAreaErased(event: GridEvent<WallAreaErasedDto>): void;
  /** Map lights go to the whole table too: the player's client needs them for the fog (only the
   *  master's board draws the icon). */
  lightsCreated(event: GridEvent<LightsCreatedDto>): void;
  lightsMoved(event: GridEvent<LightsMovedDto>): void;
  lightRangesChanged(event: GridEvent<LightRangesChangedDto>): void;
  lightColorsChanged(event: GridEvent<LightColorsChangedDto>): void;
  lightConesChanged(event: GridEvent<LightConesChangedDto>): void;
  lightsLitChanged(event: GridEvent<LightsLitChangedDto>): void;
  lightsDeleted(event: GridEvent<LightsDeletedDto>): void;
  /** Portals are cut by audience: a hidden pair reaches only the masters (see `PortalChange`). */
  portalChanged(change: PortalChange): void;
  /** The table's condition list changed: on the table stream (the characters' version), to the
   *  whole table — every member, spectators included; the list is no secret. */
  conditionDefined(event: ConditionDefinedDto): void;
  conditionDefinitionUpdated(event: ConditionDefinitionUpdatedDto): void;
  conditionDefinitionDeleted(event: ConditionDefinitionDeletedDto): void;
  conditionDefaultsRestored(event: ConditionDefaultsRestoredDto): void;
  conditionApplied(
    event: GridEvent<ConditionAppliedDto>,
    veil: VeilCuts<GridEvent<ConditionAppliedDto>>,
  ): void;
  conditionsApplied(
    event: GridEvent<ConditionsAppliedDto>,
    veil: VeilCuts<GridEvent<ConditionsAppliedDto>>,
  ): void;
  conditionRemoved(
    event: GridEvent<ConditionRemovedDto>,
    veil: VeilCuts<GridEvent<ConditionRemovedDto>>,
  ): void;
  combatStarted(
    event: GridEvent<CombatStartedDto>,
    veil: VeilCuts<GridEvent<CombatStartedDto>>,
  ): void;
  combatUpdated(
    event: GridEvent<CombatUpdatedDto>,
    veil: VeilCuts<GridEvent<CombatUpdatedDto>>,
  ): void;
  combatTurnChanged(
    event: GridEvent<CombatTurnChangedDto>,
    veil: VeilCuts<GridEvent<CombatTurnChangedDto>>,
  ): void;
  combatEnded(event: GridEvent<CombatEndedDto>): void;
}
