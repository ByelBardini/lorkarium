import {
  BAR_VALUE_LIMIT,
  LIGHTS_PER_SCENE_MAX,
  TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX,
  TOKENS_PER_SCENE_MAX,
  WALL_SEGMENTS_PER_SCENE_MAX,
  WALLS_PER_SCENE_MAX,
  type ImportSceneRequestDto,
  type LibrarySceneDto,
  type LightPlacementDto,
  type NewTokenDto,
  type PlanLimits,
} from '@lorkarium/contracts';
import type { Wall } from '@lorkarium/game-core';
import { AssetNotFoundError } from '../assets/assets.error';
import type { AssetsDao } from '../assets/assets.dao';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import type { CampaignsDao } from '../campaigns/campaigns.dao';
import { CampaignNotFoundError } from '../campaigns/campaigns.error';
import { memberAccessOf } from '../campaigns/member-access';
import { LightRulesBo } from '../lights/light-rules.bo';
import type { LightsDao } from '../lights/lights.dao';
import { sceneLightOfPlacement, toNewLightPo } from '../lights/lights.mapper';
import { PlanLimitsBo, effectiveLimitsOf } from '../plans/plan-limits.bo';
import type { ScenesDao } from '../scenes/scenes.dao';
import { SceneNotFoundError } from '../scenes/scenes.error';
import { TokenRulesBo } from '../tokens/token-rules.bo';
import { newTokenRowOf } from '../tokens/token-transaction';
import type { TokensDao } from '../tokens/tokens.dao';
import { WallRulesBo } from '../walls/wall-rules.bo';
import type { WallsDao } from '../walls/walls.dao';
import { toNewWallPoOf } from '../walls/walls.mapper';
import type { LibraryPublisherPort } from './library-publisher.port';
import { toLibrarySceneDto } from './library.mapper';
import {
  importedPlacementsOf,
  importedTokenOf,
  importedWallsOf,
  toImportedScenePo,
} from './scene-import.mapper';
import { SceneLibraryBo } from './scene-library.bo';
import type { SceneFoldersDao } from './scene-folders.dao';

export type SceneImportDaos = Readonly<{
  campaigns: Pick<CampaignsDao, 'lockWithOwner'>;
  folders: Pick<SceneFoldersDao, 'listOfCampaign'>;
  scenes: Pick<ScenesDao, 'listOfCampaign' | 'insert' | 'findLibraryRow' | 'rankOf'>;
  assets: Pick<AssetsDao, 'findInCampaign' | 'findManyInCampaign'>;
  walls: Pick<WallsDao, 'insertMany'>;
  lights: Pick<LightsDao, 'insertMany'>;
  tokens: Pick<TokensDao, 'insertMany'>;
}>;

export type SceneImportTransactionRunner = <T>(
  work: (daos: SceneImportDaos) => Promise<T>,
) => Promise<T>;

export type SceneImportServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: SceneImportTransactionRunner;
  publisher: Pick<LibraryPublisherPort, 'libraryChanged'>;
  clock: ClockPort;
  maxFolderDepth: number;
}>;

export type SceneImportRequester = Readonly<{ userId: string; campaignId: string }>;

// What goes into the new grid, already checked against its size and the plan.
type ImportedTokens = Readonly<{ tokens: NewTokenDto[]; tokenRules: TokenRulesBo }>;
type ImportedContent = Readonly<{ walls: Wall[]; lights: LightPlacementDto[] }> & ImportedTokens;

/** Creates a whole grid from a `.lkmap`: grid, walls, lights and tokens in one transaction, so a grid is
 *  never left half made; only the master, on a table whose plan has `mapImport`.
 *
 *  Example: `await imports.importScene({ userId, campaignId }, body)` */
export class SceneImportService {
  constructor(private readonly deps: SceneImportServiceDeps) {}

  /** Example: `await imports.importScene({ userId, campaignId }, body) // the new card` */
  async importScene(
    requester: SceneImportRequester,
    input: ImportSceneRequestDto,
  ): Promise<LibrarySceneDto> {
    const { userId, campaignId } = requester;
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    access.requireMaster('import a grid');
    const card = await this.deps.transaction((daos) => this.created(daos, requester, input));
    this.deps.publisher.libraryChanged({ campaignId, at: this.deps.clock.now().toISOString() });
    return card;
  }

