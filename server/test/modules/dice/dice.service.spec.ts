import { memberColorOf } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  CampaignNotFoundError,
  ForbiddenActionError,
} from '../../../src/modules/campaigns/campaigns.error';
import { InvalidDiceExpressionError } from '../../../src/modules/dice/dice.error';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, DUDA_ID, QUELM_ID, VHARN_ID } from '../../support/campaigns-factories';
import {
  DICE_TEXTURE_ID,
  ROLL_ID,
  diceRollOf as rollOf,
  diceServiceHarness as harness,
} from '../../support/dice-fakes';
import { planAccount } from '../../support/plan-account-fakes';

describe('DiceService.roll', () => {
  it('Bia rolls 1d20+5 in public: the physics throws one d20 with her aspect, 17 gives 22', async () => {
    const { service, physics, publisher } = harness([17]);

    const answer = await service.roll(BIA_ID, rollOf(['1d20+5'], { label: 'Acerto' }));

    expect(answer).toEqual({
      rollId: ROLL_ID,
      parts: publisher.full[0]?.parts,
      total: 22,
      settlesInMs: 1500,
    });
    expect(answer.parts[0]?.dice).toEqual([{ sides: 20, value: 17, status: 'kept', model: [0] }]);
    expect(physics.throws).toEqual([{ kinds: ['d20'], aspect: 16 / 9, startMs: 0 }]);
    expect(publisher.journal).toEqual([`stats:${BIA_ID}+0`, 'publish:full:table']);
    expect(publisher.full[0]).toMatchObject({
      campaignId: VHARN_ID,
      rollId: ROLL_ID,
      rollerId: BIA_ID,
      label: 'Acerto',
      total: 22,
      appearance: { color: 'rose', textureId: DICE_TEXTURE_ID, numberColor: '#fafafa' },
      settlesInMs: 1500,
      at: '2026-10-25T12:00:00.000Z',
    });
  });

  it('a masters-only roll still answers the roller with the result', async () => {
    const { service } = harness([4]);

    const answer = await service.roll(BIA_ID, rollOf(['1d20'], { visibility: 'masters' }));

    expect(answer).toMatchObject({ rollId: ROLL_ID, total: 4 });
  });

  it('Ana without a chosen color rolls with her automatic one and no texture', async () => {
    const { service, publisher } = harness([3]);

    await service.roll(ANA_ID, rollOf(['1d6']));

    expect(publisher.full[0]?.appearance).toEqual({
      color: memberColorOf(ANA_ID, null),
      textureId: null,
      numberColor: null,
    });
  });

  it('25d6: 20 dice go to the physics and 5 to crypto', async () => {
    const { service, physics, random } = harness();

    await service.roll(BIA_ID, rollOf(['25d6']));

    expect(physics.throws[0]?.kinds).toHaveLength(20);
    expect(random.asked).toEqual([6, 6, 6, 6, 6]);
  });

  it('10d6 at a free table: 8 dice go to the physics, 2 to crypto, and the total sums all 10', async () => {
    const { service, physics, random, publisher, tables } = harness(Array(8).fill(3), [5, 6]);
    tables.set(VHARN_ID, planAccount({ plan: 'free' }));

    const answer = await service.roll(BIA_ID, rollOf(['10d6']));

    expect(physics.throws[0]?.kinds).toHaveLength(8);
    expect(random.asked).toEqual([6, 6]);
    expect(answer.total).toBe(8 * 3 + 5 + 6);
    expect(publisher.full[0]?.throw?.models).toHaveLength(8);
    expect(tables.asked).toEqual([VHARN_ID]);
  });

  it('16d6 at a narrador table: 15 dice go to the physics and 1 to crypto', async () => {
    const { service, physics, random, tables } = harness();
    tables.set(VHARN_ID, planAccount({ plan: 'narrador' }));

    await service.roll(BIA_ID, rollOf(['16d6']));

    expect(physics.throws[0]?.kinds).toHaveLength(15);
    expect(random.asked).toEqual([6]);
  });

  it('20d6 at a lenda table: all 20 dice go to the physics', async () => {
    const { service, physics, random, tables } = harness();
    tables.set(VHARN_ID, planAccount({ plan: 'lenda' }));

    await service.roll(BIA_ID, rollOf(['20d6']));

    expect(physics.throws[0]?.kinds).toHaveLength(20);
    expect(random.asked).toEqual([]);
  });

  it('a free table owned by an admin throws 20 models: the admin has no plan limit', async () => {
    const { service, physics, tables } = harness();
    tables.set(VHARN_ID, planAccount({ role: 'admin', plan: 'free' }));

    await service.roll(BIA_ID, rollOf(['20d6']));

    expect(physics.throws[0]?.kinds).toHaveLength(20);
  });

  it('a table whose row is gone after the membership read is CAMPAIGN_NOT_FOUND, nothing thrown', async () => {
    const { service, physics, publisher, tables } = harness();
    tables.missing.add(VHARN_ID);

    const roll = service.roll(BIA_ID, rollOf(['1d20']));

    await expect(roll).rejects.toBeInstanceOf(CampaignNotFoundError);
    expect([physics.throws, publisher.journal]).toEqual([[], []]);
  });

  it('1d7 never calls the physics: crypto draws it and the "…" lasts 800 ms', async () => {
    const { service, physics, random, publisher } = harness([], [4]);

    await service.roll(BIA_ID, rollOf(['1d7']));

    expect(physics.throws).toEqual([]);
    expect(random.asked).toEqual([7]);
    expect(publisher.full[0]).toMatchObject({ total: 4, throw: null, settlesInMs: 800 });
  });

  it('1d6! landing 6 throws a 2nd wave 300 ms after the 1st settles', async () => {
    const { service, physics, publisher } = harness([6, 2]);

    await service.roll(BIA_ID, rollOf(['1d6!']));

    expect(physics.throws.map((request) => request.startMs)).toEqual([0, 1800]);
    expect(publisher.full[0]).toMatchObject({ total: 8, settlesInMs: 3300 });
  });

  it('1d100 throws tens and units: 40 and 7 give 47', async () => {
    const { service, physics, publisher } = harness([40, 7]);

    await service.roll(BIA_ID, rollOf(['1d100']));

    expect(physics.throws[0]?.kinds).toEqual(['d100tens', 'd10']);
    expect(publisher.full[0]?.parts[0]?.dice).toEqual([
      { sides: 100, value: 47, status: 'kept', model: [0, 1] },
    ]);
  });

  it('Bia rolls for the masters: the full roll to the masters and Bia, a notice to the rest', async () => {
    const { service, publisher } = harness([12]);

    await service.roll(BIA_ID, rollOf(['1d20'], { visibility: 'masters' }));

    expect(publisher.journal).toEqual([
      `stats:${BIA_ID}+0`,
      `publish:full:masters+${BIA_ID}`,
      'publish:secret',
    ]);
    expect(publisher.secret).toEqual([
      {
        campaignId: VHARN_ID,
        rollId: ROLL_ID,
        rollerId: BIA_ID,
        settlesInMs: 1500,
        at: '2026-10-25T12:00:00.000Z',
      },
    ]);
  });

  it('Ana (master) rolls for the masters: the full roll only to the masters', async () => {
    const { service, publisher } = harness([12]);

    await service.roll(ANA_ID, rollOf(['1d20'], { visibility: 'masters' }));

    expect(publisher.journal).toEqual([
      `stats:${ANA_ID}+0`,
      'publish:full:masters',
      'publish:secret',
    ]);
  });

  it('Duda (spectator) is FORBIDDEN: no physics and nothing published', async () => {
    const { service, physics, publisher } = harness();

    await expect(service.roll(DUDA_ID, rollOf(['1d20']))).rejects.toBeInstanceOf(
      ForbiddenActionError,
    );
    expect([physics.throws, publisher.journal]).toEqual([[], []]);
  });

  it('a table Bia is not at is CAMPAIGN_NOT_FOUND', async () => {
    const { service, publisher } = harness();

    const roll = service.roll(BIA_ID, rollOf(['1d20'], { campaignId: QUELM_ID }));

    await expect(roll).rejects.toBeInstanceOf(CampaignNotFoundError);
    expect(publisher.journal).toEqual([]);
  });

  it("'2d' is INVALID_DICE_EXPRESSION naming part 1 with the game-core reason", async () => {
    const { service, physics } = harness();

    const roll = service.roll(BIA_ID, rollOf(['2d']));

    await expect(roll).rejects.toBeInstanceOf(InvalidDiceExpressionError);
    await expect(roll).rejects.toThrow(
      'part 1 ("2d") cannot be read: Expected the number of sides at position 2; got the end of the expression.',
    );
    expect(physics.throws).toEqual([]);
  });
});

