import { exploredMapOf, mapWithRuns } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import {
  exploredMapOfRow,
  toExplorationPo,
  toExploredOfUserDto,
  toExploredRunDtos,
} from '../../../src/modules/explorations/explorations.mapper';
import { BIA_ID } from '../../support/campaigns-factories';
import { VHARN_SCENE_ID } from '../../support/scenes-factories';

describe('explorations.mapper', () => {
  it('saves a map and reads it back the same on a grid of the same size', () => {
    const map = mapWithRuns(exploredMapOf(2, 2), [
      [0, 0, 3],
      [5, 2, 4],
    ]);

    const row = toExplorationPo(VHARN_SCENE_ID, BIA_ID, map);
    const read = exploredMapOfRow(row, { widthCells: 2, heightCells: 2 });

    expect(row).toEqual({
      sceneId: VHARN_SCENE_ID,
      userId: BIA_ID,
      width: 8,
      height: 8,
      bits: map.bits,
    });
    expect(read).toEqual(map);
  });

  it('crops a row saved on a 2 × 2 grid when read on a 1 × 1 grid', () => {
    const map = mapWithRuns(exploredMapOf(2, 2), [
      [0, 0, 8],
      [6, 0, 8],
    ]);

    const read = exploredMapOfRow(toExplorationPo(VHARN_SCENE_ID, BIA_ID, map), {
      widthCells: 1,
      heightCells: 1,
    });

    expect(read).toEqual(mapWithRuns(exploredMapOf(1, 1), [[0, 0, 4]]));
  });

  it('pads a row saved on a 1 × 1 grid when read on a 2 × 1 grid', () => {
    const map = mapWithRuns(exploredMapOf(1, 1), [[0, 0, 4]]);

    const read = exploredMapOfRow(map, { widthCells: 2, heightCells: 1 });

    expect(read).toEqual(mapWithRuns(exploredMapOf(2, 1), [[0, 0, 4]]));
  });

  it('turns a player map into the snapshot entry, by its strips', () => {
    const map = mapWithRuns(exploredMapOf(1, 1), [
      [0, 0, 2],
      [3, 1, 3],
    ]);

    expect(toExploredOfUserDto(BIA_ID, map)).toEqual({
      userId: BIA_ID,
      runs: [
        [0, 0, 2],
        [3, 1, 3],
      ],
    });
  });

  it('copies the strips into new tuples', () => {
    const run = [1, 2, 3] as const;

    const [copied] = toExploredRunDtos([run]);

    expect(copied).toEqual([1, 2, 3]);
    expect(copied).not.toBe(run);
  });
});
