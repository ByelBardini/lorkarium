import { describe, expect, it } from 'vitest';
import { diceSettled, sheetRollLabelOf, sheetRollOf } from '@/sheet-sandbox/sheet-bridge-dice';
import { LORK, LORK_ROLL_ID, lorkRolled } from '../support/custom-dice-fakes';
import { BIA_ROLL_ID, biaRollAck } from '../support/dice-fixtures';
import { InteractionClockFake } from '../support/interaction-clock-fake';

describe('sheetRollOf', () => {
  it('keeps the roll id, the expression, the total and each die without its 3D model', () => {
    expect(sheetRollOf(biaRollAck())).toEqual({
      rollId: BIA_ROLL_ID,
      expression: '1d20+5',
      total: 22,
      dice: [{ sides: 20, value: 17, status: 'kept' }],
    });
  });

  it('keeps the success of a die counted against a target', () => {
    const part = {
      label: null,
      expression: '2d6>=5',
      total: 1,
      dice: [
        { sides: 6, value: 5, status: 'kept' as const, success: true, model: [0] },
        { sides: 6, value: 2, status: 'kept' as const, success: false, model: [1] },
      ],
    };
    expect(sheetRollOf(biaRollAck({ parts: [part], total: 1 })).dice).toEqual([
      { sides: 6, value: 5, status: 'kept', success: true },
      { sides: 6, value: 2, status: 'kept', success: false },
    ]);
  });

  it('a custom die carries its face (label, options) and its code; the part, its tally', () => {
    const { rollId, parts, total, settlesInMs, customDice, customSymbols, choice } = lorkRolled();
    const ack = { ok: true as const, rollId, parts, total, settlesInMs };
    const rolled = sheetRollOf({ ...ack, customDice, customSymbols, choice });
    expect(rolled.rollId).toBe(LORK_ROLL_ID);
    expect(rolled.dice).toEqual([
      { sides: 4, value: 2, status: 'kept', custom: 'L', face: faceOf(1) },
      { sides: 4, value: 4, status: 'kept', custom: 'L', face: faceOf(3) },
    ]);
    expect(rolled.tally).toEqual(parts[0]?.tally);
  });

  it('a custom die without its copy in the roll is an error naming the die', () => {
    const { rollId, parts, total, settlesInMs } = lorkRolled();
    expect(() => sheetRollOf({ rollId, parts, total, settlesInMs, customDice: [] })).toThrow(
      'custom die 0',
    );
  });

  it('a face past its copy’s faces is an error naming the die and the face', () => {
    const { rollId, parts, total, settlesInMs, customDice } = lorkRolled();
    const short = customDice!.map((copy) => ({ ...copy, faces: copy.faces.slice(0, 2) }));
    expect(() => sheetRollOf({ rollId, parts, total, settlesInMs, customDice: short })).toThrow(
      'custom die 0 face 3',
    );
  });

  it('a roll with no part is an error naming the roll', () => {
    const outcome = { ...biaRollAck(), parts: [] };
    expect(() => sheetRollOf(outcome)).toThrow(`roll ${outcome.rollId} has no part`);
  });
});

function faceOf(index: number) {
  const { label, options } = LORK.faces[index]!;
  return { label, options };
}

describe('diceSettled', () => {
  it('resolves only once the clock reaches the settle time', async () => {
    const clock = new InteractionClockFake();
    let done = false;
    void diceSettled(clock, 1200).then(() => (done = true));
    clock.advance(1199);
    await Promise.resolve();
    expect(done).toBe(false);
    clock.advance(1);
    await Promise.resolve();
    expect(done).toBe(true);
  });
});

describe('sheetRollLabelOf', () => {
  it('a roll without its own label carries the template name', () => {
    expect(sheetRollLabelOf('Ficha Tormenta', undefined)).toBe('Ficha Tormenta');
  });

  it('a roll with its own label carries that label alone, without the template name', () => {
    expect(sheetRollLabelOf('Ficha Tormenta', 'Ataque')).toBe('Ataque');
  });

  it('a blank label still falls back to the template name', () => {
    expect(sheetRollLabelOf('Ficha Tormenta', '   ')).toBe('Ficha Tormenta');
  });

  it('a label past 40 characters is cut to 40 with an ellipsis', () => {
    const label = sheetRollLabelOf('Ficha Tormenta', 'Ataque com espada longa e escudo de torre');
    expect({ label, length: label.length }).toEqual({
      label: 'Ataque com espada longa e escudo de tor…',
      length: 40,
    });
  });
});
