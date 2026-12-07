import {
  TRAY_DICE_SIDES,
  addDie,
  removeDie,
  trayDieCountsOf,
  type DiceTray,
} from '@/lib/dice-tray';
import { DieGlyph } from './die-glyph';
import { TrayDieTile } from './tray-die-tile';

export type TrayDiceGridProps = Readonly<{ tray: DiceTray; onTray: (tray: DiceTray) => void }>;

/** The seven die buttons of the tray (d4 … d%): a click adds one, the gold count says how many
 *  are on the tray (read from its text, so typed dice count too) and the "−" takes one off.
 *
 *  Example: `<TrayDiceGrid tray={tray} onTray={setTray} />` */
export function TrayDiceGrid({ tray, onTray }: TrayDiceGridProps): React.JSX.Element {
  const counts = trayDieCountsOf(tray);
  return (
    <div role="group" aria-label="Dados" className="grid grid-cols-7 gap-1.5 pt-1.5">
      {TRAY_DICE_SIDES.map((sides) => (
        <DieCell
          key={sides}
          sides={sides}
          count={counts.get(sides) ?? 0}
          onAdd={() => onTray(addDie(tray, sides))}
          onRemove={() => onTray(removeDie(tray, sides))}
        />
      ))}
    </div>
  );
}

type DieCellProps = Readonly<{
  sides: number;
  count: number;
  onAdd: () => void;
  onRemove: () => void;
}>;

function DieCell({ sides, ...tile }: DieCellProps): React.JSX.Element {
  const label = sides === 100 ? 'd%' : `d${sides}`;
  return (
    <TrayDieTile name={`d${sides}`} {...tile}>
      <DieGlyph sides={sides} />
      <span className="text-[11px] font-bold">{label}</span>
    </TrayDieTile>
  );
}
