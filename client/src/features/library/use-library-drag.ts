import { useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { canDrop } from '@/lib/folder-tree';
import type { MixedLibrary } from '@/lib/library-entries';
import type { LibraryIntent } from './library-intents';
import { movablePieceOf, moveIntentOf, type MoveRef } from './library-move';
import { NO_FOLDER } from './library-view';
import { isLeafKey } from './tree-navigation';
import type { LibrarySubmit } from './use-library-submit';

// The type Lorkarium puts on the drag; the text one is for browsers that drag only with text.
const DRAG_TYPE = 'application/x-lorkarium-library';

type DragProps = Readonly<Record<string, unknown>>;

/** The native drag and drop of the library: items and folders of the tree onto a folder, or
 *  onto the tree's area (the root: out of any folder). A target that cannot take what is dragged
 *  says `aria-dropeffect="none"`; an item is no target, so a drop on it lands in its folder (an
 *  item without folder hands it on to the area). */
export type LibraryDrag = Readonly<{
  treeItemProps: (key: string) => DragProps;
  /** For the tree's scrolling area. */
  rootProps: DragProps;
}>;

type DragOptions = Readonly<{
  library: MixedLibrary;
  /** The master, with the table live. */
  enabled: boolean;
  submit: LibrarySubmit;
}>;

/** Dragging in the library: what goes where, and the move sent on the drop.
 *
 *  Example: `const drag = useLibraryDrag({ library, enabled: isMaster && live, submit })` */
export function useLibraryDrag({ library, enabled, submit }: DragOptions): LibraryDrag {
  const [dragged, setDragged] = useState<MoveRef | null>(null);
  const pressedBy = useRef<string | null>(null);
  const sources = (item: MoveRef, name: string): DragProps => ({
    draggable: true,
    onPointerDown: (event: PointerEvent) => {
      pressedBy.current = event.pointerType;
    },
    onDragStart: (event: DragEvent) => {
      event.stopPropagation();
      // Phones start the native drag on the long press that opens the item's menu.
      if (pressedBy.current === 'touch') return event.preventDefault();
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item));
      event.dataTransfer.setData('text/plain', name);
      setDragged(item);
    },
    onDragEnd: () => setDragged(null),
  });
  const target = (key: string): DragProps =>
    dragged
      ? dropTarget(library, dragged, key, (intent) => {
          setDragged(null);
          if (intent) void submit(intent);
        })
      : {};
  if (!enabled) return { treeItemProps: () => ({}), rootProps: {} };
  // Items are only dragged; folders (and the root area) also take drops.
  return {
    rootProps: target(NO_FOLDER),
    treeItemProps: (key) => {
      if (isLeafKey(key)) return sourceOf(library, key, sources);
      return { ...sourceOf(library, key, sources), ...target(key) };
    },
  };
}

function sourceOf(
  library: MixedLibrary,
  key: string,
  sources: (item: MoveRef, name: string) => DragProps,
): DragProps {
  const piece = movablePieceOf(library, key);
  return piece ? sources({ kind: piece.kind, id: piece.id }, piece.name) : {};
}

function dropTarget(
  library: MixedLibrary,
  dragged: MoveRef,
  key: string,
  onDrop: (intent: LibraryIntent | null) => void,
): DragProps {
  const folderId = key === NO_FOLDER ? null : key;
  const allowed = canDrop(
    library.folders,
    { id: dragged.id, kind: dragged.kind === 'folder' ? 'folder' : 'scene' },
    folderId,
  );
  const accept = (event: DragEvent): void => {
    event.stopPropagation();
    event.dataTransfer.dropEffect = allowed ? 'move' : 'none';
    if (allowed) event.preventDefault();
  };
  return {
    'aria-dropeffect': allowed ? 'move' : 'none',
    onDragEnter: accept,
    onDragOver: accept,
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onDrop(allowed ? moveIntentOf(library, dragged, folderId) : null);
    },
  };
}

function withMapMoved(library: MixedLibrary, mapId: string, folderId: string | null): MixedLibrary {
  const maps = library.maps?.map((map) => (map.id === mapId ? { ...map, folderId } : map));
  return { ...library, maps };
}

/** The library as it will be once the move being sent lands: the grid or folder already in
 *  its new place; a refusal brings the list the server still has, so it goes back.
 *
 *  Example: `const shown = withPendingMove(library, pending)` */
export function withPendingMove(
  library: MixedLibrary,
  pending: LibraryIntent | null,
): MixedLibrary {
  if (pending?.intent === 'updateMap' && pending.changes.folderId !== undefined)
    return withMapMoved(library, pending.mapId, pending.changes.folderId);
  if (pending?.intent === 'updateSheet' && pending.changes.folderId !== undefined) {
    const folderId = pending.changes.folderId;
    const sheets = library.sheets?.map((sheet) =>
      sheet.id === pending.sheetId ? { ...sheet, folderId } : sheet,
    );
    return { ...library, sheets };
  }
  if (pending?.intent === 'updateSheetTemplate' && pending.changes.folderId !== undefined) {
    const folderId = pending.changes.folderId;
    const sheetTemplates = library.sheetTemplates?.map((template) =>
      template.id === pending.templateId ? { ...template, folderId } : template,
    );
    return { ...library, sheetTemplates };
  }
  if (pending?.intent === 'updateDocument' && pending.changes.folderId !== undefined) {
    return {
      ...library,
      documents: library.documents?.map((document) =>
        document.id === pending.documentId
          ? { ...document, folderId: pending.changes.folderId ?? null }
          : document,
      ),
    };
  }
  if (pending?.intent === 'updateImage' && pending.changes.folderId !== undefined) {
    const images = library.images?.map((image) =>
      image.id === pending.imageId
        ? { ...image, folderId: pending.changes.folderId ?? null }
        : image,
    );
    return { ...library, images };
  }
  if (pending?.intent === 'updateScene' && pending.changes.folderId !== undefined) {
    const { sceneId, changes } = pending;
    const folderId = changes.folderId ?? null;
    const scenes = library.scenes.map((scene) =>
      scene.id === sceneId ? { ...scene, folderId } : scene,
    );
    return { ...library, scenes };
  }
  if (pending?.intent === 'updateFolder' && pending.changes.parentId !== undefined) {
    const { folderId, changes } = pending;
    const parentId = changes.parentId ?? null;
    const folders = library.folders.map((folder) =>
      folder.id === folderId ? { ...folder, parentId } : folder,
    );
    return { ...library, folders };
  }
  return library;
}
