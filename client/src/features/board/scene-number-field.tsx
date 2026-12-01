import { useId } from 'react';
import { FormField } from '@/components/form-field';
import { Input } from '@/components/ui/input';
import { decimalText, digitsOnly } from '@/lib/numeric-text';

export type SceneNumberKind = 'numeric' | 'decimal';

// Text, not type="number": no spinner arrows, and what is typed is filtered to a number as it goes.
const KEEP: Readonly<Record<SceneNumberKind, (typed: string) => string>> = {
  numeric: digitsOnly,
  decimal: decimalText,
};

export type SceneNumberFieldProps = Readonly<{
  label: string;
  value: string;
  error: string | undefined;
  kind: SceneNumberKind;
  onChange: (value: string) => void;
}>;

/** A number of "Configurar cena" as a text field: whole (`numeric`) or with a comma (`decimal`),
 *  the error tied by `aria-describedby`.
 *
 *  Example: `<SceneNumberField label="Largura (casas)" kind="numeric" value={form.widthCells} error={errors.widthCells} onChange={setWidth} />` */
export function SceneNumberField(props: SceneNumberFieldProps): React.JSX.Element {
  const { label, value, error, kind, onChange } = props;
  const id = useId();
  return (
    <FormField id={id} label={label} error={error}>
      <Input
        id={id}
        type="text"
        inputMode={kind}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(KEEP[kind](event.target.value))}
      />
    </FormField>
  );
}
