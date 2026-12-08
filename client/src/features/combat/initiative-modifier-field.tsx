import { initiativeExpressionOf } from '@lorkarium/game-core';
import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type InitiativeModifierFieldProps = Readonly<{
  /** The entry it rolls for: "Modificador de iniciativa de Kael". */
  name: string;
  /** The table's formula, shown before the field ("1d20 +"). */
  formula: string;
  value: string;
  /** Why the last try was refused (here or by the server); `null` shows the preview instead. */
  problem: string | null;
  disabled: boolean;
  onChange: (text: string) => void;
}>;

/** "1d20 +" and the modifier a player adds (a number or dice, "5+1d6"), with what will be rolled
 *  under it ("Rola 1d20+5+1d6") or why it was refused. Inside a `form`: Enter submits.
 *
 *  Example: `<InitiativeModifierField name="Kael" formula="1d20" value={text} problem={null} disabled={false} onChange={setText} />` */
export function InitiativeModifierField(props: InitiativeModifierFieldProps): React.JSX.Element {
  const { name, formula, value, problem, disabled, onChange } = props;
  const hintId = useId();
  const hint = problem ?? previewOf(formula, value);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="shrink-0 font-mono text-sm text-muted-foreground">{formula} +</span>
        <Input
          aria-label={`Modificador de iniciativa de ${name}`}
          aria-invalid={problem !== null || undefined}
          aria-describedby={hint ? hintId : undefined}
          value={value}
          placeholder="0"
          autoComplete="off"
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 min-w-0 flex-1 font-mono text-sm"
        />
      </div>
      {hint && (
        <p
          id={hintId}
          className={cn('text-xs', problem ? 'text-destructive-text' : 'text-muted-foreground')}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

// An unreadable modifier shows nothing while it is typed: the refusal comes on submit.
function previewOf(formula: string, modifier: string): string | null {
  try {
    return `Rola ${initiativeExpressionOf(formula, modifier)}`;
  } catch {
    return null;
  }
}
