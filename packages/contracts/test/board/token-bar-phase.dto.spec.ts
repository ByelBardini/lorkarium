import { describe, expect, it } from 'vitest';
import {
  BAR_PHASES_MAX,
  barPhasesDto,
  tokenPhaseImagesChangedDto,
} from '../../src/board/token-bar-phase.dto';
import { tokenFormDto } from '../../src/board/token-form.dto';

const HURT = '7a0c8f0e-3a52-4c55-9d2e-1f7a9e0b2c11';
const RAGE = '0e6b1c5d-8f4a-4b3e-a1c2-5d6e7f8a9b0c';
const WOLF = 'c2f1a0e9-1b2c-4d3e-8f4a-5b6c7d8e9f00';

function phasesWith(count: number): { upTo: number; imageAssetId: string }[] {
  return Array.from({ length: count }, (_, index) => ({
    upTo: 90 - index * 10,
    imageAssetId: HURT,
  }));
}

describe('barPhasesDto', () => {
  it('two phases with distinct thresholds pass as sent', () => {
    const phases = [
      { upTo: 50, imageAssetId: HURT },
      { upTo: 20, imageAssetId: RAGE },
    ];
    expect(barPhasesDto.parse(phases)).toEqual(phases);
  });

  it.each([0, 100])('threshold %s is a valid percent', (upTo) => {
    expect(barPhasesDto.safeParse([{ upTo, imageAssetId: HURT }]).success).toBe(true);
  });

  it('a phase whose image was deleted (null) still passes, so an edit can resend it', () => {
    expect(barPhasesDto.safeParse([{ upTo: 50, imageAssetId: null }]).success).toBe(true);
  });

  it(`${BAR_PHASES_MAX + 1} phases are refused (at most ${BAR_PHASES_MAX})`, () => {
    expect(barPhasesDto.safeParse(phasesWith(BAR_PHASES_MAX + 1)).success).toBe(false);
    expect(barPhasesDto.safeParse(phasesWith(BAR_PHASES_MAX)).success).toBe(true);
  });

  it('a repeated threshold is refused citing it', () => {
    const result = barPhasesDto.safeParse([
      { upTo: 50, imageAssetId: HURT },
      { upTo: 50, imageAssetId: RAGE },
    ]);
    expect(result.error?.issues[0]?.message).toBe(
      'phase upTo 50 appears more than once; expected distinct percents',
    );
  });

  it.each([101, -1, 50.5])('threshold %s is refused', (upTo) => {
    expect(barPhasesDto.safeParse([{ upTo, imageAssetId: HURT }]).success).toBe(false);
  });
});

describe('tokenFormDto phases', () => {
  const wolf = { id: WOLF, name: 'Lobo', imageAssetId: null, width: 2, height: 2, frame: 'round' };

  it('a form sent without phases has none', () => {
    expect(tokenFormDto.parse(wolf).phases).toEqual([]);
  });

  it('a form keeps its own phases', () => {
    const phases = [{ upTo: 30, imageAssetId: HURT }];
    expect(tokenFormDto.parse({ ...wolf, phases }).phases).toEqual(phases);
  });
});

describe('tokenPhaseImagesChangedDto', () => {
  it('a change to the usual art (null) passes', () => {
    const event = {
      campaignId: HURT,
      sceneId: RAGE,
      version: 3,
      at: '2026-11-27T12:00:00.000Z',
      changes: [{ tokenId: WOLF, phaseImageAssetId: null }],
    };
    expect(tokenPhaseImagesChangedDto.safeParse(event).success).toBe(true);
  });
});
