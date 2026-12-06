import type { LibraryDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { canDrop, folderTreeOf } from '@/lib/folder-tree';
import { FolderPicker } from './folder-picker';
import type { MovablePiece } from './library-move';

export type MoveToFolderDialogProps = Readonly<{
  /** A folder or any item of the tree. */
  piece: MovablePiece;
  /** The whole library (not the filtered tree): every folder is a destination. */
  library: LibraryDto;
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}>;

/** "Mover Ato 1" or "Mover Retrato": the folder picker without the destinations the piece cannot
 *  enter (a folder never goes into itself); "Mover" to where it already is just closes. The way
 *  to move without dragging (touch, keyboard).
 *
 *  Example: `<MoveToFolderDialog piece={piece} library={library} onMove={move} onClose={close} />` */
export function MoveToFolderDialog({ piece, library, onMove, onClose }: MoveToFolderDialogProps) {
  const [target, setTarget] = useState(piece.folderId);
  const dragged = { kind: piece.kind === 'folder' ? 'folder' : 'scene', id: piece.id } as const;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-2xl">{`Mover ${piece.name}`}</DialogTitle>
        </DialogHeader>
        <FolderPicker
          label="Para dentro de"
          tree={folderTreeOf(library, null)}
          value={target}
          onChange={setTarget}
          allows={(id) => canDrop(library.folders, dragged, id)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => (target === piece.folderId ? onClose() : onMove(target))}>
            Mover
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
