import {
  BOARD_EVENTS,
  boardAdvancedDto,
  fogExplorationResetEventDto,
  fogExploredEventDto,
  type FogExplorationResetEventDto,
  type FogExploredEventDto,
  tokensHiddenChangedDto,
  tokenPatrolsChangedDto,
  type TokenPatrolsChangedDto,
  veiledLightsChangedDto,
  type BoardAdvancedDto,
  type TokensHiddenChangedDto,
  type VeiledLightsChangedDto,
  combatEndedDto,
  combatStartedDto,
  combatTurnChangedDto,
  combatUpdatedDto,
  conditionAppliedDto,
  conditionRemovedDto,
  conditionsAppliedDto,
  doorChangedDto,
  drawingsCreatedDto,
  drawingsDeletedDto,
  drawingsMovedDto,
  effectAreasCreatedDto,
  effectAreasDeletedDto,
  effectAreasReshapedDto,
  lightColorsChangedDto,
  lightConesChangedDto,
  lightRangesChangedDto,
  lightsCreatedDto,
  lightsDeletedDto,
  lightsLitChangedDto,
  lightsMovedDto,
  portalCreatedDto,
  portalDeletedDto,
  portalUpdatedDto,
  type PortalCreatedDto,
  type PortalDeletedDto,
  type PortalUpdatedDto,
  sceneUpdatedDto,
  tokenCreatedDto,
  tokenDeletedDto,
  tokenLayerChangedDto,
  tokensRestackedDto,
  tokenMovedDto,
  tokenUpdatedDto,
  tokensCreatedDto,
  tokensDeletedDto,
  tokensMovedDto,
  tokensTeleportedDto,
  type TokensTeleportedDto,
  tokensFacedDto,
  tokensResizedDto,
  tokensRestyledDto,
  tokenFormChangedDto,
  tokenPhaseImagesChangedDto,
  type TokenFormChangedDto,
  type TokenPhaseImagesChangedDto,
  wallKindsChangedDto,
  wallsCreatedDto,
  wallsDeletedDto,
  wallsMovedDto,
  wallSegmentErasedDto,
  wallAreaErasedDto,
  type DoorChangedDto,
  type LightColorsChangedDto,
  type LightConesChangedDto,
  type LightRangesChangedDto,
  type LightsCreatedDto,
  type LightsDeletedDto,
  type LightsLitChangedDto,
  type LightsMovedDto,
  type WallKindsChangedDto,
  type WallsCreatedDto,
  type WallsDeletedDto,
  type WallsMovedDto,
  type WallSegmentErasedDto,
  type WallAreaErasedDto,
  type EffectAreasCreatedDto,
  type EffectAreasDeletedDto,
  type EffectAreasReshapedDto,
  type TokensFacedDto,
  type TokensResizedDto,
  type TokensRestyledDto,
  type CombatEndedDto,
  type CombatStartedDto,
  type CombatTurnChangedDto,
  type CombatUpdatedDto,
  type ConditionAppliedDto,
  type ConditionRemovedDto,
  type ConditionsAppliedDto,
  type DrawingsCreatedDto,
  type DrawingsDeletedDto,
  type DrawingsMovedDto,
  type SceneUpdatedDto,
  type TokenCreatedDto,
  type TokenDeletedDto,
  type TokenLayerChangedDto,
  type TokensRestackedDto,
  type TokenMovedDto,
  type TokenUpdatedDto,
  type TokensCreatedDto,
  type TokensDeletedDto,
  type TokensMovedDto,
} from '@lorkarium/contracts';
import type { z } from 'zod';
import { namesTable } from './table-event-scope';

