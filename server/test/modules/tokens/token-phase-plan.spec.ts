import { describe, expect, it } from 'vitest';
import { tokenPhasePlanOf } from '../../../src/modules/tokens/token-phase-plan';
import { ANA_ID } from '../../support/auth-factories';
import { planAccount } from '../../support/plan-account-fakes';
import { AccountPlansFake } from '../../support/tokens-fakes';

const freeTable = { owner: planAccount({ plan: 'free' }) };

describe('tokenPhasePlanOf', () => {
  it('phases within the table ceiling read no editor plan', async () => {
    const accountPlans = new AccountPlansFake();
    const narratorTable = { owner: planAccount({ plan: 'narrador' }) };

    await tokenPhasePlanOf({ accountPlans }, narratorTable, ANA_ID, [{ barPhases: 4 }]);

    expect(accountPlans.reads).toBe(0);
  });

  it('an Apoiador editing at a Grátis table gets the 2 phases of their own plan', async () => {
    const accountPlans = new AccountPlansFake();
    accountPlans.plans.set(ANA_ID, 'apoiador');

    const plan = await tokenPhasePlanOf({ accountPlans }, freeTable, ANA_ID, [{ barPhases: 2 }]);

    expect(() => plan.requireNew({ bars: 1, barPhases: 2 })).not.toThrow();
    expect(accountPlans.reads).toBe(1);
  });

  it('a form list over the table ceiling reads the editor plan too', async () => {
    const accountPlans = new AccountPlansFake();
    const sent = [{ formPhases: [{ id: 'wolf', phases: 1 }] }];

    const plan = await tokenPhasePlanOf({ accountPlans }, freeTable, ANA_ID, sent);

    expect(accountPlans.reads).toBe(1);
    expect(() => plan.requireNew(sent[0] ?? {})).toThrow(
      expect.objectContaining({ resource: 'tokenBarPhases', limit: 0 }),
    );
  });
});
