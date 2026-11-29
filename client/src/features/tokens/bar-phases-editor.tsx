import { BAR_PHASES_MAX, barPhaseLimitsOf, type BarPhaseDto } from '@lorkarium/contracts';
import { ImagePlusIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useId, useRef } from 'react';
import { ImageSendNotice } from '@/components/image-source-buttons';
import { useImageSender } from '@/components/use-image-sender';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { PlanGated } from '@/features/plans/plan-gated';
import { OPEN_GATE, countGate } from '@/features/plans/plan-gate';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import { cn } from '@/lib/utils';
import type { AssetsApi } from '@/services/assets-api';
import {
  addPhase,
  canAddPhase,
  patchPhase,
  phaseBandText,
  phaseBandsOf,
  removePhase,
  type PhaseBand,
} from './bar-phases-form-state';
import { TokenFace } from './token-face';

export type BarPhasesEditorProps = Readonly<{
  /** The heading: "Fases" of a form, or of the token's normal look. */
  title: string;
  phases: readonly BarPhaseDto[];
  /** Phases the list already had when the dialog opened (kept past a lower plan). */
  savedCount: number;
  /** No bar at position 0: the phases have nothing to follow. */
  hasMainBar: boolean;
  error: string | undefined;
  images: Readonly<{ campaignId: string; assets: AssetsApi }>;
  onChange: (phases: BarPhaseDto[]) => void;
}>;

export const NO_MAIN_BAR_HINT =
  'Crie uma barra na aba Barras para usar fases: elas seguem a primeira.';
export const PHASES_HINT = 'A imagem troca quando a primeira barra cai até a porcentagem.';
export const NO_PHASES_HINT = 'Sem fases: a imagem normal vale em qualquer valor.';

// The ceiling is the greater of the table's plan and the editor's own (the Apoiador keeps 2); a
// list that kept more after the plan went down may stay at what it had.
function usePhaseCeiling(savedCount: number, count: number) {
  const { table, account } = usePlanLimits();
  const limits = table && account ? barPhaseLimitsOf(table, account.limits.plan).limits : table;
  const max = Math.max(limits?.maxBarPhasesPerList ?? BAR_PHASES_MAX, savedCount);
  const gate = count < max ? OPEN_GATE : countGate(limits, 'tokenBarPhases', count);
  return { max, gate };
}

/** The phases of one list: the bar cut into its bands (each with its image, the usual art on
 *  top), then one compact line per phase — image, "até __%", the band, the bin — and "Fase".
 *
 *  Example: `<BarPhasesEditor title="Fases" phases={phases} savedCount={2} hasMainBar error={error} images={images} onChange={setPhases} />` */
export function BarPhasesEditor(props: BarPhasesEditorProps): React.JSX.Element {
  const { phases, onChange } = props;
  const headingId = useId();
  const { max, gate } = usePhaseCeiling(props.savedCount, phases.length);
  const hint = !props.hasMainBar
    ? NO_MAIN_BAR_HINT
    : phases.length === 0
      ? NO_PHASES_HINT
      : PHASES_HINT;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={headingId} className="text-[13px] font-medium text-label">
          {props.title}
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {phases.length} de {max}
        </span>
      </div>
      <PhaseLadder bands={phaseBandsOf(phases)} />
      <p className="text-xs text-muted-foreground">{hint}</p>
      {phases.length > 0 && (
        <ol className="divide-y divide-border rounded-md border border-border">
          {phases.map((phase, index) => (
            <PhaseRow
              key={index}
              phase={phase}
              band={phaseBandText(phases, index)}
              images={props.images}
              onChange={(patch) => onChange(patchPhase(phases, index, patch))}
              onRemove={() => onChange(removePhase(phases, index))}
            />
          ))}
        </ol>
      )}
      {props.error && (
        <p role="alert" className="text-xs text-destructive">
          {props.error}
        </p>
      )}
      <PlanGated gate={gate}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={!props.hasMainBar || (gate.open && !canAddPhase(phases, max))}
          onClick={() => onChange(addPhase(phases))}
        >
          <PlusIcon aria-hidden="true" />
          Nova fase
        </Button>
      </PlanGated>
    </section>
  );
}

// A band narrower than this many points shows no range: it would run over its neighbour.
const NARROWEST_LABELED_BAND = 8;

// Lowest band strongest: the deeper the phase, the more it stands out.
const PHASE_TONES = ['bg-primary', 'bg-primary/70', 'bg-primary/50', 'bg-primary/35'] as const;

