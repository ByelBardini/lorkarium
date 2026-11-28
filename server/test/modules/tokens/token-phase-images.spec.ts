import { describe, expect, it } from 'vitest';
import {
  phaseImageChangesOf,
  tokenPhaseImageOf,
} from '../../../src/modules/tokens/token-phase-images';
import type { TokenRow } from '../../../src/modules/tokens/tokens.dao';
import {
  LYRA_ID,
  LYRA_WOLF_FORM_ID,
  lyraForms,
  lyraPo,
  lyraRow,
  pvBar,
} from '../../support/tokens-factories';

const HURT = 'hurt-image';
const RAGE = 'rage-image';
const WOLF_HURT = 'wolf-hurt-image';

// Lyra's PV out of 100, with "up to 50%" and "up to 20%" on her own art.
function lyraAt(current: number, overrides: Partial<TokenRow> = {}): TokenRow {
  return lyraRow({
    bars: [pvBar({ current, max: 100 })],
    barPhases: [
      { upTo: 50, imageAssetId: HURT },
      { upTo: 20, imageAssetId: RAGE },
    ],
    ...overrides,
  });
}

function inWolf(current: number, wolfPhases: TokenRow['forms'][number]['phases']): TokenRow {
  const forms = lyraForms().map((form) =>
    form.id === LYRA_WOLF_FORM_ID ? { ...form, phases: wolfPhases } : form,
  );
  const token = lyraPo({ activeFormId: LYRA_WOLF_FORM_ID });
  return lyraAt(current, { token, forms });
}

describe('tokenPhaseImageOf', () => {
  it('Lyra at 40 of 100 without a form shows her 50% phase', () => {
    expect(tokenPhaseImageOf(lyraAt(40))).toBe(HURT);
  });

  it('Lyra at 80 of 100 shows her usual art', () => {
    expect(tokenPhaseImageOf(lyraAt(80))).toBeNull();
  });

  it('in the wolf, the phases of the wolf decide', () => {
    expect(tokenPhaseImageOf(inWolf(25, [{ upTo: 30, imageAssetId: WOLF_HURT }]))).toBe(WOLF_HURT);
  });

  it('in a wolf without phases, Lyra shows the wolf at any value', () => {
    expect(tokenPhaseImageOf(inWolf(10, []))).toBeNull();
  });

  it('the main bar is the one at position 0, not the first of the list', () => {
    const inspiration = pvBar({ id: 'inspiration', position: 1, current: 100, max: 100 });
    const main = pvBar({ position: 0, current: 10, max: 100 });

    expect(tokenPhaseImageOf(lyraAt(0, { bars: [inspiration, main] }))).toBe(RAGE);
  });

  it('Lyra without bars shows her usual art', () => {
    expect(tokenPhaseImageOf(lyraAt(0, { bars: [] }))).toBeNull();
  });
});

describe('phaseImageChangesOf', () => {
  it('crossing 50% down gives the new image of Lyra', () => {
    expect(phaseImageChangesOf([lyraAt(60)], [lyraAt(40)])).toEqual([
      { tokenId: LYRA_ID, phaseImageAssetId: HURT },
    ]);
  });

  it('going back above every threshold gives null (the usual art)', () => {
    expect(phaseImageChangesOf([lyraAt(40)], [lyraAt(90)])).toEqual([
      { tokenId: LYRA_ID, phaseImageAssetId: null },
    ]);
  });

  it('a change inside the same phase gives nothing', () => {
    expect(phaseImageChangesOf([lyraAt(45)], [lyraAt(40)])).toEqual([]);
  });

  it('a token only in the reading after is left out', () => {
    expect(phaseImageChangesOf([], [lyraAt(40)])).toEqual([]);
  });
});
