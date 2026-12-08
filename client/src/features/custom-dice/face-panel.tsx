import {
  CUSTOM_DIE_LABEL_MAX_LENGTH,
  CUSTOM_DIE_SYMBOL_COUNT_MAX,
  type CustomDieFaceDto,
  type CustomDieOptionDto,
  type CustomDieSymbolDto,
} from '@lorkarium/contracts';
import { MinusIcon, PlusIcon } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { FormField } from '@/components/form-field';
import { ImagePicker } from '@/components/image-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { AssetsApi } from '@/services/assets-api';
import { cn } from '@/lib/utils';
import { optionOf, toggledSymbol, withCount, withMixed, withOption } from './die-form-draft';
import { FaceChip } from './face-chip';
import { SymbolSwatch } from './symbol-strip';

/** Where "Imagem" of a face sends the picture: the table's assets, as `die_face`. */
export type FaceImageTarget = Readonly<{ campaignId: string; assets: AssetsApi }>;

type FaceStripProps = Readonly<{
  faces: readonly CustomDieFaceDto[];
  symbols: readonly CustomDieSymbolDto[];
  selected: number;
  onSelect: (index: number) => void;
}>;

/** The faces side by side, large, as the die wears them: one is chosen (a radio group, the arrows
 *  move it) and the panel under it edits that one.
 *
 *  Example: `<FaceStrip faces={draft.faces} symbols={symbols} selected={0} onSelect={setSelected} />` */
export function FaceStrip({
  faces,
  symbols,
  selected,
  onSelect,
}: FaceStripProps): React.JSX.Element {
  const step = (event: KeyboardEvent<HTMLDivElement>): void => {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    onSelect((selected + delta + faces.length) % faces.length);
  };
  return (
    <div
      role="radiogroup"
      aria-label="Face em edição"
      onKeyDown={step}
      className="flex flex-wrap gap-2"
    >
      {faces.map((face, index) => (
        <button
          key={index}
          type="button"
          role="radio"
          aria-checked={index === selected}
          aria-label={`Face ${index + 1}`}
          tabIndex={index === selected ? 0 : -1}
          onClick={() => onSelect(index)}
          className={cn(
            'rounded-sm outline-offset-2',
            index === selected && 'outline-2 outline-primary',
          )}
        >
          <FaceChip face={face} symbols={symbols} size="lg" />
        </button>
      ))}
    </div>
  );
}

export type FacePanelProps = Readonly<{
  face: CustomDieFaceDto;
  index: number;
  symbols: readonly CustomDieSymbolDto[];
  images: FaceImageTarget;
  onChange: (face: CustomDieFaceDto) => void;
}>;

/** The chosen face: label, value and image on top, then what it gives ("Dá": the table's symbols
 *  as toggles, each pressed one with its count 1–9), the switch of its ×2 mark (only when some
 *  count passes 1), the "Face mista" switch and, mixed, what the other option gives ("Ou dá")
 *  with its own value.
 *
 *  Example: `<FacePanel key={selected} face={draft.faces[selected]} index={selected} symbols={symbols} images={images} onChange={setFace} />` */
export function FacePanel({
  face,
  index,
  symbols,
  images,
  onChange,
}: FacePanelProps): React.JSX.Element {
  const mixedId = useId();
  const mixed = face.options.length === 2;
  const setOption = (at: number) => (option: CustomDieOptionDto) =>
    onChange(withOption(face, at, option));
  return (
    <section
      aria-label={`Face ${index + 1}`}
      className="flex flex-col gap-5 rounded-sm bg-card p-4"
    >
      <FaceHead face={face} symbols={symbols} images={images} onChange={onChange} />
      <SymbolPicker
        legend="Dá"
        option={optionOf(face, 0)}
        symbols={symbols}
        onChange={setOption(0)}
      />
      <CountMarkSwitch face={face} onChange={onChange} />
      <div className="flex items-center gap-3">
        <Switch
          id={mixedId}
          checked={mixed}
          onCheckedChange={(on) => onChange(withMixed(face, on))}
        />
        <Label htmlFor={mixedId} className="text-sm">
          Face mista: quem rola escolhe entre duas opções
        </Label>
      </div>
      {mixed && (
        <>
          <SymbolPicker
            legend="Ou dá"
            option={optionOf(face, 1)}
            symbols={symbols}
            onChange={setOption(1)}
          />
          <ValueField
            label="Valor da outra opção"
            value={optionOf(face, 1).value}
            onChange={(value) => setOption(1)({ ...optionOf(face, 1), value })}
          />
        </>
      )}
    </section>
  );
}

type CountMarkSwitchProps = Readonly<{
  face: CustomDieFaceDto;
  onChange: (face: CustomDieFaceDto) => void;
}>;

// Off, the label alone says what the face is worth ("x2"); the count still counts.
function CountMarkSwitch({ face, onChange }: CountMarkSwitchProps): React.JSX.Element | null {
  const id = useId();
  const counts = face.options.flatMap((option) => option.symbols.map((entry) => entry.count));
  if (!counts.some((count) => count > 1)) return null;
  return (
    <div className="flex items-center gap-3">
      <Switch
        id={id}
        checked={face.hidesCount !== true}
        onCheckedChange={(on) => onChange({ ...face, hidesCount: !on })}
      />
      <Label htmlFor={id} className="text-sm">
        Mostrar a quantidade (×2) na face
      </Label>
    </div>
  );
}

