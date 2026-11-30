import type { SavedRollDto, SavedRollFolderDto } from '@lorkarium/contracts';
import { FolderInputIcon, PlusIcon, XIcon } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PlanLockSeal } from '@/features/plans/plan-lock-seal';
import { usePlanLock } from '@/features/plans/use-plan-limits';
import { folderChoicesOf } from './saved-roll-shelves';
import type { SavedRollDrag } from './use-saved-roll-drag';

/** What every tag can do with its roll. */
export type SavedRollTagActions = Readonly<{
  /** Rolls the saved roll alone, labeled by its name. */
  onRoll: (roll: SavedRollDto) => void;
  rollDisabled: boolean;
  /** Sums the saved roll to the tray, its parts as named pieces. */
  onAddToTray: (roll: SavedRollDto) => void;
  /** Whether the saved roll still fits whole in the tray (10 parts at most). */
  fitsInTray: (roll: SavedRollDto) => boolean;
  onDelete: (roll: SavedRollDto) => void;
  onMove: (roll: SavedRollDto, folderId: string | null) => void;
  folders: readonly SavedRollFolderDto[];
  drag: SavedRollDrag;
}>;

export type SavedRollTagsProps = SavedRollTagActions &
  Readonly<{ label: string; rolls: readonly SavedRollDto[] }>;

/** The rolls of one shelf (a folder, or out of any) as tags; nothing when the shelf is empty.
 *
 *  Example: `<SavedRollTags label="Rolagens em Magias" rolls={shelf.rolls} {...actions} />` */
export function SavedRollTags({
  label,
  rolls,
  ...actions
}: SavedRollTagsProps): React.JSX.Element | null {
  if (rolls.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1.5">
      {rolls.map((roll) => (
        <SavedRollTag key={roll.id} roll={roll} {...actions} />
      ))}
    </ul>
  );
}

type TagProps = SavedRollTagActions & Readonly<{ roll: SavedRollDto }>;

function SavedRollTag(props: TagProps) {
  const { roll, onRoll, onDelete, rollDisabled, onAddToTray, fitsInTray, drag, ...move } = props;
  const formula = roll.parts.map((part) => part.expression).join(' + ');
  const lock = usePlanLock('savedRolls', roll);
  return (
    <li
      {...drag.sourceProps({ kind: 'roll', id: roll.id }, roll.name)}
      className="flex max-w-full cursor-grab items-center rounded-sm border border-input bg-card transition-colors hover:border-primary active:cursor-grabbing motion-reduce:transition-none"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Rolar ${roll.name}`}
            disabled={rollDisabled}
            onClick={() => onRoll(roll)}
            className="flex min-w-0 items-center gap-1.5 rounded-sm py-1.5 pr-1 pl-2.5 text-sm font-medium text-foreground outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
          >
            <span className="truncate">{roll.name}</span>
            <span className="truncate font-mono text-xs font-normal text-muted-foreground">
              {formula}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent>{formula}</TooltipContent>
      </Tooltip>
      <PlanLockSeal gate={lock} className="px-0.5 [&_svg]:size-3.5" />
      <AddToTrayButton roll={roll} fits={fitsInTray(roll)} onAdd={() => onAddToTray(roll)} />
      <MoveRollMenu roll={roll} {...move} />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Apagar ${roll.name}`}
        onClick={() => onDelete(roll)}
        className="mr-0.5 text-muted-foreground hover:text-destructive-text"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </li>
  );
}

type AddToTrayProps = Readonly<{ roll: SavedRollDto; fits: boolean; onAdd: () => void }>;

// A sibling of the tag's button, like the "×": the main click keeps rolling at once.
function AddToTrayButton({ roll, fits, onAdd }: AddToTrayProps): React.JSX.Element {
  const reasonId = useId();
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Adicionar ${roll.name} à rolagem`}
        aria-describedby={fits ? undefined : reasonId}
        title={fits ? undefined : TRAY_FULL_REASON}
        disabled={!fits}
        onClick={onAdd}
        className="text-muted-foreground hover:text-primary"
      >
        <PlusIcon aria-hidden="true" />
      </Button>
      {!fits && (
        <span id={reasonId} className="sr-only">
          {TRAY_FULL_REASON}
        </span>
      )}
    </>
  );
}

const TRAY_FULL_REASON = 'Até 10 partes por rolagem.';

type MoveMenuProps = Pick<SavedRollTagActions, 'folders' | 'onMove'> &
  Readonly<{ roll: SavedRollDto }>;

// The keyboard's way to move a roll; dragging the tag does the same.
function MoveRollMenu({ roll, folders, onMove }: MoveMenuProps): React.JSX.Element | null {
  if (folders.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Mover ${roll.name}`}
          className="text-muted-foreground"
        >
          <FolderInputIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem disabled={roll.folderId === null} onSelect={() => onMove(roll, null)}>
          Sem pasta
        </DropdownMenuItem>
        {folderChoicesOf(folders).map(({ folder, depth }) => (
          <DropdownMenuItem
            key={folder.id}
            disabled={roll.folderId === folder.id}
            onSelect={() => onMove(roll, folder.id)}
            style={{ paddingLeft: `${depth * 0.75}rem` }}
          >
            {folder.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
