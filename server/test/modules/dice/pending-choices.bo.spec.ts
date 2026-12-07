import type { CustomDieFace, CustomDieSymbol } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { ForbiddenActionError } from '../../../src/modules/campaigns/campaigns.error';
import { DICE_CHOICE_WINDOW_MS } from '../../../src/modules/dice/dice-roll.bo';
import {
  InvalidDiceChoiceError,
  RollAlreadyChosenError,
  RollChoiceExpiredError,
} from '../../../src/modules/dice/dice.error';
import {
  PendingChoicesBo,
  type DiceChoiceRequest,
  type PendingRoll,
} from '../../../src/modules/dice/pending-choices.bo';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, CAIO_ID, QUELM_ID, VHARN_ID } from '../../support/campaigns-factories';
import { FALHA_ID, SUCESSO_ID, VANTAGEM_ID } from '../../support/custom-dice-fakes';

const ROLLED_AT = Date.parse('2026-12-06T12:00:00Z');
const FIRST_ROLL = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const SECOND_ROLL = '1b2c3d4e-5f60-4b7c-9d8e-0f1a2b3c4d5e';

const SYMBOLS: CustomDieSymbol[] = [
  { id: SUCESSO_ID, name: 'Sucesso', cancels: FALHA_ID },
  { id: FALHA_ID, name: 'Falha', cancels: SUCESSO_ID },
  { id: VANTAGEM_ID, name: 'Vantagem', cancels: null },
];
const sucesso = { symbols: [{ symbolId: SUCESSO_ID, count: 1 }], value: null };
const vantagem = { symbols: [{ symbolId: VANTAGEM_ID, count: 2 }], value: 1 };
const falha = { symbols: [{ symbolId: FALHA_ID, count: 1 }], value: null };
const MIXED: CustomDieFace = { label: 'S/V', options: [sucesso, vantagem] };
const HIT: CustomDieFace = { label: 'S', options: [sucesso] };
const MISS: CustomDieFace = { label: 'F', options: [falha] };

// Bia's `1d6+2dL8` at Vharn: a common d6, a simple Sucesso and a mixed face; a second piece
// `1dD` with a Falha that cancels the Sucesso across dice of the same piece only.
function pendingRoll(overrides: Partial<PendingRoll> = {}): PendingRoll {
  return {
    rollId: FIRST_ROLL,
    campaignId: VHARN_ID,
    rollerId: BIA_ID,
    audience: { kind: 'table' },
    parts: [[null, HIT, MIXED], [MISS]],
    symbols: SYMBOLS,
    closesAtMs: ROLLED_AT + DICE_CHOICE_WINDOW_MS,
    ...overrides,
  };
}

function choiceBy(
  chooserId: string,
  overrides: Partial<DiceChoiceRequest> = {},
): DiceChoiceRequest {
  return {
    campaignId: VHARN_ID,
    rollId: FIRST_ROLL,
    chooserId,
    chooserIsMaster: chooserId === ANA_ID,
    picks: [{ part: 0, die: 2, option: 1 }],
    ...overrides,
  };
}

function heldRoll(roll: PendingRoll = pendingRoll()): PendingChoicesBo {
  const choices = new PendingChoicesBo();
  choices.hold(roll, ROLLED_AT);
  return choices;
}

describe('PendingChoicesBo.hold', () => {
  it('keeps a roll with a mixed face and leaves one without any out', () => {
    const choices = new PendingChoicesBo();

    choices.hold(pendingRoll(), ROLLED_AT);
    choices.hold(
      pendingRoll({ rollerId: CAIO_ID, rollId: SECOND_ROLL, parts: [[HIT]] }),
      ROLLED_AT,
    );

    expect(choices.size).toBe(1);
    expect(() => choices.choose(choiceBy(CAIO_ID, { rollId: SECOND_ROLL }), ROLLED_AT)).toThrow(
      RollChoiceExpiredError,
    );
  });

  it("Bia's next roll at the table closes her first, Caio's does not", () => {
    const choices = heldRoll();
    choices.hold(pendingRoll({ rollerId: CAIO_ID, rollId: SECOND_ROLL }), ROLLED_AT + 1000);
    expect(choices.choose(choiceBy(BIA_ID), ROLLED_AT + 2000).tallies).toHaveLength(2);

    const again = heldRoll();
    again.hold(pendingRoll({ rollId: SECOND_ROLL, parts: [[HIT]] }), ROLLED_AT + 1000);

    expect(() => again.choose(choiceBy(BIA_ID), ROLLED_AT + 2000)).toThrow(RollChoiceExpiredError);
    expect(again.size).toBe(0);
  });

  it('her roll at another table leaves the one at Vharn open', () => {
    const choices = heldRoll();
    choices.hold(pendingRoll({ campaignId: QUELM_ID, rollId: SECOND_ROLL }), ROLLED_AT + 1000);

    expect(choices.choose(choiceBy(BIA_ID), ROLLED_AT + 2000).tallies).toHaveLength(2);
  });

  it('forgets the rolls whose window closed when another roll comes in', () => {
    const choices = heldRoll();

    choices.hold(
      pendingRoll({ rollerId: CAIO_ID, rollId: SECOND_ROLL }),
      ROLLED_AT + DICE_CHOICE_WINDOW_MS,
    );

    expect(choices.size).toBe(1);
  });
});

