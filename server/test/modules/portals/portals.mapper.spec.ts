import { describe, expect, it } from 'vitest';
import {
  toPortalContentDto,
  toPortalContentPo,
  toPortalDto,
  toPortalPair,
} from '../../../src/modules/portals/portals.mapper';
import { TOWER_STAIRS_ID, towerStairs, towerStairsPo } from '../../support/portals-factories';

const IMAGE_A = '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c1d';
const IMAGE_B = '5b4c3d2e-1f0a-4b9c-8d7e-6f5a4b3c2d1e';

describe('portals mapper', () => {
  it('a saved pair becomes the DTO with its two ends, without its scene nor its date', () => {
    const row = towerStairsPo({ hidden: true, aImageAssetId: IMAGE_A, bImageAssetId: IMAGE_B });

    expect(toPortalDto(row)).toEqual({
      id: TOWER_STAIRS_ID,
      name: 'Escada da torre',
      color: 'violet',
      hidden: true,
      a: { col: 3, row: 4, width: 2, height: 1, imageAssetId: IMAGE_A },
      b: { col: 12, row: 7, width: 1, height: 3, imageAssetId: IMAGE_B },
    });
  });

  it('a saved pair becomes the two areas of the rule, each with its own cells', () => {
    expect(toPortalPair(towerStairsPo())).toEqual({
      id: TOWER_STAIRS_ID,
      a: { col: 3, row: 4, width: 2, height: 1 },
      b: { col: 12, row: 7, width: 1, height: 3 },
    });
  });

  it('a content as sent becomes the columns to save, only the content ones', () => {
    expect(toPortalContentPo(towerStairs({ name: null, color: '#336699' }))).toEqual({
      name: null,
      color: '#336699',
      aCol: 3,
      aRow: 4,
      aWidth: 2,
      aHeight: 1,
      aImageAssetId: null,
      bCol: 12,
      bRow: 7,
      bWidth: 1,
      bHeight: 3,
      bImageAssetId: null,
    });
  });

  it('content to columns and back loses no field', () => {
    const { a, b } = towerStairs();
    const content = towerStairs({
      a: { ...a, imageAssetId: IMAGE_A },
      b: { ...b, imageAssetId: IMAGE_B },
    });

    expect(toPortalContentDto(towerStairsPo(toPortalContentPo(content)))).toEqual(content);
  });
});
