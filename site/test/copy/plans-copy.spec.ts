import { describe, expect, it } from 'vitest';
import { plansCopy } from '@/copy/plans-copy';

function portalLinesOf(name: string): string[] {
  const limits = plansCopy.plans.find((plan) => plan.name === name)?.limits;
  if (limits === undefined) throw new Error(`plan ${name}: expected one of the plans page`);
  return limits.filter((line) => /porta(l|is)/i.test(line));
}

describe('plansCopy on the portals', () => {
  it.each([
    ['Narrador', '5 pares de portais por grid'],
    ['Lenda', '20 pares de portais por grid'],
  ])('the %s plan offers %s', (name, line) => {
    expect(portalLinesOf(name)).toEqual([line]);
  });

  it.each(['Grátis', 'Apoiador'])('the %s plan promises no portal', (name) => {
    expect(portalLinesOf(name)).toEqual([]);
  });
});
