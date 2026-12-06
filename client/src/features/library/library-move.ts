import {
  documentIdOf,
  imageIdOf,
  mapIdOf,
  sheetIdOf,
  sheetTemplateIdOf,
  type MixedLibrary,
} from '@/lib/library-entries';
import type { LibraryIntent } from './library-intents';
import { sceneIdOf } from './library-view';

export type MovableKind =
  'folder' | 'scene' | 'image' | 'map' | 'document' | 'sheet-template' | 'sheet';

/** What a move needs to know of a piece: which one it is. */
export type MoveRef = Readonly<{ kind: MovableKind; id: string }>;

/** A piece of the tree the master may move, with its name and the folder it is in now (for a
 *  folder, its parent; `null` = the root). */
export type MovablePiece = MoveRef & Readonly<{ name: string; folderId: string | null }>;

/** The piece behind a tree key, or `null` when it does not move: the root, a document the master
 *  does not manage, or a map, template or grid past the plan's ceiling (read only).
 *
 *  Example: `movablePieceOf(library, imageKey(id)) // { kind: 'image', id, name, folderId }` */
export function movablePieceOf(library: MixedLibrary, key: string | null): MovablePiece | null {
  return leafPieceOf(library, key) ?? sheetPieceOf(library, key) ?? folderPieceOf(library, key);
}

function leafPieceOf(library: MixedLibrary, key: string | null): MovablePiece | null {
  const document = library.documents?.find(({ id }) => id === documentIdOf(key));
  if (document) return document.canManage ? pieceOf('document', document) : null;
  const image = library.images?.find(({ id }) => id === imageIdOf(key));
  if (image) return pieceOf('image', image);
  const map = library.maps?.find(({ id }) => id === mapIdOf(key));
  if (map) return map.planLocked ? null : pieceOf('map', map);
  const scene = library.scenes.find(({ id }) => id === sceneIdOf(key));
  if (scene) return scene.planLocked ? null : pieceOf('scene', scene);
  return null;
}

function sheetPieceOf(library: MixedLibrary, key: string | null): MovablePiece | null {
  const template = library.sheetTemplates?.find(({ id }) => id === sheetTemplateIdOf(key));
  if (template) return template.planLocked ? null : pieceOf('sheet-template', template);
  const sheet = library.sheets?.find(({ id }) => id === sheetIdOf(key));
  return sheet ? pieceOf('sheet', sheet) : null;
}

function folderPieceOf(library: MixedLibrary, key: string | null): MovablePiece | null {
  const folder = library.folders.find(({ id }) => id === key);
  if (!folder) return null;
  return { kind: 'folder', id: folder.id, name: folder.name, folderId: folder.parentId };
}

type Placed = Readonly<{ id: string; name: string; folderId: string | null }>;

function pieceOf(kind: MovableKind, { id, name, folderId }: Placed): MovablePiece {
  return { kind, id, name, folderId };
}

/** The move to send to put the piece in `folderId` (`null` = the root), or `null` when it is
 *  already there or no longer in the library. The drag and "Mover para…" send the same one.
 *
 *  Example: `moveIntentOf(library, { kind: 'image', id }, ato1.id) // { intent: 'updateImage', … }` */
export function moveIntentOf(
  library: MixedLibrary,
  piece: MoveRef,
  folderId: string | null,
): LibraryIntent | null {
  if (piece.kind === 'sheet-template') return templateMove(library, piece.id, folderId);
  if (piece.kind === 'sheet') return sheetMove(library, piece.id, folderId);
  if (piece.kind === 'document') return documentMove(library, piece.id, folderId);
  if (piece.kind === 'folder') return folderMove(library, piece.id, folderId);
  return plainMove(library, piece, folderId);
}

// Grids, images and maps: the update carries only the folder.
function plainMove(
  library: MixedLibrary,
  piece: MoveRef,
  folderId: string | null,
): LibraryIntent | null {
  const changes = { folderId };
  if (piece.kind === 'image') {
    const image = library.images?.find(({ id }) => id === piece.id);
    return !image || image.folderId === folderId
      ? null
      : { intent: 'updateImage', imageId: image.id, changes };
  }
  if (piece.kind === 'map') {
    const map = library.maps?.find(({ id }) => id === piece.id);
    return !map || map.folderId === folderId
      ? null
      : { intent: 'updateMap', mapId: map.id, changes };
  }
  const scene = library.scenes.find(({ id }) => id === piece.id);
  return !scene || scene.folderId === folderId
    ? null
    : { intent: 'updateScene', sceneId: scene.id, changes };
}

function documentMove(
  library: MixedLibrary,
  documentId: string,
  folderId: string | null,
): LibraryIntent | null {
  const document = library.documents?.find(({ id }) => id === documentId);
  if (!document || !document.canManage || document.folderId === folderId) return null;
  const changes = { actionId: crypto.randomUUID(), expectedVersion: document.version, folderId };
  return { intent: 'updateDocument', documentId, changes };
}

function folderMove(
  library: MixedLibrary,
  folderId: string,
  parentId: string | null,
): LibraryIntent | null {
  const folder = library.folders.find(({ id }) => id === folderId);
  if (!folder || folder.parentId === parentId) return null;
  return { intent: 'updateFolder', folderId, changes: { parentId } };
}

function templateMove(
  library: MixedLibrary,
  templateId: string,
  folderId: string | null,
): LibraryIntent | null {
  const template = library.sheetTemplates?.find(({ id }) => id === templateId);
  if (!template || template.folderId === folderId) return null;
  const changes = { expectedVersion: template.version, folderId };
  return { intent: 'updateSheetTemplate', templateId, changes };
}

function sheetMove(
  library: MixedLibrary,
  sheetId: string,
  folderId: string | null,
): LibraryIntent | null {
  const sheet = library.sheets?.find(({ id }) => id === sheetId);
  if (!sheet || sheet.folderId === folderId) return null;
  return { intent: 'updateSheet', sheetId, changes: { actionId: crypto.randomUUID(), folderId } };
}
