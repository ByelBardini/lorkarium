import { describe, expect, it } from 'vitest';
import { InvalidDiceExpressionError } from '../../../src/modules/dice/dice.error';
import { BIA_ID, QUELM_ID, VHARN_ID } from '../../support/campaigns-factories';
import { SUCESSO_ID } from '../../support/custom-dice-fakes';
import {
  diceRollOf as rollOf,
  diceServiceHarness as harness,
  vharnDiceCatalog,
} from '../../support/dice-fakes';

const CATALOG = vharnDiceCatalog();

describe('DiceService.roll with the custom dice of the table', () => {
  it('reads the catalog of the roll table once, dice and symbols', async () => {
    const { service, catalog } = harness([1, 1, 1], [], CATALOG);

    await service.roll(BIA_ID, rollOf(['2dL8', '1dF']));

    expect(catalog.asked).toEqual([`dice:${VHARN_ID}`, `symbols:${VHARN_ID}`]);
  });

  it('a roll of common dice never reads the catalog', async () => {
    const { service, catalog } = harness([17], [], CATALOG);

    await service.roll(BIA_ID, rollOf(['1d20+5']));

    expect(catalog.asked).toEqual([]);
  });

  it('the physics throws the shapes (d8, d6) and the value 3 on the d8 is its face 2', async () => {
    const { service, physics, publisher } = harness([3, 1], [], CATALOG);

    await service.roll(BIA_ID, rollOf(['1dL8+1dF']));

    expect(physics.throws[0]?.kinds).toEqual(['d8', 'd6']);
    expect(publisher.full[0]?.throw?.models.map((model) => model.kind)).toEqual(['d8', 'd6']);
    expect(publisher.full[0]?.parts[0]?.dice).toEqual([
      { sides: 8, value: 3, status: 'kept', model: [0], custom: { die: 0, face: 2 } },
      { sides: 6, value: 1, status: 'kept', model: [1], custom: { die: 1, face: 0 } },
    ]);
    expect(publisher.full[0]?.parts[0]?.tally).toEqual({
      raw: { [SUCESSO_ID]: 1 },
      net: { [SUCESSO_ID]: 1 },
      value: 1,
      pending: 0,
    });
  });

  it('a custom die past the plan cap is drawn by crypto on its shape, like any die', async () => {
    const { service, physics, random, publisher } = harness([], [5], CATALOG);

    await service.roll(BIA_ID, rollOf(['20d6', '1dL8']));

    expect(physics.throws[0]?.kinds).toHaveLength(20);
    expect(random.asked).toEqual([8]);
    expect(publisher.full[0]?.parts[1]?.dice).toEqual([
      { sides: 8, value: 5, status: 'kept', custom: { die: 0, face: 4 } },
    ]);
  });

  it('the roller hears the copies, the symbols and the choice in the ack too', async () => {
    const { service, publisher } = harness([5], [], CATALOG);

    const answer = await service.roll(BIA_ID, rollOf(['1dL8']));

    const { customDice, customSymbols, choice } = publisher.full[0] ?? {};
    expect(answer).toMatchObject({ customDice, customSymbols, choice });
    expect(answer.choice).toEqual({ pending: true, closesAt: '2026-10-25T12:05:00.000Z' });
  });

  it('a code the table lacks is INVALID_DICE_EXPRESSION, nothing thrown nor counted', async () => {
    const { service, physics, stats } = harness([], [], CATALOG);

    const roll = service.roll(BIA_ID, rollOf(['1d20', '1d6+2dX']));

    await expect(roll).rejects.toBeInstanceOf(InvalidDiceExpressionError);
    await expect(roll).rejects.toThrow(
      `part 2 ("1d6+2dX") cannot be read: Custom die 'X' does not exist at this table.`,
    );
    expect([physics.throws, stats.added]).toEqual([[], []]);
  });

  it('a die of another table is unknown here: the catalog is the roll table one', async () => {
    const quelmDice = CATALOG.dice.map((die) => ({ ...die, campaignId: QUELM_ID }));
    const { service, catalog } = harness([], [], { ...CATALOG, dice: quelmDice });

    const roll = service.roll(BIA_ID, rollOf(['1dF']));

    await expect(roll).rejects.toThrow(`Custom die 'F' does not exist at this table.`);
    expect(catalog.asked).toEqual([`dice:${VHARN_ID}`, `symbols:${VHARN_ID}`]);
  });

  it('a custom die worn on a d20 landing 20 is not a natural 20', async () => {
    const { service, stats } = harness([20, 20], [], CATALOG);

    await service.roll(BIA_ID, rollOf(['1dG', '1d20']));

    expect(stats.added).toEqual([{ userId: BIA_ID, natural20s: 1 }]);
  });
});
