import type { DiceChooseCommandDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { CampaignError } from '../../../src/modules/campaigns/campaigns.error';
import { DICE_CHOICE_WINDOW_MS } from '../../../src/modules/dice/dice-roll.bo';
import { DiceError } from '../../../src/modules/dice/dice.error';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, DUDA_ID, VHARN_ID } from '../../support/campaigns-factories';
import { SUCESSO_ID, VANTAGEM_ID } from '../../support/custom-dice-fakes';
import {
  ROLL_ID,
  diceRollOf,
  diceServiceHarness,
  vharnDiceCatalog,
  type DiceServiceHarness,
} from '../../support/dice-fakes';

const CHOOSE_ACTION_ID = '7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f';
// The fifth face of the Lork d8 (value 5 on the physics) is mixed: Sucesso or Vantagem.
const MIXED_VALUE = 5;
const SIMPLE_VALUE = 1;

function chooseCommand(option: 0 | 1 = 1): DiceChooseCommandDto {
  return {
    actionId: CHOOSE_ACTION_ID,
    campaignId: VHARN_ID,
    rollId: ROLL_ID,
    picks: [{ part: 0, die: 0, option }],
  };
}

async function biaRolledMixed(
  visibility: 'public' | 'masters' = 'public',
): Promise<DiceServiceHarness> {
  const harness = diceServiceHarness([MIXED_VALUE], [], vharnDiceCatalog());
  await harness.service.roll(BIA_ID, diceRollOf(['1dL8'], { visibility }));
  return harness;
}

async function refusalOf(pending: Promise<unknown>): Promise<string> {
  const error = await pending.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (error instanceof DiceError || error instanceof CampaignError) return error.code;
  throw new Error(`expected a dice or campaign refusal, got ${String(error)}`);
}

describe('DiceChoiceService.choose', () => {
  it('Bia picks the Vantagem: the ack carries the final tally and dice:chosen goes to the table', async () => {
    const { choices, publisher, clock } = await biaRolledMixed();
    const tally = { raw: { [VANTAGEM_ID]: 1 }, net: { [VANTAGEM_ID]: 1 }, value: 0, pending: 0 };

    const outcome = await choices.choose(BIA_ID, chooseCommand(1));

    expect(outcome).toEqual({ parts: [{ tally }] });
    expect(publisher.journal.at(-1)).toBe('publish:chosen:table');
    expect(publisher.chosenEvents).toEqual([
      {
        campaignId: VHARN_ID,
        rollId: ROLL_ID,
        chooserId: BIA_ID,
        picks: chooseCommand(1).picks,
        parts: [{ tally }],
        at: clock.now().toISOString(),
      },
    ]);
  });

  it('a secret roll is chosen to the masters and the roller only, with no notice', async () => {
    const { choices, publisher } = await biaRolledMixed('masters');

    await choices.choose(BIA_ID, chooseCommand(0));

    expect(publisher.journal).toEqual([
      `stats:${BIA_ID}+0`,
      `publish:full:masters+${BIA_ID}`,
      'publish:secret',
      `publish:chosen:masters+${BIA_ID}`,
    ]);
  });

  it('Ana, the master, chooses for Bia', async () => {
    const { choices, publisher } = await biaRolledMixed();

    const outcome = await choices.choose(ANA_ID, chooseCommand(0));

    expect(outcome.parts[0]?.tally?.raw).toEqual({ [SUCESSO_ID]: 1 });
    expect(publisher.chosenEvents[0]?.chooserId).toBe(ANA_ID);
  });

  it('Duda, a spectator, is FORBIDDEN and nothing goes out', async () => {
    const { choices, publisher } = await biaRolledMixed();

    expect(await refusalOf(choices.choose(DUDA_ID, chooseCommand()))).toBe('FORBIDDEN');
    expect(publisher.chosenEvents).toEqual([]);
    expect(await choices.choose(BIA_ID, chooseCommand())).toHaveProperty('parts');
  });

  it('a roll without a mixed face has nothing to choose: expired', async () => {
    const harness = diceServiceHarness([SIMPLE_VALUE], [], vharnDiceCatalog());
    await harness.service.roll(BIA_ID, diceRollOf(['1dL8']));

    expect(await refusalOf(harness.choices.choose(BIA_ID, chooseCommand()))).toBe(
      'ROLL_CHOICE_EXPIRED',
    );
  });

  it("Bia's next roll at the table closes the choice of the first", async () => {
    const harness = await biaRolledMixed();
    await harness.service.roll(BIA_ID, diceRollOf(['1d6']));

    expect(await refusalOf(harness.choices.choose(BIA_ID, chooseCommand()))).toBe(
      'ROLL_CHOICE_EXPIRED',
    );
    expect(harness.publisher.chosenEvents).toEqual([]);
  });

  it('5 min after the roll the clock closes it', async () => {
    const { choices, clock } = await biaRolledMixed();
    clock.current = new Date(clock.current.getTime() + DICE_CHOICE_WINDOW_MS);

    expect(await refusalOf(choices.choose(BIA_ID, chooseCommand()))).toBe('ROLL_CHOICE_EXPIRED');
  });

  it('the second choice is ROLL_ALREADY_CHOSEN and publishes nothing more', async () => {
    const { choices, publisher } = await biaRolledMixed();
    await choices.choose(BIA_ID, chooseCommand());

    expect(await refusalOf(choices.choose(ANA_ID, chooseCommand(0)))).toBe('ROLL_ALREADY_CHOSEN');
    expect(publisher.chosenEvents).toHaveLength(1);
  });
});
