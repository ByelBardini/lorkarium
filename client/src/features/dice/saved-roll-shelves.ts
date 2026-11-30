import type { SavedRollDto, SavedRollFolderDto } from '@lorkarium/contracts';

/** One folder of the saved rolls with what it holds: a root folder has `depth` 1, and
 *  `rollCount` adds the rolls of every subfolder. */
export type SavedRollShelf = Readonly<{
  folder: SavedRollFolderDto;
  depth: number;
  children: readonly SavedRollShelf[];
  rolls: readonly SavedRollDto[];
  rollCount: number;
}>;

export type SavedRollShelves = Readonly<{
  roots: readonly SavedRollShelf[];
  /** The rolls out of any folder. */
  loose: readonly SavedRollDto[];
}>;

/** A folder as a menu or a select offers it: in tree order, `depth` for the indent. */
export type SavedRollFolderChoice = Readonly<{ folder: SavedRollFolderDto; depth: number }>;

/** The tree of the saved rolls, folders and rolls in the order they come (creation order). A roll
 *  or a folder whose folder is not listed (the folders still on their way) stays visible at the
 *  root.
 *
 *  Example: `savedRollShelvesOf(saved.folders, saved.rolls).roots[0]?.rollCount` */
export function savedRollShelvesOf(
  folders: readonly SavedRollFolderDto[],
  rolls: readonly SavedRollDto[],
): SavedRollShelves {
  const known = new Set(folders.map(({ id }) => id));
  const placed = (id: string | null) => (id !== null && known.has(id) ? id : null);
  const childrenOf = groupedBy(folders, (folder) => placed(folder.parentId));
  const rollsOf = groupedBy(rolls, (roll) => placed(roll.folderId));
  const shelfOf = (folder: SavedRollFolderDto, depth: number): SavedRollShelf => {
    const children = (childrenOf.get(folder.id) ?? []).map((child) => shelfOf(child, depth + 1));
    const inside = rollsOf.get(folder.id) ?? [];
    const rollCount = children.reduce((sum, child) => sum + child.rollCount, inside.length);
    return { folder, depth, children, rolls: inside, rollCount };
  };
  const roots = (childrenOf.get(null) ?? []).map((folder) => shelfOf(folder, 1));
  return { roots, loose: rollsOf.get(null) ?? [] };
}

/** Every folder in tree order (a folder, then its subfolders), for the "Mover" menus and the
 *  folder select.
 *
 *  Example: `folderChoicesOf(saved.folders).map(({ folder, depth }) => …)` */
export function folderChoicesOf(
  folders: readonly SavedRollFolderDto[],
): readonly SavedRollFolderChoice[] {
  const choices: SavedRollFolderChoice[] = [];
  const visit = (shelves: readonly SavedRollShelf[]) => {
    for (const shelf of shelves) {
      choices.push({ folder: shelf.folder, depth: shelf.depth });
      visit(shelf.children);
    }
  };
  visit(savedRollShelvesOf(folders, []).roots);
  return choices;
}

function groupedBy<T>(
  items: readonly T[],
  keyOf: (item: T) => string | null,
): Map<string | null, T[]> {
  const groups = new Map<string | null, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}
