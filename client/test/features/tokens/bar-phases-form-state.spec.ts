import { describe, expect, it } from 'vitest';
import {
  PHASE_IMAGE_PROBLEM,
  PHASE_PERCENT_PROBLEM,
  PHASE_REPEATED_PROBLEM,
  addPhase,
  canAddPhase,
  parseBarPhases,
  patchPhase,
  phaseBandText,
  phaseBandsOf,
  removePhase,
  usualArtText,
} from '@/features/tokens/bar-phases-form-state';

const HURT = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';
const RAGE = '6c7d8e9f-0a1b-4c2d-9e3f-4a5b6c7d8e9f';
const DRAGON = [
  { upTo: 75, imageAssetId: HURT },
  { upTo: 30, imageAssetId: RAGE },
];

describe('the bar phases being edited', () => {
  it('the first new phase is "up to 50%", without an image yet', () => {
    expect(addPhase([])).toEqual([{ upTo: 50, imageAssetId: null }]);
  });

  it('the next goes a quarter below the lowest, never under 0', () => {
    expect(addPhase(DRAGON).at(-1)).toEqual({ upTo: 5, imageAssetId: null });
    expect(addPhase([{ upTo: 10, imageAssetId: HURT }]).at(-1)?.upTo).toBe(0);
  });

  it('a new phase fits under the plan ceiling and never past 8', () => {
    expect(canAddPhase(DRAGON, 4)).toBe(true);
    expect(canAddPhase(DRAGON, 2)).toBe(false);
    const eight = Array.from({ length: 8 }, (_, at) => ({ upTo: at * 10, imageAssetId: HURT }));
    expect(canAddPhase(eight, 99)).toBe(false);
  });

  it('a phase changes its percent; removing one leaves the others', () => {
    expect(patchPhase(DRAGON, 1, { upTo: 20 })[1]).toEqual({ upTo: 20, imageAssetId: RAGE });
    expect(removePhase(DRAGON, 0)).toEqual([{ upTo: 30, imageAssetId: RAGE }]);
  });

  it('each phase reads the band it covers, and above the highest is the usual art', () => {
    expect(phaseBandText(DRAGON, 0)).toBe('31% a 75%');
    expect(phaseBandText(DRAGON, 1)).toBe('até 30%');
    expect(usualArtText(DRAGON)).toBe('acima de 75%');
    expect(usualArtText([])).toBeNull();
  });
});

describe('parseBarPhases', () => {
  it('valid phases go highest first', () => {
    const result = parseBarPhases([...DRAGON].reverse());
    expect(result).toEqual({ ok: true, phases: DRAGON });
  });

  it('a phase without an image is refused asking for it', () => {
    expect(parseBarPhases([{ upTo: 50, imageAssetId: null }])).toEqual({
      ok: false,
      error: PHASE_IMAGE_PROBLEM,
    });
  });

  it('a repeated percent is refused', () => {
    const twice = [DRAGON[0], { upTo: 75, imageAssetId: RAGE }].flatMap((p) => (p ? [p] : []));
    expect(parseBarPhases(twice)).toEqual({ ok: false, error: PHASE_REPEATED_PROBLEM });
  });

  it.each([Number.NaN, 101, -1])('a percent of %s is refused', (upTo) => {
    expect(parseBarPhases([{ upTo, imageAssetId: HURT }])).toEqual({
      ok: false,
      error: PHASE_PERCENT_PROBLEM,
    });
  });
});

describe('phaseBandsOf', () => {
  it('cuts the bar from 0% up, the usual art on top', () => {
    expect(phaseBandsOf([...DRAGON])).toEqual([
      { from: 0, to: 30, imageAssetId: RAGE, phaseIndex: 1 },
      { from: 31, to: 75, imageAssetId: HURT, phaseIndex: 0 },
      { from: 76, to: 100, imageAssetId: null, phaseIndex: null },
    ]);
  });

  it('no phase is the usual art over the whole bar', () => {
    expect(phaseBandsOf([])).toEqual([{ from: 0, to: 100, imageAssetId: null, phaseIndex: null }]);
  });

  it('a phase "up to 100%" leaves no usual band, and an empty percent is left out', () => {
    const phases = [
      { upTo: 100, imageAssetId: HURT },
      { upTo: Number.NaN, imageAssetId: RAGE },
    ];
    expect(phaseBandsOf(phases)).toEqual([{ from: 0, to: 100, imageAssetId: HURT, phaseIndex: 0 }]);
  });
});
