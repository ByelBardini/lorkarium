import type { SavedRollFolderDto } from '@lorkarium/contracts';
import { FolderInputIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SavedRollFolderRow } from './saved-roll-folders';
import { folderChoicesOf, type SavedRollShelf } from './saved-roll-shelves';
import { SavedRollTags, type SavedRollTagActions } from './saved-roll-tags';
import { canDropSavedRoll } from './use-saved-roll-drag';
import type { SavedRollsView } from './use-saved-rolls';

export type SavedRollFoldersTreeProps = SavedRollTagActions &
  Readonly<{
    label: string;
    shelves: readonly SavedRollShelf[];
    saved: Pick<SavedRollsView, 'renameFolder' | 'createFolder' | 'moveFolder'>;
    onDeleteFolder: (folder: SavedRollFolderDto) => void;
    onMoveFolder: (folder: SavedRollFolderDto, parentId: string | null) => void;
  }>;

/** One level of the folders of saved rolls: each folder holds its subfolders (this same list,
 *  one level down) and then its rolls.
 *
 *  Example: `<SavedRollFoldersTree label="Pastas de rolagens" shelves={tree.roots} … />` */
export function SavedRollFoldersTree(props: SavedRollFoldersTreeProps): React.JSX.Element | null {
  const { label, shelves, saved, onDeleteFolder, onMoveFolder, ...actions } = props;
  if (shelves.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-col gap-1">
      {shelves.map(({ folder, depth, children, rolls, rollCount }) => (
        <SavedRollFolderRow
          key={folder.id}
          folder={folder}
          depth={depth}
          rollCount={rollCount}
          onRename={(name) => saved.renameFolder(folder.id, name)}
          onCreateSubfolder={(name) => saved.createFolder(name, folder.id)}
          onDelete={() => onDeleteFolder(folder)}
          moveMenu={
            <MoveFolderMenu folder={folder} folders={actions.folders} onMove={onMoveFolder} />
          }
          dragProps={actions.drag.sourceProps({ kind: 'folder', id: folder.id }, folder.name)}
          dropProps={actions.drag.targetProps(folder.id)}
          dropping={actions.drag.isOver(folder.id)}
        >
          <SavedRollFoldersTree
            {...props}
            label={`Subpastas de ${folder.name}`}
            shelves={children}
          />
          <SavedRollTags label={`Rolagens em ${folder.name}`} rolls={rolls} {...actions} />
        </SavedRollFolderRow>
      ))}
    </ul>
  );
}

type MoveFolderMenuProps = Readonly<{
  folder: SavedRollFolderDto;
  folders: readonly SavedRollFolderDto[];
  onMove: (folder: SavedRollFolderDto, parentId: string | null) => void;
}>;

// Only the places the server would take: never inside itself, never past the levels.
function MoveFolderMenu({ folder, folders, onMove }: MoveFolderMenuProps): React.JSX.Element {
  const dragged = { kind: 'folder', id: folder.id } as const;
  const fits = (parentId: string | null) =>
    parentId !== folder.parentId && canDropSavedRoll(folders, dragged, parentId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Mover pasta ${folder.name}`}
          className="text-muted-foreground"
        >
          <FolderInputIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem disabled={!fits(null)} onSelect={() => onMove(folder, null)}>
          Fora de pastas
        </DropdownMenuItem>
        {folderChoicesOf(folders).map(({ folder: target, depth }) => (
          <DropdownMenuItem
            key={target.id}
            disabled={!fits(target.id)}
            onSelect={() => onMove(folder, target.id)}
            style={{ paddingLeft: `${depth * 0.75}rem` }}
          >
            {target.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
