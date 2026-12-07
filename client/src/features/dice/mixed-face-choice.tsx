import type {
  CustomDieFaceDto,
  CustomDieSymbolDto,
  DiceChoicePickDto,
  DiceRolledDto,
} from '@lorkarium/contracts';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SegmentField, type SegmentOption } from '@/components/segment-field';
import { FaceChip } from '@/features/custom-dice/face-chip';
import { faceBackgroundOf, faceTitleOf } from '@/features/custom-dice/face-look';
import { mixedDiceOf, type MixedDie } from '@/lib/dice-breakdown';
import type { InteractionClock } from '@/lib/interaction-clock';
import type { DiceCommands } from '@/services/dice-commands';
import { choiceFailureMessage } from './dice-messages';

export type MixedFaceChoiceProps = Readonly<{
  campaignId: string;
  event: DiceRolledDto;
  /** When the server stops taking the pick (`choice.closesAt`), on the wall clock. */
  closesAtMs: number;
  dice: DiceCommands;
  clock: InteractionClock;
}>;

type Option = '0' | '1';
type Sending = 'idle' | 'sending' | 'sent';

/** "Escolha as faces mistas · 4:12": one radiogroup per mixed face of the roll (its options by
 *  the symbols they give) and "Confirmar escolha", which sends every pick in one `dice:choose`.
 *  A pick the server took waits for the `dice:chosen` (the row then drops the box); a refusal
 *  stays by the box and the picks can be sent again.
 *
 *  Example: `<MixedFaceChoice campaignId={id} event={event} closesAtMs={Date.parse(closesAt)} dice={deps.dice} clock={deps.diceClock} />` */
export function MixedFaceChoice(props: MixedFaceChoiceProps): React.JSX.Element {
  const mixed = mixedDiceOf(props.event);
  const [picks, setPicks] = useState<ReadonlyMap<string, Option>>(new Map());
  const [sending, setSending] = useState<Sending>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const left = useTimeLeft(props.closesAtMs, props.clock);
  const send = async () => {
    setSending('sending');
    setProblem(null);
    const result = await props.dice.choose(
      props.campaignId,
      props.event.rollId,
      picksOf(mixed, picks),
    );
    setSending(result.ok ? 'sent' : 'idle');
    if (!result.ok) setProblem(choiceFailureMessage(result.failure));
  };
  return (
    <div className="flex flex-col gap-2">
      <fieldset className="flex flex-col gap-2 rounded-sm border border-primary/50 p-3">
        <legend className="px-1 text-sm text-foreground">
          Escolha as faces mistas · <span className="tabular-nums">{left}</span>
        </legend>
        {mixed.map((die, index) => (
          <MixedPick
            key={keyOf(die)}
            name={`Face mista ${index + 1}`}
            face={die.face}
            symbols={props.event.customSymbols ?? []}
            value={picks.get(keyOf(die)) ?? null}
            onPick={(option) => setPicks(new Map(picks).set(keyOf(die), option))}
          />
        ))}
        <Button
          size="sm"
          className="self-start"
          disabled={sending !== 'idle' || picks.size < mixed.length}
          onClick={() => void send()}
        >
          {SENDING_TEXT[sending]}
        </Button>
      </fieldset>
      {problem !== null && (
        <p role="alert" className="text-sm text-destructive-text">
          {problem}
        </p>
      )}
    </div>
  );
}

const SENDING_TEXT: Readonly<Record<Sending, string>> = {
  idle: 'Confirmar escolha',
  sending: 'Enviando…',
  sent: 'Escolha enviada',
};

function keyOf(die: MixedDie): string {
  return `${die.part}:${die.die}`;
}

function picksOf(
  mixed: readonly MixedDie[],
  picks: ReadonlyMap<string, Option>,
): DiceChoicePickDto[] {
  return mixed.map((die) => ({
    part: die.part,
    die: die.die,
    option: picks.get(keyOf(die)) === '1' ? 1 : 0,
  }));
}

type MixedPickProps = Readonly<{
  name: string;
  face: CustomDieFaceDto;
  symbols: readonly CustomDieSymbolDto[];
  value: Option | null;
  onPick: (option: Option) => void;
}>;

// Each option reads and wears what it gives, as a face of that option alone would.
function MixedPick({ name, face, symbols, value, onPick }: MixedPickProps): React.JSX.Element {
  const options = face.options.map((option, index): SegmentOption<Option> => {
    const alone = { ...face, options: [option] };
    return {
      value: index === 0 ? '0' : '1',
      label: faceTitleOf(alone, symbols),
      mark: (
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-sm"
          style={{ background: faceBackgroundOf(alone, symbols) }}
        />
      ),
    };
  });
  return (
    <div className="flex items-center gap-2">
      <FaceChip face={face} symbols={symbols} size="sm" />
      <SegmentField<Option>
        legend={name}
        compact
        value={value ?? ('' as Option)}
        options={options}
        onChange={onPick}
        className="min-w-0"
      />
    </div>
  );
}

const SECOND_MS = 1000;

// The countdown wakes on each whole second left, by the dice clock (the wall clock).
function useTimeLeft(closesAtMs: number, clock: InteractionClock): string {
  const [now, setNow] = useState(clock.now());
  useEffect(() => {
    const left = closesAtMs - now;
    if (left <= 0) return;
    const untilNextSecond = left % SECOND_MS || SECOND_MS;
    return clock.after(untilNextSecond, () => setNow(clock.now()));
  }, [closesAtMs, now, clock]);
  return timeLeftText(closesAtMs - now);
}

function timeLeftText(leftMs: number): string {
  const seconds = Math.max(0, Math.ceil(leftMs / SECOND_MS));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
