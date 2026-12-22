import type { PortalContentDto } from '@lorkarium/contracts';
import type { PortalContentPo, PortalPo } from '../../src/modules/portals/portals.po';
import { VHARN_SCENE_ID } from './scenes-factories';

export const TOWER_STAIRS_ID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const CREATED = new Date('2026-12-22T12:00:00Z');

// 2×1 at (3, 4) and 1×3 at (12, 7): every number differs, so a swapped field shows.
const TOWER_STAIRS: PortalContentPo = {
  name: 'Escada da torre',
  color: 'violet',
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
};

/** The visible tower stairs of Vharn: A is 2×1 at (3, 4), B is 1×3 at (12, 7), violet, no image.
 *
 *  Example: `towerStairsPo({ hidden: true })` */
export function towerStairsPo(overrides: Partial<PortalPo> = {}): PortalPo {
  return {
    id: TOWER_STAIRS_ID,
    sceneId: VHARN_SCENE_ID,
    ...TOWER_STAIRS,
    hidden: false,
    createdAt: CREATED,
    ...overrides,
  };
}

/** The same stairs as the master sends them.
 *
 *  Example: `service.create(ANA_ID, VHARN_ID, { portal: towerStairs({ name: null }), hidden: false })` */
export function towerStairs(overrides: Partial<PortalContentDto> = {}): PortalContentDto {
  return {
    name: 'Escada da torre',
    color: 'violet',
    a: { col: 3, row: 4, width: 2, height: 1, imageAssetId: null },
    b: { col: 12, row: 7, width: 1, height: 3, imageAssetId: null },
    ...overrides,
  };
}

/** `count` pairs on the scene, oldest first: the 1st is `portal-1` (rank 0).
 *
 *  Example: `towerStairsOn(VHARN_SCENE_ID, 6)[5]?.id // 'portal-6'` */
export function towerStairsOn(sceneId: string, count: number): PortalPo[] {
  return Array.from({ length: count }, (_, index) =>
    towerStairsPo({
      id: `portal-${index + 1}`,
      sceneId,
      createdAt: new Date(CREATED.getTime() + index),
    }),
  );
}
