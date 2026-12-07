import { CUSTOM_DICE_MAX, CUSTOM_DIE_SYMBOLS_MAX } from '@lorkarium/contracts';

export type CustomDiceErrorCode =
  | 'CUSTOM_DIE_NOT_FOUND'
  | 'CUSTOM_DIE_CODE_TAKEN'
  | 'INVALID_CUSTOM_DIE'
  | 'CUSTOM_DICE_LIMIT'
  | 'SYMBOL_NOT_FOUND'
  | 'SYMBOL_NAME_TAKEN'
  | 'SYMBOL_LIMIT'
  | 'SYMBOL_IN_USE'
  | 'INVALID_SYMBOL_PAIR';

/** Every refusal of the custom dice of their own; the edge turns `code` into the HTTP status. */
export class CustomDiceError extends Error {
  constructor(
    readonly code: CustomDiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CustomDiceError';
  }
}

// Same code for "does not exist" and "of another table": telling them apart leaks which ids exist.
export class CustomDieNotFoundError extends CustomDiceError {
  constructor(campaignId: string, dieId: string) {
    super('CUSTOM_DIE_NOT_FOUND', `custom die ${dieId} is not a die of table ${campaignId}`);
  }
}

export class CustomDieCodeTakenError extends CustomDiceError {
  constructor(campaignId: string, code: string) {
    super(
      'CUSTOM_DIE_CODE_TAKEN',
      `code ${JSON.stringify(code)} is already a die of table ${campaignId}: expected a code unique without case`,
    );
  }
}

/** The die the game-core refuses; the message is the domain's, citing the offending value. */
export class InvalidCustomDieError extends CustomDiceError {
  constructor(detail: string) {
    super('INVALID_CUSTOM_DIE', detail);
  }
}

export class CustomDiceLimitError extends CustomDiceError {
  constructor(stored: number) {
    super(
      'CUSTOM_DICE_LIMIT',
      `the table keeps ${stored} custom dice: expected at most ${CUSTOM_DICE_MAX}`,
    );
  }
}

export class SymbolNotFoundError extends CustomDiceError {
  constructor(campaignId: string, symbolId: string) {
    super('SYMBOL_NOT_FOUND', `symbol ${symbolId} is not a symbol of table ${campaignId}`);
  }
}

export class SymbolNameTakenError extends CustomDiceError {
  constructor(campaignId: string, name: string) {
    super(
      'SYMBOL_NAME_TAKEN',
      `symbol name ${JSON.stringify(name)} is already used in table ${campaignId}: expected a name unique without case`,
    );
  }
}

export class SymbolLimitError extends CustomDiceError {
  constructor(stored: number) {
    super(
      'SYMBOL_LIMIT',
      `the table keeps ${stored} symbols: expected at most ${CUSTOM_DIE_SYMBOLS_MAX}`,
    );
  }
}

/** Deleting a symbol a face still gives; `dieNames` tells the master which dice to edit first. */
export class SymbolInUseError extends CustomDiceError {
  constructor(
    symbolId: string,
    readonly dieNames: readonly string[],
  ) {
    super(
      'SYMBOL_IN_USE',
      `symbol ${symbolId} is given by the dice ${dieNames.join(', ')}: expected no face to give it`,
    );
  }
}

export class InvalidSymbolPairError extends CustomDiceError {
  constructor(detail: string) {
    super('INVALID_SYMBOL_PAIR', detail);
  }
}
