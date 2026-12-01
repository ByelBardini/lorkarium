import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

export type SwitchFieldProps = Readonly<{
  label: string;
  /** A line under the label, read as the switch's description. */
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}>;

/** One on/off setting in a form: label and hint on the left, the switch on the right, at the top
 *  of the line. Use it where a checkbox would turn a setting on or off.
 *
 *  Example: `<SwitchField label="Grid visível" checked={form.showGrid} onCheckedChange={setShowGrid} />` */
export function SwitchField(props: SwitchFieldProps): React.JSX.Element {
  const id = useId();
  const hintId = props.hint ? `${id}-hint` : undefined;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={id} className="text-sm text-label">
          {props.label}
        </Label>
        {props.hint && (
          <p id={hintId} className="text-xs text-muted-foreground">
            {props.hint}
          </p>
        )}
      </div>
      <Switch
        id={id}
        checked={props.checked}
        disabled={props.disabled}
        onCheckedChange={props.onCheckedChange}
        aria-describedby={hintId}
      />
    </div>
  );
}
