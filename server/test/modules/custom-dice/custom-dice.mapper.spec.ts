import { PLAN_LIMITS, customDiceCatalogDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import {
  toCustomDiceCatalogDto,
  toCustomDieSymbolDto,
  toSymbolWrite,
} from '../../../src/modules/custom-dice/custom-dice.mapper';
import {
  FALHA_ID,
  SUCESSO_ID,
  customDiePo,
  customDieSymbolPo,
} from '../../support/custom-dice-fakes';

const falha = customDieSymbolPo({ id: FALHA_ID, name: 'Falha', cancelsSymbolId: SUCESSO_ID });

function sixDice() {
  return Array.from({ length: 6 }, (_, index) =>
    customDiePo({ id: `0000000${index}-0000-4000-8000-000000000000`, code: `D${index}` }),
  );
}

describe('custom dice mapper', () => {
  it('turns the stored pair into the cancels of the symbol', () => {
    expect(toCustomDieSymbolDto(falha)).toEqual({
      id: FALHA_ID,
      name: 'Falha',
      color: 'gold',
      cancels: SUCESSO_ID,
    });
  });

  it('turns a symbol request into the row written', () => {
    const request = { name: 'Falha', color: 'violet' as const, cancels: SUCESSO_ID };

    expect(toSymbolWrite(request)).toEqual({
      name: 'Falha',
      color: 'violet',
      cancelsSymbolId: SUCESSO_ID,
    });
  });

  it('marks planLocked the dice past the owner plan, by their order (narrador: 5)', () => {
    const catalog = toCustomDiceCatalogDto([falha], sixDice(), PLAN_LIMITS.narrador);

    expect(catalog.dice.map((die) => die.planLocked)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(customDiceCatalogDto.parse(catalog)).toEqual(catalog);
  });

  it('locks every die of a free table and none of an amigo_do_dono one', () => {
    const free = toCustomDiceCatalogDto([], sixDice(), PLAN_LIMITS.free);
    const amigo = toCustomDiceCatalogDto([], sixDice(), PLAN_LIMITS.amigo_do_dono);

    expect(free.dice.every((die) => die.planLocked)).toBe(true);
    expect(amigo.dice.some((die) => die.planLocked)).toBe(false);
  });

  it('keeps code, name, shape and faces of each die', () => {
    const [die] = toCustomDiceCatalogDto([], [customDiePo()], PLAN_LIMITS.narrador).dice;

    expect(die).toEqual({
      id: customDiePo().id,
      code: 'F',
      name: 'Fate',
      shape: 'd6',
      faces: customDiePo().faces,
      planLocked: false,
    });
  });
});
