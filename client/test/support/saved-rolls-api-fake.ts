import type {
  CreateSavedRollFolderRequestDto,
  CreateSavedRollRequestDto,
  SavedRollDto,
  SavedRollFolderDto,
  UpdateSavedRollFolderRequestDto,
  UpdateSavedRollRequestDto,
} from '@lorkarium/contracts';
import type { SavedRollsApi, SavedRollsResult } from '@/services/saved-rolls-api';
import { ScriptedAnswers } from './scripted-answers';

/** The id the server gives the next saved roll created. */
export const CREATED_SAVED_ROLL_ID = 'c7e5a3b1-4d6f-4e8a-8b2c-3d5f7b9c1e4a';
/** The id the server gives the next folder created. */
export const CREATED_FOLDER_ID = 'd8f6b4c2-5e7a-4f9b-9c3d-4e6a8c0d2f5b';

type Answers = {
  list: SavedRollsResult<readonly SavedRollDto[]>;
  create: SavedRollsResult<SavedRollDto>;
  update: SavedRollsResult<SavedRollDto>;
  remove: SavedRollsResult<null>;
  listFolders: SavedRollsResult<readonly SavedRollFolderDto[]>;
  createFolder: SavedRollsResult<SavedRollFolderDto>;
  updateFolder: SavedRollsResult<SavedRollFolderDto>;
  removeFolder: SavedRollsResult<null>;
};

/** A `SavedRollsApi` that keeps the saved rolls of each table like the server would (`rolls`
 *  by campaign id): a create, update or remove changes what the next `list` answers. Any
 *  method can be scripted (`answers.answer`, `answers.hold`).
 *
 *  Example: `deps.savedRolls.rolls.set(VHARN.id, [ACERTO, BENCAO])` */
export class SavedRollsApiFake implements SavedRollsApi {
  readonly rolls = new Map<string, readonly SavedRollDto[]>();
  readonly folders = new Map<string, readonly SavedRollFolderDto[]>();
  readonly answers = new ScriptedAnswers<Answers>();

  list(campaignId: string): Promise<Answers['list']> {
    return this.answers.reply('list', campaignId, () => ({ ok: true, value: this.of(campaignId) }));
  }

  create(campaignId: string, input: CreateSavedRollRequestDto): Promise<Answers['create']> {
    return this.answers.reply('create', input, () => {
      const created: SavedRollDto = {
        id: CREATED_SAVED_ROLL_ID,
        folderId: null,
        planLocked: false,
        ...input,
      };
      this.rolls.set(campaignId, [...this.of(campaignId), created]);
      return { ok: true, value: created };
    });
  }

  update(
    campaignId: string,
    savedRollId: string,
    changes: UpdateSavedRollRequestDto,
  ): Promise<Answers['update']> {
    return this.answers.reply('update', { savedRollId, changes }, () => {
      const current = this.of(campaignId).find((roll) => roll.id === savedRollId);
      if (!current) return { ok: false, failure: { kind: 'not_found' } };
      const updated: SavedRollDto = { ...current, ...changes };
      this.replace(campaignId, (roll) => (roll.id === savedRollId ? updated : roll));
      return { ok: true, value: updated };
    });
  }

  remove(campaignId: string, savedRollId: string): Promise<Answers['remove']> {
    return this.answers.reply('remove', savedRollId, () => {
      const kept = this.of(campaignId).filter((roll) => roll.id !== savedRollId);
      this.rolls.set(campaignId, kept);
      return { ok: true, value: null };
    });
  }

  listFolders(campaignId: string): Promise<Answers['listFolders']> {
    return this.answers.reply('listFolders', campaignId, () => ({
      ok: true,
      value: this.foldersOf(campaignId),
    }));
  }

  createFolder(
    campaignId: string,
    input: CreateSavedRollFolderRequestDto,
  ): Promise<Answers['createFolder']> {
    return this.answers.reply('createFolder', input, () => {
      const id = this.foldersOf(campaignId).some((kept) => kept.id === CREATED_FOLDER_ID)
        ? `folder-${this.foldersOf(campaignId).length + 1}`
        : CREATED_FOLDER_ID;
      const created: SavedRollFolderDto = {
        id,
        name: input.name,
        parentId: input.parentId ?? null,
      };
      this.folders.set(campaignId, [...this.foldersOf(campaignId), created]);
      return { ok: true, value: created };
    });
  }

  updateFolder(
    campaignId: string,
    folderId: string,
    changes: UpdateSavedRollFolderRequestDto,
  ): Promise<Answers['updateFolder']> {
    return this.answers.reply('updateFolder', { folderId, changes }, () => {
      const current = this.foldersOf(campaignId).find(({ id }) => id === folderId);
      if (!current) return { ok: false, failure: { kind: 'folder_not_found' } };
      const updated: SavedRollFolderDto = { ...current, ...changes };
      const swapped = this.foldersOf(campaignId).map((kept) =>
        kept.id === folderId ? updated : kept,
      );
      this.folders.set(campaignId, swapped);
      return { ok: true, value: updated };
    });
  }

  /** Lifts the subfolders and rolls to the parent, like the server. */
  removeFolder(campaignId: string, folderId: string): Promise<Answers['removeFolder']> {
    return this.answers.reply('removeFolder', folderId, () => {
      const parentId = this.foldersOf(campaignId).find(({ id }) => id === folderId)?.parentId;
      const lifted = parentId ?? null;
      const kept = this.foldersOf(campaignId)
        .filter(({ id }) => id !== folderId)
        .map((kept) => (kept.parentId === folderId ? { ...kept, parentId: lifted } : kept));
      this.folders.set(campaignId, kept);
      this.replace(campaignId, (roll) =>
        roll.folderId === folderId ? { ...roll, folderId: lifted } : roll,
      );
      return { ok: true, value: null };
    });
  }

  private foldersOf(campaignId: string): readonly SavedRollFolderDto[] {
    return this.folders.get(campaignId) ?? [];
  }

  private of(campaignId: string): readonly SavedRollDto[] {
    return this.rolls.get(campaignId) ?? [];
  }

  private replace(campaignId: string, swap: (roll: SavedRollDto) => SavedRollDto): void {
    this.rolls.set(campaignId, this.of(campaignId).map(swap));
  }
}
