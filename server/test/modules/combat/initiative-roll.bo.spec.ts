import { describe, expect, it } from 'vitest';
import { CampaignAccessBo } from '../../../src/modules/campaigns/campaign-access.bo';
import { ForbiddenActionError } from '../../../src/modules/campaigns/campaigns.error';
import type { CombatState } from '../../../src/modules/combat/combat.bo';
import {
  CombatNotActiveError,
  CombatantNotFoundError,
  InitiativeAlreadySetError,
  InvalidInitiativeError,
} from '../../../src/modules/combat/combat.error';
import {
  InitiativeRollBo,
  type InitiativeLabels,
} from '../../../src/modules/combat/initiative-roll.bo';
import { InvalidDiceExpressionError } from '../../../src/modules/dice/dice.error';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, DUDA_ID, VHARN_ID } from '../../support/campaigns-factories';

const KAEL = { id: 'c-kael', tokens: [{ tokenId: 't-kael', controllerIds: [BIA_ID] }] };
const ORC = { id: 'c-orc', tokens: [{ tokenId: 't-orc', controllerIds: [] }] };
const GOBLINS = {
  id: 'c-goblins',
  tokens: [
    { tokenId: 't-goblin', controllerIds: [] },
    { tokenId: 't-lobo', controllerIds: [] },
  ],
};
const SPY = { id: 'c-spy', tokens: [{ tokenId: 't-spy', controllerIds: [] }] };

const LABELS: InitiativeLabels = {
  entryNames: new Map([['c-goblins', null]]),
  tokens: [
    { tokenId: 't-kael', name: 'Kael', hidden: false },
    { tokenId: 't-orc', name: 'Orc', hidden: false },
    { tokenId: 't-goblin', name: 'Goblin', hidden: false },
    { tokenId: 't-lobo', name: 'Lobo', hidden: true },
    { tokenId: 't-spy', name: 'Espiã', hidden: true },
  ],
};

function combatWith(initiatives: Readonly<Record<string, number | null>> = {}): CombatState {
  const entries = [KAEL, ORC, GOBLINS, SPY].map((entry, tieOrder) => ({
    ...entry,
    initiative: initiatives[entry.id] ?? null,
    tieOrder,
  }));
  return {
    id: 'combat-1',
    round: 1,
    currentCombatantId: null,
    rollingInitiative: true,
    combatants: entries,
  };
}

function boOf(userId: string, combat: CombatState | null = combatWith()): InitiativeRollBo {
  const role = userId === ANA_ID ? 'master' : userId === DUDA_ID ? 'spectator' : 'player';
  const access = new CampaignAccessBo({ campaignId: VHARN_ID, userId, role });
  return new InitiativeRollBo(access, combat, '1d20');
}

