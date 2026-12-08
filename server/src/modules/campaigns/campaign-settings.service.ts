import type { CampaignDetailDto, UpdateCampaignRequestDto } from '@lorkarium/contracts';
import { isUniqueViolation } from '../../lib/postgres-error';
import type { AssetsDao } from '../assets/assets.dao';
import type { StorageDeletionsDao } from '../assets/storage-deletions.dao';
import type { ClockPort } from '../auth/clock.port';
import type { PasswordHasherPort } from '../auth/password-hasher.port';
import { effectiveLimitsOf } from '../plans/plan-limits.bo';
import type { CachedMemberships } from './cached-memberships';
import type { CampaignChangedPort } from './campaign-changed.port';
import type { CampaignCodePort } from './campaign-code.port';
import type { CampaignMembersDao } from './campaign-members.dao';
import { requireCampaignPlanFor } from './campaign-plan.bo';
import type { CampaignImageSlot, CampaignSettingsBo } from './campaign-settings.bo';
import type { CampaignsDao } from './campaigns.dao';
import { CampaignCodeExhaustedError, CampaignNotFoundError } from './campaigns.error';
import { toCampaignInfoDto, toCampaignPatch, toCampaignSettingsBo } from './campaigns.mapper';
import { MAX_CODE_ATTEMPTS, type CampaignsService } from './campaigns.service';
import type { PresenceReaderPort } from './presence-reader.port';

/** The DAOs of the deletion's transaction: the table locked, the keys of its files read and queued
 *  for removal, then the row deleted (the files go by cascade). */
export type CampaignRemovalScope = Readonly<{
  campaigns: Pick<CampaignsDao, 'lockById' | 'delete'>;
  assets: Pick<AssetsDao, 'storageKeysOf'>;
  deletions: Pick<StorageDeletionsDao, 'enqueue'>;
}>;

export type CampaignRemovalTransactionRunner = <T>(
  work: (scope: CampaignRemovalScope) => Promise<T>,
) => Promise<T>;

export type CampaignSettingsServiceDeps = Readonly<{
  /** `findById`: the owner, who alone (with a juggernaut) deletes the campaign; `idsOwnedBy`: the
   *  tables whose limits follow a plan the backoffice changed. */
  campaigns: Pick<
    CampaignsDao,
    'findById' | 'findOwnerPlan' | 'update' | 'replaceJoinCode' | 'idsOwnedBy'
  >;
  removal: CampaignRemovalTransactionRunner;
  members: Pick<CampaignMembersDao, 'findMembership'>;
  /** The photo, the cover and the banner must be assets of the same table, sent for their slot. */
  assets: Pick<AssetsDao, 'findInCampaign'>;
  /** The detail read back after the write: the answer and the event carry the same campaign. */
  detail: Pick<CampaignsService, 'detail'>;
  /** A deleted campaign is forgotten, so no board command passes for it. */
  memberships: Pick<CachedMemberships, 'forgetCampaign'>;
  changed: CampaignChangedPort;
  /** Only a master with the table open in a live connection changes its settings. */
  presence: PresenceReaderPort;
  codes: CampaignCodePort;
  hasher: PasswordHasherPort;
  clock: ClockPort;
}>;

/** The masters' settings of a campaign: edit it and hand out another join code (any master), and
 *  delete it (owner powers only); each write is saved before the live table hears of it.
 *
 *  Example: `await settings.update(userOf(request).id, campaignId, input)` */
export class CampaignSettingsService {
  constructor(private readonly deps: CampaignSettingsServiceDeps) {}

  async update(
    userId: string,
    campaignId: string,
    input: UpdateCampaignRequestDto,
  ): Promise<CampaignDetailDto> {
    const settings = await this.masterSettings(userId, campaignId, 'change the campaign settings');
    await this.checkImages(settings, campaignId, input);
    await this.checkPlan(userId, campaignId, input);
    const initiativeFormula = settings.checkedInitiativeFormula(input.initiativeFormula);
    const passwordHash = await this.passwordHashOf(settings, input.password);
    const checked = { ...input, initiativeFormula };
    const patch = toCampaignPatch(checked, { passwordHash, updatedAt: this.deps.clock.now() });
    const row = await this.deps.campaigns.update(campaignId, patch);
    if (!row) throw new CampaignNotFoundError({ campaignId, userId });
    return this.announce(userId, campaignId);
  }

  /** A new code replaces the old one, which stops working; members already in stay. */
  async regenerateJoinCode(userId: string, campaignId: string): Promise<CampaignDetailDto> {
    await this.masterSettings(userId, campaignId, 'generate another join code');
    const attempts: string[] = [];
    while (attempts.length < MAX_CODE_ATTEMPTS) {
      const joinCode = this.deps.codes.generate();
      attempts.push(joinCode);
      if (await this.replaceUnlessTaken(userId, campaignId, joinCode)) {
        return this.announce(userId, campaignId);
      }
    }
    throw new CampaignCodeExhaustedError(attempts);
  }

