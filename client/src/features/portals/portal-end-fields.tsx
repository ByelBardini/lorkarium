import type { PortalDto } from '@lorkarium/contracts';
import type { PortalSide, SceneSize } from '@lorkarium/game-core';
import { useId, useState } from 'react';
import { ImageSourceButtons } from '@/components/image-source-buttons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useImageSender } from '@/components/use-image-sender';
import type { AssetsApi } from '@/services/assets-api';
import { PORTAL_LETTER, parsePortalSize, type PortalMeasure } from './portal-end-size';
import { PortalProblem } from './portal-problem';
import { useConfirmedDraft } from './use-confirmed-draft';
import type { PortalPairActions } from './use-portal-pair-actions';

/** Where the image of an end goes: the table's assets, as a `portal`. */
export type PortalImageTarget = Readonly<{ campaignId: string; assets: AssetsApi }>;

export type PortalEndFieldsProps = Readonly<{
  portal: PortalDto;
  side: PortalSide;
  scene: SceneSize;
  images: PortalImageTarget;
  /** Read only by the plan, or disconnected: the values stay in sight. */
  disabled: boolean;
  onChange: PortalPairActions['change'];
}>;

/** One end of the pair in the panel: its width and height in whole cells (one command on leaving
 *  the field or on Enter; a size that does not fit says why and sends nothing) and its image.
 *
 *  Example: `<PortalEndFields portal={portal} side="a" scene={scene} images={images} disabled={false} onChange={actions.change} />` */
export function PortalEndFields(props: PortalEndFieldsProps): React.JSX.Element {
  const name = `Portal ${PORTAL_LETTER[props.side]}`;
  const width = useSizeField(props, 'width');
  const height = useSizeField(props, 'height');
  return (
    <fieldset
      disabled={props.disabled}
      className="flex min-w-0 flex-col gap-3 border-t border-divider pt-3"
    >
      <legend className="sr-only">{name}</legend>
      <span aria-hidden="true" className="text-sm">
        {name}
      </span>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <SizeInput label="Largura (casas)" field={width} />
          <SizeInput label="Altura (casas)" field={height} />
        </div>
        <SizeProblem field={width} />
        <SizeProblem field={height} />
      </div>
      <EndImage {...props} />
    </fieldset>
  );
}

type SizeField = Readonly<{
  id: string;
  text: string;
  /** Typed wrong here (`error`), or refused by the server and back to the confirmed size. */
  error: string | null;
  refusal: string | null;
  type: (text: string) => void;
  leave: () => void;
}>;

function useSizeField(props: PortalEndFieldsProps, measure: PortalMeasure): SizeField {
  const { portal, side, scene, onChange } = props;
  const id = useId();
  const confirmed = portal[side][measure];
  const draft = useConfirmedDraft(String(confirmed));
  const [error, setError] = useState<string | null>(null);
  const leave = (): void => {
    if (!draft.pending) return;
    const typed = parsePortalSize(draft.text, { portal, side, measure, scene });
    if (!typed.ok) return setError(typed.error);
    if (typed.cells === confirmed) return draft.drop();
    const { cells } = typed;
    void draft.send(() => onChange((pair) => ({ [side]: { ...pair[side], [measure]: cells } })));
  };
  const type = (text: string): void => {
    setError(null);
    draft.type(text);
  };
  return { id, text: draft.text, error, refusal: draft.refusal, type, leave };
}

// Text, not type="number": no spinner arrows, and "1,5" gets its own answer instead of vanishing.
function SizeInput({ label, field }: Readonly<{ label: string; field: SizeField }>) {
  const problem = field.error ?? field.refusal;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={field.id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={field.id}
        inputMode="numeric"
        className="h-9 tabular-nums"
        value={field.text}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={problem ? `${field.id}-error` : undefined}
        onBlur={field.leave}
        onKeyDown={(event) => event.key === 'Enter' && field.leave()}
        onChange={(event) => field.type(event.target.value)}
      />
    </div>
  );
}

function SizeProblem({ field }: Readonly<{ field: SizeField }>) {
  return <PortalProblem id={`${field.id}-error`} text={field.error ?? field.refusal} />;
}

function EndImage({ portal, side, images, onChange }: PortalEndFieldsProps): React.JSX.Element {
  const [refusal, setRefusal] = useState<string | null>(null);
  const put = async (imageAssetId: string | null): Promise<void> => {
    const attempt = await onChange((pair) => ({ [side]: { ...pair[side], imageAssetId } }));
    setRefusal(attempt.refusal);
  };
  const sender = useImageSender({
    ...images,
    purpose: 'portal',
    onSent: ({ id }) => void put(id),
  });
  return (
    <div className="flex flex-col gap-2">
      <ImageSourceButtons
        sender={sender}
        hasImage={portal[side].imageAssetId !== null}
        removeLabel={`Remover imagem do portal ${PORTAL_LETTER[side]}`}
        onRemove={() => void put(null)}
      />
      <PortalProblem text={refusal} />
    </div>
  );
}
