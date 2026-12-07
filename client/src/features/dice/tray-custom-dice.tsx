import type { CustomDieDto, CustomDieSymbolDto } from '@lorkarium/contracts';
import { Settings2Icon } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { FaceChip } from '@/features/custom-dice/face-chip';
import {
  addCustomDieByCode,
  removeCustomDie,
  trayCustomCountsOf,
  type DiceTray,
} from '@/lib/dice-tray';
import { TrayDieTile } from './tray-die-tile';

export type TrayCustomDiceProps = Readonly<{
  dice: readonly CustomDieDto[];
  symbols: readonly CustomDieSymbolDto[];
  tray: DiceTray;
  onTray: (tray: DiceTray) => void;
  /** The page of the table's dice, for the master's "Gerenciar dados"; `null` for the others. */
  managePath: string | null;
}>;

/** "Dados da mesa", under the plain dice: one button per die of the table (a face of it, its
 *  `dCÓDIGO`), laid as the plain dice's tiles in the same grid of seven, so a narrow tab never
 *  wraps one die alone; the master's "Gerenciar dados". A table without dice shows no row.
 *
 *  Example: `<TrayCustomDice dice={catalog.dice} symbols={catalog.symbols} tray={tray} onTray={setTray} managePath={null} />` */
export function TrayCustomDice(props: TrayCustomDiceProps): React.JSX.Element | null {
  const titleId = useId();
  if (props.dice.length === 0) return null;
  const counts = trayCustomCountsOf(props.tray);
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-1">
      <div className="flex min-h-8 items-center">
        <span
          id={titleId}
          className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase"
        >
          Dados da mesa
        </span>
        {props.managePath !== null && <ManageButton path={props.managePath} />}
      </div>
      <div className="grid grid-cols-7 gap-1.5 pt-1.5">
        {props.dice.map((die) => (
          <CustomDieCell
            key={die.code}
            die={die}
            symbols={props.symbols}
            count={counts.get(die.code.toLowerCase()) ?? 0}
            onAdd={() => props.onTray(addCustomDieByCode(props.tray, die.code))}
            onRemove={() => props.onTray(removeCustomDie(props.tray, die.code))}
          />
        ))}
      </div>
    </div>
  );
}

function ManageButton({ path }: Readonly<{ path: string }>): React.JSX.Element {
  const navigate = useNavigate();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="ml-auto text-muted-foreground"
      onClick={() => void navigate(path)}
    >
      <Settings2Icon aria-hidden="true" />
      Gerenciar dados
    </Button>
  );
}

type CustomDieCellProps = Readonly<{
  die: CustomDieDto;
  symbols: readonly CustomDieSymbolDto[];
  count: number;
  onAdd: () => void;
  onRemove: () => void;
}>;

// The last face stands for the die: on the Lork dice it is the strongest one.
function CustomDieCell({ die, symbols, ...tile }: CustomDieCellProps): React.JSX.Element {
  const face = die.faces[die.faces.length - 1];
  return (
    <TrayDieTile name={die.name} {...tile}>
      {face !== undefined && <FaceChip face={face} symbols={symbols} size="sm" />}
      <span
        className="max-w-full truncate px-1 font-mono text-[11px] font-bold"
        title={`d${die.code}`}
      >
        d{die.code}
      </span>
    </TrayDieTile>
  );
}
