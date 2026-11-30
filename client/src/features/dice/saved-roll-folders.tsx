import {
  SAVED_ROLL_FOLDER_DEPTH_MAX,
  SAVED_ROLL_NAME_MAX_LENGTH,
  type SavedRollFolderDto,
} from '@lorkarium/contracts';
import { ChevronRightIcon, FolderIcon, FolderPlusIcon, PencilIcon, XIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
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
import { Input } from '@/components/ui/input';
import type { SavedRollsResult } from '@/services/saved-rolls-api';
import { savedRollFailureMessage } from './dice-messages';

export type FolderNameFormProps = Readonly<{
  initialName: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<SavedRollsResult<SavedRollFolderDto>>;
  onDone: () => void;
}>;

/** The line that names a folder, new or renamed. Enter saves, Esc or "×" closes; the server's
 *  refusal stays under the field.
 *
 *  Example: `<FolderNameForm initialName="" submitLabel="Criar" onSubmit={saved.createFolder} onDone={close} />` */
export function FolderNameForm(props: FolderNameFormProps): React.JSX.Element {
  const { onDone } = props;
  const id = useId();
  const [name, setName] = useState(props.initialName);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await props.onSubmit(name.trim());
    if (result.ok) return onDone();
    setProblem(savedRollFailureMessage(result.failure));
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <Input
          autoFocus
          aria-label="Nome da pasta"
          value={name}
          maxLength={SAVED_ROLL_NAME_MAX_LENGTH}
          aria-invalid={problem !== null}
          aria-describedby={problem === null ? undefined : `${id}-error`}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && onDone()}
          className="h-8 text-sm"
        />
        <Button type="submit" size="sm" disabled={name.trim() === ''}>
          {props.submitLabel}
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Cancelar" onClick={onDone}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {problem !== null && (
        <p id={`${id}-error`} className="text-xs text-destructive-text">
          {problem}
        </p>
      )}
    </form>
  );
}

export type SavedRollFolderRowProps = Readonly<{
  folder: SavedRollFolderDto;
  /** A root folder is 1; at `SAVED_ROLL_FOLDER_DEPTH_MAX` it takes no subfolder. */
  depth: number;
  rollCount: number;
  onRename: (name: string) => Promise<SavedRollsResult<SavedRollFolderDto>>;
  onCreateSubfolder: (name: string) => Promise<SavedRollsResult<SavedRollFolderDto>>;
  onDelete: () => void;
  /** The move menu, the keyboard's way to do what dragging the folder does. */
  moveMenu: ReactNode;
  /** The drag source and drop target props of the folder, and whether a drop is on it now. */
  dragProps: Readonly<Record<string, unknown>>;
  dropProps: Readonly<Record<string, unknown>>;
  dropping: boolean;
  /** The subfolders and the rolls inside, shown only while the folder is open. */
  children: ReactNode;
}>;

/** One folder of saved rolls: starts closed, and a click on its name opens what is inside. It
 *  can be dragged onto another folder, and takes rolls and folders dropped on it.
 *
 *  Example: `<SavedRollFolderRow folder={magias} depth={1} rollCount={2} … >{inside}</SavedRollFolderRow>` */
export function SavedRollFolderRow(props: SavedRollFolderRowProps): React.JSX.Element {
  const { folder } = props;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<'rename' | 'subfolder' | null>(null);
  if (editing === 'rename') {
    return (
      <li>
        <FolderNameForm
          initialName={folder.name}
          submitLabel="Salvar"
          onSubmit={props.onRename}
          onDone={() => setEditing(null)}
        />
      </li>
    );
  }
  const startSubfolder = () => {
    setOpen(true);
    setEditing('subfolder');
  };
  return (
    <li
      {...props.dropProps}
      className={`flex flex-col gap-1.5 rounded-sm ${props.dropping ? 'bg-primary/10 outline-1 outline-primary' : ''}`}
    >
      <FolderHeader {...props} open={open} onToggle={() => setOpen(!open)}>
        {props.depth < SAVED_ROLL_FOLDER_DEPTH_MAX && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Nova subpasta em ${folder.name}`}
            onClick={startSubfolder}
            className="text-muted-foreground"
          >
            <FolderPlusIcon aria-hidden="true" />
          </Button>
        )}
        {props.moveMenu}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Renomear pasta ${folder.name}`}
          onClick={() => setEditing('rename')}
          className="text-muted-foreground"
        >
          <PencilIcon aria-hidden="true" />
        </Button>
      </FolderHeader>
      {open && (
        <div className="flex flex-col gap-1.5 pl-5">
          {editing === 'subfolder' && (
            <FolderNameForm
              initialName=""
              submitLabel="Criar"
              onSubmit={props.onCreateSubfolder}
              onDone={() => setEditing(null)}
            />
          )}
          {props.children}
        </div>
      )}
    </li>
  );
}

type FolderHeaderProps = SavedRollFolderRowProps &
  Readonly<{ open: boolean; onToggle: () => void; children: ReactNode }>;

function FolderHeader(props: FolderHeaderProps): React.JSX.Element {
  const { folder, rollCount, open } = props;
  return (
    <div
      {...props.dragProps}
      className="flex cursor-grab items-center gap-0.5 active:cursor-grabbing"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Pasta ${folder.name}, ${rollCount} ${rollCount === 1 ? 'rolagem' : 'rolagens'}`}
        onClick={props.onToggle}
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm py-1 text-left text-sm font-medium text-foreground outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ChevronRightIcon
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
        />
        <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{folder.name}</span>
        <span className="text-xs font-normal text-muted-foreground">{rollCount}</span>
      </button>
      {props.children}
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Apagar pasta ${folder.name}`}
        onClick={props.onDelete}
        className="text-muted-foreground hover:text-destructive-text"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

export type DeleteFolderDialogProps = Readonly<{
  folder: SavedRollFolderDto | null;
  onCancel: () => void;
  onConfirm: (folder: SavedRollFolderDto) => void;
}>;

/** Asks before deleting a folder, saying its subfolders and rolls go up a level.
 *
 *  Example: `<DeleteFolderDialog folder={doomed} onCancel={close} onConfirm={remove} />` */
export function DeleteFolderDialog(props: DeleteFolderDialogProps): React.JSX.Element {
  const { folder, onCancel, onConfirm } = props;
  return (
    <AlertDialog open={folder !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Apagar a pasta “{folder?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            As subpastas e rolagens dela não são apagadas:{' '}
            {folder?.parentId ? 'sobem para a pasta de cima.' : 'ficam fora de pastas.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">Cancelar</AlertDialogCancel>
          <Button size="lg" variant="destructive" onClick={() => folder && onConfirm(folder)}>
            Apagar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