describe('DiceService.roll and the account counters', () => {
  it('a public roll adds one roll and its natural 20s before publishing', async () => {
    const { service, publisher, stats } = harness([20, 20, 6]);

    await service.roll(BIA_ID, rollOf(['2d20kh1', '1d6']));

    expect(stats.added).toEqual([{ userId: BIA_ID, natural20s: 2 }]);
    expect(publisher.journal).toEqual([`stats:${BIA_ID}+2`, 'publish:full:table']);
  });

  it('a roll for the masters counts too', async () => {
    const { service, stats } = harness([20]);

    await service.roll(BIA_ID, rollOf(['1d20'], { visibility: 'masters' }));

    expect(stats.added).toEqual([{ userId: BIA_ID, natural20s: 1 }]);
  });

  it('a roll without a natural 20 still adds the roll, with none', async () => {
    const { service, stats } = harness([19]);

    await service.roll(BIA_ID, rollOf(['1d20']));

    expect(stats.added).toEqual([{ userId: BIA_ID, natural20s: 0 }]);
  });

  it('a roll that fails before the throw (bad expression, spectator) adds nothing', async () => {
    const { service, stats } = harness();

    await expect(service.roll(BIA_ID, rollOf(['2d']))).rejects.toThrow();
    await expect(service.roll(DUDA_ID, rollOf(['1d20']))).rejects.toThrow();

    expect(stats.added).toEqual([]);
  });
});