/** A board event of the open table, already validated by its DTO. */
export type BoardEvent =
  | Readonly<{ type: 'sceneUpdated'; payload: SceneUpdatedDto }>
  | Readonly<{ type: 'tokenCreated'; payload: TokenCreatedDto }>
  | Readonly<{ type: 'tokenUpdated'; payload: TokenUpdatedDto }>
  | Readonly<{ type: 'tokenMoved'; payload: TokenMovedDto }>
  | Readonly<{ type: 'tokenDeleted'; payload: TokenDeletedDto }>
  | Readonly<{ type: 'tokensMoved'; payload: TokensMovedDto }>
  | Readonly<{ type: 'tokenLayerChanged'; payload: TokenLayerChangedDto }>
  /** Only the order of the pile: who is drawn over whom inside a layer. */
  | Readonly<{ type: 'tokensRestacked'; payload: TokensRestackedDto }>
  | Readonly<{ type: 'tokensFaced'; payload: TokensFacedDto }>
  | Readonly<{ type: 'tokensResized'; payload: TokensResizedDto }>
  | Readonly<{ type: 'tokensRestyled'; payload: TokensRestyledDto }>
  /** With `box`, the size of the form too; without, only the image, the frame and the form. */
  | Readonly<{ type: 'tokenFormChanged'; payload: TokenFormChangedDto }>
  /** The image of the phase of the main bar, at the version of the write that moved it (it
   *  follows that write's event, so it applies at the board's own version). */
  | Readonly<{ type: 'tokenPhaseImagesChanged'; payload: TokenPhaseImagesChangedDto }>
  | Readonly<{ type: 'tokensCreated'; payload: TokensCreatedDto }>
  | Readonly<{ type: 'tokensDeleted'; payload: TokensDeletedDto }>
  /** The grid moved a version and nothing of it is for this viewer (it touched hidden tokens). */
  | Readonly<{ type: 'boardAdvanced'; payload: BoardAdvancedDto }>
  | Readonly<{ type: 'tokensHiddenChanged'; payload: TokensHiddenChangedDto }>
  /** Routes saved or taken away, patrols started or paused, with the pose saved for each. */
  | Readonly<{ type: 'tokenPatrolsChanged'; payload: TokenPatrolsChangedDto }>
  | Readonly<{ type: 'drawingsCreated'; payload: DrawingsCreatedDto }>
  | Readonly<{ type: 'drawingsMoved'; payload: DrawingsMovedDto }>
  | Readonly<{ type: 'drawingsDeleted'; payload: DrawingsDeletedDto }>
  | Readonly<{ type: 'effectAreasCreated'; payload: EffectAreasCreatedDto }>
  | Readonly<{ type: 'effectAreasReshaped'; payload: EffectAreasReshapedDto }>
  | Readonly<{ type: 'effectAreasDeleted'; payload: EffectAreasDeletedDto }>
  | Readonly<{ type: 'wallsCreated'; payload: WallsCreatedDto }>
  | Readonly<{ type: 'wallsMoved'; payload: WallsMovedDto }>
  | Readonly<{ type: 'wallsDeleted'; payload: WallsDeletedDto }>
  | Readonly<{ type: 'wallSegmentErased'; payload: WallSegmentErasedDto }>
  | Readonly<{ type: 'wallAreaErased'; payload: WallAreaErasedDto }>
  | Readonly<{ type: 'wallKindsChanged'; payload: WallKindsChangedDto }>
  | Readonly<{ type: 'doorChanged'; payload: DoorChangedDto }>
  | Readonly<{ type: 'lightsCreated'; payload: LightsCreatedDto }>
  | Readonly<{ type: 'lightsMoved'; payload: LightsMovedDto }>
  | Readonly<{ type: 'lightRangesChanged'; payload: LightRangesChangedDto }>
  | Readonly<{ type: 'lightColorsChanged'; payload: LightColorsChangedDto }>
  | Readonly<{ type: 'lightConesChanged'; payload: LightConesChangedDto }>
  | Readonly<{ type: 'lightsLitChanged'; payload: LightsLitChangedDto }>
  | Readonly<{ type: 'lightsDeleted'; payload: LightsDeletedDto }>
  | Readonly<{ type: 'portalCreated'; payload: PortalCreatedDto }>
  | Readonly<{ type: 'portalUpdated'; payload: PortalUpdatedDto }>
  | Readonly<{ type: 'portalDeleted'; payload: PortalDeletedDto }>
  /** Tokens that crossed a portal: new cells with no slide (it never says which portal). */
  | Readonly<{ type: 'tokensTeleported'; payload: TokensTeleportedDto }>
  | Readonly<{ type: 'conditionApplied'; payload: ConditionAppliedDto }>
  | Readonly<{ type: 'conditionsApplied'; payload: ConditionsAppliedDto }>
  | Readonly<{ type: 'conditionRemoved'; payload: ConditionRemovedDto }>
  | Readonly<{ type: 'combatStarted'; payload: CombatStartedDto }>
  | Readonly<{ type: 'combatUpdated'; payload: CombatUpdatedDto }>
  | Readonly<{ type: 'combatTurnChanged'; payload: CombatTurnChangedDto }>
  | Readonly<{ type: 'combatEnded'; payload: CombatEndedDto }>;

export type BoardEventType = BoardEvent['type'];

