import { describe, expect, it } from 'vitest';
import { PLAN_LIMITS, planLimitsDto } from '../../src/plans/plan-limits';
import { planLimitResourceDto, USER_PLANS } from '../../src/plans/user-plan.dto';

describe('mapImport in the plans', () => {
  it('is open only on Lenda and Amigo do Dono', () => {
    const open = USER_PLANS.filter((plan) => PLAN_LIMITS[plan].mapImport);

    expect(open).toEqual(['lenda', 'amigo_do_dono']);
  });

  it('is a resource a PLAN_LIMIT refusal may name', () => {
    expect(planLimitResourceDto.parse('mapImport')).toBe('mapImport');
  });

  it('refuses a grid without the key, naming it', () => {
    const without = Object.fromEntries(
      Object.entries(PLAN_LIMITS.lenda).filter(([key]) => key !== 'mapImport'),
    );

    const result = planLimitsDto.safeParse(without);

    expect(result.error?.issues[0]?.path).toEqual(['mapImport']);
  });
});
