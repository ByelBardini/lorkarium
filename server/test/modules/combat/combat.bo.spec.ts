import { describe, expect, it } from 'vitest';
import { CampaignAccessBo } from '../../../src/modules/campaigns/campaign-access.bo';
import { CombatBo, openingTurnOf, type CombatState } from '../../../src/modules/combat/combat.bo';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, CAIO_ID, VHARN_ID } from '../../support/campaigns-factories';

const KAEL = {
  id: 'c-kael',
  tokens: [{ tokenId: 't-kael', controllerIds: [BIA_ID] }],
  initiative: 18,
  tieOrder: 0,
};
const LYRA = {
  id: 'c-lyra',
  tokens: [{ tokenId: 't-lyra', controllerIds: [CAIO_ID] }],
  initiative: 14,
  tieOrder: 1,
};
const GOBLIN = {
  id: 'c-goblin',
  tokens: [{ tokenId: 't-goblin', controllerIds: [] }],
  initiative: -2,
  tieOrder: 2,
};
const INIMIGOS = {
  id: 'c-inimigos',
  tokens: [
    { tokenId: 't-goblin', controllerIds: [CAIO_ID] },
    { tokenId: 't-lobo', controllerIds: [CAIO_ID] },
  ],
  initiative: 15,
  tieOrder: 3,
};
const FERAS = {
  id: 'c-feras',
  tokens: [
    { tokenId: 't-goblin', controllerIds: [CAIO_ID] },
    { tokenId: 't-lobo', controllerIds: [] },
  ],
  initiative: 15,
  tieOrder: 3,
};
const COVIL = { id: 'c-covil', tokens: [], initiative: 20, tieOrder: 4 };
const RULE_OFF = { playersRoll: false } as const;
const RULE_ON = { playersRoll: true } as const;

function combat(overrides: Partial<CombatState> = {}): CombatState {
  return {
    id: 'combat',
    round: 1,
    currentCombatantId: 'c-kael',
    rollingInitiative: false,
    combatants: [KAEL, LYRA, GOBLIN],
    ...overrides,
  };
}

function as(userId: string, state: CombatState | null = combat()): CombatBo {
  const role = userId === ANA_ID ? 'master' : 'player';
  return new CombatBo(new CampaignAccessBo({ campaignId: VHARN_ID, userId, role }), state);
}

