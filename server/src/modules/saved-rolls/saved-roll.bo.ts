import { folderPlacementOf, type FolderLink } from '@lorkarium/game-core';
import { requireReadableDice } from '../dice/dice-roll.bo';
import { PlanLimitsBo, type MemberSavedRollLimits } from '../plans/plan-limits.bo';
import {
  SavedRollFolderCycleError,
  SavedRollFolderNotFoundError,
  SavedRollFoldersLimitError,
  SavedRollFolderTooDeepError,
  SavedRollsLimitError,
} from './saved-rolls.error';

/** The rules of one member's saved rolls: every piece reads as dice notation (the game-core's,
 *  the same the roll uses) and a member keeps at most what the greater of the table owner's plan
 *  and its own allows (`memberMemberSavedRollLimitsOf`), never
 *  past `maxSaved` (the technical ceiling) per table.
 *
 *  Example: `new SavedRollRulesBo(SAVED_ROLLS_MAX).requireReadable(['1d20+5', '1d4'])` */
export class SavedRollRulesBo {
  constructor(private readonly maxSaved: number) {}

  /** Throws `INVALID_DICE_EXPRESSION` naming the piece (counted from 1, as the person sees the
   *  tray) with the game-core's reason, or the whole roll when the composition is refused
   *  (more than 10 pieces, more than 1000 dice summed).
   *
   *  Example: `rules.requireReadable(['1d20', '2d'])` → throws "part 2 ("2d") cannot be read: …" */
  requireReadable(expressions: readonly string[]): void {
    requireReadableDice(expressions);
  }

  /** Throws `PLAN_LIMIT` (`savedRolls`, with the holder of the ceiling) when one more roll would
   *  pass the plan, and `SAVED_ROLLS_LIMIT` when it would pass the technical ceiling.
   *
   *  Example: `rules.requireRoomFor(5, { limits: PLAN_LIMITS.free, holder: 'table' })` → throws "would have 6 savedRolls; …" */
  requireRoomFor(keptCount: number, ceiling: MemberSavedRollLimits): void {
    PlanLimitsBo.requireRoom('savedRolls', keptCount, 1, ceiling.limits, ceiling.holder);
    const wanted = keptCount + 1;
    if (wanted <= this.maxSaved) return;
    throw new SavedRollsLimitError(wanted, this.maxSaved);
  }

  /** Throws `PLAN_LIMIT` (`readOnly`) when the roll at `rank` (born after `rank` others of the
   *  member at the table) is past the ceiling: its name and parts are read only; moving it to a
   *  folder and deleting it never come here.
   *
   *  Example: `rules.requireConfigurable(3, { limits: PLAN_LIMITS.free, holder: 'table' })` → throws "saved roll 4 of plan free is read only …" */
  requireConfigurable(rank: number, ceiling: MemberSavedRollLimits): void {
    PlanLimitsBo.requireEditable('savedRolls', rank, ceiling.limits, ceiling.holder);
  }

  /** Whether the roll at `rank` is past the ceiling, the `planLocked` of its DTO.
   *
   *  Example: `rules.isPlanLocked(3, { limits: PLAN_LIMITS.free, holder: 'table' }) // true` */
  isPlanLocked(rank: number, ceiling: MemberSavedRollLimits): boolean {
    return PlanLimitsBo.isReadOnly('savedRolls', rank, ceiling.limits);
  }
}

/** Throws `PLAN_LIMIT` (`savedRollFolders`) when one more folder would pass the plan (free keeps
 *  none), and `SAVED_ROLL_FOLDERS_LIMIT` when it would pass the technical ceiling.
 *
 *  Example: `requireFolderRoom(50, SAVED_ROLL_FOLDERS_MAX, ceiling)` → throws "saving would keep 51 of 50 …" */
export function requireFolderRoom(
  keptCount: number,
  maxFolders: number,
  ceiling: MemberSavedRollLimits,
): void {
  PlanLimitsBo.requireRoom('savedRollFolders', keptCount, 1, ceiling.limits, ceiling.holder);
  const wanted = keptCount + 1;
  if (wanted <= maxFolders) return;
  throw new SavedRollFoldersLimitError(wanted, maxFolders);
}

/** Where a folder goes: `folderId: null` is a new one; `parentId: null` is the root. */
export type SavedRollFolderPlacing = Readonly<{
  campaignId: string;
  userId: string;
  folderId: string | null;
  parentId: string | null;
}>;

/** Throws when the folder (new, or moved with its subtree) does not fit under `parentId` among
 *  the owner's `folders`: an unknown folder or parent → `SAVED_ROLL_FOLDER_NOT_FOUND`, the parent
 *  inside the folder → `SAVED_ROLL_FOLDER_CYCLE`, past `maxDepth` levels → `SAVED_ROLL_FOLDER_TOO_DEEP`.
 *
 *  Example: `requireFolderPlacement(folders, { campaignId, userId, folderId: null, parentId: racaId }, 5)` */
export function requireFolderPlacement(
  folders: readonly FolderLink[],
  placing: SavedRollFolderPlacing,
  maxDepth: number,
): void {
  const { campaignId, userId, folderId, parentId } = placing;
  const placement = folderPlacementOf(folders, { folderId, parentId }, maxDepth);
  if (placement === 'fits') return;
  if (placement === 'tooDeep') throw new SavedRollFolderTooDeepError(parentId, maxDepth);
  if (placement === 'cycle' && folderId !== null && parentId !== null) {
    throw new SavedRollFolderCycleError(folderId, parentId);
  }
  const folderKnown = folderId === null || folders.some(({ id }) => id === folderId);
  throw new SavedRollFolderNotFoundError(
    campaignId,
    userId,
    String(folderKnown ? parentId : folderId),
  );
}
