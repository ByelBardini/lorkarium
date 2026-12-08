export type CombatErrorCode =
  | 'COMBAT_NOT_ACTIVE'
  | 'COMBAT_ALREADY_ACTIVE'
  | 'TURN_ALREADY_CHANGED'
  | 'COMBATANT_NOT_FOUND'
  | 'INITIATIVE_PHASE_OVER'
  | 'ROLLING_INITIATIVE'
  | 'INITIATIVE_ALREADY_SET'
  | 'INVALID_INITIATIVE';

/** Every combat refusal of its own; the gateway turns `code` into the ack error. */
export class CombatError extends Error {
  constructor(
    readonly code: CombatErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CombatError';
  }
}

export class CombatNotActiveError extends CombatError {
  constructor(readonly campaignId: string) {
    super('COMBAT_NOT_ACTIVE', `campaign ${campaignId} has no combat in its scene`);
  }
}

export class CombatAlreadyActiveError extends CombatError {
  constructor(readonly combatId: string) {
    super('COMBAT_ALREADY_ACTIVE', `the scene already has combat ${combatId}; end it first`);
  }
}

// "Next turn" from the master and "Passar a vez" from the player at once must move it once.
export class TurnAlreadyChangedError extends CombatError {
  constructor(
    readonly fromCombatantId: string,
    readonly currentCombatantId: string | null,
  ) {
    super(
      'TURN_ALREADY_CHANGED',
      `the turn was asked to move from ${fromCombatantId}, but it is ${currentCombatantId ?? 'nobody'}'s`,
    );
  }
}

export class CombatantNotFoundError extends CombatError {
  constructor(
    readonly combatId: string,
    readonly combatantId: string,
  ) {
    super('COMBATANT_NOT_FOUND', `combat ${combatId} has no combatant ${combatantId}`);
  }
}

// Two "Começar rodada 1" at once must begin the rounds once.
export class InitiativePhaseOverError extends CombatError {
  constructor(readonly combatId: string) {
    super(
      'INITIATIVE_PHASE_OVER',
      `combat ${combatId} already began its rounds; expected it still rolling initiative`,
    );
  }
}

// The first turn comes only from "Começar rodada 1": a turn passed while rolling would skip it.
export class RollingInitiativeError extends CombatError {
  constructor(
    readonly combatId: string,
    readonly action: string,
  ) {
    super(
      'ROLLING_INITIATIVE',
      `combat ${combatId} is still rolling initiative; cannot ${action} before "begin rounds"`,
    );
  }
}

// A player who could reroll would roll until a 20 comes; the master corrects instead.
export class InitiativeAlreadySetError extends CombatError {
  constructor(
    readonly combatantId: string,
    readonly initiative: number,
  ) {
    super(
      'INITIATIVE_ALREADY_SET',
      `entry ${combatantId} already has initiative ${initiative}; expected a blank entry to roll`,
    );
  }
}

/** A rolled total the initiative cannot hold (out of ±999): nothing is saved nor published. */
export class InvalidInitiativeError extends CombatError {
  constructor(
    readonly combatantId: string,
    readonly total: number,
  ) {
    super(
      'INVALID_INITIATIVE',
      `entry ${combatantId} rolled ${total}; expected a whole number within −999…999`,
    );
  }
}