describe('DiceService.prepare — the roll in two steps', () => {
  it('prepare throws and knows the total, but counts and publishes nothing until publish', async () => {
    const { service, physics, publisher, stats } = harness([20]);

    const prepared = await service.prepare(BIA_ID, rollOf(['1d20+5'], { label: 'Iniciativa' }));

    expect(prepared.total).toBe(25);
    expect(physics.throws).toHaveLength(1);
    expect(stats.added).toEqual([]);
    expect(publisher.journal).toEqual([]);
  });

  it('publish counts the roll, then sends dice:rolled with the total prepare gave', async () => {
    const { service, publisher } = harness([20]);
    const prepared = await service.prepare(BIA_ID, rollOf(['1d20+5']));

    await prepared.publish();

    expect(publisher.journal).toEqual([`stats:${BIA_ID}+1`, 'publish:full:table']);
    expect(publisher.full[0]).toMatchObject({ rollId: ROLL_ID, rollerId: BIA_ID, total: 25 });
  });

  it('a masters-only prepared roll goes out to the masters and as a notice to the rest', async () => {
    const { service, publisher } = harness([7]);
    const prepared = await service.prepare(ANA_ID, rollOf(['1d20'], { visibility: 'masters' }));

    await prepared.publish();

    expect(publisher.journal).toEqual([
      `stats:${ANA_ID}+0`,
      'publish:full:masters',
      'publish:secret',
    ]);
  });

  it('prepare refuses a spectator and an unreadable piece before any throw', async () => {
    const { service, physics } = harness();

    await expect(service.prepare(DUDA_ID, rollOf(['1d20']))).rejects.toThrow(ForbiddenActionError);
    await expect(service.prepare(BIA_ID, rollOf(['5+d']))).rejects.toThrow(
      InvalidDiceExpressionError,
    );
    expect(physics.throws).toEqual([]);
  });
});
