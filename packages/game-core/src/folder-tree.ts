/** Where a folder sits in a tree of folders (`parentId: null` = the root). */
export type FolderLink = Readonly<{ id: string; parentId: string | null }>;

/** Whether a folder fits where it is put: `unknown` = the folder or the parent is not in the
 *  tree, `cycle` = the parent is the folder itself or inside it, `tooDeep` = past the levels. */
export type FolderPlacement = 'fits' | 'unknown' | 'cycle' | 'tooDeep';

/** Which folder goes where: `folderId: null` is a new folder (one level, no subtree). */
export type FolderPlacing = Readonly<{ folderId: string | null; parentId: string | null }>;

/** The level of `folderId` in the tree (a root folder is 1, the root itself 0); a folder out of
 *  the tree is 0. A corrupt loop stops at the number of folders.
 *
 *  Example: `folderLevelOf([{ id: 'a', parentId: null }, { id: 'b', parentId: 'a' }], 'b') // 2` */
export function folderLevelOf(folders: readonly FolderLink[], folderId: string | null): number {
  return chainOf(folders, folderId).length;
}

/** Whether putting a folder (new, or moved with its whole subtree) under `parentId` keeps the tree
 *  without a cycle and at most `maxDepth` levels deep.
 *
 *  Example: `folderPlacementOf(folders, { folderId: racaId, parentId: elfoId }, 5) // 'cycle' when Elfo is inside Raça` */
export function folderPlacementOf(
  folders: readonly FolderLink[],
  placing: FolderPlacing,
  maxDepth: number,
): FolderPlacement {
  const { folderId, parentId } = placing;
  const known = new Set(folders.map(({ id }) => id));
  if (folderId !== null && !known.has(folderId)) return 'unknown';
  if (parentId !== null && !known.has(parentId)) return 'unknown';
  const chain = chainOf(folders, parentId);
  if (folderId !== null && chain.includes(folderId)) return 'cycle';
  const height = folderId === null ? 1 : heightOf(folders, folderId);
  return chain.length + height <= maxDepth ? 'fits' : 'tooDeep';
}

// The folder and its ancestors up to the root; the bound keeps a corrupt loop from hanging.
function chainOf(folders: readonly FolderLink[], folderId: string | null): string[] {
  const parentOf = new Map(folders.map(({ id, parentId }) => [id, parentId]));
  const chain: string[] = [];
  for (let id = folderId; id !== null && parentOf.has(id) && chain.length < parentOf.size;) {
    chain.push(id);
    id = parentOf.get(id) ?? null;
  }
  return chain;
}

// Levels of the subtree under `folderId`, itself included (a leaf is 1).
function heightOf(folders: readonly FolderLink[], folderId: string): number {
  let height = 0;
  for (let level = [folderId]; level.length > 0 && height < folders.length; height += 1) {
    const parents = new Set(level);
    level = folders
      .filter(({ parentId }) => parentId !== null && parents.has(parentId))
      .map(({ id }) => id);
  }
  return height;
}
