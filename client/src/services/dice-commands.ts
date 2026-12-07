import {
  DICE_CHOICE_ERROR_CODES,
  DICE_EVENTS,
  diceChooseAckDto,
  diceRollAckDto,
  type ApiErrorDto,
  type DiceChoicePartsDto,
  type DiceChoicePickDto,
  type DiceRollCommandInput,
  type DiceRolledDto,
} from '@lorkarium/contracts';
import type { RealtimeTransport } from './realtime-transport';

/** What the tray asks for: the command without the action id and the table. */
export type DiceRollRequest = Omit<DiceRollCommandInput, 'actionId' | 'campaignId'>;

/** `invalid_expression` carries the server's message (the notation error, in English, citing
 *  the part and the position); `rate_limited` the seconds to wait. */
export type DiceRollFailure =
  | Readonly<{ kind: 'invalid_expression'; message: string }>
  | Readonly<{ kind: 'rate_limited'; retryAfterSeconds: number }>
  | Readonly<{
      kind: 'forbidden' | 'not_found' | 'invalid' | 'unauthenticated' | 'offline' | 'unexpected';
    }>;

/** What the roller hears back: the roll as `dice:rolled` has it, without the throw (with custom
 *  dice, their copies and the choice window too). */
export type DiceRollOutcome = Readonly<
  Pick<DiceRolledDto, 'rollId' | 'parts' | 'total' | 'settlesInMs'> &
    Partial<Pick<DiceRolledDto, 'customDice' | 'customSymbols' | 'choice'>>
>;

export type DiceRollResult =
  (Readonly<{ ok: true }> & DiceRollOutcome) | Readonly<{ ok: false; failure: DiceRollFailure }>;

/** The dice of an open table; answers with its ack, never throws. The ack carries the result to
 *  the roller; the roll itself (with the throw) arrives to everyone, the roller included, as
 *  `dice:rolled`.
 *
 *  Example: `await dice.roll(campaignId, { label: null, parts, visibility: 'public', aspect: 1.78 })` */
export interface DiceCommands {
  roll(campaignId: string, request: DiceRollRequest): Promise<DiceRollResult>;
  /** Every mixed pick of one roll at once (the roller or a master, once); the final tally
   *  reaches the roll's audience as `dice:chosen`.
   *
   *  Example: `await dice.choose(campaignId, rollId, [{ part: 0, die: 1, option: 0 }])` */
  choose(
    campaignId: string,
    rollId: string,
    picks: readonly DiceChoicePickDto[],
  ): Promise<DiceChooseResult>;
}

/** Who chose, when and which option: the server's, once (§2.2). */
export type DiceChooseFailure = Readonly<{
  kind:
    | 'roll_choice_expired'
    | 'roll_already_chosen'
    | 'forbidden'
    | 'invalid'
    | 'unauthenticated'
    | 'offline'
    | 'unexpected';
}>;

export type DiceChooseResult =
  | Readonly<{ ok: true; parts: DiceChoicePartsDto }>
  | Readonly<{ ok: false; failure: DiceChooseFailure }>;

// Same patience as every board command.
const ROLL_ACK_TIMEOUT_MS = 5000;

// The bucket refills 2 per second: one second is always enough for the next roll.
const DEFAULT_RETRY_AFTER_SECONDS = 1;

const CHOOSE_FAILURE_BY_CODE: Readonly<Record<string, DiceChooseFailure>> = {
  [DICE_CHOICE_ERROR_CODES.expired]: { kind: 'roll_choice_expired' },
  [DICE_CHOICE_ERROR_CODES.alreadyChosen]: { kind: 'roll_already_chosen' },
  FORBIDDEN: { kind: 'forbidden' },
  INVALID_BODY: { kind: 'invalid' },
  UNAUTHENTICATED: { kind: 'unauthenticated' },
};

const FAILURE_BY_CODE: Readonly<Record<string, DiceRollFailure>> = {
  FORBIDDEN: { kind: 'forbidden' },
  CAMPAIGN_NOT_FOUND: { kind: 'not_found' },
  INVALID_BODY: { kind: 'invalid' },
  UNAUTHENTICATED: { kind: 'unauthenticated' },
};

/** `DiceCommands` over the realtime transport: a new action id per roll, an ack outside the
 *  DTO is `unexpected`, no ack in 5 s is `offline`.
 *
 *  Example: `new RealtimeDiceCommands(transport, () => crypto.randomUUID())` */
export class RealtimeDiceCommands implements DiceCommands {
  constructor(
    private readonly transport: RealtimeTransport,
    private readonly newActionId: () => string,
  ) {}

  async roll(campaignId: string, request: DiceRollRequest): Promise<DiceRollResult> {
    const payload = { actionId: this.newActionId(), campaignId, ...request };
    try {
      const answer = await this.transport.emitWithAck(
        DICE_EVENTS.roll,
        payload,
        ROLL_ACK_TIMEOUT_MS,
      );
      return rollResultOf(answer);
    } catch {
      return { ok: false, failure: { kind: 'offline' } };
    }
  }

  async choose(
    campaignId: string,
    rollId: string,
    picks: readonly DiceChoicePickDto[],
  ): Promise<DiceChooseResult> {
    const payload = { actionId: this.newActionId(), campaignId, rollId, picks };
    try {
      const answer = await this.transport.emitWithAck(
        DICE_EVENTS.choose,
        payload,
        ROLL_ACK_TIMEOUT_MS,
      );
      return chooseResultOf(answer);
    } catch {
      return { ok: false, failure: { kind: 'offline' } };
    }
  }
}

function rollResultOf(answer: unknown): DiceRollResult {
  const parsed = diceRollAckDto.safeParse(answer);
  if (!parsed.success) return { ok: false, failure: { kind: 'unexpected' } };
  if (parsed.data.ok) return parsed.data;
  return { ok: false, failure: rollFailureOf(parsed.data.error) };
}

function rollFailureOf(error: ApiErrorDto): DiceRollFailure {
  if (error.code === 'INVALID_DICE_EXPRESSION') {
    return { kind: 'invalid_expression', message: error.message };
  }
  if (error.code === 'RATE_LIMITED') {
    const retryAfterSeconds = error.retryAfterSeconds || DEFAULT_RETRY_AFTER_SECONDS;
    return { kind: 'rate_limited', retryAfterSeconds };
  }
  return FAILURE_BY_CODE[error.code] ?? { kind: 'unexpected' };
}

function chooseResultOf(answer: unknown): DiceChooseResult {
  const parsed = diceChooseAckDto.safeParse(answer);
  if (!parsed.success) return { ok: false, failure: { kind: 'unexpected' } };
  if (parsed.data.ok) return parsed.data;
  const failure = CHOOSE_FAILURE_BY_CODE[parsed.data.error.code] ?? { kind: 'unexpected' };
  return { ok: false, failure };
}
