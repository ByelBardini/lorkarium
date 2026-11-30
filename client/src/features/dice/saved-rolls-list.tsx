import type { SavedRollDto, SavedRollFolderDto } from '@lorkarium/contracts';
import { FolderPlusIcon } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { TooltipProvider } from '@/components/ui/tooltip';
import { savedRollFailureMessage, savedRollProblemOf } from './dice-messages';
import { DeleteFolderDialog, FolderNameForm } from './saved-roll-folders';
import { savedRollShelvesOf } from './saved-roll-shelves';
import { SavedRollTags, type SavedRollTagActions } from './saved-roll-tags';
import { SavedRollFoldersTree } from './saved-roll-tree';
import { useSavedRollDrag } from './use-saved-roll-drag';
import type { SavedRollsView } from './use-saved-rolls';

type SavedRollOutcome = Parameters<typeof savedRollProblemOf>[0];

export type SavedRollsListProps = Readonly<{
  saved: SavedRollsView;
  /** Rolls the saved roll alone, labeled by its name. */
  onRoll: (roll: SavedRollDto) => void;
  rollDisabled: boolean;
  /** Sums the saved roll to the tray, its parts as named pieces. */
  onAddToTray: (roll: SavedRollDto) => void;
  /** Whether the saved roll still fits whole in the tray (10 parts at most). */
  fitsInTray: (roll: SavedRollDto) => boolean;
}>;

/** The viewer's saved rolls at this table: the folders first (subfolders inside them, up to five
 *  levels), closed until clicked, then the rolls out of any folder. Each roll is a tag: a click
 *  rolls it (name + formula, the whole formula in the tooltip), its "+" sums it to the tray, its
 *  folder icon moves it and its "×" asks before deleting. Rolls and folders also move by
 *  dragging them onto a folder, or onto the list's area to leave every folder. A roll past the
 *  plan's ceiling carries the lock (its name and pieces are read only; everything here stays).
 *
 *  Example: `<SavedRollsList saved={saved} onRoll={rollSaved} rollDisabled={false} onAddToTray={add} fitsInTray={fits} />` */
export function SavedRollsList(props: SavedRollsListProps): React.JSX.Element {
  const { saved } = props;
  const [doomed, setDoomed] = useState<SavedRollDto | null>(null);
  const [doomedFolder, setDoomedFolder] = useState<SavedRollFolderDto | null>(null);
  const [naming, setNaming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const report = async (pending: Promise<SavedRollOutcome>) => {
    setProblem(savedRollProblemOf(await pending));
  };
  const moveRoll = (rollId: string, folderId: string | null) => {
    const roll = saved.rolls?.find(({ id }) => id === rollId);
    if (roll && roll.folderId !== folderId) void report(saved.move(rollId, folderId));
  };
  const moveFolder = (folderId: string, parentId: string | null) =>
    void report(saved.moveFolder(folderId, parentId));
  const drag = useSavedRollDrag({
    folders: saved.folders,
    onMoveRoll: moveRoll,
    onMoveFolder: moveFolder,
  });
  const remove = (roll: SavedRollDto) => {
    setDoomed(null);
    void report(saved.remove(roll.id));
  };
  const removeFolder = (folder: SavedRollFolderDto) => {
    setDoomedFolder(null);
    void report(saved.removeFolder(folder.id));
  };
  const actions: SavedRollTagActions = {
    ...props,
    folders: saved.folders,
    drag,
    onDelete: setDoomed,
    onMove: (roll, folderId) => moveRoll(roll.id, folderId),
  };
  return (
    <section aria-labelledby="saved-rolls-title" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3
          id="saved-rolls-title"
          className="text-xs tracking-[0.12em] text-muted-foreground uppercase"
        >
          Rolagens salvas
        </h3>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Nova pasta"
          onClick={() => setNaming(true)}
          className="text-muted-foreground"
        >
          <FolderPlusIcon aria-hidden="true" />
        </Button>
      </div>
      {naming && (
        <FolderNameForm
          initialName=""
          submitLabel="Criar"
          onSubmit={(name) => saved.createFolder(name)}
          onDone={() => setNaming(false)}
        />
      )}
      <div
        {...drag.targetProps(null)}
        className={`flex flex-col gap-2.5 rounded-sm ${drag.isOver(null) ? 'bg-primary/10 outline-1 outline-primary' : ''}`}
      >
        <SavedRollsBody
          saved={saved}
          actions={actions}
          onDeleteFolder={setDoomedFolder}
          onMoveFolder={(folder, parentId) => moveFolder(folder.id, parentId)}
        />
      </div>
      {problem !== null && <p className="text-xs text-destructive-text">{problem}</p>}
      <DeleteSavedRollDialog roll={doomed} onCancel={() => setDoomed(null)} onConfirm={remove} />
      <DeleteFolderDialog
        folder={doomedFolder}
        onCancel={() => setDoomedFolder(null)}
        onConfirm={removeFolder}
      />
    </section>
  );
}

type BodyProps = Readonly<{
  saved: SavedRollsView;
  actions: SavedRollTagActions;
  onDeleteFolder: (folder: SavedRollFolderDto) => void;
  onMoveFolder: (folder: SavedRollFolderDto, parentId: string | null) => void;
}>;

function SavedRollsBody({ saved, actions, ...folderActions }: BodyProps): React.JSX.Element {
  if (saved.loadFailure !== null) {
    return (
      <p className="text-sm text-destructive-text">{savedRollFailureMessage(saved.loadFailure)}</p>
    );
  }
  if (saved.rolls === null) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (saved.rolls.length === 0 && saved.folders.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma rolagem salva. Monte uma e toque no marcador ao lado de Rolar.
      </p>
    );
  }
  const tree = savedRollShelvesOf(saved.folders, saved.rolls);
  return (
    <TooltipProvider>
      <SavedRollFoldersTree
        label="Pastas de rolagens"
        shelves={tree.roots}
        saved={saved}
        {...folderActions}
        {...actions}
      />
      <SavedRollTags label="Rolagens salvas" rolls={tree.loose} {...actions} />
    </TooltipProvider>
  );
}

type DeleteDialogProps = Readonly<{
  roll: SavedRollDto | null;
  onCancel: () => void;
  onConfirm: (roll: SavedRollDto) => void;
}>;

function DeleteSavedRollDialog({
  roll,
  onCancel,
  onConfirm,
}: DeleteDialogProps): React.JSX.Element {
  return (
    <AlertDialog open={roll !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Apagar “{roll?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            A rolagem salva some da sua lista nesta mesa. O histórico não muda.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">Cancelar</AlertDialogCancel>
          <Button size="lg" variant="destructive" onClick={() => roll && onConfirm(roll)}>
            Apagar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
