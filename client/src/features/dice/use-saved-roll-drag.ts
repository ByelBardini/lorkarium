import { SAVED_ROLL_FOLDER_DEPTH_MAX, type SavedRollFolderDto } from '@lorkarium/contracts';
import { folderPlacementOf } from '@lorkarium/game-core';
import { useState, type DragEvent } from 'react';

/** What is being dragged among the saved rolls. */
export type SavedRollDragged = Readonly<{ kind: 'roll' | 'folder'; id: string }>;

type DragProps = Readonly<Record<string, unknown>>;

// The type Lorkarium puts on the drag; the text one is for browsers that drag only with text.
const DRAG_TYPE = 'application/x-lorkarium-saved-roll';
// The drop target of the area around the folders: out of any folder.
const ROOT = 'root';

/** The native drag and drop of the saved rolls: a roll or a folder onto a folder, or onto the
 *  list's area (out of any folder). A target that cannot take what is dragged (a folder into its
 *  own subtree, or past the levels) says `aria-dropeffect="none"`. */
export type SavedRollDrag = Readonly<{
  sourceProps: (dragged: SavedRollDragged, name: string) => DragProps;
  /** `null` = the list's area. */
  targetProps: (folderId: string | null) => DragProps;
  /** Whether a drag is over this target and may land there, for the highlight. */
  isOver: (folderId: string | null) => boolean;
}>;

type DragOptions = Readonly<{
  folders: readonly SavedRollFolderDto[];
  onMoveRoll: (rollId: string, folderId: string | null) => void;
  onMoveFolder: (folderId: string, parentId: string | null) => void;
}>;

/** Dragging the saved rolls: what goes where, and the move sent on the drop.
 *
 *  Example: `const drag = useSavedRollDrag({ folders, onMoveRoll: move, onMoveFolder: moveFolder })` */
export function useSavedRollDrag(options: DragOptions): SavedRollDrag {
  const [dragged, setDragged] = useState<SavedRollDragged | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const finish = () => {
    setDragged(null);
    setOver(null);
  };
  return {
    sourceProps: (item, name) => ({
      draggable: true,
      onDragStart: (event: DragEvent) => {
        event.stopPropagation();
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item));
        event.dataTransfer.setData('text/plain', name);
        setDragged(item);
      },
      onDragEnd: finish,
    }),
    targetProps: (folderId) => {
      if (!dragged) return {};
      const allowed = canDropSavedRoll(options.folders, dragged, folderId);
      return dropTargetProps(allowed, folderId ?? ROOT, setOver, () => {
        finish();
        if (allowed) moveDragged(options, dragged, folderId);
      });
    },
    isOver: (folderId) => dragged !== null && over === (folderId ?? ROOT),
  };
}

/** Whether `dragged` may land in `folderId` (`null` = out of any folder): the server's rule, so
 *  the cursor says "can't drop" before the request would be refused. A roll fits anywhere.
 *
 *  Example: `canDropSavedRoll(folders, { kind: 'folder', id: racaId }, elfoId) // false: own child` */
export function canDropSavedRoll(
  folders: readonly SavedRollFolderDto[],
  dragged: SavedRollDragged,
  folderId: string | null,
): boolean {
  if (dragged.kind === 'roll') return true;
  const placing = { folderId: dragged.id, parentId: folderId };
  return folderPlacementOf(folders, placing, SAVED_ROLL_FOLDER_DEPTH_MAX) === 'fits';
}

function dropTargetProps(
  allowed: boolean,
  key: string,
  setOver: (key: string | null) => void,
  onDrop: () => void,
): DragProps {
  const accept = (event: DragEvent): void => {
    event.stopPropagation();
    event.dataTransfer.dropEffect = allowed ? 'move' : 'none';
    if (!allowed) return;
    event.preventDefault();
    setOver(key);
  };
  return {
    'aria-dropeffect': allowed ? 'move' : 'none',
    onDragEnter: accept,
    onDragOver: accept,
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onDrop();
    },
  };
}

function moveDragged(
  options: DragOptions,
  dragged: SavedRollDragged,
  folderId: string | null,
): void {
  if (dragged.kind === 'roll') return options.onMoveRoll(dragged.id, folderId);
  const current = options.folders.find(({ id }) => id === dragged.id);
  if (current?.parentId === folderId) return;
  options.onMoveFolder(dragged.id, folderId);
}
