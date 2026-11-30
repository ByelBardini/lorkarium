import type { ExploredRunDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { exploredMapOf, isExplored, mapWithRuns, runsOfMap } from '@lorkarium/game-core';
import {
  EMPTY_EXPLORED,
  exploredOfSnapshot,
  fittedExplored,
  withExplored,
  withoutExplored,
} from '@/stores/explored-reducer';
import { ESTRADA_SCENE } from '../support/scene-tab-fixtures';
import { VHARN_SCENE } from '../support/table-session-fixtures';
import { BIA_ID, CAIO_ID, exploredOf, fogExplored } from '../support/exploration-fixtures';

const SECOND_ROW: ExploredRunDto[] = [[1, 0, 4]];

function biaAndCaio() {
  return exploredOfSnapshot([exploredOf(BIA_ID), exploredOf(CAIO_ID, SECOND_ROW)], VHARN_SCENE);
}

describe('exploredOfSnapshot', () => {
  it('turns each player of the snapshot into a map of the scene size', () => {
    const explored = biaAndCaio();

    expect([...explored.keys()]).toEqual([BIA_ID, CAIO_ID]);
    expect(explored.get(BIA_ID)?.width).toBe(VHARN_SCENE.widthCells * 4);
    expect(explored.get(BIA_ID)?.height).toBe(VHARN_SCENE.heightCells * 4);
    expect(runsOfMap(explored.get(BIA_ID)!)).toEqual([[0, 0, 4]]);
    expect(runsOfMap(explored.get(CAIO_ID)!)).toEqual([[1, 0, 4]]);
  });

  it('nobody explored yet is the empty state', () => {
    expect(exploredOfSnapshot([], VHARN_SCENE).size).toBe(0);
  });
});

describe('withExplored', () => {
  it("unites Bia's new runs into her map and leaves Caio's untouched", () => {
    const before = biaAndCaio();

    const after = withExplored(before, fogExplored([[0, 4, 4]]), VHARN_SCENE);

    expect(runsOfMap(after.get(BIA_ID)!)).toEqual([[0, 0, 8]]);
    expect(after.get(CAIO_ID)).toBe(before.get(CAIO_ID));
    expect(after).not.toBe(before);
  });

  it('a player who had explored nothing gets a map of their own', () => {
    const after = withExplored(EMPTY_EXPLORED, fogExplored(SECOND_ROW), VHARN_SCENE);

    expect(runsOfMap(after.get(BIA_ID)!)).toEqual([[1, 0, 4]]);
  });

  it('an event of another grid keeps the very same state', () => {
    const before = biaAndCaio();
    const elsewhere = fogExplored([[5, 0, 4]], { sceneId: ESTRADA_SCENE.id });

    expect(withExplored(before, elsewhere, VHARN_SCENE)).toBe(before);
  });

  it('runs already explored keep the very same state (nothing to redraw)', () => {
    const before = biaAndCaio();

    expect(withExplored(before, fogExplored(), VHARN_SCENE)).toBe(before);
  });
});

describe('withoutExplored', () => {
  it("erasing Bia's memory leaves only Caio's", () => {
    const before = biaAndCaio();

    const after = withoutExplored(before, BIA_ID);

    expect([...after.keys()]).toEqual([CAIO_ID]);
    expect(after.get(CAIO_ID)).toBe(before.get(CAIO_ID));
  });

  it("erasing everyone's (null) empties it", () => {
    expect(withoutExplored(biaAndCaio(), null).size).toBe(0);
  });

  it('erasing someone who explored nothing keeps the very same state', () => {
    const before = withoutExplored(biaAndCaio(), CAIO_ID);

    expect(withoutExplored(before, CAIO_ID)).toBe(before);
    expect(withoutExplored(EMPTY_EXPLORED, null)).toBe(EMPTY_EXPLORED);
  });
});

describe('fittedExplored', () => {
  it('a smaller scene cuts each map to its new size', () => {
    const wide = mapWithRuns(exploredMapOf(20, 12), [[0, 0, 80]]);
    const before = new Map([[BIA_ID, wide]]);

    const after = fittedExplored(before, { ...VHARN_SCENE, widthCells: 2, heightCells: 1 });

    const bia = after.get(BIA_ID)!;
    expect([bia.width, bia.height]).toEqual([8, 4]);
    expect(isExplored(bia, 7, 0)).toBe(true);
    expect(runsOfMap(bia)).toEqual([[0, 0, 8]]);
  });

  it('a scene of the same size keeps the very same state', () => {
    const before = biaAndCaio();

    expect(fittedExplored(before, VHARN_SCENE)).toBe(before);
  });
});
