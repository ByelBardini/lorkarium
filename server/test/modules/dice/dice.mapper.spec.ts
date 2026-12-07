import {
  diceRolledDto,
  diceRolledSecretlyDto,
  type DiceRollCommandDto,
  type DiceRolledDto,
} from '@lorkarium/contracts';
import {
  DICE_FRAME_MS,
  continueDiceRoll,
  customDieResolverOf,
  startDiceRoll,
  type DiceRollResult,
} from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  toDiceAppearanceDto,
  toDiceRolledDto,
  toDiceRolledSecretlyDto,
  type DiceRollOutcome,
} from '../../../src/modules/dice/dice.mapper';
import { NO_CUSTOM_DICE } from '../../../src/modules/dice/dice-roll.bo';
import { BIA_ID, VHARN_ID } from '../../support/campaigns-factories';
import {
  FALHA_ID,
  SUCESSO_ID,
  VANTAGEM_ID,
  fateFaces,
  lorkFaces,
} from '../../support/custom-dice-fakes';
import { RESTING_FRAMES, vharnDiceCatalog } from '../../support/dice-fakes';

const ROLL_ID = '6a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const AT = '2026-10-25T12:00:00.000Z';

const COMMAND: DiceRollCommandDto = {
  actionId: '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a',
  campaignId: VHARN_ID,
  label: 'Ataque',
  parts: [
    { label: 'Acerto', expression: '1d20+5' },
    { label: null, expression: '1d7' },
  ],
  visibility: 'public',
  aspect: 2,
};

function resultOf(values: number[]): DiceRollResult {
  const step = continueDiceRoll(startDiceRoll(['1d20+5', '1d7']).state, values);
  if (step.kind !== 'done') throw new Error('expected the roll to be done');
  return step.result;
}

function outcome(): DiceRollOutcome {
  return {
    rollId: ROLL_ID,
    rollerId: BIA_ID,
    command: COMMAND,
    result: resultOf([17, 4]),
    appearance: { color: 'rose', textureId: null, numberColor: null },
    models: [
      { kind: 'd20', startMs: 0, settleMs: 1500, frames: RESTING_FRAMES, value: 17, rethrows: 1 },
    ],
    indices: [[[[0]], []], [[undefined]]],
    settlesInMs: 1500,
    at: AT,
    catalog: NO_CUSTOM_DICE,
  };
}

const CATALOG = vharnDiceCatalog();
const RESOLVE = customDieResolverOf(CATALOG.dice);

function customOutcome(expressions: string[], values: number[]): DiceRollOutcome {
  const step = continueDiceRoll(startDiceRoll(expressions, RESOLVE).state, values);
  if (step.kind !== 'done') throw new Error('expected the roll to be done');
  const parts = expressions.map((expression) => ({ label: null, expression }));
  return {
    ...outcome(),
    command: { ...COMMAND, parts },
    result: step.result,
    models: [],
    indices: [],
    catalog: CATALOG,
  };
}

describe('toDiceRolledDto', () => {
  it('carries the parts with their labels, model only on the modeled die, and the throw', () => {
    const event = toDiceRolledDto(outcome());

    expect(event.parts).toEqual([
      {
        label: 'Acerto',
        expression: '1d20+5',
        total: 22,
        dice: [{ sides: 20, value: 17, status: 'kept', model: [0] }],
      },
      { label: null, expression: '1d7', total: 4, dice: [{ sides: 7, value: 4, status: 'kept' }] },
    ]);
    expect(event.throw).toEqual({
      aspect: 2,
      frameMs: DICE_FRAME_MS,
      models: [{ kind: 'd20', startMs: 0, settleMs: 1500, frames: [...RESTING_FRAMES] }],
    });
    expect(event).toMatchObject({ label: 'Ataque', total: 26, settlesInMs: 1500, at: AT });
    expect(diceRolledDto.safeParse(event).success).toBe(true);
  });

  it('without models the throw is null and no die has a model', () => {
    const event = toDiceRolledDto({ ...outcome(), models: [], indices: [] });

    expect(event.throw).toBeNull();
    expect(event.parts.flatMap((part) => part.dice).some((die) => 'model' in die)).toBe(false);
  });
});

