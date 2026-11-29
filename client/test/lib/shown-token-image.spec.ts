import { describe, expect, it } from 'vitest';
import { shownTokenImageOf } from '@/lib/shown-token-image';

describe('shownTokenImageOf', () => {
  it('the image of the phase wins over the token image', () => {
    expect(shownTokenImageOf({ imageAssetId: 'own', phaseImageAssetId: 'hurt' })).toBe('hurt');
  });

  it('without a phase image it is the token image', () => {
    expect(shownTokenImageOf({ imageAssetId: 'own', phaseImageAssetId: null })).toBe('own');
  });

  it('a look without the field (a saved token) is its own image', () => {
    expect(shownTokenImageOf({ imageAssetId: null })).toBeNull();
  });
});
