import { useId } from 'react';
import { FormField } from '@/components/form-field';
import { SwitchField } from '@/components/switch-field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { FREE_MOVEMENT_HINT, unitOptionsOf, type GridForm, type GridFormErrors } from './grid-form';
import { SceneNumberField } from './scene-number-field';

export type SceneGridFieldsProps = Readonly<{
  form: GridForm;
  errors: GridFormErrors;
  /** The grid is past the owner's plan. The `fieldset` turns the inputs off; the slider and the
   *  select are Radix parts that do not read it. */
  disabled: boolean;
  onChange: (form: GridForm) => void;
}>;

/** The "Grid" tab: distance of a cell and its unit, the opacity, "Grid visível" and "Movimento
 *  livre".
 *
 *  Example: `<SceneGridFields form={form} errors={errors} disabled={false} onChange={change} />` */
export function SceneGridFields(props: SceneGridFieldsProps): React.JSX.Element {
  const { form, errors, disabled, onChange } = props;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <SceneNumberField
          label="Distância de uma casa"
          kind="decimal"
          value={form.cellDistance}
          error={errors.cellDistance}
          onChange={(cellDistance) => onChange({ ...form, cellDistance })}
        />
        <UnitField
          value={form.cellUnit}
          error={errors.cellUnit}
          disabled={disabled}
          onChange={(cellUnit) => onChange({ ...form, cellUnit })}
        />
      </div>
      <OpacityField
        value={form.gridOpacity}
        disabled={disabled}
        onChange={(gridOpacity) => onChange({ ...form, gridOpacity })}
      />
      <SwitchField
        label="Grid visível"
        checked={form.gridVisible}
        disabled={disabled}
        onCheckedChange={(gridVisible) => onChange({ ...form, gridVisible })}
      />
      <SwitchField
        label="Movimento livre"
        hint={FREE_MOVEMENT_HINT}
        checked={form.freeMovement}
        disabled={disabled}
        onCheckedChange={(freeMovement) => onChange({ ...form, freeMovement })}
      />
    </div>
  );
}

type UnitFieldProps = Readonly<{
  value: string;
  error: string | undefined;
  disabled: boolean;
  onChange: (unit: string) => void;
}>;

function UnitField({ value, error, disabled, onChange }: UnitFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <FormField id={id} label="Unidade" error={error}>
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {unitOptionsOf(value).map((unit) => (
            <SelectItem key={unit} value={unit}>
              {unit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

type OpacityFieldProps = Readonly<{
  value: string;
  disabled: boolean;
  onChange: (opacity: string) => void;
}>;

// Step 1 keeps any opacity already saved; the form holds it as text like the other numbers.
function OpacityField({ value, disabled, onChange }: OpacityFieldProps): React.JSX.Element {
  const id = useId();
  const percent = Number(value) || 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <span id={`${id}-label`} className="text-sm text-label">
          Opacidade do grid
        </span>
        <span aria-hidden="true" className="text-sm text-foreground tabular-nums">
          {percent}%
        </span>
      </div>
      <Slider
        aria-labelledby={`${id}-label`}
        aria-valuetext={`${percent}%`}
        min={0}
        max={100}
        step={1}
        value={[percent]}
        disabled={disabled}
        onValueChange={([next]) => next !== undefined && onChange(String(next))}
      />
    </div>
  );
}
