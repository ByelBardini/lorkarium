import type {
  CreatePortalCommandDto,
  DeletePortalCommandDto,
  PortalContentDto,
  SetPortalHiddenCommandDto,
  UpdatePortalCommandDto,
} from '@lorkarium/contracts';
import type { AssetsDao } from '../assets/assets.dao';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf } from '../campaigns/member-access';
import { PlanLimitsBo, effectiveLimitsOf } from '../plans/plan-limits.bo';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import {
  gridEventBase,
  inLockedGrid,
  reachedGridOf,
  type CreatedInScene,
  type GridAddress,
  type GridLockDaos,
  type LockedGrid,
  type SavedInScene,
  type SceneTransaction,
} from '../scenes/locked-scene';
import type { AddressedSceneRow } from '../scenes/scenes.dao';
import { requireAssetsOf } from '../tokens/token-transaction';
import { PortalRulesBo } from './portal-rules.bo';
import type { PortalsDao, RankedPortalPo } from './portals.dao';
import { PortalNotFoundError } from './portals.error';
import { toPortalContentDto, toPortalContentPo, toPortalDto } from './portals.mapper';
import type { PortalPo } from './portals.po';

type Envelope = 'actionId' | 'campaignId';
export type CreatePortal = Omit<CreatePortalCommandDto, Envelope>;
export type UpdatePortal = Omit<UpdatePortalCommandDto, Envelope>;
export type SetPortalHidden = Omit<SetPortalHiddenCommandDto, Envelope>;
export type DeletePortal = Omit<DeletePortalCommandDto, Envelope>;

/** The DAOs a transaction hands out, bound to the open `tx`. */
export type PortalWriteDaos = GridLockDaos &
  Readonly<{
    portals: Pick<
      PortalsDao,
      'insert' | 'countOfScene' | 'findInScene' | 'sceneRankOf' | 'update' | 'setHidden' | 'delete'
    >;
    assets: Pick<AssetsDao, 'findManyInCampaign'>;
  }>;

export type PortalTransactionRunner = SceneTransaction<PortalWriteDaos>;

export type PortalsServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: PortalTransactionRunner;
  publisher: BoardPublisherPort;
  clock: ClockPort;
  /** `PORTALS_PER_SCENE_MAX`, passed in by the plugin. */
  limit: number;
}>;

type Locked = LockedGrid<PortalWriteDaos>;

/** The portal pair use cases of the master, on the grid the command names: lock that grid, decide,
 *  save, bump and, only after the commit, publish to who has it open (a hidden pair, only to the
 *  masters). Hiding, showing and deleting stay free past the plan.
 *
 *  Example: `await portalsService.create(user.id, campaignId, { portal, hidden: false })` */
export class PortalsService {
  constructor(private readonly deps: PortalsServiceDeps) {}

