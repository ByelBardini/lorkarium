import { describe, expect, it } from 'vitest';
import { restackedTokens, type StackedToken, type StackMove } from '../src/token-stack';

type Spot = Partial<Omit<StackedToken, 'id' | 'stackOrder'>>;

function token(id: string, stackOrder: number, spot: Spot = {}): StackedToken {
  return { id, stackOrder, layer: 'tokens', col: 0, row: 0, width: 1, height: 1, ...spot };
}

function changesOf(tokens: StackedToken[], ids: string[], move: StackMove): Record<string, number> {
  const changes = restackedTokens(tokens, ids, move);
  return Object.fromEntries(changes.map(({ tokenId, stackOrder }) => [tokenId, stackOrder]));
}

// Listed out of stacking order on purpose: the input carries no order of its own.
const pileOfThree = [token('middle', 25), token('top', 40), token('bottom', 10)];

describe('restackedTokens: front and back', () => {
  it('front on the bottom of three gives it the top value and slides the other two down', () => {
    expect(changesOf(pileOfThree, ['bottom'], 'front')).toEqual({
      bottom: 40,
      middle: 10,
      top: 25,
    });
  });

  it('back on the top of three gives it the bottom value and slides the other two up', () => {
    expect(changesOf(pileOfThree, ['top'], 'back')).toEqual({ top: 10, bottom: 25, middle: 40 });
  });

  it('front passes tokens it does not overlap too', () => {
    const tokens = [token('low', 10), token('far', 25, { col: 8 })];
    expect(changesOf(tokens, ['low'], 'front')).toEqual({ low: 25, far: 10 });
  });

  it('front on two of four keeps their order between themselves', () => {
    const tokens = [token('a', 1), token('b', 2), token('c', 3), token('d', 4)];
    expect(changesOf(tokens, ['c', 'a'], 'front')).toEqual({ b: 1, d: 2, a: 3, c: 4 });
  });

  it.each<[StackMove, string]>([
    ['front', 'top'],
    ['back', 'bottom'],
  ])('%s on the token already at that end changes nothing (%s)', (move, id) => {
    expect(restackedTokens(pileOfThree, [id], move)).toEqual([]);
  });
});

describe('restackedTokens: one level up or down', () => {
  const withFarMiddle = [token('low', 10), token('far', 25, { col: 8 }), token('high', 40)];

  it('up passes the next overlapping token, ignoring one in another corner of the map', () => {
    expect(changesOf(withFarMiddle, ['low'], 'up')).toEqual({ far: 10, high: 25, low: 40 });
  });

  it('down passes the next overlapping token, ignoring one in another corner of the map', () => {
    expect(changesOf(withFarMiddle, ['high'], 'down')).toEqual({ high: 10, low: 25, far: 40 });
  });

  it('up passes only the nearest overlapping token above', () => {
    expect(changesOf(pileOfThree, ['bottom'], 'up')).toEqual({ middle: 10, bottom: 25 });
  });

  it('down passes only the nearest overlapping token below', () => {
    expect(changesOf(pileOfThree, ['top'], 'down')).toEqual({ top: 25, middle: 40 });
  });

  it.each<[StackMove, string]>([
    ['up', 'top'],
    ['down', 'bottom'],
  ])('%s with no overlapping token that way changes nothing (%s)', (move, id) => {
    expect(restackedTokens(pileOfThree, [id], move)).toEqual([]);
  });

  it.each<[string, Spot]>([
    ['on the right', { col: 1 }],
    ['below', { row: 1 }],
    ['on the corner', { col: 1, row: 1 }],
  ])('a token only touching the edge %s does not overlap', (_, spot) => {
    const tokens = [token('low', 10), token('next', 25, spot)];
    expect(restackedTokens(tokens, ['low'], 'up')).toEqual([]);
  });

  it.each<[string, Spot]>([
    ['half a column', { col: 0.5 }],
    ['half a row', { row: 0.5 }],
  ])('a token sharing %s overlaps', (_, spot) => {
    const tokens = [token('low', 10), token('next', 25, spot)];
    expect(changesOf(tokens, ['low'], 'up')).toEqual({ low: 25, next: 10 });
  });

  it('a large token overlaps a small one inside its box', () => {
    const tokens = [
      token('giant', 10, { width: 3, height: 3 }),
      token('imp', 25, { col: 2, row: 2 }),
    ];
    expect(changesOf(tokens, ['giant'], 'up')).toEqual({ giant: 25, imp: 10 });
  });
});

describe('restackedTokens: several chosen', () => {
  const tokens = [token('a', 1), token('far', 2, { col: 8 }), token('cover', 3), token('roof', 4)];

  it('both go just above the first one that covers either, in their own order', () => {
    expect(changesOf(tokens, ['far', 'a'], 'up')).toEqual({ cover: 1, a: 2, far: 3 });
  });

  it('both go just below the first one that either covers, in their own order', () => {
    const below = [token('floor', 1), token('a', 2), token('b', 3, { col: 8 })];
    expect(changesOf(below, ['b', 'a'], 'down')).toEqual({ a: 1, b: 2, floor: 3 });
  });

  it('a chosen token covering another chosen one is not something to pass', () => {
    const stacked = [token('a', 1), token('b', 2), token('cover', 3)];
    expect(changesOf(stacked, ['a', 'b'], 'up')).toEqual({ cover: 1, a: 2, b: 3 });
  });

  it('a chosen token already above the target stays where it is', () => {
    expect(changesOf(tokens, ['a', 'roof'], 'up')).toEqual({ far: 1, cover: 2, a: 3 });
  });
});

describe('restackedTokens: layers and values', () => {
  const twoLayers = [
    token('rug', 1, { layer: 'objects' }),
    token('hero', 2),
    token('chest', 3, { layer: 'objects' }),
    token('orc', 4),
  ];

  it('each chosen token moves only inside its own layer', () => {
    expect(changesOf(twoLayers, ['rug', 'hero'], 'up')).toEqual({
      chest: 1,
      rug: 3,
      orc: 2,
      hero: 4,
    });
  });

  it('a token of another layer is not something to pass', () => {
    expect(restackedTokens(twoLayers, ['chest'], 'up')).toEqual([]);
  });

  it('the changed tokens swap the values they had, leaving the gaps of unseen tokens alone', () => {
    const seen = [token('a', 7), token('b', 90), token('c', 512)];
    const changes = restackedTokens(seen, ['a'], 'front');
    expect(changes.map(({ stackOrder }) => stackOrder).sort((x, y) => x - y)).toEqual([7, 90, 512]);
  });

  it('a chosen id that is not among the tokens is a RangeError citing it', () => {
    const restack = (): unknown => restackedTokens(pileOfThree, ['top', 'ghost'], 'back');
    expect(restack).toThrow(RangeError);
    expect(restack).toThrow('Token "ghost" is not among the 3 tokens given');
  });
});
