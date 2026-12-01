import { isExplored, runsOfMap, type ExploredMap } from '@lorkarium/game-core';
import { describe, expect, it } from 'vitest';
import { stressExploredOf } from './stress-explored';

function exploredShareOf(map: ExploredMap): number {
  const explored = runsOfMap(map).reduce((sum, [, , length]) => sum + length, 0);
  return explored / (map.width * map.height);
}

describe('stressExploredOf', () => {
  it.each([0.1, 0.8])('%s covers that share of the stress scene, within 2 points', (fraction) => {
    const map = stressExploredOf(fraction);

    expect([map.width, map.height]).toEqual([400, 400]);
    expect(Math.abs(exploredShareOf(map) - fraction)).toBeLessThanOrEqual(0.02);
  });

  it('starts from the room of the first eye (token 0, cell 2,2)', () => {
    const map = stressExploredOf(0.1);

    expect([isExplored(map, 9, 9), isExplored(map, 399, 399)]).toEqual([true, false]);
  });

  it('gives the same map at every call', () => {
    expect(stressExploredOf(0.8).bits).toEqual(stressExploredOf(0.8).bits);
  });

  it.each([-0.1, 1.5, Number.NaN])('refuses the fraction %s, citing it', (fraction) => {
    expect(() => stressExploredOf(fraction)).toThrow(String(fraction));
  });
});
