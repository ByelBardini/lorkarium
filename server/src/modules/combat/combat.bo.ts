import {
  advanceTurn,
  initiative,
  moveWithinTie,
  orderCombatants,
  retreatTurn,
  type AdvancedTurn,
  type OrderEntry,
  type TieDirection,
  type TurnState,
} from '@lorkarium/game-core';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import { TokenAccessBo } from '../tokens/token-access.bo';
import type { CombatPhase } from './combat.dao';
import {
  CombatNotActiveError,
  CombatantNotFoundError,
  InitiativePhaseOverError,
  RollingInitiativeError,
  TurnAlreadyChangedError,
} from './combat.error';

/** A token of an entry and who controls it. */
export type CombatantToken = Readonly<{ tokenId: string; controllerIds: readonly string[] }>;

export type CombatantState = Readonly<{
  id: string;
  tokens: readonly CombatantToken[];
  initiative: number | null;
  tieOrder: number;
}>;

export type CombatState = Readonly<{
  id: string;
  round: number;
  currentCombatantId: string | null;
  /** The table is rolling its initiative: nobody is on turn until the master begins round 1. */
  rollingInitiative: boolean;
  combatants: readonly CombatantState[];
}>;

/** What decides the initiative phase: whether the players roll their own (the table's rule). */
export type InitiativeRule = Readonly<{ playersRoll: boolean }>;

export type TieOrderChange = Readonly<{ combatantId: string; tieOrder: number }>;

/** The turn decisions (spec §3.5, §3.9): the master runs the combat; whoever controls every token
 *  of an entry sets its initiative and passes its turn. Who is in it is the `CombatRosterBo`'s; the
 *  order and the turns are the game-core's.
 *
 *  Example: `new CombatBo(access, state).nextTurn(command.fromCombatantId)` */
export class CombatBo {
  constructor(
    private readonly access: CampaignAccessBo,
    private readonly combat: CombatState | null,
  ) {}

  end(): CombatState {
    this.access.requireMaster('end the combat');
    return this.active();
  }

  moveInTie(combatantId: string, direction: TieDirection): TieOrderChange[] {
    this.access.requireMaster('reorder a tie');
    const combat = this.active();
    this.combatant(combatantId);
    const moved = moveWithinTie(combat.combatants, combatantId, direction);
    return moved
      .filter((entry, index) => entry.tieOrder !== combat.combatants[index]?.tieOrder)
      .map(({ id, tieOrder }) => ({ combatantId: id, tieOrder }));
  }

  /** With the players rolling their own, only the master types an initiative: the value comes
   *  from the roll. */
  setInitiative(combatantId: string, value: number | null, rule: InitiativeRule): number | null {
    const entry = this.combatant(combatantId);
    if (rule.playersRoll && !this.access.isMaster()) {
      this.access.forbid(
        `set the initiative of entry ${entry.id}`,
        'the master role while players roll',
      );
    }
    this.requireEntryControl(entry, 'set the initiative of');
    return initiative(value);
  }

  /** "Começar rodada 1": the turn goes to the first of the order (the blank ones are last). */
  beginRounds(): TurnState {
    this.access.requireMaster('begin the rounds');
    const combat = this.active();
    if (!combat.rollingInitiative) throw new InitiativePhaseOverError(combat.id);
    return { round: 1, currentId: this.order()[0] ?? null };
  }

  nextTurn(fromCombatantId: string): AdvancedTurn {
    this.requireRounds('pass the turn');
    const combat = this.turnFrom(fromCombatantId);
    const current = combat.combatants.find(({ id }) => id === combat.currentCombatantId);
    if (current) this.requireEntryControl(current, 'pass the turn of');
    else this.access.requireMaster('start the turns');
    return advanceTurn(this.order(), turnOf(combat));
  }

  previousTurn(fromCombatantId: string): TurnState {
    this.access.requireMaster('go back a turn');
    this.requireRounds('go back a turn');
    return retreatTurn(this.order(), turnOf(this.turnFrom(fromCombatantId)));
  }

  /** Ids in turn order (highest initiative first, ties by order of entry). */
  order(): string[] {
    return orderCombatants(this.combat?.combatants ?? []).map(({ id }) => id);
  }

  private requireRounds(action: string): void {
    const combat = this.active();
    if (combat.rollingInitiative) throw new RollingInitiativeError(combat.id, action);
  }

  private turnFrom(fromCombatantId: string): CombatState {
    const combat = this.active();
    if (combat.currentCombatantId !== fromCombatantId) {
      throw new TurnAlreadyChangedError(fromCombatantId, combat.currentCombatantId);
    }
    return combat;
  }

  private active(): CombatState {
    if (!this.combat) throw new CombatNotActiveError(this.access.campaignIdOf());
    return this.combat;
  }

  private combatant(combatantId: string): CombatantState {
    return entryIn(this.active(), combatantId);
  }

  private requireEntryControl(entry: CombatantState, action: string): void {
    requireEntryControl(this.access, entry, action);
  }
}

/** The master runs any entry; a player only one whose every token they control, and never one
 *  without tokens. The first token they do not control is the one the refusal cites.
 *
 *  Example: `requireEntryControl(access, entryIn(combat, combatantId), 'roll the initiative of')` */
export function requireEntryControl(
  access: CampaignAccessBo,
  entry: CombatantState,
  action: string,
): void {
  if (entry.tokens.length === 0) access.requireMaster(`${action} entry ${entry.id}`);
  for (const token of entry.tokens) new TokenAccessBo(access, token).requireControl(action);
}

/** How a new combat opens: with the players rolling their own initiative, in the rolling phase
 *  and nobody on turn; otherwise on the first of the order (the highest initiative).
 *
 *  Example: `openingTurnOf(started.combatants, { playersRoll: true }) // { rollingInitiative: true, currentId: null }` */
export function openingTurnOf(
  combatants: readonly OrderEntry[],
  rule: InitiativeRule,
): CombatPhase {
  if (rule.playersRoll) return { rollingInitiative: true, currentId: null };
  return { rollingInitiative: false, currentId: orderCombatants(combatants)[0]?.id ?? null };
}

/** The entry `combatantId` of the combat; one of another combat is COMBATANT_NOT_FOUND.
 *
 *  Example: `entryIn(combat, command.combatantId)` */
export function entryIn(combat: CombatState, combatantId: string): CombatantState {
  const found = combat.combatants.find(({ id }) => id === combatantId);
  if (!found) throw new CombatantNotFoundError(combat.id, combatantId);
  return found;
}

/** The game-core turn speaks of `currentId`; the combat row of `currentCombatantId`.
 *
 *  Example: `advanceTurn(order, turnOf(combat))` */
export function turnOf(combat: CombatState): TurnState {
  return { round: combat.round, currentId: combat.currentCombatantId };
}
