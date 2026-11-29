import { describe, expect, it } from 'vitest';
import { tokenViewsOf, type TokenViewInput } from '@/renderer/token-view';
import { lyra } from '../support/table-session-fixtures';

const PORTRAIT_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const HURT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';

const NOTHING_LOCAL: Omit<TokenViewInput, 'tokens'> = {
  selectedTokenIds: [],
  activeLayer: 'tokens',
  facingPreview: {},
  resizePreview: {},
  dragged: {},
  readOnly: false,
  currentTokenIds: [],
};

function viewOf(overrides: Parameters<typeof lyra>[0]) {
  return tokenViewsOf({ ...NOTHING_LOCAL, tokens: [lyra(overrides)] })[0];
}

describe('tokenViewsOf, the image of the phase', () => {
  it('a token in a phase draws the image of the phase over its own, with its frame and flips', () => {
    const view = viewOf({ imageAssetId: PORTRAIT_ID, phaseImageAssetId: HURT_ID, flipX: true });

    expect(view?.art).toEqual({
      url: `/api/assets/${HURT_ID}`,
      frame: 'square',
      framing: null,
      flipX: true,
      flipY: false,
    });
  });

  it('the image of a phase is drawn centered: the framing belongs to the token image', () => {
    const framing = { x: 0.5, y: 0.2, zoom: 2 };

    expect(
      viewOf({ imageAssetId: PORTRAIT_ID, phaseImageAssetId: HURT_ID, framing })?.art?.framing,
    ).toBeNull();
    expect(
      viewOf({ imageAssetId: PORTRAIT_ID, phaseImageAssetId: null, framing })?.art?.framing,
    ).toEqual(framing);
  });

  it('out of every phase (null) it draws its own image', () => {
    expect(viewOf({ imageAssetId: PORTRAIT_ID, phaseImageAssetId: null })?.art?.url).toBe(
      `/api/assets/${PORTRAIT_ID}`,
    );
  });

  it('a disc of initials in a phase gets the image of the phase', () => {
    expect(viewOf({ imageAssetId: null, phaseImageAssetId: HURT_ID })?.art?.url).toBe(
      `/api/assets/${HURT_ID}`,
    );
  });
});
