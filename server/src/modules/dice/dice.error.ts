export type DiceErrorCode =
  'INVALID_DICE_EXPRESSION' | 'ROLL_CHOICE_EXPIRED' | 'ROLL_ALREADY_CHOSEN' | 'INVALID_BODY';

/** Every dice refusal of its own; the edges (the dice gateway, the saved rolls routes) turn
 *  `code` into the ack error or the HTTP status. */
export class DiceError extends Error {
  constructor(
    readonly code: DiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DiceError';
  }
}

/** A piece the game-core cannot read; `part` counts from 1 for the person (null when the whole
 *  composition is refused, like too many dice). Shared by the roll and the saved rolls. */
export class InvalidDiceExpressionError extends DiceError {
  constructor(
    readonly part: number | null,
    readonly expression: string | null,
    readonly reason: string,
  ) {
    const where = part === null ? 'the roll' : `part ${part} ("${expression}")`;
    super('INVALID_DICE_EXPRESSION', `${where} cannot be read: ${reason}`);
  }
}

/** The roll has no choice open: unknown, of another table (the same answer, so no id leaks),
 *  past its 5 min or closed by the roller's next roll at the table. */
export class RollChoiceExpiredError extends DiceError {
  constructor(readonly rollId: string) {
    super(
      'ROLL_CHOICE_EXPIRED',
      `roll ${rollId} has no choice open: expected a roll of the last 5 min`,
    );
  }
}

/** The mixed faces of a roll are chosen once, by the roller or a master. */
export class RollAlreadyChosenError extends DiceError {
  constructor(readonly rollId: string) {
    super('ROLL_ALREADY_CHOSEN', `roll ${rollId} was already chosen: expected one choice per roll`);
  }
}

/** Picks that do not match the mixed faces of the roll; the message names the part and the die
 *  (from 0, as the picks count them). */
export class InvalidDiceChoiceError extends DiceError {
  constructor(readonly detail: string) {
    super('INVALID_BODY', detail);
  }
}
