import { BAR_PHASES_MAX, barPhaseLimitsOf, type BarPhaseDto } from '@lorkarium/contracts';
import { ImageUpIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useId, useRef } from 'react';
import { ImageSendNotice } from '@/components/image-source-buttons';
import { useImageSender } from '@/components/use-image-sender';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlanGated } from '@/features/plans/plan-gated';
import { OPEN_GATE, countGate } from '@/features/plans/plan-gate';
import { usePlanLimits } from '@/features/plans/use-plan-limits';
import type { AssetsApi } from '@/services/assets-api';
import {
  addPhase,
  canAddPhase,
  patchPhase,
  phaseBandText,
  removePhase,
  usualArtText,
} from './bar-phases-form-state';
import { TokenFace } from './token-face';

export type BarPhasesEditorProps = Readonly<{
  /** "Fases da barra principal" of the token, or "Fases desta forma". */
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

export const NO_MAIN_BAR_HINT = 'Crie uma barra para usar fases: elas seguem a primeira barra.';
const PHASES_HINT =
  'Quando a primeira barra cai até a porcentagem, o token mostra a imagem da fase. Quem não vê a barra vê só a imagem.';

// The ceiling is the greater of the table's plan and the editor's own (the Apoiador keeps 2); a
// list that kept more after the plan went down may stay at what it had.
function usePhaseCeiling(savedCount: number, count: number) {
  const { table, account } = usePlanLimits();
  const limits = table && account ? barPhaseLimitsOf(table, account.limits.plan).limits : table;
  const max = Math.max(limits?.maxBarPhasesPerList ?? BAR_PHASES_MAX, savedCount);
  const gate = count < max ? OPEN_GATE : countGate(limits, 'tokenBarPhases', count);
  return { max, gate };
}

/** The phases of the main bar, highest first: each "até X%" with its image, the band it covers
 *  and its bin; "Nova fase" under the plan's ceiling.
 *
 *  Example: `<BarPhasesEditor title="Fases da barra principal" phases={form.barPhases} savedCount={2} hasMainBar error={errors.barPhases} images={images} onChange={setPhases} />` */
export function BarPhasesEditor(props: BarPhasesEditorProps): React.JSX.Element {
  const { phases, onChange } = props;
  const headingId = useId();
  const { max, gate } = usePhaseCeiling(props.savedCount, phases.length);
  const usual = usualArtText(phases);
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
      <p className="text-[13px] text-muted-foreground">
        {props.hasMainBar ? PHASES_HINT : NO_MAIN_BAR_HINT}
      </p>
      {usual && <p className="text-xs text-muted-foreground">Imagem normal {usual}.</p>}
      <ol className="flex flex-col gap-2">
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
    <li className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2.5">
      <div className="flex items-center gap-3">
        <PhaseImageButton images={images} imageAssetId={phase.imageAssetId} onChange={onChange} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={percentId} className="text-xs text-label">
            Até (%)
          </label>
          <Input
            id={percentId}
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={percent}
            className="h-8 w-24 tabular-nums"
            onChange={(event) => onChange({ upTo: Number.parseInt(event.target.value, 10) })}
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{band}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remover fase ${band}`}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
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
    <div className="flex flex-col items-center gap-1">
      <Button
        type="button"
        variant="outline"
        className="size-12 p-0"
        aria-label={label}
        title={label}
        disabled={sender.busy}
        onClick={() => fileInput.current?.click()}
      >
        {props.imageAssetId ? (
          <TokenFace initials="?" imageAssetId={props.imageAssetId} round className="size-10" />
        ) : (
          <ImageUpIcon aria-hidden="true" />
        )}
      </Button>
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
    </div>
  );
}