describe('toDiceRolledDto with custom dice', () => {
  // 2dL8 lands 1 and 5 (Sucesso, the mixed face), 1dF lands 1 (+1); 1dl8 lands 6 (blank); d20 11.
  const event = (): DiceRolledDto =>
    toDiceRolledDto(customOutcome(['2dL8+1dF', '1dl8', '1d20'], [1, 5, 1, 6, 11]));

  it('each custom die points at its copy and face; two terms of one code share one copy', () => {
    const { parts, customDice } = event();

    expect(customDice).toEqual([
      { code: 'L8', name: 'Lork', shape: 'd8', faces: lorkFaces() },
      { code: 'F', name: 'Fate', shape: 'd6', faces: fateFaces() },
    ]);
    expect(parts.map((part) => part.dice.map((die) => die.custom))).toEqual([
      [
        { die: 0, face: 0 },
        { die: 0, face: 4 },
        { die: 1, face: 0 },
      ],
      [{ die: 0, face: 5 }],
      [undefined],
    ]);
  });

  it('a part with custom dice gets its tally; a part without them gets none', () => {
    const { parts } = event();

    expect(parts[0]?.tally).toEqual({
      raw: { [SUCESSO_ID]: 1 },
      net: { [SUCESSO_ID]: 1 },
      value: 1,
      pending: 1,
    });
    expect(parts[1]?.tally).toEqual({ raw: {}, net: {}, value: 0, pending: 0 });
    expect(parts[2]).not.toHaveProperty('tally');
    expect(parts.map((part) => part.total)).toEqual([1, 0, 11]);
  });

  it('only the symbols the copied dice give travel, in the order of the table list', () => {
    expect(event().customSymbols?.map((symbol) => symbol.id)).toEqual([SUCESSO_ID, VANTAGEM_ID]);
  });

  it('a mixed face left without a pick opens the choice for 5 minutes', () => {
    expect(event().choice).toEqual({ pending: true, closesAt: '2026-10-25T12:05:00.000Z' });
    expect(diceRolledDto.safeParse(event()).success).toBe(true);
  });

  it('Sucesso and Falha from different dice cancel in the net count, the raw keeps both', () => {
    const rolled = toDiceRolledDto(customOutcome(['1dL8+1dD'], [1, 1]));

    expect(rolled.parts[0]?.tally).toEqual({
      raw: { [SUCESSO_ID]: 1, [FALHA_ID]: 1 },
      net: {},
      value: 0,
      pending: 0,
    });
    expect(rolled.choice).toBeNull();
  });

  it('a roll of common dice carries no copy, symbol nor choice', () => {
    const rolled = toDiceRolledDto(outcome());

    expect(rolled).not.toHaveProperty('customDice');
    expect(rolled).not.toHaveProperty('customSymbols');
    expect(rolled).not.toHaveProperty('choice');
  });
});

describe('toDiceRolledSecretlyDto', () => {
  it('keeps only who rolled and when it shows: no total, label, parts nor throw', () => {
    const notice = toDiceRolledSecretlyDto(toDiceRolledDto(outcome()));

    expect(notice).toEqual({
      campaignId: VHARN_ID,
      rollId: ROLL_ID,
      rollerId: BIA_ID,
      settlesInMs: 1500,
      at: AT,
    });
    expect(diceRolledSecretlyDto.safeParse(notice).success).toBe(true);
  });

  it('a secret roll of custom dice leaks neither the copies, the symbols nor the choice', () => {
    const notice = toDiceRolledSecretlyDto(toDiceRolledDto(customOutcome(['1dL8'], [5])));

    expect(Object.keys(notice).sort()).toEqual([
      'at',
      'campaignId',
      'rollId',
      'rollerId',
      'settlesInMs',
    ]);
  });
});

describe('toDiceAppearanceDto', () => {
  it('an account without a row gets its automatic color, no texture and no number color', () => {
    const appearance = toDiceAppearanceDto(BIA_ID, undefined);

    expect(appearance).toMatchObject({ textureId: null, numberColor: null });
    expect(typeof appearance.color).toBe('string');
  });
});