describe('PendingChoicesBo.choose', () => {
  it('before 5 min, gives the final tally of each piece with the pick counted', () => {
    const chosen = heldRoll().choose(choiceBy(BIA_ID), ROLLED_AT + DICE_CHOICE_WINDOW_MS - 1);

    expect(chosen.roll.rollerId).toBe(BIA_ID);
    expect(chosen.tallies).toEqual([
      {
        raw: { [SUCESSO_ID]: 1, [VANTAGEM_ID]: 2 },
        net: { [SUCESSO_ID]: 1, [VANTAGEM_ID]: 2 },
        value: 1,
        pending: 0,
      },
      { raw: { [FALHA_ID]: 1 }, net: { [FALHA_ID]: 1 }, value: 0, pending: 0 },
    ]);
  });

  it('a piece without custom dice tallies null', () => {
    const roll = pendingRoll({ parts: [[null], [MIXED]] });

    const chosen = heldRoll(roll).choose(
      choiceBy(BIA_ID, { picks: [{ part: 1, die: 0, option: 0 }] }),
      ROLLED_AT,
    );

    expect(chosen.tallies).toEqual([
      null,
      { raw: { [SUCESSO_ID]: 1 }, net: { [SUCESSO_ID]: 1 }, value: 0, pending: 0 },
    ]);
  });

  it('at exactly 5 min the choice expired', () => {
    const choices = heldRoll();

    expect(() => choices.choose(choiceBy(BIA_ID), ROLLED_AT + DICE_CHOICE_WINDOW_MS)).toThrow(
      RollChoiceExpiredError,
    );
  });

  it('an unknown roll, or one of another table, reads as expired', () => {
    const choices = heldRoll();
    const elsewhere = choiceBy(BIA_ID, { campaignId: QUELM_ID });

    expect(() => choices.choose(elsewhere, ROLLED_AT)).toThrow(RollChoiceExpiredError);
    expect(() => choices.choose(choiceBy(BIA_ID, { rollId: SECOND_ROLL }), ROLLED_AT)).toThrow(
      RollChoiceExpiredError,
    );
    expect(choices.choose(choiceBy(BIA_ID), ROLLED_AT).tallies).toHaveLength(2);
  });

  it('the second choice is ROLL_ALREADY_CHOSEN', () => {
    const choices = heldRoll();
    choices.choose(choiceBy(BIA_ID), ROLLED_AT);

    expect(() => choices.choose(choiceBy(ANA_ID), ROLLED_AT)).toThrow(RollAlreadyChosenError);
  });

  it('a player who did not roll is FORBIDDEN', () => {
    const choices = heldRoll();

    expect(() => choices.choose(choiceBy(CAIO_ID), ROLLED_AT)).toThrow(ForbiddenActionError);
    expect(choices.choose(choiceBy(BIA_ID), ROLLED_AT).tallies).toHaveLength(2);
  });

  it("the master chooses the player's roll", () => {
    const chosen = heldRoll().choose(choiceBy(ANA_ID), ROLLED_AT);

    expect(chosen.tallies[0]?.raw).toEqual({ [SUCESSO_ID]: 1, [VANTAGEM_ID]: 2 });
  });

  it('picks that leave a mixed face out are INVALID_BODY citing the piece and the die', () => {
    const roll = pendingRoll({ parts: [[MIXED, MIXED]] });
    const choices = heldRoll(roll);
    const partial = choiceBy(BIA_ID, { picks: [{ part: 0, die: 0, option: 0 }] });

    expect(() => choices.choose(partial, ROLLED_AT)).toThrow(
      new InvalidDiceChoiceError(
        'part 0 die 1 has a mixed face without a pick; expected one pick per mixed face',
      ),
    );
    expect(choices.choose(choiceBy(BIA_ID, { picks: bothOf() }), ROLLED_AT).tallies).toHaveLength(
      1,
    );
  });

  it.each([
    ['a simple face', { part: 0, die: 1, option: 0 }, 'part 0 die 1 is not a mixed face'],
    ['a common die', { part: 0, die: 0, option: 0 }, 'part 0 die 0 is not a mixed face'],
    ['a die past the piece', { part: 0, die: 3, option: 0 }, 'part 0 die 3 is not a mixed face'],
    ['a piece past the roll', { part: 2, die: 0, option: 0 }, 'part 2 die 0 is not a mixed face'],
  ] as const)('a pick on %s is INVALID_BODY citing it', (_, pick, message) => {
    const choices = heldRoll();
    const picks = [{ part: 0, die: 2, option: 1 } as const, pick];

    expect(() => choices.choose(choiceBy(BIA_ID, { picks }), ROLLED_AT)).toThrow(
      new InvalidDiceChoiceError(`${message}; expected a pick only on the mixed faces`),
    );
    expect(choices.choose(choiceBy(BIA_ID), ROLLED_AT).tallies).toHaveLength(2);
  });
});

function bothOf(): DiceChoiceRequest['picks'] {
  return [
    { part: 0, die: 0, option: 0 },
    { part: 0, die: 1, option: 1 },
  ];
}
