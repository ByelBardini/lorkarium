import type {
  CrossPortalCommandDto,
  PatrolPauseDto,
  TokensTeleportedDto,
} from '@lorkarium/contracts';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf } from '../campaigns/member-access';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import {
  inLockedGrid,
  type GridLockDaos,
  type LockedGrid,
  type SceneTransaction,
} from '../scenes/locked-scene';
import { movedRowsOf } from '../tokens/token-group-moves';
import {
  pausePatrolsOf,
  pausedRowsOf,
  posedNowOf,
  withPatrolPauses,
  type PosedRows,
} from '../tokens/token-patrol-pause';
import { tokenAccessOf, tokensIn } from '../tokens/token-transaction';
import { publishVeiledLights, veiledWriteOf, type VeiledWrite } from '../tokens/token-veil';
import { cutsOf, entriesSeenBy, pausesSeenBy } from '../tokens/token-veil.mapper';
import type { StackTokenPo, TokensDao } from '../tokens/tokens.dao';
import type { SceneWallsService } from '../walls/scene-walls.service';
import type { WallsDao } from '../walls/walls.dao';
import { crossPortal, type CrossedToken, type StandingToken } from './portal-crossing.bo';
import type { PortalsDao } from './portals.dao';
import { PortalNotFoundError } from './portals.error';
import { toPortalPair } from './portals.mapper';
import type { PortalPo } from './portals.po';

export type CrossPortal = Omit<CrossPortalCommandDto, 'actionId' | 'campaignId'>;

/** The DAOs a crossing gets, bound to the open `tx`. */
export type CrossingDaos = GridLockDaos &
  Readonly<{
    portals: Pick<PortalsDao, 'findInScene'>;
    tokens: Pick<
      TokensDao,
      | 'findInScene'
      | 'findManyInScene'
      | 'stackOfScene'
      | 'moveMany'
      | 'veilOfScene'
      | 'magicSeersOfScene'
      | 'patrols'
    >;
    walls: Pick<WallsDao, 'listOfScene'>;
  }>;

export type CrossingTransactionRunner = SceneTransaction<CrossingDaos>;

export type PortalCrossingServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: CrossingTransactionRunner;
  /** The walls of each scene, remembered; filled only under the scene lock. */
  sceneWalls: Pick<SceneWallsService, 'wallsOf'>;
  publisher: BoardPublisherPort;
  clock: ClockPort;
}>;

type Locked = LockedGrid<CrossingDaos>;
type Crossed = VeiledWrite & Readonly<{ moves: CrossedToken[]; pauses: PatrolPauseDto[] }>;

/** Takes tokens standing on one end of a portal pair to the other, all or nothing, in one version:
 *  lock the grid, check the pair, who may move each token and where they fit, save and, only after
 *  the commit, publish under the veil. The plan is not asked: a pair past it still works.
 *
 *  Example: `await portalCrossing.cross(user.id, campaignId, { portalId, tokenIds: [lyraId] })` */
export class PortalCrossingService {
  constructor(private readonly deps: PortalCrossingServiceDeps) {}

  /** Example: `await portalCrossing.cross(biaId, vharnId, { portalId, tokenIds }) // the new version` */
  async cross(userId: string, campaignId: string, command: CrossPortal): Promise<number> {
    const { sceneId: asked, portalId, tokenIds } = command;
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const now = this.deps.clock.now();
    const address = { campaignId, sceneId: asked, access };
    const saved = await inLockedGrid(this.deps.transaction, address, async (locked) => {
      // The pair first: a hidden one must refuse a player before anything else can tell it apart.
      const row = await reachedPairIn(locked, access, portalId);
      const posed = posedNowOf(await movableIn(locked, access, tokenIds), now);
      const moves = await this.landingsOf(locked, row, posed, now);
      return crossedIn(locked, posed, moves);
    });
    const { version, sceneId, value } = saved;
    const at = now.toISOString();
    const base = { campaignId, sceneId, version, at, moves: value.moves };
    const event = withPatrolPauses(base, value.pauses);
    this.deps.publisher.tokensTeleported(event, cutsOf(event, value.veil, TELEPORTS_SEEN_BY));
    publishVeiledLights(this.deps.publisher, { campaignId, sceneId, at }, value.lights);
    return version;
  }

  private async landingsOf(
    { daos, scene }: Locked,
    pair: PortalPo,
    posed: PosedRows,
    now: Date,
  ): Promise<CrossedToken[]> {
    const onGrid = posedNowOf(await daos.tokens.stackOfScene(scene.id), now).rows;
    const { walls } = await this.deps.sceneWalls.wallsOf(scene.id, daos.walls);
    return crossPortal({
      sceneId: scene.id,
      scene: { widthCells: scene.widthCells, heightCells: scene.heightCells },
      pair: toPortalPair(pair),
      crossing: posed.rows.map(standingOf),
      onGrid: onGrid.map(standingOf),
      walls,
    });
  }
}

const TELEPORTS_SEEN_BY = pausesSeenBy(entriesSeenBy<TokensTeleportedDto>('moves'));

// A hidden pair is, to a player, an id that does not exist.
async function reachedPairIn(
  { daos, scene }: Locked,
  access: CampaignAccessBo,
  portalId: string,
): Promise<PortalPo> {
  const row = await daos.portals.findInScene(scene.id, portalId);
  if (row && (!row.hidden || access.isMaster())) return row;
  throw new PortalNotFoundError(scene.campaignId, portalId);
}

async function movableIn(
  { daos, scene }: Locked,
  access: CampaignAccessBo,
  tokenIds: readonly string[],
): ReturnType<typeof tokensIn> {
  const rows = await tokensIn(daos, scene, scene.campaignId, tokenIds);
  for (const row of rows) tokenAccessOf(access, row).requireMove('move', row.token.layer);
  return rows;
}

async function crossedIn(
  { daos, scene }: Locked,
  posed: PosedRows,
  moves: CrossedToken[],
): Promise<Crossed> {
  await daos.tokens.moveMany(scene.id, moves);
  const moved = movedRowsOf(posed.rows, moves);
  const pauses = await pausePatrolsOf(daos, scene.id, posed.steps, moved);
  const veiled = await veiledWriteOf(daos, scene.id, pausedRowsOf(moved, pauses));
  return { ...veiled, moves, pauses };
}

function standingOf({ token }: Pick<StackTokenPo, 'token'>): StandingToken {
  const { id, layer, col, row, width, height } = token;
  return { id, layer, col, row, width, height };
}
