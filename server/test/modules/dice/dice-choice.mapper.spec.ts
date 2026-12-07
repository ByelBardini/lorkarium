import type { DiceRolledDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { toDiceChoicePartsDto, toPendingRoll } from '../../../src/modules/dice/dice-choice.mapper';
import { BIA_ID, VHARN_ID } from '../../support/campaigns-factories';
import { SUCESSO_ID, VANTAGEM_ID, fateFaces, lorkFaces } from '../../support/custom-dice-fakes';
import { ROLL_ID } from '../../support/dice-fakes';

const AT = '2026-12-06T12:00:00.000Z';
const CLOSES_AT = '2026-12-06T12:05:00.000Z';

// Bia's `1d6+1dL8` and `1dF`: the d8 landed on the mixed face (index 4), the Fate on a +.
function rolledEvent(overrides: Partial<DiceRolledDto> = {}): DiceRolledDto {
  return {
    campaignId: VHARN_ID,
    rollId: ROLL_ID,
    rollerId: BIA_ID,
    visibility: 'public',
    label: null,
    parts: [
      {
        label: null,
        expression: '1d6+1dL8',
        total: 4,
        dice: [
          { sides: 6, value: 4, status: 'kept' },
          { sides: 8, value: 5, status: 'kept', custom: { die: 0, face: 4 } },
        ],
      },
      {
        label: null,
        expression: '1dF',
        total: 1,
        dice: [{ sides: 6, value: 1, status: 'kept', custom: { die: 1, face: 0 } }],
      },
    ],
    total: 5,
    appearance: { color: 'rose', textureId: null, numberColor: null },
    throw: null,
    settlesInMs: 800,
    at: AT,
    customDice: [
      { code: 'L8', name: 'Lork', shape: 'd8', faces: lorkFaces() },
      { code: 'F', name: 'Fate', shape: 'd6', faces: fateFaces() },
    ],
    customSymbols: [
      { id: SUCESSO_ID, name: 'Sucesso', color: 'gold', cancels: null },
      { id: VANTAGEM_ID, name: 'Vantagem', color: 'moss', cancels: null },
    ],
    choice: { pending: true, closesAt: CLOSES_AT },
    ...overrides,
  };
}

describe('toPendingRoll', () => {
  it('keeps each die as the face of its copy, a common die as null, and the choice window', () => {
    const pending = toPendingRoll(rolledEvent(), { kind: 'table' });

    expect(pending).toEqual({
      rollId: ROLL_ID,
      campaignId: VHARN_ID,
      rollerId: BIA_ID,
      audience: { kind: 'table' },
      parts: [[null, lorkFaces()[4]], [fateFaces()[0]]],
      symbols: [
        { id: SUCESSO_ID, name: 'Sucesso', cancels: null },
        { id: VANTAGEM_ID, name: 'Vantagem', cancels: null },
      ],
      closesAtMs: Date.parse(CLOSES_AT),
    });
  });

  it('a roll of common dice holds no face and closes when it was rolled', () => {
    const parts = [
      { label: null, expression: '1d6', total: 2, dice: [rolledEvent().parts[0]!.dice[0]!] },
    ];
    const event = rolledEvent({
      parts,
      customDice: undefined,
      customSymbols: undefined,
      choice: null,
    });

    const pending = toPendingRoll(event, { kind: 'masters', userIds: [BIA_ID] });

    expect(pending.parts).toEqual([[null]]);
    expect(pending.symbols).toEqual([]);
    expect(pending.closesAtMs).toBe(Date.parse(AT));
  });
});

describe('toDiceChoicePartsDto', () => {
  it('gives each part its tally, null where the part has no custom die', () => {
    const tally = { raw: { [SUCESSO_ID]: 1 }, net: { [SUCESSO_ID]: 1 }, value: 0, pending: 0 };

    expect(toDiceChoicePartsDto([null, tally])).toEqual([{ tally: null }, { tally }]);
  });
});
