import {
  savedRollNameKey,
  type CreateSavedRollFolderRequestDto,
  type CreateSavedRollRequestDto,
  type SavedRollDto,
  type SavedRollFolderDto,
  type UpdateSavedRollFolderRequestDto,
  type UpdateSavedRollRequestDto,
} from '@lorkarium/contracts';
import type {
  NewSavedRollFolderPo,
  NewSavedRollPo,
  SavedRollChangesPo,
  SavedRollFolderChangesPo,
  SavedRollFolderPo,
  SavedRollPo,
} from './saved-rolls.po';

/** Who owns the roll: the session's user at the route's table. */
export type SavedRollOwner = Readonly<{ campaignId: string; userId: string }>;

/** The roll as its owner reads it: no table, owner, key nor dates; `planLocked` says the table
 *  plan keeps its name and parts read only (`SavedRollRulesBo.isPlanLocked`).
 *
 *  Example: `toSavedRollDto(row, false) // { id, name: 'Acerto', parts: [...], planLocked: false }` */
export function toSavedRollDto(row: SavedRollPo, planLocked: boolean): SavedRollDto {
  const parts = row.parts.map((part) => ({ label: part.label, expression: part.expression }));
  return { id: row.id, name: row.name, folderId: row.folderId, parts, planLocked };
}

/** The row a new roll inserts, with the name key the unique index compares.
 *
 *  Example: `toNewSavedRollPo(owner, { name: 'Bênção', parts }).nameKey // 'bencao'` */
export function toNewSavedRollPo(
  owner: SavedRollOwner,
  input: CreateSavedRollRequestDto,
): NewSavedRollPo {
  const { campaignId, userId } = owner;
  const { name, folderId = null, parts } = input;
  return { campaignId, userId, ...namedOf(name), folderId, parts };
}

/** What an edit writes: only the keys sent, the name always with its key.
 *
 *  Example: `toSavedRollChangesPo({ parts }) // { parts }` */
export function toSavedRollChangesPo(changes: UpdateSavedRollRequestDto): SavedRollChangesPo {
  const named = changes.name === undefined ? {} : namedOf(changes.name);
  const parts = changes.parts === undefined ? {} : { parts: changes.parts };
  const folder = changes.folderId === undefined ? {} : { folderId: changes.folderId };
  return { ...named, ...folder, ...parts };
}

/** The folder as its owner reads it.
 *
 *  Example: `toSavedRollFolderDto(row) // { id, name: 'Magias', parentId: null }` */
export function toSavedRollFolderDto(row: SavedRollFolderPo): SavedRollFolderDto {
  return { id: row.id, name: row.name, parentId: row.parentId };
}

/** The row a new folder inserts, with the name key the unique index compares; no parent = root.
 *
 *  Example: `toNewSavedRollFolderPo(owner, { name: 'Bênçãos' }).nameKey // 'bencaos'` */
export function toNewSavedRollFolderPo(
  owner: SavedRollOwner,
  input: CreateSavedRollFolderRequestDto,
): NewSavedRollFolderPo {
  const { campaignId, userId } = owner;
  return { campaignId, userId, ...namedOf(input.name), parentId: input.parentId ?? null };
}

/** What a folder edit writes: only the keys sent, the name always with its key.
 *
 *  Example: `toSavedRollFolderChangesPo({ parentId: null }) // { parentId: null }` */
export function toSavedRollFolderChangesPo(
  changes: UpdateSavedRollFolderRequestDto,
): SavedRollFolderChangesPo {
  const named = changes.name === undefined ? {} : namedOf(changes.name);
  const parent = changes.parentId === undefined ? {} : { parentId: changes.parentId };
  return { ...named, ...parent };
}

/** A name with the key its unique index compares.
 *
 *  Example: `namedOf('Bênção') // { name: 'Bênção', nameKey: 'bencao' }` */
export function namedOf(name: string): Pick<NewSavedRollPo, 'name' | 'nameKey'> {
  return { name, nameKey: savedRollNameKey(name) };
}
