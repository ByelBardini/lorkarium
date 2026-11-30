import {
  EXPLORED_RUNS_MAX,
  type ExploreCommandDto,
  type ExploredOfUserDto,
  type ResetExploredCommandDto,
} from '@lorkarium/contracts';
import { exploredMapOf, mapWithRuns, newRunsOf, type ExploredRun } from '@lorkarium/game-core';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf, viewerAccessOf } from '../campaigns/member-access';
import { reachedGridOf, type SceneTransaction } from '../scenes/locked-scene';
import type { AddressedSceneRow, ScenesDao } from '../scenes/scenes.dao';
import type { ExplorationPublisher } from './exploration-publisher.port';
import { ExplorationRulesBo } from './explorations.bo';
import type { ExplorationsDao } from './explorations.dao';
import {
  exploredMapOfRow,
  toExplorationPo,
  toExploredOfUserDto,
  toExploredRunDtos,
  type ExploredGridSize,
} from './explorations.mapper';

type Envelope = 'actionId' | 'campaignId';
export type Explore = Omit<ExploreCommandDto, Envelope>;
export type ResetExplored = Omit<ResetExploredCommandDto, Envelope>;

/** The DAOs a transaction hands out, bound to the open `tx`. */
export type ExplorationWriteDaos = Readonly<{
  scenes: Pick<ScenesDao, 'findGridInCampaign'>;
  /** The seat of the player whose memory the master erases. */
  members: Pick<CampaignMembersDao, 'findMembership'>;
  explorations: Pick<ExplorationsDao, 'findForUpdate' | 'upsert' | 'deleteOfScene'>;
}>;

export type ExplorationsServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: SceneTransaction<ExplorationWriteDaos>;
  explorations: Pick<ExplorationsDao, 'listOfScene'>;
  publisher: ExplorationPublisher;
}>;

/** The grid explored and the strips that were new on it. */
type Explored = Readonly<{ sceneId: string; added: ExploredRun[] }>;

/** The explored memory of each player on each grid: the player adds what their tokens see, the
 *  master erases, the snapshot reads. Union and erase are idempotent, so no grid version moves
 *  (like the ping); each persists before it publishes, and only after the commit.
 *
 *  Example: `await explorationsService.explore(user.id, campaignId, { sceneId, runs })` */
export class ExplorationsService {
  constructor(private readonly deps: ExplorationsServiceDeps) {}

  /** Adds the strips to the player's memory of the grid and publishes only the part that was new;
   *  nothing new → nothing written nor published.
   *
   *  Example: `await explorationsService.explore(biaId, campaignId, { runs: [[0, 0, 4]] })` */
  async explore(userId: string, campaignId: string, command: Explore): Promise<void> {
    const access = await viewerAccessOf(this.deps.members, campaignId, userId);
    const explored = await this.deps.transaction(async (daos) => {
      const scene = await reachedGridIn(daos, access, command.sceneId);
      new ExplorationRulesBo(access).requireExplorer(scene);
      const empty = toExplorationPo(
        scene.id,
        userId,
        exploredMapOf(scene.widthCells, scene.heightCells),
      );
      const before = exploredMapOfRow(await daos.explorations.findForUpdate(empty), scene);
      const now = mapWithRuns(before, command.runs);
      if (now === before) return { sceneId: scene.id, added: [] };
      await daos.explorations.upsert(toExplorationPo(scene.id, userId, now));
      return { sceneId: scene.id, added: newRunsOf(before, now) };
    });
    this.publishExplored(campaignId, userId, explored);
  }

  /** The master erases the memory of one player of the grid (`userId`) or of all (`null`).
   *
   *  Example: `await explorationsService.reset(anaId, campaignId, { sceneId, userId: null })` */
  async reset(userId: string, campaignId: string, erase: ResetExplored): Promise<void> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const rules = new ExplorationRulesBo(access);
    rules.requireEraser();
    // The player erased, named by the master: who asks is `userId`, from the connection (§7.3).
    const erased = erase.userId;
    const sceneId = await this.deps.transaction(async (daos) => {
      const scene = await reachedGridIn(daos, access, erase.sceneId);
      if (erased !== null) {
        const seat = await daos.members.findMembership(campaignId, erased);
        rules.requireErasedPlayer(erased, seat?.role ?? null);
      }
      await daos.explorations.deleteOfScene(scene.id, erased);
      return scene.id;
    });
    this.deps.publisher.explorationReset({ campaignId, sceneId, userId: erased });
  }

  /** Every player's memory of a grid the caller already reached, for the snapshot; a player whose
   *  memory is empty on the grid's size now is left out.
   *
   *  Example: `await explorationsService.exploredOfScene(campaignId, { id, widthCells: 20, heightCells: 12 })` */
  async exploredOfScene(
    campaignId: string,
    grid: ExploredGridSize & Readonly<{ id: string }>,
  ): Promise<ExploredOfUserDto[]> {
    const rows = await this.deps.explorations.listOfScene(campaignId, grid.id);
    return rows
      .map((row) => toExploredOfUserDto(row.userId, exploredMapOfRow(row, grid)))
      .filter(({ runs }) => runs.length > 0);
  }

  // A burst past the event's cap goes in several events: each is a union, so the order is free.
  private publishExplored(campaignId: string, userId: string, explored: Explored): void {
    const { sceneId, added } = explored;
    for (let from = 0; from < added.length; from += EXPLORED_RUNS_MAX) {
      const runs = toExploredRunDtos(added.slice(from, from + EXPLORED_RUNS_MAX));
      this.deps.publisher.explored({ campaignId, sceneId, userId, runs });
    }
  }
}

async function reachedGridIn(
  daos: ExplorationWriteDaos,
  access: CampaignAccessBo,
  sceneId: string | undefined,
): Promise<AddressedSceneRow> {
  const address = { campaignId: access.campaignIdOf(), sceneId, access };
  return reachedGridOf(address, await daos.scenes.findGridInCampaign(address.campaignId, sceneId));
}
