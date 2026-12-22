import type {
  ActiveConditionDto,
  BoardStateDto,
  PortalDto,
  TokenDto,
  VeiledLightDto,
} from '@lorkarium/contracts';
import type { ClockPort } from '../auth/clock.port';
import type { ExplorationsService } from '../explorations/explorations.service';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { toCampaignAccessBo } from '../campaigns/campaigns.mapper';
import type { CombatDao } from '../combat/combat.dao';
import { toCombatDto } from '../combat/combat.mapper';
import type { ConditionsDao } from '../conditions/conditions.dao';
import { toConditionDefinitionDto } from '../conditions/conditions.mapper';
import type { DrawingsDao } from '../drawings/drawings.dao';
import { toDrawingDto } from '../drawings/drawings.mapper';
import type { EffectAreasDao } from '../effect-areas/effect-areas.dao';
import { toEffectAreaDto } from '../effect-areas/effect-areas.mapper';
import type { LightsDao } from '../lights/lights.dao';
import { toLightDto } from '../lights/lights.mapper';
import type { PortalsDao } from '../portals/portals.dao';
import { toPortalDto } from '../portals/portals.mapper';
import { gridPlanLockOf, reachedGridOf } from '../scenes/locked-scene';
import type { ScenesDao } from '../scenes/scenes.dao';
import { tokenConditionsOf } from '../tokens/token-transaction';
import { TokenAccessBo, type TokenAudience } from '../tokens/token-access.bo';
import { veilOf, veiledLightsOf } from '../tokens/token-veil.mapper';
import { combatSeenBy } from '../combat/combat-veil.mapper';
import type { TokenRow, TokensDao } from '../tokens/tokens.dao';
import { toTokenDto } from '../tokens/tokens.mapper';
import type { WallsDao } from '../walls/walls.dao';
import { toWallDto } from '../walls/walls.mapper';
import { toBoardStateDto } from './board.mapper';

/** The DAOs the snapshot reads with, bound to its read-only transaction. */
export type BoardReadDaos = Readonly<{
  scenes: Pick<ScenesDao, 'findGridInCampaign' | 'rankOf'>;
  tokens: Pick<TokensDao, 'listOfScene'>;
  conditions: Pick<ConditionsDao, 'listDefinitions' | 'listOfHolders'>;
  combat: Pick<CombatDao, 'findOfScene'>;
  drawings: Pick<DrawingsDao, 'listOfScene'>;
  effectAreas: Pick<EffectAreasDao, 'listOfScene'>;
  walls: Pick<WallsDao, 'listOfScene'>;
  lights: Pick<LightsDao, 'listOfScene'>;
  portals: Pick<PortalsDao, 'listOfScene'>;
}>;

/** Runs the reads of one snapshot in one `repeatable read`, `read only` transaction. */
export type BoardSnapshotRunner = <T>(work: (daos: BoardReadDaos) => Promise<T>) => Promise<T>;

export type BoardServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  snapshot: BoardSnapshotRunner;
  /** What each player explored of the grid, read once the snapshot transaction ended. */
  explorations: Pick<ExplorationsService, 'exploredOfScene'>;
  clock: ClockPort;
}>;

type SharedPieces = Pick<BoardStateDto, 'drawings' | 'effectAreas' | 'walls' | 'lights'>;

/** The board snapshot of one grid of a table (absent `sceneId` = the group grid), as one member
 *  may see it (spec §5.6, §3.9): each token whole
 *  for its controllers and the master, redacted for everyone else; drawings, areas of effect,
 *  walls and map lights whole for everyone; the hidden portals only for the masters. The table's condition list rides along for
 *  convenience; its authority is the table stream (`character:sync`, `condition:defined` & co.).
 *
 *  Example: `const state = await board.snapshotFor(user.id, campaignId)` */
export class BoardService {
  constructor(private readonly deps: BoardServiceDeps) {}

