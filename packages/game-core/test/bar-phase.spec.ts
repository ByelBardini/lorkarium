import { describe, expect, it } from 'vitest';
import { barPhaseImageOf, phaseListOf, type BarPhase } from '../src/bar-phase';

const HURT = 'img-hurt';
const RAGE = 'img-rage';
const DRAGON_PHASES: readonly BarPhase[] = [
  { upTo: 50, imageAssetId: HURT },
  { upTo: 20, imageAssetId: RAGE },
];

function barAt(current: number, max = 100): { current: number; max: number; temp: number } {
  return { current, max, temp: 0 };
}

describe('barPhaseImageOf', () => {
  it('a bar at 40% under "up to 50%" and "up to 20%" shows the 50% phase', () => {
    expect(barPhaseImageOf(barAt(40), DRAGON_PHASES)).toBe(HURT);
  });

  it('a bar at 15% shows the lowest phase that still holds it', () => {
    expect(barPhaseImageOf(barAt(15), DRAGON_PHASES)).toBe(RAGE);
  });

  it('exactly 50% is still inside "up to 50%"', () => {
    expect(barPhaseImageOf(barAt(50), DRAGON_PHASES)).toBe(HURT);
  });

  it('51% is above every threshold and shows the usual image (null)', () => {
    expect(barPhaseImageOf(barAt(51), DRAGON_PHASES)).toBeNull();
  });

  it.each([0, -5])('a bar at %s stays in the lowest phase', (current) => {
    expect(barPhaseImageOf(barAt(current), DRAGON_PHASES)).toBe(RAGE);
  });

  it('a bar above its maximum is above "up to 100%" too', () => {
    const phases: readonly BarPhase[] = [{ upTo: 100, imageAssetId: HURT }];
    expect(barPhaseImageOf(barAt(130), phases)).toBeNull();
  });

  it('a full bar is inside "up to 100%"', () => {
    const phases: readonly BarPhase[] = [{ upTo: 100, imageAssetId: HURT }];
    expect(barPhaseImageOf(barAt(100), phases)).toBe(HURT);
  });

  it('the temporary value does not count: 40 + temp 50 out of 100 is still 40%', () => {
    const shielded = { current: 40, max: 100, temp: 50 };
    expect(barPhaseImageOf(shielded, DRAGON_PHASES)).toBe(HURT);
  });

  it('a third of the bar (1 of 3) is inside "up to 34%" and above "up to 33%"', () => {
    expect(barPhaseImageOf(barAt(1, 3), [{ upTo: 34, imageAssetId: HURT }])).toBe(HURT);
    expect(barPhaseImageOf(barAt(1, 3), [{ upTo: 33, imageAssetId: HURT }])).toBeNull();
  });

  it('the order of the list does not matter', () => {
    const reversed = [...DRAGON_PHASES].reverse();
    expect(barPhaseImageOf(barAt(15), reversed)).toBe(RAGE);
  });

  it('no phases means the usual image', () => {
    expect(barPhaseImageOf(barAt(10), [])).toBeNull();
  });

  it('a token without a main bar shows the usual image', () => {
    expect(barPhaseImageOf(undefined, DRAGON_PHASES)).toBeNull();
  });

  it('a phase whose image was deleted shows the usual image', () => {
    expect(barPhaseImageOf(barAt(10), [{ upTo: 50, imageAssetId: null }])).toBeNull();
  });

  it.each([101, -1, 50.5, Number.NaN])('threshold %s is refused citing the value', (upTo) => {
    const read = (): unknown => barPhaseImageOf(barAt(10), [{ upTo, imageAssetId: HURT }]);
    expect(read).toThrow(
      `Bar phase threshold ${String(upTo)} is invalid: expected a whole percent from 0 to 100.`,
    );
  });
});

describe('phaseListOf', () => {
  const wolfPhases: readonly BarPhase[] = [{ upTo: 30, imageAssetId: 'img-wolf-hurt' }];
  const forms = [
    { id: 'form-base', phases: [] },
    { id: 'form-wolf', phases: wolfPhases },
    { id: 'form-raven', phases: [] },
  ];

  it('the base form (the first) follows the token phases: base and "no form" never differ', () => {
    const list = phaseListOf({ activeFormId: 'form-base', forms, tokenPhases: DRAGON_PHASES });
    expect(list).toBe(DRAGON_PHASES);
  });

  it('a token showing a form with phases uses the form phases', () => {
    const list = phaseListOf({ activeFormId: 'form-wolf', forms, tokenPhases: DRAGON_PHASES });
    expect(list).toBe(wolfPhases);
  });

  it('a form without phases uses none, not the token ones', () => {
    const list = phaseListOf({ activeFormId: 'form-raven', forms, tokenPhases: DRAGON_PHASES });
    expect(list).toEqual([]);
  });

  it('a token without an active form uses its own phases', () => {
    const list = phaseListOf({ activeFormId: null, forms, tokenPhases: DRAGON_PHASES });
    expect(list).toBe(DRAGON_PHASES);
  });

  it('an active form missing from the list falls back to the token phases', () => {
    const list = phaseListOf({ activeFormId: 'form-gone', forms, tokenPhases: DRAGON_PHASES });
    expect(list).toBe(DRAGON_PHASES);
  });
});
