import type { DiceThrowDto, RolledDieDto } from '@lorkarium/contracts';
import { customFaceSkinOf } from '@lorkarium/dice-renderer';
import { describe, expect, it } from 'vitest';
import { skinnedThrowOf } from '@/features/dice/dice-throw-skins';
import { FALHA, LORK, SUCESSO, lorkRolled } from '../../support/custom-dice-fakes';
import { biaRolled } from '../../support/dice-fixtures';

describe('skinnedThrowOf', () => {
  const LORK_THROW: DiceThrowDto = {
    aspect: 1.78,
    frameMs: 1000 / 30,
    models: [
      { kind: 'd4', startMs: 0, settleMs: 2400, frames: [0, 0, 0, 0, 0, 0, 32767] },
      { kind: 'd4', startMs: 0, settleMs: 2400, frames: [0, 0, 0, 0, 0, 0, 32767] },
      { kind: 'd20', startMs: 0, settleMs: 2400, frames: [0, 0, 0, 0, 0, 0, 32767] },
    ],
  };

  function lorkWithModels() {
    const event = lorkRolled({ throw: LORK_THROW });
    const [part] = event.parts;
    if (!part) throw new Error('lorkRolled has no part: expected one.');
    const dice = part.dice.map((die, index) => ({ ...die, model: [index] }));
    const d20: RolledDieDto = { sides: 20, value: 7, status: 'kept', model: [2] };
    return { ...event, parts: [{ ...part, dice: [...dice, d20] }] };
  }

  it('each model of a die of the table wears the skin of every face of its copy, in value order', () => {
    const skinned = skinnedThrowOf(lorkWithModels());
    const expected = LORK.faces.map((face) => customFaceSkinOf(face, [SUCESSO, FALHA]));
    expect(skinned?.models[0]?.faces).toEqual(expected);
    expect(skinned?.models[1]?.faces).toEqual(expected);
    expect(skinned?.models[0]?.faces?.[1]).toEqual({
      bands: [{ color: 'gold', fraction: 1, rank: 0 }],
      label: '',
      times: 2,
      imageId: null,
    });
  });

  it('a plain die keeps its numbers (no faces)', () => {
    expect(skinnedThrowOf(lorkWithModels())?.models[2]?.faces).toBeUndefined();
  });

  it('a roll without the table’s dice gives its throw back as it is', () => {
    const event = biaRolled();
    expect(skinnedThrowOf(event)).toBe(event.throw);
  });

  it('no throw, no skin', () => {
    expect(skinnedThrowOf(lorkRolled())).toBeNull();
  });
});
