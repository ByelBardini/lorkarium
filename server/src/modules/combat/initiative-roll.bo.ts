import { DiceNotationError, initiative, initiativeExpressionOf } from '@lorkarium/game-core';
import type { CampaignAccessBo } from '../campaigns/campaign-access.bo';
import { InvalidDiceExpressionError } from '../dice/dice.error';
import { entryIn, requireEntryControl, type CombatState, type CombatantState } from './combat.bo';
import {
  CombatNotActiveError,
  InitiativeAlreadySetError,
  InvalidInitiativeError,
} from './combat.error';

/** The label ceiling of a roll: the contract's `DICE_ROLL_LABEL_MAX_LENGTH`. */
const LABEL_MAX_LENGTH = 40;
const LABEL_PREFIX = 'Iniciativa';

/** A token of the scene as the label needs it: its name and whether it is hidden. */
export type InitiativeToken = Readonly<{ tokenId: string; name: string; hidden: boolean }>;

/** What names an entry: the master's name of each entry (`null` = none) and its tokens. */
export type InitiativeLabels = Readonly<{
  entryNames: ReadonlyMap<string, string | null>;
  tokens: readonly InitiativeToken[];
}>;

export type InitiativeRollItem = Readonly<{ combatantId: string; modifier: string }>;

/** One roll the command throws: the expression, its label and who sees it. */
export type PlannedInitiativeRoll = Readonly<{
  combatantId: string;
  expression: string;
  label: string;
  visibility: 'public' | 'masters';
}>;

/** Who rolls which initiative and what (spec §3.5): the master any entry at any time; a player
 *  only the blank entries they run. The expression is the table formula plus the modifier, read
 *  for every item before anything rolls.
 *
 *  Example: `new InitiativeRollBo(access, combat, '1d20').plan(command.rolls, labels)` */
export class InitiativeRollBo {
  constructor(
    private readonly access: CampaignAccessBo,
    private readonly combat: CombatState | null,
    private readonly formula: string,
  ) {}

  plan(rolls: readonly InitiativeRollItem[], labels: InitiativeLabels): PlannedInitiativeRoll[] {
    return rolls.map(({ combatantId, modifier }) => {
      const entry = this.rollable(combatantId);
      const tokens = tokensOf(entry, labels.tokens);
      const hidden = tokens.length > 0 && tokens.every((token) => token.hidden);
      const named = hidden ? tokens : tokens.filter((token) => !token.hidden);
      const name = labels.entryNames.get(combatantId) ?? tokenNamesOf(named);
      const expression = this.expressionOf(modifier);
      return { combatantId, expression, label: labelOf(name), visibility: visibilityOf(hidden) };
    });
  }

  /** The rolled total as the entry's initiative; out of ±999 refuses the whole command. */
  initiativeOf(combatantId: string, total: number): number {
    try {
      return initiative(total) ?? total;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new InvalidInitiativeError(combatantId, total);
    }
  }

  private rollable(combatantId: string): CombatantState {
    if (!this.combat) throw new CombatNotActiveError(this.access.campaignIdOf());
    const entry = entryIn(this.combat, combatantId);
    if (this.access.isMaster()) return entry;
    requireEntryControl(this.access, entry, 'roll the initiative of');
    if (entry.initiative !== null) throw new InitiativeAlreadySetError(entry.id, entry.initiative);
    return entry;
  }

  private expressionOf(modifier: string): string {
    try {
      return initiativeExpressionOf(this.formula, modifier);
    } catch (error) {
      if (!(error instanceof DiceNotationError)) throw error;
      throw new InvalidDiceExpressionError(null, modifier, error.message);
    }
  }
}

function tokensOf(entry: CombatantState, tokens: readonly InitiativeToken[]): InitiativeToken[] {
  const ids = new Set(entry.tokens.map(({ tokenId }) => tokenId));
  return tokens.filter(({ tokenId }) => ids.has(tokenId));
}

// The same reading as the tracker's ("Goblin e mais 1"), in name order.
function tokenNamesOf(tokens: readonly InitiativeToken[]): string | null {
  const [first, ...others] = [...tokens].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!first) return null;
  return others.length === 0 ? first.name : `${first.name} e mais ${others.length}`;
}

function labelOf(name: string | null): string {
  const label = name === null ? LABEL_PREFIX : `${LABEL_PREFIX} · ${name}`;
  if (label.length <= LABEL_MAX_LENGTH) return label;
  return `${label.slice(0, LABEL_MAX_LENGTH - 1)}…`;
}

// The same rule as the veil: an entry only of hidden tokens is not seen by the players.
function visibilityOf(hidden: boolean): PlannedInitiativeRoll['visibility'] {
  return hidden ? 'masters' : 'public';
}
