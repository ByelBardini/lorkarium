import { DicesIcon, LoaderCircleIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { InitiativeModifierField } from './initiative-modifier-field';
import { initiativeModifierProblemOf } from './initiative-modifier-problem';

export type InitiativeRollButtonProps = Readonly<{
  /** The entry's label: "Rolar iniciativa de Kael". */
  name: string;
  formula: string;
  disabled: boolean;
  /** Sends the trimmed modifier; answers the refusal to show, or `null` once confirmed. */
  onRoll: (modifier: string) => Promise<string | null>;
}>;

/** The dice of a tracker row: opens "1d20 +" and the modifier, and "Rolar". Enter rolls, Esc
 *  closes; an unreadable modifier is refused here, before anything is sent; a confirmed roll
 *  closes it and a refused one keeps what was typed, with why.
 *
 *  Example: `<InitiativeRollButton name="Kael" formula="1d20" disabled={false} onRoll={roll} />` */
export function InitiativeRollButton(props: InitiativeRollButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const label = `Rolar iniciativa de ${props.name}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={props.disabled}
        >
          <DicesIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className="w-64">
        <RollForm {...props} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

type RollFormProps = InitiativeRollButtonProps & Readonly<{ onDone: () => void }>;

function RollForm({ name, formula, onRoll, onDone }: RollFormProps): React.JSX.Element {
  const [modifier, setModifier] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [rolling, setRolling] = useState(false);
  const roll = async (): Promise<void> => {
    const refused = initiativeModifierProblemOf(formula, modifier);
    if (refused) return setProblem(refused);
    setRolling(true);
    const refusal = await onRoll(modifier.trim());
    setRolling(false);
    if (refusal === null) return onDone();
    setProblem(refusal);
  };
  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!rolling) void roll();
      }}
    >
      <InitiativeModifierField
        name={name}
        formula={formula}
        value={modifier}
        problem={problem}
        disabled={rolling}
        onChange={(text) => {
          setModifier(text);
          setProblem(null);
        }}
      />
      <Button type="submit" className="self-end" disabled={rolling} aria-busy={rolling}>
        {rolling ? (
          <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
        ) : (
          <DicesIcon aria-hidden="true" />
        )}
        Rolar
      </Button>
    </form>
  );
}
