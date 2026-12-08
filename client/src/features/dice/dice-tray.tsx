import type { CustomDieDto, CustomDieSymbolDto } from '@lorkarium/contracts';
import type { CustomDieResolver } from '@lorkarium/game-core';
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import { SegmentField, type SegmentOption } from '@/components/segment-field';
import {
  appliedModeOf,
  chooseMode,
  clearTray,
  isTrayRollable,
  toRollParts,
  trayAdvantageBlockOf,
  trayLabelOf,
  withTray,
  type DiceRollMode,
  type DiceTray,
  type TrayChoice,
} from '@/lib/dice-tray';
import { advantageHintOf, modeHintOf } from './dice-messages';
import { FormulaField } from './formula-field';
import { TrayActions } from './tray-actions';
import { TrayAdjusters } from './tray-adjusters';
import { TrayCustomDice } from './tray-custom-dice';
import { TrayDiceGrid } from './tray-dice-grid';
import type { DiceRoller } from './use-dice-roller';
import type { SavedRollsView } from './use-saved-rolls';

/** The table's dice as the tray needs them: the row's buttons and the reader of their codes
 *  (`undefined` until the catalog loads: the server then judges the codes). */
export type TrayTableDice = Readonly<{
  dice: readonly CustomDieDto[];
  symbols: readonly CustomDieSymbolDto[];
  resolve: CustomDieResolver | undefined;
  /** The page of the table's dice, for the master; `null` for the others. */
  managePath: string | null;
}>;

export type DiceTrayEditorProps = Readonly<{
  choice: TrayChoice;
  onChoice: (choice: TrayChoice) => void;
  roller: DiceRoller;
  saved: SavedRollsView;
  tableDice: TrayTableDice;
}>;

/** "Montar rolagem": the dice by click with their count, the table's dice, the modifier and any die, the mode,
 *  "Fórmula" (its comment is the roll's label), "Quem vê", the preview, "Rolar" and the bookmark. A roll the server took empties
 *  the tray and puts the mode back on Normal ("Quem vê" stays).
 *
 *  Example: `<DiceTrayEditor choice={choice} onChoice={setChoice} roller={roller} saved={saved} tableDice={tableDice} />` */
export function DiceTrayEditor(props: DiceTrayEditorProps): React.JSX.Element {
  const { choice, onChoice, roller, tableDice } = props;
  const { tray } = choice;
  const setTray = (next: DiceTray) => onChoice(withTray(choice, next));
  const roll = () => void rollTray(choice, onChoice, roller, tableDice.resolve);
  return (
    <section aria-label="Montar rolagem" className="flex flex-col gap-4">
      <TrayDiceGrid tray={tray} onTray={setTray} />
      <TrayCustomDice
        dice={tableDice.dice}
        symbols={tableDice.symbols}
        tray={tray}
        onTray={setTray}
        managePath={tableDice.managePath}
      />
      <TrayAdjusters tray={tray} onTray={setTray} />
      <ModeField choice={choice} onChoice={onChoice} />
      <FormulaField tray={tray} onTray={setTray} onEnter={roll} resolve={tableDice.resolve} />
      <TrayActions {...props} onRoll={roll} resolve={tableDice.resolve} />
    </section>
  );
}

async function rollTray(
  choice: TrayChoice,
  onChoice: (choice: TrayChoice) => void,
  roller: DiceRoller,
  resolve: CustomDieResolver | undefined,
): Promise<void> {
  const parts = toRollParts(choice.tray, appliedModeOf(choice));
  if (parts === null || !isTrayRollable(choice.tray, resolve) || roller.busy) return;
  const visibility = choice.secret ? 'masters' : 'public';
  const ok = await roller.roll({ label: trayLabelOf(choice.tray), parts, visibility });
  if (ok) onChoice(clearTray(choice));
}

type ChoiceProps = Readonly<{ choice: TrayChoice; onChoice: (choice: TrayChoice) => void }>;

const MODE_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  {
    value: 'advantage',
    label: 'Vantagem',
    mark: <ArrowUpIcon aria-hidden="true" className="size-3.5" />,
  },
  {
    value: 'disadvantage',
    label: 'Desvantagem',
    mark: <ArrowDownIcon aria-hidden="true" className="size-3.5" />,
  },
] as const satisfies readonly SegmentOption<DiceRollMode>[];

// Without dice the mode stays free: choosing it puts the d20 (`chooseMode`).
function ModeField({ choice, onChoice }: ChoiceProps): React.JSX.Element {
  const block = trayAdvantageBlockOf(choice.tray);
  const blocked = block !== null && block !== 'no-dice';
  const applied = appliedModeOf(choice);
  const options = MODE_OPTIONS.map((option) => ({
    ...option,
    disabled: blocked && option.value !== 'normal',
  }));
  return (
    <SegmentField
      legend="Modo da rolagem"
      compact
      fill
      value={applied}
      options={options}
      hint={advantageHintOf(block) ?? modeHintOf(applied) ?? undefined}
      onChange={(mode) => onChoice(chooseMode(choice, mode))}
    />
  );
}
