import type { SheetSummaryDto, TokenDto } from '@lorkarium/contracts';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { RELEASE_FROM_TOKEN, SHEET_GROUP_TITLE } from './sheet-messages';
import { NewSheetSection, OpenSheetItem, SheetVisibilitySection } from './sheet-menu-parts';
import { useSheetRoom, type SheetRoom } from './sheet-room-context';
import { sheetsOwnerOf, useTokenSheets } from './use-token-sheets';

type SheetToken = Pick<TokenDto, 'id' | 'characterId'>;

export type TokenSheetItemsProps = Readonly<{
  token: SheetToken;
  /** The token's name: a sheet made here is named "<template> · <name>". */
  name: string;
  /** The master makes, shows and takes sheets; anyone who may read one opens it. */
  isMaster: boolean;
}>;

/** The "Ficha ▸" of a token's menu — a linked token's sheets are its character's. Inside it, the
 *  reader's "Abrir ficha" (or the sheets by name); the master's sections "Nova ficha" (held by the
 *  token clicked; the server puts it on the character of a linked one) and "Quem vê a ficha" and
 *  "Tirar do token", or a submenu per sheet when there are several. Nothing outside a room, while
 *  the sheets are read, or with nothing for this viewer.
 *
 *  Example: `<TokenSheetItems token={goblin} name={goblin.name} isMaster />` */
export function TokenSheetItems(props: TokenSheetItemsProps): React.JSX.Element | null {
  const room = useSheetRoom();
  const read = useTokenSheets(room, sheetsOwnerOf(props.token));
  if (!room || read.status === 'loading') return null;
  if (!props.isMaster && read.sheets.length === 0) return null;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{SHEET_GROUP_TITLE}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {props.isMaster ? (
          <MasterSheetItems {...props} room={room} sheets={read.sheets} />
        ) : (
          <ReaderSheetItems room={room} sheets={read.sheets} />
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

type SheetsProps = Readonly<{ room: SheetRoom; sheets: readonly SheetSummaryDto[] }>;

// One sheet: "Abrir ficha"; several: one item per name, each opening its sheet.
function ReaderSheetItems({ room, sheets }: SheetsProps): React.JSX.Element {
  const [only] = sheets;
  if (only && sheets.length === 1) return <OpenSheetItem room={room} sheet={only} />;
  return (
    <>
      {sheets.map((sheet) => (
        <DropdownMenuItem key={sheet.id} onSelect={() => room.actions.open(sheet)}>
          {sheet.name}
        </DropdownMenuItem>
      ))}
    </>
  );
}

type MasterProps = SheetsProps & TokenSheetItemsProps;

// One sheet: its items flat around "Nova ficha"; several: a submenu per sheet, then "Nova ficha".
function MasterSheetItems(props: MasterProps): React.JSX.Element {
  const { room, sheets } = props;
  const newSheet = (
    <NewSheetSection
      room={room}
      holder={{ tokenId: props.token.id }}
      holderName={props.name}
      npc={props.token.characterId === null}
    />
  );
  const [only] = sheets;
  if (only && sheets.length === 1)
    return <OneSheetItems room={room} sheet={only} newSheet={newSheet} />;
  return (
    <>
      {sheets.map((sheet) => (
        <SheetSubmenu key={sheet.id} room={room} sheet={sheet} />
      ))}
      {sheets.length > 0 && <DropdownMenuSeparator />}
      {newSheet}
    </>
  );
}

type SheetProps = Readonly<{ room: SheetRoom; sheet: SheetSummaryDto }>;

function OneSheetItems({
  room,
  sheet,
  newSheet,
}: SheetProps & Readonly<{ newSheet: React.JSX.Element }>): React.JSX.Element {
  return (
    <>
      <OpenSheetItem room={room} sheet={sheet} />
      <DropdownMenuSeparator />
      {newSheet}
      <ManageSheetItems room={room} sheet={sheet} />
    </>
  );
}

function SheetSubmenu({ room, sheet }: SheetProps): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{sheet.name}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <OpenSheetItem room={room} sheet={sheet} />
        <ManageSheetItems room={room} sheet={sheet} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

// "Quem vê a ficha" and "Tirar do token", each after a separator.
function ManageSheetItems({ room, sheet }: SheetProps): React.JSX.Element {
  return (
    <>
      <DropdownMenuSeparator />
      <SheetVisibilitySection room={room} sheet={sheet} />
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => room.actions.give(sheet, null)}>
        {RELEASE_FROM_TOKEN}
      </DropdownMenuItem>
    </>
  );
}