describe('CombatBo', () => {
  it.each([
    ['end', (bo: CombatBo) => bo.end()],
    ['previousTurn', (bo: CombatBo) => bo.previousTurn('c-kael')],
  ])('a player calling %s is FORBIDDEN', (_, call) => {
    expect(() => call(as(BIA_ID))).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('any command with no combat is COMBAT_NOT_ACTIVE', () => {
    expect(() => as(ANA_ID, null).nextTurn('c-kael')).toThrow(
      expect.objectContaining({ code: 'COMBAT_NOT_ACTIVE' }),
    );
  });

  it('Bia sets the initiative of her Kael; Caio cannot set it', () => {
    expect(as(BIA_ID).setInitiative('c-kael', 20, RULE_OFF)).toBe(20);
    expect(() => as(CAIO_ID).setInitiative('c-kael', 20, RULE_OFF)).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('Bia passes the turn when it is Kael’s', () => {
    expect(as(BIA_ID).nextTurn('c-kael')).toEqual({
      round: 1,
      currentId: 'c-lyra',
      endedTurnOf: 'c-kael',
    });
  });

  it('Bia passing the turn when it is not hers is FORBIDDEN', () => {
    expect(() => as(BIA_ID, combat({ currentCombatantId: 'c-lyra' })).nextTurn('c-lyra')).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('the master advances any turn, and after the last comes round 2', () => {
    expect(
      as(ANA_ID, combat({ currentCombatantId: 'c-goblin' })).nextTurn('c-goblin'),
    ).toMatchObject({
      round: 2,
      currentId: 'c-kael',
    });
  });

  it('a turn asked from someone who is no longer on turn is TURN_ALREADY_CHANGED', () => {
    expect(() => as(ANA_ID).nextTurn('c-lyra')).toThrow(
      expect.objectContaining({ code: 'TURN_ALREADY_CHANGED' }),
    );
  });

  it('moveInTie swaps the tie order with an equal neighbour only', () => {
    const tied = combat({ combatants: [KAEL, { ...LYRA, initiative: 18 }, GOBLIN] });
    expect(as(ANA_ID, tied).moveInTie('c-lyra', 'up')).toEqual([
      { combatantId: 'c-kael', tieOrder: 1 },
      { combatantId: 'c-lyra', tieOrder: 0 },
    ]);
    expect(as(ANA_ID).moveInTie('c-lyra', 'up')).toEqual([]);
  });

  it('Caio, who controls the Goblin and the Lobo, sets the initiative of Inimigos and passes its turn', () => {
    const state = combat({ currentCombatantId: 'c-inimigos', combatants: [INIMIGOS, KAEL] });

    expect(as(CAIO_ID, state).setInitiative('c-inimigos', 12, RULE_OFF)).toBe(12);
    expect(as(CAIO_ID, state).nextTurn('c-inimigos')).toMatchObject({ currentId: 'c-kael' });
  });

  it('the master runs an entry whose tokens nobody controls', () => {
    const state = combat({ currentCombatantId: 'c-feras', combatants: [FERAS, KAEL] });

    expect(as(ANA_ID, state).nextTurn('c-feras')).toMatchObject({ currentId: 'c-kael' });
  });

  it('Caio, who controls only the Goblin, setting the initiative of the group is FORBIDDEN, citing the Lobo', () => {
    const state = combat({ combatants: [KAEL, FERAS] });
    const set = () => as(CAIO_ID, state).setInitiative('c-feras', 12, RULE_OFF);

    expect(set).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(set).toThrow(/set the initiative of token t-lobo/);
    expect(set).toThrow(new RegExp(CAIO_ID));
  });

  it('a player passing the turn of an entry without tokens is FORBIDDEN', () => {
    const state = combat({ currentCombatantId: 'c-covil', combatants: [COVIL, KAEL] });

    expect(() => as(CAIO_ID, state).nextTurn('c-covil')).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  describe('the "Rolando iniciativa" phase', () => {
    // Kael 21, Orc 14 and Lyra not rolled yet, in that order of entry.
    const ROLLED_KAEL = { ...KAEL, initiative: 21 };
    const ORC = { ...GOBLIN, id: 'c-orc', initiative: 14, tieOrder: 1 };
    const BLANK_LYRA = { ...LYRA, initiative: null, tieOrder: 2 };
    const rolling = combat({
      rollingInitiative: true,
      currentCombatantId: null,
      combatants: [BLANK_LYRA, ROLLED_KAEL, ORC],
    });

    it('with the rule on, the combat opens rolling initiative and nobody on turn', () => {
      expect(openingTurnOf([KAEL, LYRA], RULE_ON)).toEqual({
        rollingInitiative: true,
        currentId: null,
      });
    });

    it('with the rule off, the combat opens on the highest initiative', () => {
      expect(openingTurnOf([LYRA, KAEL], RULE_OFF)).toEqual({
        rollingInitiative: false,
        currentId: 'c-kael',
      });
    });

    it('beginRounds puts Kael (21) on turn in round 1, Lyra in blank at the end', () => {
      const bo = as(ANA_ID, rolling);

      expect(bo.beginRounds()).toEqual({ round: 1, currentId: 'c-kael' });
      expect(bo.order()).toEqual(['c-kael', 'c-orc', 'c-lyra']);
    });

    it('a player beginning the rounds is FORBIDDEN', () => {
      expect(() => as(BIA_ID, rolling).beginRounds()).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('beginRounds once the rounds began is INITIATIVE_PHASE_OVER', () => {
      expect(() => as(ANA_ID).beginRounds()).toThrow(
        expect.objectContaining({
          code: 'INITIATIVE_PHASE_OVER',
          message: expect.stringMatching(/combat combat/),
        }),
      );
    });

    it('beginRounds with no combat is COMBAT_NOT_ACTIVE', () => {
      expect(() => as(ANA_ID, null).beginRounds()).toThrow(
        expect.objectContaining({ code: 'COMBAT_NOT_ACTIVE' }),
      );
    });

    it.each([
      ['nextTurn', (bo: CombatBo) => bo.nextTurn('c-kael')],
      ['previousTurn', (bo: CombatBo) => bo.previousTurn('c-kael')],
    ])('the master calling %s while rolling is ROLLING_INITIATIVE', (_, call) => {
      expect(() => call(as(ANA_ID, rolling))).toThrow(
        expect.objectContaining({
          code: 'ROLLING_INITIATIVE',
          message: expect.stringMatching(/still rolling initiative/),
        }),
      );
    });

    it('Bia typing the initiative of her Kael with the rule on is FORBIDDEN, citing her and the table', () => {
      const set = () => as(BIA_ID, rolling).setInitiative('c-kael', 20, RULE_ON);

      expect(set).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
      expect(set).toThrow(new RegExp(`${BIA_ID}.*set the initiative of entry c-kael.*${VHARN_ID}`));
    });

    it('the master types any initiative with the rule on', () => {
      expect(as(ANA_ID, rolling).setInitiative('c-lyra', 9, RULE_ON)).toBe(9);
    });
  });
});