  /** Every piece is read at the same instant (one snapshot transaction), so a command committed
   *  between two reads cannot leave the board half old and half new. A grid out of the member's
   *  reach is SCENE_NOT_FOUND. */
  async snapshotFor(userId: string, campaignId: string, sceneId?: string): Promise<BoardStateDto> {
    const membership = await this.deps.members.findMembership(campaignId, userId);
    const access = toCampaignAccessBo(campaignId, userId, membership);
    // The spectator reads the board as a player does (no command of theirs is accepted).
    const role = access.requireViewer();
    const address = { campaignId, sceneId, access };
    const parts = await this.deps.snapshot(async (daos) => {
      const scene = reachedGridOf(
        address,
        await daos.scenes.findGridInCampaign(campaignId, sceneId),
      );
      const planLocked = await gridPlanLockOf(daos.scenes, scene);
      const seen = await tokensFor(daos, access, scene.id);
      const combatRow = await daos.combat.findOfScene(scene.id);
      const combat = combatSeenBy(combatRow ? toCombatDto(combatRow) : null, seen.invisible);
      const shared = await sharedPiecesOf(daos, scene.id);
      const portals = await portalsFor(daos, access, scene.id);
      const definitions = await daos.conditions.listDefinitions(campaignId);
      const conditionDefinitions = definitions.map(toConditionDefinitionDto);
      const at = this.deps.clock.now();
      const { tokens, veiledLights } = seen;
      const pieces = { tokens, ...shared, veiledLights, portals, combat, conditionDefinitions };
      const viewer = { userId, role };
      return { campaignId, viewer, scene, planLocked, ...pieces, at };
    });
    // Outside the snapshot: holding its connection while asking the pool for another could starve
    // it. A union or erase landing in between is harmless: the events that follow carry it.
    const explored = await this.deps.explorations.exploredOfScene(campaignId, parts.scene);
    return toBoardStateDto({ ...parts, explored });
  }
}

/** The tokens one viewer receives, the hidden ones they do not (none for the master and none they
 *  control) and the lights of those. */
type SeenTokens = Readonly<{
  tokens: TokenDto[];
  invisible: ReadonlySet<string>;
  veiledLights: VeiledLightDto[];
}>;

// The hidden tokens and the seers come from the rows already read: no query of their own. A seer
// (who controls a token with magic sight; the spectator never does) gets every hidden one, as others.
async function tokensFor(
  daos: BoardReadDaos,
  access: CampaignAccessBo,
  sceneId: string,
): Promise<SeenTokens> {
  const rows = await daos.tokens.listOfScene(sceneId);
  const seer = rows.some((row) => isSeenThrough(access, row));
  const unseen = rows.filter(
    (row) => !seer && row.token.hidden && audienceOf(access, row) === 'others',
  );
  const invisible = new Set(unseen.map(({ token }) => token.id));
  const seen = rows.filter(({ token }) => !invisible.has(token.id));
  // A linked token shows its character's conditions; one read for the whole grid.
  const conditionsOf = await tokenConditionsOf(daos.conditions, seen);
  const tokens = seen.map((row) => tokenFor(access, row, conditionsOf(row)));
  return { tokens, invisible, veiledLights: veiledLightsOf(veilOf(unseen), invisible) };
}

// What every viewer receives whole: nothing in it is redacted.
async function sharedPiecesOf(daos: BoardReadDaos, sceneId: string): Promise<SharedPieces> {
  return {
    drawings: (await daos.drawings.listOfScene(sceneId)).map(toDrawingDto),
    effectAreas: (await daos.effectAreas.listOfScene(sceneId)).map(toEffectAreaDto),
    walls: (await daos.walls.listOfScene(sceneId)).map(toWallDto),
    lights: (await daos.lights.listOfScene(sceneId)).map(toLightDto),
  };
}

// A hidden pair is a secret passage: only the masters may know that it exists.
async function portalsFor(
  daos: BoardReadDaos,
  access: CampaignAccessBo,
  sceneId: string,
): Promise<PortalDto[]> {
  const rows = await daos.portals.listOfScene(sceneId);
  return rows.filter(({ hidden }) => !hidden || access.isMaster()).map(toPortalDto);
}

function tokenFor(
  access: CampaignAccessBo,
  row: TokenRow,
  conditions: readonly ActiveConditionDto[],
): TokenDto {
  return toTokenDto(row, audienceOf(access, row), conditions);
}

function isSeenThrough(access: CampaignAccessBo, row: TokenRow): boolean {
  return row.token.magicSight !== null && audienceOf(access, row) === 'privileged';
}

function audienceOf(access: CampaignAccessBo, row: TokenRow): TokenAudience {
  const control = { tokenId: row.token.id, controllerIds: row.controllerIds };
  return new TokenAccessBo(access, control).audience();
}
