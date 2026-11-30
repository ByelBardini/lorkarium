import type {
  CreateSavedRollFolderRequestDto,
  SavedRollFolderDto,
  UpdateSavedRollFolderRequestDto,
} from '@lorkarium/contracts';
import { isUniqueViolation } from '../../lib/postgres-error';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { CampaignNotFoundError } from '../campaigns/campaigns.error';
import { memberAccessOf } from '../campaigns/member-access';
import { memberSavedRollLimitsOf } from '../plans/plan-limits.bo';
import { requireFolderPlacement, requireFolderRoom } from './saved-roll.bo';
import type { SavedRollFoldersDao } from './saved-roll-folders.dao';
import type { SavedRollPlansPo, SavedRollsDao } from './saved-rolls.dao';
import { SavedRollFolderNameTakenError, SavedRollFolderNotFoundError } from './saved-rolls.error';
import {
  toNewSavedRollFolderPo,
  toSavedRollFolderChangesPo,
  toSavedRollFolderDto,
  type SavedRollOwner,
} from './saved-rolls.mapper';
import type { SavedRollsTransactionRunner, SavedRollWriteDaos } from './saved-rolls.service';

const NAME_UNIQUE_INDEX = 'saved_roll_folders_member_name_unique';

export type SavedRollFoldersServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  folders: Pick<SavedRollFoldersDao, 'listOf'>;
  transaction: SavedRollsTransactionRunner;
  /** `SAVED_ROLL_FOLDERS_MAX`, passed in: the BO does not read the contract. */
  maxFolders: number;
  /** `SAVED_ROLL_FOLDER_DEPTH_MAX`, passed in for the same reason. */
  maxDepth: number;
}>;

/** The folders of the session's user at one table, under the saved rolls' rules: only the owner
 *  sees them, and the spectator gets FORBIDDEN before any read. Folders nest up to `maxDepth`
 *  levels; deleting one lifts its subfolders and rolls to its parent. Every write runs under the
 *  owner's lock, so two moves at once never build a cycle.
 *
 *  Example: `await service.create({ campaignId, userId }, { name: 'Elfo', parentId: racaId })` */
export class SavedRollFoldersService {
  constructor(private readonly deps: SavedRollFoldersServiceDeps) {}

  async list(owner: SavedRollOwner): Promise<SavedRollFolderDto[]> {
    await this.requireMember(owner);
    const rows = await this.deps.folders.listOf(owner.campaignId, owner.userId);
    return rows.map(toSavedRollFolderDto);
  }

  /** Counts and inserts under the owner's lock, so two saves never pass the ceiling together; the
   *  ceiling is the greater of the table owner's plan and the member's (free keeps no folder),
   *  read in that lock. Subfolders count like any folder. */
  async create(
    owner: SavedRollOwner,
    input: CreateSavedRollFolderRequestDto,
  ): Promise<SavedRollFolderDto> {
    await this.requireMember(owner);
    const { campaignId, userId } = owner;
    const parentId = input.parentId ?? null;
    const row = await namedWrite(input.name, () =>
      this.deps.transaction(async ({ rolls, folders }) => {
        const plans = await requirePlans(owner, rolls);
        const kept = await folders.countOf(campaignId, userId);
        requireFolderRoom(kept, this.deps.maxFolders, memberSavedRollLimitsOf(plans));
        if (parentId !== null) await this.requirePlacement(owner, folders, null, parentId);
        return folders.insert(toNewSavedRollFolderPo(owner, input));
      }),
    );
    return toSavedRollFolderDto(row);
  }

  /** Renames and/or moves the folder with its whole subtree (`parentId: null` = the root). */
  async update(
    owner: SavedRollOwner,
    folderId: string,
    changes: UpdateSavedRollFolderRequestDto,
  ): Promise<SavedRollFolderDto> {
    await this.requireMember(owner);
    const { campaignId, userId } = owner;
    const row = await namedWrite(changes.name ?? '', () =>
      this.locked(owner, async ({ folders }) => {
        const { parentId } = changes;
        if (parentId !== undefined) await this.requirePlacement(owner, folders, folderId, parentId);
        return folders.update(campaignId, userId, folderId, toSavedRollFolderChangesPo(changes));
      }),
    );
    if (!row) throw new SavedRollFolderNotFoundError(campaignId, userId, folderId);
    return toSavedRollFolderDto(row);
  }

  /** Deletes the folder; its subfolders and rolls go up to its parent (the root when none). */
  async remove(owner: SavedRollOwner, folderId: string): Promise<void> {
    await this.requireMember(owner);
    const { campaignId, userId } = owner;
    await this.locked(owner, async ({ rolls, folders }) => {
      const folder = await folders.findOf(campaignId, userId, folderId);
      if (!folder) throw new SavedRollFolderNotFoundError(campaignId, userId, folderId);
      await folders.liftChildren(campaignId, userId, folderId, folder.parentId);
      await rolls.moveOutOf(campaignId, userId, folderId, folder.parentId);
      await folders.remove(campaignId, userId, folderId);
    });
  }

  private async requireMember(owner: SavedRollOwner): Promise<void> {
    await memberAccessOf(this.deps.members, owner.campaignId, owner.userId);
  }

  // Locks the member's plans row first: every folder write of the member waits for the other.
  private locked<T>(
    owner: SavedRollOwner,
    work: (daos: SavedRollWriteDaos) => Promise<T>,
  ): Promise<T> {
    return this.deps.transaction(async (daos) => {
      await requirePlans(owner, daos.rolls);
      return work(daos);
    });
  }

  private async requirePlacement(
    owner: SavedRollOwner,
    folders: Pick<SavedRollFoldersDao, 'listOf'>,
    folderId: string | null,
    parentId: string | null,
  ): Promise<void> {
    const tree = await folders.listOf(owner.campaignId, owner.userId);
    const placing = { ...owner, folderId, parentId };
    requireFolderPlacement(tree, placing, this.deps.maxDepth);
  }
}

// The member who left between the access check and the lock has no plans row to lock.
async function requirePlans(
  owner: SavedRollOwner,
  rolls: Pick<SavedRollsDao, 'lockPlans'>,
): Promise<SavedRollPlansPo> {
  const plans = await rolls.lockPlans(owner.campaignId, owner.userId);
  if (!plans) throw new CampaignNotFoundError(owner);
  return plans;
}

// The unique index is the referee of a repeated name (two saves at once included).
async function namedWrite<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isUniqueViolation(error, NAME_UNIQUE_INDEX)) throw error;
    throw new SavedRollFolderNameTakenError(name);
  }
}