type BoardEventSpec = Readonly<{
  build: (payload: unknown) => BoardEvent | null;
}>;

function specOf<T extends BoardEventType, P>(type: T, dto: z.ZodType<P>): BoardEventSpec {
  return {
    build: (payload) => {
      const parsed = dto.safeParse(payload);
      return parsed.success ? ({ type, payload: parsed.data } as BoardEvent) : null;
    },
  };
}

/** Every server → client board event, by Socket.IO name. */
export const BOARD_EVENT_SPECS: Readonly<Record<string, BoardEventSpec>> = {
  [BOARD_EVENTS.sceneUpdated]: specOf('sceneUpdated', sceneUpdatedDto),
  [BOARD_EVENTS.tokenCreated]: specOf('tokenCreated', tokenCreatedDto),
  [BOARD_EVENTS.tokenUpdated]: specOf('tokenUpdated', tokenUpdatedDto),
  [BOARD_EVENTS.tokenMoved]: specOf('tokenMoved', tokenMovedDto),
  [BOARD_EVENTS.tokenDeleted]: specOf('tokenDeleted', tokenDeletedDto),
  [BOARD_EVENTS.tokensMoved]: specOf('tokensMoved', tokensMovedDto),
  [BOARD_EVENTS.tokenLayerChanged]: specOf('tokenLayerChanged', tokenLayerChangedDto),
  [BOARD_EVENTS.tokensRestacked]: specOf('tokensRestacked', tokensRestackedDto),
  [BOARD_EVENTS.tokensFaced]: specOf('tokensFaced', tokensFacedDto),
  [BOARD_EVENTS.tokensResized]: specOf('tokensResized', tokensResizedDto),
  [BOARD_EVENTS.tokensRestyled]: specOf('tokensRestyled', tokensRestyledDto),
  [BOARD_EVENTS.tokenFormChanged]: specOf('tokenFormChanged', tokenFormChangedDto),
  [BOARD_EVENTS.tokenPhaseImagesChanged]: specOf(
    'tokenPhaseImagesChanged',
    tokenPhaseImagesChangedDto,
  ),
  [BOARD_EVENTS.tokensCreated]: specOf('tokensCreated', tokensCreatedDto),
  [BOARD_EVENTS.tokensDeleted]: specOf('tokensDeleted', tokensDeletedDto),
  [BOARD_EVENTS.boardAdvanced]: specOf('boardAdvanced', boardAdvancedDto),
  [BOARD_EVENTS.tokensHiddenChanged]: specOf('tokensHiddenChanged', tokensHiddenChangedDto),
  [BOARD_EVENTS.tokenPatrolsChanged]: specOf('tokenPatrolsChanged', tokenPatrolsChangedDto),
  [BOARD_EVENTS.drawingsCreated]: specOf('drawingsCreated', drawingsCreatedDto),
  [BOARD_EVENTS.drawingsMoved]: specOf('drawingsMoved', drawingsMovedDto),
  [BOARD_EVENTS.drawingsDeleted]: specOf('drawingsDeleted', drawingsDeletedDto),
  [BOARD_EVENTS.effectAreasCreated]: specOf('effectAreasCreated', effectAreasCreatedDto),
  [BOARD_EVENTS.effectAreasReshaped]: specOf('effectAreasReshaped', effectAreasReshapedDto),
  [BOARD_EVENTS.effectAreasDeleted]: specOf('effectAreasDeleted', effectAreasDeletedDto),
  [BOARD_EVENTS.wallsCreated]: specOf('wallsCreated', wallsCreatedDto),
  [BOARD_EVENTS.wallsMoved]: specOf('wallsMoved', wallsMovedDto),
  [BOARD_EVENTS.wallsDeleted]: specOf('wallsDeleted', wallsDeletedDto),
  [BOARD_EVENTS.wallSegmentErased]: specOf('wallSegmentErased', wallSegmentErasedDto),
  [BOARD_EVENTS.wallAreaErased]: specOf('wallAreaErased', wallAreaErasedDto),
  [BOARD_EVENTS.wallKindsChanged]: specOf('wallKindsChanged', wallKindsChangedDto),
  [BOARD_EVENTS.doorChanged]: specOf('doorChanged', doorChangedDto),
  [BOARD_EVENTS.lightsCreated]: specOf('lightsCreated', lightsCreatedDto),
  [BOARD_EVENTS.lightsMoved]: specOf('lightsMoved', lightsMovedDto),
  [BOARD_EVENTS.lightRangesChanged]: specOf('lightRangesChanged', lightRangesChangedDto),
  [BOARD_EVENTS.lightColorsChanged]: specOf('lightColorsChanged', lightColorsChangedDto),
  [BOARD_EVENTS.lightConesChanged]: specOf('lightConesChanged', lightConesChangedDto),
  [BOARD_EVENTS.lightsLitChanged]: specOf('lightsLitChanged', lightsLitChangedDto),
  [BOARD_EVENTS.lightsDeleted]: specOf('lightsDeleted', lightsDeletedDto),
  [BOARD_EVENTS.portalCreated]: specOf('portalCreated', portalCreatedDto),
  [BOARD_EVENTS.portalUpdated]: specOf('portalUpdated', portalUpdatedDto),
  [BOARD_EVENTS.portalDeleted]: specOf('portalDeleted', portalDeletedDto),
  [BOARD_EVENTS.tokensTeleported]: specOf('tokensTeleported', tokensTeleportedDto),
  [BOARD_EVENTS.conditionApplied]: specOf('conditionApplied', conditionAppliedDto),
  [BOARD_EVENTS.conditionsApplied]: specOf('conditionsApplied', conditionsAppliedDto),
  [BOARD_EVENTS.conditionRemoved]: specOf('conditionRemoved', conditionRemovedDto),
  [BOARD_EVENTS.combatStarted]: specOf('combatStarted', combatStartedDto),
  [BOARD_EVENTS.combatUpdated]: specOf('combatUpdated', combatUpdatedDto),
  [BOARD_EVENTS.combatTurnChanged]: specOf('combatTurnChanged', combatTurnChangedDto),
  [BOARD_EVENTS.combatEnded]: specOf('combatEnded', combatEndedDto),
};

