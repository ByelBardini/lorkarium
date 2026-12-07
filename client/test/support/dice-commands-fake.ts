import type { DiceChoicePickDto } from '@lorkarium/contracts';
import type {
  DiceChooseResult,
  DiceCommands,
  DiceRollRequest,
  DiceRollResult,
} from '@/services/dice-commands';
import { biaRollAck } from './dice-fixtures';

/** A mixed choice the room sent. */
export type SentChoice = Readonly<{
  campaignId: string;
  rollId: string;
  picks: readonly DiceChoicePickDto[];
}>;

/** The rolls the room sent: `sent` keeps each `{ campaignId, request }`; every one answers
 *  `answer` (ok with Bia's "Acerto", `biaRollAck`, by default). The result itself is played by the test as a
 *  `diceRolled` update of the table session fake.
 *
 *  Example: `deps.dice.answer = { ok: false, failure: { kind: 'rate_limited', retryAfterSeconds: 1 } }` */
export class DiceCommandsFake implements DiceCommands {
  readonly sent: Array<Readonly<{ campaignId: string; request: DiceRollRequest }>> = [];
  answer: DiceRollResult = biaRollAck();
  /** Each `choose`, answered by `chooseAnswer` (`unexpected` until the test sets it). */
  readonly choices: SentChoice[] = [];
  chooseAnswer: DiceChooseResult = { ok: false, failure: { kind: 'unexpected' } };

  async roll(campaignId: string, request: DiceRollRequest): Promise<DiceRollResult> {
    this.sent.push({ campaignId, request });
    return this.answer;
  }

  async choose(
    campaignId: string,
    rollId: string,
    picks: readonly DiceChoicePickDto[],
  ): Promise<DiceChooseResult> {
    this.choices.push({ campaignId, rollId, picks });
    return this.chooseAnswer;
  }
}