  private async created(
    daos: SceneImportDaos,
    requester: SceneImportRequester,
    input: ImportSceneRequestDto,
  ): Promise<LibrarySceneDto> {
    const limits = await this.requireImportable(daos, requester, input);
    const content = contentOf(input, limits);
    const { campaignId } = requester;
    const { id } = await daos.scenes.insert(toImportedScenePo(campaignId, input));
    await daos.walls.insertMany(content.walls.map((value) => toNewWallPoOf(id, value)));
    await daos.lights.insertMany(content.lights.map((light) => toNewLightPo(id, light)));
    const { tokenRules, tokens } = content;
    // Inserted in the file's order: each one stacks over the ones before it.
    await daos.tokens.insertMany(
      tokens.map((token) => newTokenRowOf(id, tokenRules, token, requester.userId)),
    );
    const row = await daos.scenes.findLibraryRow(campaignId, id);
    if (!row) throw new SceneNotFoundError(campaignId, id, requester.userId);
    const rank = await daos.scenes.rankOf(campaignId, id);
    return toLibrarySceneDto(row, true, { rank, limits });
  }

  // Locks the table, then: the plan, the folder, the room for one more grid and the images.
  private async requireImportable(
    daos: SceneImportDaos,
    requester: SceneImportRequester,
    input: ImportSceneRequestDto,
  ): Promise<PlanLimits> {
    const { campaignId, userId } = requester;
    const campaign = await daos.campaigns.lockWithOwner(campaignId);
    if (!campaign) throw new CampaignNotFoundError({ campaignId, userId });
    const limits = effectiveLimitsOf(campaign.owner);
    PlanLimitsBo.requireFeature('mapImport', limits.mapImport, limits);
    const library = new SceneLibraryBo({
      campaignId,
      activeSceneId: campaign.activeSceneId,
      maxFolderDepth: this.deps.maxFolderDepth,
      folders: await daos.folders.listOfCampaign(campaignId),
      scenes: await daos.scenes.listOfCampaign(campaignId),
    });
    library.requireKnown(input.folderId);
    PlanLimitsBo.requireRoom('scenes', library.gridCount, 1, limits);
    const asset = await daos.assets.findInCampaign(campaignId, input.backgroundAssetId);
    if (asset?.purpose !== 'background') throw new AssetNotFoundError(input.backgroundAssetId);
    await requireTokenImages(daos, campaignId, input.tokens);
    return limits;
  }
}

async function requireTokenImages(
  daos: Pick<SceneImportDaos, 'assets'>,
  campaignId: string,
  tokens: ImportSceneRequestDto['tokens'],
): Promise<void> {
  const wanted = [...new Set(tokens.map(({ imageAssetId }) => imageAssetId))];
  if (wanted.length === 0) return;
  const found = await daos.assets.findManyInCampaign(campaignId, wanted);
  const usable = new Set(found.filter(({ purpose }) => purpose === 'token').map(({ id }) => id));
  const missing = wanted.find((assetId) => !usable.has(assetId));
  if (missing !== undefined) throw new AssetNotFoundError(missing);
}

function tokenContentOf(input: ImportSceneRequestDto): ImportedTokens {
  const tokenRules = new TokenRulesBo({
    scene: input.grid,
    memberIds: [],
    barLimit: BAR_VALUE_LIMIT,
    tokenLimit: TOKENS_PER_SCENE_MAX,
    blockerLimit: TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX,
  });
  const tokens = input.tokens.map(importedTokenOf);
  tokenRules.admit(0, tokens.length);
  for (const token of tokens) tokenRules.place(token, token);
  return { tokens, tokenRules };
}

function contentOf(input: ImportSceneRequestDto, limits: PlanLimits): ImportedContent {
  const scene = input.grid;
  const wallRules = new WallRulesBo({
    scene,
    limits: { walls: WALLS_PER_SCENE_MAX, segments: WALL_SEGMENTS_PER_SCENE_MAX },
  });
  const walls = importedWallsOf(input.walls).map((value) => wallRules.place(value));
  wallRules.admit([], walls);
  const lightRules = new LightRulesBo({ scene, limit: LIGHTS_PER_SCENE_MAX, plan: limits });
  const lights = importedPlacementsOf(input.lights);
  for (const light of lights) lightRules.place(sceneLightOfPlacement(light));
  lightRules.admit(0, lights.length);
  return { walls, lights, ...tokenContentOf(input) };
}
