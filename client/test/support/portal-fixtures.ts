import type { PortalContentDto, PortalDto } from '@lorkarium/contracts';

export const TOWER_STAIRS_ID = 'b8c9d0e1-f2a3-4b4c-9d5e-6f7a8b9c0d1e';
export const CELLAR_HATCH_ID = 'c9d0e1f2-a3b4-4c5d-8e6f-7a8b9c0d1e2f';

/** What the master sets on the "Escada da torre": violet, a 2×1 end at (5, 4) and a 1×1 at (12, 8).
 *
 *  Example: `commands.createPortal(scope, towerStairsContent({ name: null }), false)` */
export function towerStairsContent(overrides: Partial<PortalContentDto> = {}): PortalContentDto {
  return {
    name: 'Escada da torre',
    color: 'violet',
    a: { col: 5, row: 4, width: 2, height: 1, imageAssetId: null },
    b: { col: 12, row: 8, width: 1, height: 1, imageAssetId: null },
    ...overrides,
  };
}

/** The confirmed "Escada da torre" of VHARN, shown to everyone.
 *
 *  Example: `vharnBoard({ portals: [towerStairs({ hidden: true })] })` */
export function towerStairs(overrides: Partial<PortalDto> = {}): PortalDto {
  return { ...towerStairsContent(), id: TOWER_STAIRS_ID, hidden: false, ...overrides };
}

/** A second pair of VHARN: unnamed, moss, 1×1 ends at (1, 1) and (9, 2).
 *
 *  Example: `vharnBoard({ portals: [towerStairs(), cellarHatch()] })` */
export function cellarHatch(overrides: Partial<PortalDto> = {}): PortalDto {
  return towerStairs({
    id: CELLAR_HATCH_ID,
    name: null,
    color: 'moss',
    a: { col: 1, row: 1, width: 1, height: 1, imageAssetId: null },
    b: { col: 9, row: 2, width: 1, height: 1, imageAssetId: null },
    ...overrides,
  });
}
