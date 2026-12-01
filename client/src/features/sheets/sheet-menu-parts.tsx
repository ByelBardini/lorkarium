import type { SheetHolderDto, SheetSummaryDto } from '@lorkarium/contracts';
import { sheetVisibilityDto } from '@lorkarium/contracts';
import { ScrollTextIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OPEN_GATE, countGate } from '@/features/plans/plan-gate';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import {
  GIVE_SPARE_SHEET,
  NEW_SHEET,
  NO_SHEET_TEMPLATES,
  NO_SPARE_SHEETS,
  OPEN_SHEET,
  SHEET_VISIBILITY_LABEL,
  SHEET_VISIBILITY_TITLE,
  defaultSheetName,
} from './sheet-messages';
import type { SheetRoom } from './sheet-room-context';
import { useSheetLibrary } from './use-token-sheets';

type SheetProps = Readonly<{ room: SheetRoom; sheet: SheetSummaryDto }>;

/** "Abrir ficha" of one sheet. Example: `<OpenSheetItem room={room} sheet={sheet} />` */
export function OpenSheetItem({ room, sheet }: SheetProps): React.JSX.Element {
  return (
    <DropdownMenuItem onSelect={() => room.actions.open(sheet)}>{OPEN_SHEET}</DropdownMenuItem>
  );
}

type NewSheetProps = Readonly<{
  room: SheetRoom;
  holder: SheetHolderDto;
  holderName: string;
  /** The sheet would be an NPC's (a token with no character): the table's plan counts it. */
  npc?: boolean;
}>;

/** The master's "Nova ficha ▸ <template>": a sheet named "<template> · <holder>" for `holder`.
 *
 *  Example: `<NewSheetItems room={room} holder={{ tokenId }} holderName="Goblin" />` */
export function NewSheetItems(props: NewSheetProps): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{NEW_SHEET}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <TemplateItems {...props} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The master's "Nova ficha" as a section of an open submenu: the label, then a template per item.
 *
 *  Example: `<NewSheetSection room={room} holder={{ tokenId }} holderName="Goblin" npc />` */
export function NewSheetSection(props: NewSheetProps): React.JSX.Element {
  return (
    <>
      <DropdownMenuLabel>{NEW_SHEET}</DropdownMenuLabel>
      <TemplateItems {...props} />
    </>
  );
}

// Mounted only while the submenu is open: the library is read then, not on every right click.
function TemplateItems({ room, holder, holderName, npc }: NewSheetProps): React.JSX.Element {
  const library = useSheetLibrary(room);
  const { table } = usePlanLimits();
  if (library === null) return <DropdownMenuItem disabled>Carregando modelos…</DropdownMenuItem>;
  if (library.templates.length === 0)
    return <DropdownMenuItem disabled>{NO_SHEET_TEMPLATES}</DropdownMenuItem>;
  const gate = npc ? countGate(table, 'npcSheets', library.npcSheetCount) : OPEN_GATE;
  if (!gate.open)
    return (
      <DropdownMenuItem disabled className="max-w-64 text-xs">
        {gate.hint}
      </DropdownMenuItem>
    );
  return (
    <>
      {library.templates.map((template) => (
        <DropdownMenuItem
          key={template.id}
          onSelect={() =>
            room.actions.create({
              templateId: template.id,
              name: defaultSheetName(template.name, holderName),
              holder,
            })
          }
        >
          {template.name}
        </DropdownMenuItem>
      ))}
    </>
  );
}

type GiveSpareProps = Readonly<{ room: SheetRoom; holder: SheetHolderDto }>;

/** The master's "Dar ficha existente ▸ <sheets nobody holds>".
 *
 *  Example: `<GiveSpareSheetItems room={room} holder={{ memberId: bia }} />` */
export function GiveSpareSheetItems(props: GiveSpareProps): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{GIVE_SPARE_SHEET}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <SpareItems {...props} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

function SpareItems({ room, holder }: GiveSpareProps): React.JSX.Element {
  const library = useSheetLibrary(room);
  if (library === null) return <DropdownMenuItem disabled>Carregando fichas…</DropdownMenuItem>;
  if (library.spareSheets.length === 0)
    return <DropdownMenuItem disabled>{NO_SPARE_SHEETS}</DropdownMenuItem>;
  return (
    <>
      {library.spareSheets.map((sheet) => (
        <DropdownMenuItem key={sheet.id} onSelect={() => room.actions.give(sheet, holder)}>
          {sheet.name}
        </DropdownMenuItem>
      ))}
    </>
  );
}

/** The master's "Quem vê a ficha" of one sheet as a section: the label, then a radio of its
 *  visibility (picking the one it has sends nothing).
 *
 *  Example: `<SheetVisibilitySection room={room} sheet={sheet} />` */
export function SheetVisibilitySection({ room, sheet }: SheetProps): React.JSX.Element {
  return (
    <>
      <DropdownMenuLabel>{SHEET_VISIBILITY_TITLE}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={sheet.visibility}>
        {sheetVisibilityDto.options.map((option) => (
          <DropdownMenuRadioItem
            key={option}
            value={option}
            onSelect={() =>
              option !== sheet.visibility && room.actions.setVisibility(sheet, option)
            }
          >
            {SHEET_VISIBILITY_LABEL[option]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

/** The sheet icon button of the "Na mesa" card. Example: `<SheetIconButton label="Abrir ficha de Lyra" />` */
export function SheetIconButton({
  label,
  ...rest
}: Readonly<{ label: string }> & React.ComponentProps<typeof Button>): React.JSX.Element {
  return (
    <Button {...rest} variant="ghost" size="icon-sm" aria-label={label} title={label}>
      <ScrollTextIcon aria-hidden="true" />
    </Button>
  );
}