// The bar from 0% (left) to 100%, each band as wide as its share, its range written under it.
// Decorative: the lines below say the same in words.
function PhaseLadder({ bands }: Readonly<{ bands: readonly PhaseBand[] }>): React.JSX.Element {
  const grow = (band: PhaseBand) => ({ flexGrow: band.to - band.from + 1, flexBasis: 0 });
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {bands.map((band, at) => (
          <span
            key={`${band.from}-${band.to}`}
            style={grow(band)}
            className={band.phaseIndex === null ? 'bg-muted' : PHASE_TONES[Math.min(at, 3)]}
          />
        ))}
      </div>
      <div className="flex gap-0.5">
        {bands.map((band) => (
          <span
            key={`${band.from}-${band.to}`}
            style={grow(band)}
            className="min-w-0 truncate text-[10px] text-muted-foreground tabular-nums"
          >
            {band.to - band.from + 1 >= NARROWEST_LABELED_BAND ? bandLabelOf(band) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

type PhaseRowProps = Readonly<{
  phase: BarPhaseDto;
  band: string;
  images: BarPhasesEditorProps['images'];
  onChange: (patch: Partial<BarPhaseDto>) => void;
  onRemove: () => void;
}>;

function PhaseRow({ phase, band, images, onChange, onRemove }: PhaseRowProps): React.JSX.Element {
  const percentId = useId();
  const percent = Number.isNaN(phase.upTo) ? '' : String(phase.upTo);
  return (
    <li className="flex items-center gap-3 px-2.5 py-2">
      <PhaseImageButton images={images} imageAssetId={phase.imageAssetId} onChange={onChange} />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <label htmlFor={percentId} className="shrink-0 text-xs text-label">
          Até
        </label>
        <div className="relative shrink-0">
          <Input
            id={percentId}
            type="text"
            inputMode="numeric"
            maxLength={3}
            value={percent}
            aria-label="Até (%)"
            className="h-8 w-14 pr-6 text-right tabular-nums"
            onChange={(event) => onChange({ upTo: percentOf(event.target.value) })}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground"
          >
            %
          </span>
        </div>
        <Slider
          aria-label="Arrastar a porcentagem"
          aria-valuetext={`${percent || 0}%`}
          min={0}
          max={100}
          step={1}
          value={[Number.isNaN(phase.upTo) ? 0 : phase.upTo]}
          onValueChange={([next]) => next !== undefined && onChange({ upTo: next })}
          className="min-w-16 flex-1"
        />
      </div>
      <span className="ml-auto text-xs text-muted-foreground tabular-nums">{band}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Remover fase ${band}`}
        onClick={onRemove}
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </li>
  );
}

type PhaseImageButtonProps = Readonly<{
  images: BarPhasesEditorProps['images'];
  imageAssetId: string | null;
  onChange: (patch: Partial<BarPhaseDto>) => void;
}>;

function PhaseImageButton(props: PhaseImageButtonProps): React.JSX.Element {
  const fileInput = useRef<HTMLInputElement>(null);
  const sender = useImageSender({
    ...props.images,
    purpose: 'token',
    onSent: (asset) => props.onChange({ imageAssetId: asset.id }),
  });
  const label = props.imageAssetId ? 'Trocar imagem da fase' : 'Escolher imagem da fase';
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={sender.busy}
        onClick={() => fileInput.current?.click()}
        className={cn(
          'grid size-10 shrink-0 place-items-center overflow-hidden rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring',
          props.imageAssetId
            ? 'border border-border'
            : 'border border-dashed border-input text-muted-foreground hover:border-primary hover:text-foreground',
        )}
      >
        {props.imageAssetId ? (
          <TokenFace
            initials="?"
            imageAssetId={props.imageAssetId}
            round={false}
            className="size-full"
          />
        ) : (
          <ImagePlusIcon aria-hidden="true" className="size-4" />
        )}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept={sender.accept}
        aria-label="Arquivo da imagem da fase"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          sender.sendFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <ImageSendNotice sender={sender} />
    </>
  );
}

function bandLabelOf(band: PhaseBand): string {
  if (band.phaseIndex !== null) return `${band.from}–${band.to}%`;
  return band.from === 0 ? 'Imagem normal' : `Normal (> ${band.from - 1}%)`;
}

// Only digits, at most 100; empty stays empty (NaN) until something is typed.
function percentOf(typed: string): number {
  const digits = typed.replace(/D/g, '');
  if (digits === '') return Number.NaN;
  return Math.min(Number.parseInt(digits, 10), 100);
}