describe('InitiativeRollBo.plan — who rolls, what rolls and the label', () => {
  it('Bia rolls her blank Kael with 5+1d6: 1d20+5+1d6, "Iniciativa · Kael", public', () => {
    const planned = boOf(BIA_ID).plan([{ combatantId: 'c-kael', modifier: '5+1d6' }], LABELS);

    expect(planned).toEqual([
      {
        combatantId: 'c-kael',
        expression: '1d20+5+1d6',
        label: 'Iniciativa · Kael',
        visibility: 'public',
      },
    ]);
  });

  it('an empty modifier rolls the table formula alone', () => {
    const [planned] = boOf(BIA_ID).plan([{ combatantId: 'c-kael', modifier: '' }], LABELS);

    expect(planned?.expression).toBe('1d20');
  });

  it('Bia cannot reroll Kael once it has 21: INITIATIVE_ALREADY_SET citing the entry and value', () => {
    const bo = boOf(BIA_ID, combatWith({ 'c-kael': 21 }));

    const plan = (): unknown => bo.plan([{ combatantId: 'c-kael', modifier: '' }], LABELS);

    expect(plan).toThrow(InitiativeAlreadySetError);
    expect(plan).toThrow(/c-kael already has initiative 21/);
  });

  it('a rolled 0 is a value too: Bia cannot reroll it', () => {
    const bo = boOf(BIA_ID, combatWith({ 'c-kael': 0 }));

    expect(() => bo.plan([{ combatantId: 'c-kael', modifier: '' }], LABELS)).toThrow(
      InitiativeAlreadySetError,
    );
  });

  it('the master rerolls Kael with 21', () => {
    const bo = boOf(ANA_ID, combatWith({ 'c-kael': 21 }));

    const planned = bo.plan([{ combatantId: 'c-kael', modifier: '2' }], LABELS);

    expect(planned.map(({ expression }) => expression)).toEqual(['1d20+2']);
  });

  it('Bia cannot roll the Orc: FORBIDDEN citing the token', () => {
    const plan = (): unknown => boOf(BIA_ID).plan([{ combatantId: 'c-orc', modifier: '' }], LABELS);

    expect(plan).toThrow(ForbiddenActionError);
    expect(plan).toThrow(/t-orc/);
  });

  it('an entry of another combat (or none) is COMBATANT_NOT_FOUND', () => {
    expect(() => boOf(ANA_ID).plan([{ combatantId: 'c-elsewhere', modifier: '' }], LABELS)).toThrow(
      CombatantNotFoundError,
    );
  });

  it('without a combat in the scene, COMBAT_NOT_ACTIVE', () => {
    expect(() =>
      boOf(ANA_ID, null).plan([{ combatantId: 'c-kael', modifier: '' }], LABELS),
    ).toThrow(CombatNotActiveError);
  });

  it('an entry only of hidden tokens rolls for the masters', () => {
    const [planned] = boOf(ANA_ID).plan([{ combatantId: 'c-spy', modifier: '' }], LABELS);

    expect(planned).toMatchObject({ label: 'Iniciativa · Espiã', visibility: 'masters' });
  });

  it('a mixed entry rolls in public, named only by its seen tokens', () => {
    const [planned] = boOf(ANA_ID).plan([{ combatantId: 'c-goblins', modifier: '' }], LABELS);

    expect(planned).toMatchObject({ label: 'Iniciativa · Goblin', visibility: 'public' });
  });

  it('an unnamed entry of two seen tokens reads "Goblin e mais 1", in name order', () => {
    const seen: InitiativeLabels = {
      ...LABELS,
      tokens: LABELS.tokens.map((token) => ({ ...token, hidden: false })),
    };

    const [planned] = boOf(ANA_ID).plan([{ combatantId: 'c-goblins', modifier: '' }], seen);

    expect(planned?.label).toBe('Iniciativa · Goblin e mais 1');
  });

  it("the master's name of the entry wins over its tokens", () => {
    const named = { ...LABELS, entryNames: new Map([['c-goblins', 'Inimigos']]) };

    const [planned] = boOf(ANA_ID).plan([{ combatantId: 'c-goblins', modifier: '' }], named);

    expect(planned?.label).toBe('Iniciativa · Inimigos');
  });

  it('a name of 50 characters is cut to a label of 40 ending in "…"', () => {
    const long = { ...LABELS, entryNames: new Map([['c-orc', 'O'.repeat(50)]]) };

    const [planned] = boOf(ANA_ID).plan([{ combatantId: 'c-orc', modifier: '' }], long);

    expect(planned?.label).toHaveLength(40);
    expect(planned?.label).toBe(`Iniciativa · ${'O'.repeat(26)}…`);
  });

  it('modifier 5+d refuses the whole command before planning any roll', () => {
    const plan = (): unknown =>
      boOf(ANA_ID).plan(
        [
          { combatantId: 'c-orc', modifier: '2' },
          { combatantId: 'c-goblins', modifier: '5+d' },
        ],
        LABELS,
      );

    expect(plan).toThrow(InvalidDiceExpressionError);
    expect(plan).toThrow(/5\+d/);
  });

  it('a modifier with a table die is refused as an unreadable expression', () => {
    expect(() => boOf(ANA_ID).plan([{ combatantId: 'c-orc', modifier: '1dF' }], LABELS)).toThrow(
      InvalidDiceExpressionError,
    );
  });
});

describe('InitiativeRollBo.initiativeOf — the rolled total as an initiative', () => {
  it('a total within ±999 is the initiative', () => {
    expect(boOf(ANA_ID).initiativeOf('c-orc', 23)).toBe(23);
    expect(boOf(ANA_ID).initiativeOf('c-orc', -999)).toBe(-999);
  });

  it('a total of 1000 is INVALID_INITIATIVE citing the entry and the total', () => {
    const initiative = (): unknown => boOf(ANA_ID).initiativeOf('c-orc', 1000);

    expect(initiative).toThrow(InvalidInitiativeError);
    expect(initiative).toThrow(/c-orc rolled 1000/);
  });
});