export type ParsedBoardEvent =
  | Readonly<{ kind: 'event'; event: BoardEvent }>
  | Readonly<{ kind: 'other-table' }>
  | Readonly<{ kind: 'invalid' }>;

/** Validates one board event for the table `campaignId`: an event of another table is not ours,
 *  and one of ours outside the DTO means the board can no longer be trusted (resync).
 *
 *  Example: `parseBoardEvent('scene:updated', payload, campaignId).kind // 'event'` */
export function parseBoardEvent(
  name: string,
  payload: unknown,
  campaignId: string,
): ParsedBoardEvent {
  const spec = BOARD_EVENT_SPECS[name];
  if (!spec) {
    throw new Error(`no board event named ${name}; known: ${Object.keys(BOARD_EVENT_SPECS)}`);
  }
  if (!namesTable(payload, campaignId)) return { kind: 'other-table' };
  const event = spec.build(payload);
  return event ? { kind: 'event', event } : { kind: 'invalid' };
}

/** The lights of the hidden tokens this viewer does not receive, for the table `campaignId`, or
 *  `null`: another table's, or outside the DTO. Unversioned like a drag preview, so a malformed one
 *  is dropped with no resync (the next list or snapshot replaces it whole).
 *
 *  Example: `parseVeiledLights(payload, campaignId)?.lights.length` */
export function parseVeiledLights(
  payload: unknown,
  campaignId: string,
): VeiledLightsChangedDto | null {
  return unversionedOf(veiledLightsChangedDto, payload, campaignId);
}

/** The runs one player just explored, for the table `campaignId`, or `null`: another table's, or
 *  outside the DTO. Unversioned like the veiled lights, so a malformed one is dropped with no
 *  resync (the union is idempotent; the next snapshot brings the whole memory).
 *
 *  Example: `parseFogExplored(payload, campaignId)?.runs.length` */
export function parseFogExplored(payload: unknown, campaignId: string): FogExploredEventDto | null {
  return unversionedOf(fogExploredEventDto, payload, campaignId);
}

/** Whose memory the master erased (`userId`, `null` = everyone's), for the table `campaignId`, or
 *  `null`: another table's, or outside the DTO (dropped, like `parseFogExplored`).
 *
 *  Example: `parseFogExplorationReset(payload, campaignId)?.userId` */
export function parseFogExplorationReset(
  payload: unknown,
  campaignId: string,
): FogExplorationResetEventDto | null {
  return unversionedOf(fogExplorationResetEventDto, payload, campaignId);
}

function unversionedOf<T>(dto: z.ZodType<T>, payload: unknown, campaignId: string): T | null {
  if (!namesTable(payload, campaignId)) return null;
  const parsed = dto.safeParse(payload);
  return parsed.success ? parsed.data : null;
}
