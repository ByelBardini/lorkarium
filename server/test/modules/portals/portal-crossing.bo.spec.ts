import type { Wall } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  crossPortal,
  type PortalCrossing,
  type StandingToken,
} from '../../../src/modules/portals/portal-crossing.bo';
import { toPortalPair } from '../../../src/modules/portals/portals.mapper';
import { wallOfRow } from '../../../src/modules/walls/walls.mapper';
import { TOWER_STAIRS_ID, towerStairsPo } from '../../support/portals-factories';
import { VHARN_SCENE_ID } from '../../support/scenes-factories';
import { northWallPo } from '../../support/walls-factories';

// The stairs: A is 2×1 at (3, 4), centered on (4, 4); B is 1×3 at (12, 7), centered on (12, 8).
const standing = (id: string, col: number, row: number, rest: Partial<StandingToken> = {}) => ({
  ...{ id, col, row, width: 1, height: 1, layer: 'tokens' as const },
  ...rest,
});
const LYRA = standing('lyra', 3, 4);
const BRAM = standing('bram', 4, 4);
const KAEL = standing('kael', 3, 4);

function crossing(tokens: StandingToken[], rest: Partial<PortalCrossing> = {}): PortalCrossing {
  return {
    sceneId: VHARN_SCENE_ID,
    scene: { widthCells: 20, heightCells: 12 },
    pair: toPortalPair(towerStairsPo()),
    crossing: tokens,
    onGrid: tokens,
    walls: [],
    ...rest,
  };
}

// A closed room around (12, 8) and (13, 8): two cells and no way out.
function twoCellRoom(): Wall[] {
  const box = { x: '12.00', y: '8.00', width: '2.00', height: '1.00' };
  return [wallOfRow(northWallPo({ shape: 'rectangle', ...box, points: null }))];
}

describe('crossPortal', () => {
  it('a group on end A comes out around the center of end B, in the order sent', () => {
    expect(crossPortal(crossing([BRAM, LYRA]))).toEqual([
      { tokenId: 'bram', col: 12, row: 8 },
      { tokenId: 'lyra', col: 13, row: 8 },
    ]);
  });

  it('a token on end B comes out at the center of end A', () => {
    expect(crossPortal(crossing([standing('lyra', 12, 9)]))).toEqual([
      { tokenId: 'lyra', col: 4, row: 4 },
    ]);
  });

  it('a token off the portal is NOT_ON_PORTAL citing that token, not the one that stands on it', () => {
    const cross = () => crossPortal(crossing([LYRA, standing('bram', 6, 4)]));

    expect(cross).toThrow(
      expect.objectContaining({
        code: 'NOT_ON_PORTAL',
        tokenId: 'bram',
        message: `token bram stands on no end of portal ${TOWER_STAIRS_ID}; expected end a, the same for the whole group`,
      }),
    );
  });

  it('only the first token off the portal is NOT_ON_PORTAL citing it', () => {
    const cross = () => crossPortal(crossing([standing('bram', 6, 4), LYRA]));

    expect(cross).toThrow(expect.objectContaining({ code: 'NOT_ON_PORTAL', tokenId: 'bram' }));
  });

  it('edge to edge with the portal is not standing on it: NOT_ON_PORTAL', () => {
    const cross = () => crossPortal(crossing([standing('lyra', 5, 4)]));

    expect(cross).toThrow(expect.objectContaining({ code: 'NOT_ON_PORTAL', tokenId: 'lyra' }));
  });

  it('a group split between A and B is NOT_ON_PORTAL citing the one on the other end', () => {
    const cross = () => crossPortal(crossing([LYRA, standing('bram', 12, 7)]));

    expect(cross).toThrow(
      expect.objectContaining({
        code: 'NOT_ON_PORTAL',
        tokenId: 'bram',
        message: expect.stringContaining('stands on end b'),
      }),
    );
  });

  it('a token already at the exit keeps its cell: the one crossing lands beside it', () => {
    const onGrid = [LYRA, standing('guard', 12, 8)];

    expect(crossPortal(crossing([LYRA], { onGrid }))).toEqual([
      { tokenId: 'lyra', col: 13, row: 8 },
    ]);
  });

  it.each(['objects', 'background'] as const)('a token of the %s layer takes no room', (layer) => {
    const onGrid = [LYRA, standing('rug', 12, 8, { layer })];

    expect(crossPortal(crossing([LYRA], { onGrid }))).toEqual([
      { tokenId: 'lyra', col: 12, row: 8 },
    ]);
  });

  it('the box a token leaves is free for its own landing', () => {
    const wagon = standing('wagon', 3, 4, { width: 3, height: 2 });
    const pair = {
      id: 'ledge',
      a: { col: 3, row: 4, width: 1, height: 1 },
      b: { col: 4, row: 3, width: 1, height: 1 },
    };

    // The landing (4, 3) 3×2 overlaps where the wagon stands now.
    expect(crossPortal(crossing([wagon], { pair }))).toEqual([
      { tokenId: 'wagon', col: 4, row: 3 },
    ]);
  });

  it('three tokens and room for two is NO_FREE_CELLS citing the one left out', () => {
    const cross = () => crossPortal(crossing([LYRA, BRAM, KAEL], { walls: twoCellRoom() }));

    expect(cross).toThrow(
      expect.objectContaining({
        code: 'NO_FREE_CELLS',
        missing: 1,
        wanted: 3,
        message: expect.stringContaining('no free cells for 1 of the 3 tokens'),
      }),
    );
  });

  it('a scene that shrank past the exit is NO_FREE_CELLS for the whole group', () => {
    const scene = { widthCells: 10, heightCells: 12 };
    const cross = () => crossPortal(crossing([LYRA, BRAM], { scene }));

    expect(cross).toThrow(expect.objectContaining({ code: 'NO_FREE_CELLS', missing: 2 }));
  });
});