  async delete(userId: string, campaignId: string): Promise<void> {
    const settings = await this.settingsOf(userId, campaignId);
    settings.requireOwnerPowersAtTable('delete the campaign');
    const deleted = await this.deps.removal(async ({ campaigns, assets, deletions }) => {
      // The lock makes an upload in flight finish first, so its key is read too.
      if (!(await campaigns.lockById(campaignId))) return false;
      // Queued with the row's deletion: a rollback keeps both, a commit removes the objects later.
      await deletions.enqueue(await assets.storageKeysOf(campaignId));
      return campaigns.delete(campaignId);
    });
    if (!deleted) throw new CampaignNotFoundError({ campaignId, userId });
    this.deps.memberships.forgetCampaign(campaignId);
    await this.deps.changed.campaignDeleted(campaignId);
  }

  /** The owner's plan changed (backoffice): each table they own is read again and its live room
   *  hears the new limits (`session:campaignUpdated`); a table nobody is at hears nothing.
   *  Implements the user-admin module's `OwnerLimitsPort`.
   *
   *  Example: `await settings.ownerLimitsChanged(biaId)` */
  async ownerLimitsChanged(ownerId: string): Promise<void> {
    for (const campaignId of await this.deps.campaigns.idsOwnedBy(ownerId)) {
      // The owner is always a member of their table: the detail reads as them.
      const detail = await this.deps.detail.detail(ownerId, campaignId);
      this.deps.changed.campaignUpdated(toCampaignInfoDto(detail));
    }
  }

  private async masterSettings(
    userId: string,
    campaignId: string,
    action: string,
  ): Promise<CampaignSettingsBo> {
    const settings = await this.settingsOf(userId, campaignId);
    settings.requireMasterAtTable(action);
    return settings;
  }

  private async settingsOf(userId: string, campaignId: string): Promise<CampaignSettingsBo> {
    const membership = await this.deps.members.findMembership(campaignId, userId);
    const atTable = this.deps.presence.onlineUserIdsOf(campaignId).has(userId);
    const ownerId = (await this.deps.campaigns.findById(campaignId))?.ownerId ?? null;
    return toCampaignSettingsBo(campaignId, userId, membership, atTable, ownerId);
  }

  // Only the images being set are checked; `null` removes one and needs no asset.
  private async checkImages(
    settings: CampaignSettingsBo,
    campaignId: string,
    input: UpdateCampaignRequestDto,
  ): Promise<void> {
    const chosen: [CampaignImageSlot, string | null | undefined][] = [
      ['photo', input.photoAssetId],
      ['cover', input.cover?.kind === 'image' ? input.cover.assetId : null],
      ['banner', input.bannerAssetId],
    ];
    for (const [slot, assetId] of chosen) {
      if (!assetId) continue;
      const asset = await this.deps.assets.findInCampaign(campaignId, assetId);
      settings.requireCampaignImage(slot, { assetId, purpose: asset?.purpose ?? null });
    }
  }

  // Unlocked like the image checks: a plan changed in the backoffice mid-request decides the next.
  private async checkPlan(
    userId: string,
    campaignId: string,
    input: UpdateCampaignRequestDto,
  ): Promise<void> {
    const stored = await this.deps.campaigns.findById(campaignId);
    const owner = await this.deps.campaigns.findOwnerPlan(campaignId);
    if (!stored || !owner) throw new CampaignNotFoundError({ campaignId, userId });
    requireCampaignPlanFor(stored, input, effectiveLimitsOf(owner));
  }

  private async passwordHashOf(
    settings: CampaignSettingsBo,
    password: string | null | undefined,
  ): Promise<string | null | undefined> {
    const change = settings.passwordChange(password);
    if (change.kind === 'keep') return undefined;
    if (change.kind === 'remove') return null;
    return this.deps.hasher.hash(change.password);
  }

  private async replaceUnlessTaken(
    userId: string,
    campaignId: string,
    joinCode: string,
  ): Promise<boolean> {
    try {
      const replaced = await this.deps.campaigns.replaceJoinCode(
        campaignId,
        joinCode,
        this.deps.clock.now(),
      );
      if (!replaced) throw new CampaignNotFoundError({ campaignId, userId });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  private async announce(userId: string, campaignId: string): Promise<CampaignDetailDto> {
    const detail = await this.deps.detail.detail(userId, campaignId);
    this.deps.changed.campaignUpdated(toCampaignInfoDto(detail));
    return detail;
  }
}
