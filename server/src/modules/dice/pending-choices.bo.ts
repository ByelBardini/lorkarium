import {
  customDieTallyOf,
  type CustomDieFace,
  type CustomDiePick,
  type CustomDieSymbol,
  type CustomDieTally,
} from '@lorkarium/game-core';
import { ForbiddenActionError } from '../campaigns/campaigns.error';
import type { DiceAudience } from './dice-roll.bo';
import {
  InvalidDiceChoiceError,
  RollAlreadyChosenError,
  RollChoiceExpiredError,
} from './dice.error';

/** A roll as the choice needs it: each part's dice in throw order (`null` = a common die), the
 *  table's symbols at the time of the roll and when the window closes. */
export type PendingRoll = Readonly<{
  rollId: string;
  campaignId: string;
  rollerId: string;
  audience: DiceAudience;
  parts: readonly (readonly (CustomDieFace | null)[])[];
  symbols: readonly CustomDieSymbol[];
  closesAtMs: number;
}>;

/** The option picked for the mixed face of `die` (throw order) in `part`, both from 0. */
export type DiceChoicePick = Readonly<{ part: number; die: number; option: 0 | 1 }>;

export type DiceChoiceRequest = Readonly<{
  campaignId: string;
  rollId: string;
  chooserId: string;
  chooserIsMaster: boolean;
  picks: readonly DiceChoicePick[];
}>;

/** The chosen roll and the final tally of each part (`null` on a part without custom dice). */
export type ChosenRoll = Readonly<{ roll: PendingRoll; tallies: (CustomDieTally | null)[] }>;

type HeldRoll = { readonly roll: PendingRoll; chosen: boolean };

const isMixed = (face: CustomDieFace | null): boolean => face?.options.length === 2;

/**
 * The rolls whose mixed faces wait for a pick, in memory: at most one per person per table (the
 * next roll there closes the previous), each until its window closes. Nothing is written: a
 * restart forgets them, as it forgets the roll itself. The clock is read by the caller.
 *
 * Example: `pending.hold(roll, now); pending.choose(request, now).tallies`
 */
export class PendingChoicesBo {
  private readonly byRoll = new Map<string, HeldRoll>();
  private readonly lastRollOf = new Map<string, string>();

  /** How many rolls are held, the chosen ones included until their window closes. */
  get size(): number {
    return this.byRoll.size;
  }

  /** Closes the roller's previous choice at the table and keeps this roll if a face is mixed.
   *
   *  Example: `pending.hold(pendingRollOf(event, audience), clock.now().getTime())` */
  hold(roll: PendingRoll, nowMs: number): void {
    this.forgetClosed(nowMs);
    const seat = seatOf(roll.campaignId, roll.rollerId);
    this.forget(this.lastRollOf.get(seat));
    if (!roll.parts.some((dice) => dice.some(isMixed))) return;
    this.byRoll.set(roll.rollId, { roll, chosen: false });
    this.lastRollOf.set(seat, roll.rollId);
  }

  /** The final tally once the roller or a master picked every mixed face; once per roll.
   *
   *  Example: `pending.choose({ campaignId, rollId, chooserId, chooserIsMaster, picks }, now)` */
  choose(request: DiceChoiceRequest, nowMs: number): ChosenRoll {
    const held = this.openHeldOf(request, nowMs);
    requireChooser(held.roll, request);
    if (held.chosen) throw new RollAlreadyChosenError(request.rollId);
    const tallies = talliesOf(held.roll, request.picks);
    held.chosen = true;
    return { roll: held.roll, tallies };
  }

  // Another table's roll answers as an unknown one: the id of a roll elsewhere never leaks.
  private openHeldOf(request: DiceChoiceRequest, nowMs: number): HeldRoll {
    const held = this.byRoll.get(request.rollId);
    if (!held || held.roll.campaignId !== request.campaignId) {
      throw new RollChoiceExpiredError(request.rollId);
    }
    if (nowMs < held.roll.closesAtMs) return held;
    this.forget(request.rollId);
    throw new RollChoiceExpiredError(request.rollId);
  }

  private forgetClosed(nowMs: number): void {
    for (const [rollId, held] of this.byRoll) {
      if (nowMs >= held.roll.closesAtMs) this.forget(rollId);
    }
  }

  private forget(rollId: string | undefined): void {
    const held = rollId === undefined ? undefined : this.byRoll.get(rollId);
    if (!held) return;
    this.byRoll.delete(held.roll.rollId);
    this.lastRollOf.delete(seatOf(held.roll.campaignId, held.roll.rollerId));
  }
}

function seatOf(campaignId: string, userId: string): string {
  return `${campaignId}:${userId}`;
}

function requireChooser(roll: PendingRoll, request: DiceChoiceRequest): void {
  if (request.chooserIsMaster || request.chooserId === roll.rollerId) return;
  const action = `choose the mixed faces of roll ${roll.rollId}`;
  throw new ForbiddenActionError(
    roll.campaignId,
    request.chooserId,
    action,
    'the roller or a master',
  );
}

function talliesOf(roll: PendingRoll, picks: readonly DiceChoicePick[]): (CustomDieTally | null)[] {
  const chosen = picksByDieOf(roll, picks);
  return roll.parts.map((dice, part) => {
    const faces = dice.flatMap((face, die) => (face ? [{ face, die }] : []));
    if (faces.length === 0) return null;
    const rolled = faces.map(({ face }) => ({ face }));
    const options = faces.map(({ face, die }) => pickOf(chosen, part, die, face));
    return customDieTallyOf(rolled, roll.symbols, options);
  });
}

function picksByDieOf(roll: PendingRoll, picks: readonly DiceChoicePick[]): Map<string, 0 | 1> {
  const chosen = new Map<string, 0 | 1>();
  for (const { part, die, option } of picks) {
    if (!isMixed(roll.parts[part]?.[die] ?? null)) {
      throw new InvalidDiceChoiceError(
        `part ${part} die ${die} is not a mixed face; expected a pick only on the mixed faces`,
      );
    }
    chosen.set(`${part}:${die}`, option);
  }
  return chosen;
}

function pickOf(
  chosen: ReadonlyMap<string, 0 | 1>,
  part: number,
  die: number,
  face: CustomDieFace,
): CustomDiePick {
  if (!isMixed(face)) return null;
  const option = chosen.get(`${part}:${die}`);
  if (option !== undefined) return option;
  throw new InvalidDiceChoiceError(
    `part ${part} die ${die} has a mixed face without a pick; expected one pick per mixed face`,
  );
}