  /** Example: `(await portalsService.create(anaId, vharnId, { portal, hidden: true })).createdIds` */
  async create(userId: string, campaignId: string, command: CreatePortal): Promise<CreatedInScene> {
    const { sceneId, portal, hidden } = command;
    const access = await this.requireMaster(userId, campaignId, 'create portals');
    const address = { campaignId, sceneId, access };
    const saved = await inLockedGrid(this.deps.transaction, address, async (locked) => {
      const rules = this.rulesFor(locked.scene);
      rules.requireSceneConfigurable(await sceneRankFor(locked, rules));
      await requireContentAllowed(locked, rules, portal);
      rules.admit(await locked.daos.portals.countOfScene(locked.scene.id));
      const row = { sceneId: locked.scene.id, hidden, ...toPortalContentPo(portal) };
      return toPortalDto(await locked.daos.portals.insert(row));
    });
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), portal: saved.value };
    this.deps.publisher.portalChanged({ kind: 'created', event });
    return { version: saved.version, createdIds: [saved.value.id] };
  }

  /** Replaces the whole content of the pair; `expect` is the content the undo finds.
   *
   *  Example: `await portalsService.update(anaId, vharnId, { portalId, portal, expect })` */
  async update(userId: string, campaignId: string, command: UpdatePortal): Promise<number> {
    const { sceneId, portalId, portal } = command;
    const access = await this.requireMaster(userId, campaignId, 'change portals');
    const address = { campaignId, sceneId, access };
    const saved = await inLockedGrid(this.deps.transaction, address, async (locked) => {
      const row = await portalIn(locked, portalId);
      const rules = this.rulesFor(locked.scene);
      rules.requireConfigurable(await sceneRankFor(locked, rules), row.rank);
      rules.requireContent(portalId, command.expect, toPortalContentDto(row));
      await requireContentAllowed(locked, rules, portal, row.color);
      const content = toPortalContentPo(portal);
      const updated = await locked.daos.portals.update(locked.scene.id, portalId, content);
      return toPortalDto(foundIn(locked, portalId, updated));
    });
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), portal: saved.value };
    this.deps.publisher.portalChanged({ kind: 'updated', event });
    return saved.version;
  }

  /** Hides the pair from the players or shows it. A pair already so is not written: the current
   *  version comes back with no bump and no event.
   *
   *  Example: `await portalsService.setHidden(anaId, vharnId, { portalId, hidden: true })` */
  async setHidden(userId: string, campaignId: string, command: SetPortalHidden): Promise<number> {
    const access = await this.requireMaster(userId, campaignId, 'hide portals');
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await this.writeHidden(address, command);
    if (!saved.value) return saved.version;
    const portal = toPortalDto(saved.value);
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), portal };
    this.deps.publisher.portalChanged({ kind: 'visibility', event });
    return saved.version;
  }

  /** Example: `await portalsService.delete(anaId, vharnId, { portalId })` */
  async delete(userId: string, campaignId: string, command: DeletePortal): Promise<number> {
    const { sceneId, portalId } = command;
    const access = await this.requireMaster(userId, campaignId, 'delete portals');
    const address = { campaignId, sceneId, access };
    const saved = await inLockedGrid(this.deps.transaction, address, async (locked) => {
      const row = await portalIn(locked, portalId);
      const rules = this.rulesFor(locked.scene);
      rules.requireContent(portalId, command.expect, toPortalContentDto(row));
      await locked.daos.portals.delete(locked.scene.id, portalId);
      return row.hidden;
    });
    const event = { ...gridEventBase(campaignId, saved, this.deps.clock), portalId };
    this.deps.publisher.portalChanged({ kind: 'deleted', event, wasHidden: saved.value });
    return saved.version;
  }

  // Not `inLockedGrid`, which always bumps: a pair already so leaves the version alone.
  private async writeHidden(
    address: GridAddress,
    { portalId, hidden }: SetPortalHidden,
  ): Promise<SavedInScene<PortalPo | null>> {
    return this.deps.transaction(async (daos) => {
      const row = await daos.scenes.lockInCampaign(address.campaignId, address.sceneId);
      const scene = reachedGridOf(address, row);
      const found = await portalIn({ daos, scene }, portalId);
      if (found.hidden === hidden)
        return { value: null, version: scene.version, sceneId: scene.id };
      const value = await daos.portals.setHidden(scene.id, portalId, hidden);
      return { value, version: await daos.scenes.bumpVersion(scene.id), sceneId: scene.id };
    });
  }

  private async requireMaster(
    userId: string,
    campaignId: string,
    action: string,
  ): Promise<CampaignAccessBo> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    access.requireMaster(action);
    return access;
  }

  // The table's plan comes with the grid lock: its owner's, never a cached one.
  private rulesFor(scene: AddressedSceneRow): PortalRulesBo {
    const sceneSize = { widthCells: scene.widthCells, heightCells: scene.heightCells };
    const plan = effectiveLimitsOf(scene.owner);
    return new PortalRulesBo({ scene: sceneSize, limit: this.deps.limit, plan });
  }
}

// What a create and an edit check alike; `heldColor` is the one the pair already wears.
async function requireContentAllowed(
  { daos, scene }: Locked,
  rules: PortalRulesBo,
  portal: PortalContentDto,
  heldColor?: string,
): Promise<void> {
  rules.place(portal);
  rules.requireColor(portal.color, heldColor);
  await requireAssetsOf(daos, scene.campaignId, [portal.a.imageAssetId, portal.b.imageAssetId]);
}

async function portalIn(locked: Locked, portalId: string): Promise<RankedPortalPo> {
  return foundIn(
    locked,
    portalId,
    await locked.daos.portals.findInScene(locked.scene.id, portalId),
  );
}

function foundIn<Row extends PortalPo>({ scene }: Locked, portalId: string, row: Row | null): Row {
  if (row) return row;
  throw new PortalNotFoundError(scene.campaignId, portalId);
}

// A plan that locks no grid (null or technical ceiling) needs no rank: 0 keeps every grid open
// without the count.
async function sceneRankFor({ daos, scene }: Locked, rules: PortalRulesBo): Promise<number> {
  if (!PlanLimitsBo.mayLock('scenes', rules.plan)) return 0;
  return daos.portals.sceneRankOf(scene.id);
}