type FaceHeadProps = Readonly<{
  face: CustomDieFaceDto;
  symbols: readonly CustomDieSymbolDto[];
  images: FaceImageTarget;
  onChange: (face: CustomDieFaceDto) => void;
}>;

function FaceHead({ face, symbols, images, onChange }: FaceHeadProps): React.JSX.Element {
  const labelId = useId();
  const first = optionOf(face, 0);
  return (
    <div className="flex flex-wrap items-end gap-4">
      <FaceChip face={face} symbols={symbols} size="lg" />
      <FormField id={labelId} label="Rótulo" error={undefined}>
        <Input
          id={labelId}
          value={face.label}
          maxLength={CUSTOM_DIE_LABEL_MAX_LENGTH}
          onChange={(event) => onChange({ ...face, label: event.target.value })}
          className="w-20 text-center"
        />
      </FormField>
      <ValueField
        label="Valor"
        value={first.value}
        onChange={(value) => onChange(withOption(face, 0, { ...first, value }))}
      />
      <div className="w-full">
        <ImagePicker
          campaignId={images.campaignId}
          purpose="die_face"
          assets={images.assets}
          value={face.imageAssetId}
          onChange={(asset) => onChange({ ...face, imageAssetId: asset?.id ?? null })}
          label="Imagem"
        />
      </div>
    </div>
  );
}

const VALUE_TYPED = /^-?\d{0,2}$/;

type ValueFieldProps = Readonly<{
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}>;

// The text is kept while typed ("-" is on its way to "-2"); a value changed from outside (Esc,
// another face) replaces it.
function ValueField({ label, value, onChange }: ValueFieldProps): React.JSX.Element {
  const id = useId();
  const [text, setText] = useState(textOfValue(value));
  if (valueOfText(text) !== value) setText(textOfValue(value));
  const type = (typed: string): void => {
    if (!VALUE_TYPED.test(typed)) return;
    setText(typed);
    onChange(valueOfText(typed));
  };
  return (
    <FormField id={id} label={label} error={undefined}>
      <Input
        id={id}
        value={text}
        inputMode="numeric"
        placeholder="—"
        onChange={(event) => type(event.target.value)}
        className="w-20 text-center tabular-nums"
      />
    </FormField>
  );
}

function textOfValue(value: number | null): string {
  return value === null ? '' : String(value);
}

function valueOfText(text: string): number | null {
  return text === '' || text === '-' ? null : Number(text);
}

type SymbolPickerProps = Readonly<{
  legend: string;
  option: CustomDieOptionDto;
  symbols: readonly CustomDieSymbolDto[];
  onChange: (option: CustomDieOptionDto) => void;
}>;

function SymbolPicker({ legend, option, symbols, onChange }: SymbolPickerProps): React.JSX.Element {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm text-label">{legend}</legend>
      {symbols.length === 0 && (
        <p className="text-sm text-muted-foreground">
          A mesa ainda não tem símbolos: crie em “Novo símbolo”. Sem símbolo, a face só vale o
          número.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {symbols.map((symbol) => (
          <SymbolToggle
            key={symbol.id}
            symbol={symbol}
            pressed={option.symbols.some((entry) => entry.symbolId === symbol.id)}
            onToggle={() => onChange(toggledSymbol(option, symbol.id))}
          />
        ))}
      </div>
      {option.symbols.map((entry) => (
        <SymbolCount
          key={entry.symbolId}
          name={symbols.find((symbol) => symbol.id === entry.symbolId)?.name ?? '?'}
          count={entry.count}
          onCount={(count) => onChange(withCount(option, entry.symbolId, count))}
        />
      ))}
    </fieldset>
  );
}

type SymbolToggleProps = Readonly<{
  symbol: CustomDieSymbolDto;
  pressed: boolean;
  onToggle: () => void;
}>;

function SymbolToggle({ symbol, pressed, onToggle }: SymbolToggleProps): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={cn(
        'flex h-9 items-center gap-2 rounded-sm border px-3 text-sm transition-colors',
        pressed
          ? 'border-primary bg-primary/10 text-foreground'
          : 'border-border text-muted-foreground hover:text-foreground',
      )}
    >
      <SymbolSwatch symbol={symbol} />
      {symbol.name}
    </button>
  );
}

type SymbolCountProps = Readonly<{ name: string; count: number; onCount: (count: number) => void }>;

function SymbolCount({ name, count, onCount }: SymbolCountProps): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Quantidade de {name}</span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Menos um ${name}`}
        disabled={count <= 1}
        onClick={() => onCount(count - 1)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <span className="w-6 text-center tabular-nums">{count}</span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Mais um ${name}`}
        disabled={count >= CUSTOM_DIE_SYMBOL_COUNT_MAX}
        onClick={() => onCount(count + 1)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
