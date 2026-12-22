import { PORTAL_NAME_MAX, type DrawingColorDto, type PortalDto } from '@lorkarium/contracts';
import type { SceneSize } from '@lorkarium/game-core';
import { useId, useState } from 'react';
import { SwitchField } from '@/components/switch-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { COLOR_TILES } from '@/features/drawings/color-tiles';
import { PaletteColorField } from '@/features/drawings/palette-color-field';
import type { PlanGate } from '@/features/plans/plan-gate';
import { PortalEndFields, type PortalImageTarget } from './portal-end-fields';
import { PortalProblem } from './portal-problem';
import { useConfirmedDraft } from './use-confirmed-draft';
import type { PortalAttempt, PortalPairActions } from './use-portal-pair-actions';

/** The box of the portals panel, floating beside the toolbar while the portals tool is on.
 *
 *  Example: `<PortalPanel><NextPortalFields … /></PortalPanel>` */
export function PortalPanel({ children }: Readonly<{ children: React.ReactNode }>) {
  // 8rem: the 4 above it and 4 below, clear of the chat bar that covers the foot of the board.
  return (
    <section
      aria-label="Portais"
      className="absolute top-16 left-16 flex max-h-[calc(100%-8rem)] w-72 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-panel p-4"
    >
      {children}
    </section>
  );
}

export type NextPortalFieldsProps = Readonly<{
  /** What to do now. */
  text: string;
  /** Why the plan takes no pair at all here (no color to choose then). */
  reason: string | null;
  usage: string | null;
  color: DrawingColorDto;
  disabled: boolean;
  onColor: (color: DrawingColorDto) => void;
}>;

/** The panel with no pair picked: the next step, the color of the next pair and how many the
 *  grid has.
 *
 *  Example: `<NextPortalFields text="Agora clique onde fica o portal B." reason={null} usage="1 de 5 pares neste grid" color="violet" disabled={false} onColor={setColor} />` */
export function NextPortalFields(props: NextPortalFieldsProps): React.JSX.Element {
  return (
    <>
      <p className="text-sm">{props.text}</p>
      {props.reason !== null ? (
        <p className="text-xs text-muted-foreground">{props.reason}</p>
      ) : (
        <PaletteColorField
          legend="Cor do par"
          value={props.color}
          tiles={COLOR_TILES}
          disabled={props.disabled}
          onChange={props.onColor}
        />
      )}
      {props.usage !== null && (
        <p className="text-xs text-muted-foreground tabular-nums">{props.usage}</p>
      )}
    </>
  );
}

export type PortalFieldsProps = Readonly<{
  portal: PortalDto;
  scene: SceneSize;
  images: PortalImageTarget;
  /** Closed on a pair past the plan: only hiding and deleting stay, under the sentence. */
  lock: PlanGate;
  /** Nothing is sent: every field is off, with its value in sight. */
  disconnected: boolean;
  actions: PortalPairActions;
}>;

/** The panel of the pair picked: name, color, the two ends, "Escondido dos jogadores" and
 *  "Excluir par". Each field is one command; what is refused goes back to the confirmed value with
 *  the reason under it.
 *
 *  Example: `<PortalFields key={portal.id} portal={portal} scene={scene} images={images} lock={OPEN_GATE} disconnected={false} actions={actions} />` */
export function PortalFields(props: PortalFieldsProps): React.JSX.Element {
  const { portal, scene, images, lock, disconnected, actions } = props;
  const disabled = disconnected || !lock.open;
  const end = { portal, scene, images, disabled, onChange: actions.change };
  return (
    <>
      {!lock.open && <p className="text-xs text-muted-foreground">{lock.hint}</p>}
      <NameField name={portal.name} disabled={disabled} onChange={actions.change} />
      <ColorField color={portal.color} disabled={disabled} onChange={actions.change} />
      <PortalEndFields {...end} side="a" />
      <PortalEndFields {...end} side="b" />
      <PairActions hidden={portal.hidden} disabled={disconnected} actions={actions} />
    </>
  );
}

type FieldProps = Readonly<{ disabled: boolean; onChange: PortalPairActions['change'] }>;

function NameField({ name, disabled, onChange }: FieldProps & Pick<PortalDto, 'name'>) {
  const id = useId();
  const draft = useConfirmedDraft(name ?? '');
  const leave = (): void => {
    if (!draft.pending) return;
    const typed = draft.text.trim() || null;
    if (typed === name) return draft.drop();
    void draft.send(() => onChange(() => ({ name: typed })));
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-sm text-label">
        Nome (opcional)
      </Label>
      <Input
        id={id}
        value={draft.text}
        maxLength={PORTAL_NAME_MAX}
        disabled={disabled}
        aria-describedby={`${id}-note`}
        onBlur={leave}
        onKeyDown={(event) => event.key === 'Enter' && leave()}
        onChange={(event) => draft.type(event.target.value)}
      />
      <NameNote id={`${id}-note`} refusal={draft.refusal} length={draft.text.length} />
    </div>
  );
}

type NameNoteProps = Readonly<{ id: string; refusal: string | null; length: number }>;

function NameNote({ id, refusal, length }: NameNoteProps): React.JSX.Element {
  return (
    <div className="flex justify-between gap-3">
      {refusal === null ? (
        <p id={id} className="text-xs text-muted-foreground">
          Os jogadores leem ao atravessar.
        </p>
      ) : (
        <PortalProblem id={id} text={refusal} />
      )}
      <span className="text-xs text-muted-foreground tabular-nums">
        {`${String(length)}/${String(PORTAL_NAME_MAX)}`}
      </span>
    </div>
  );
}

function ColorField({ color, disabled, onChange }: FieldProps & Pick<PortalDto, 'color'>) {
  const { refusal, attempt } = useAttempt();
  return (
    <div className="flex flex-col gap-2">
      <PaletteColorField
        legend="Cor do par"
        value={color}
        tiles={COLOR_TILES}
        disabled={disabled}
        onChange={(picked) => attempt(onChange(() => ({ color: picked })))}
      />
      <PortalProblem text={refusal} />
    </div>
  );
}

type PairActionsProps = Readonly<{
  hidden: boolean;
  disabled: boolean;
  actions: PortalPairActions;
}>;

function PairActions({ hidden, disabled, actions }: PairActionsProps): React.JSX.Element {
  const { refusal, attempt } = useAttempt();
  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-3">
      <SwitchField
        label="Escondido dos jogadores"
        hint="Vale para os dois lados. Eles não veem nem atravessam."
        checked={hidden}
        disabled={disabled}
        onCheckedChange={(next) => attempt(actions.setHidden(next))}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => attempt(actions.remove())}
      >
        Excluir par
      </Button>
      <PortalProblem text={refusal} />
    </div>
  );
}

// The reason of the last command of these controls, gone when the next one is answered.
function useAttempt(): Readonly<{
  refusal: string | null;
  attempt: (answer: Promise<PortalAttempt>) => void;
}> {
  const [refusal, setRefusal] = useState<string | null>(null);
  const attempt = (answer: Promise<PortalAttempt>): void =>
    void answer.then((ended) => setRefusal(ended.refusal));
  return { refusal, attempt };
}
