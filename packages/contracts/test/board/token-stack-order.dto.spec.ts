import { describe, expect, it } from 'vitest';
import { tokenDto } from '../../src/board/token.dto';

const LYRA = {
  id: '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a',
  name: 'Lyra',
  initials: 'LY',
  side: 'ally',
  width: 1,
  height: 1,
  col: 3,
  row: 4,
  layer: 'tokens',
  stackOrder: 7,
  controllerIds: [],
  imageAssetId: null,
  frame: 'square',
  framing: null,
  flipX: false,
  flipY: false,
  facing: 0,
  defeated: false,
  sightAngle: 360,
  sight: null,
  light: null,
  lightLit: true,
  aura: null,
  hidden: false,
  blocksSight: false,
  magicSight: null,
  canControl: false,
  bars: [],
  conditions: [],
  characterId: null,
  createdBy: null,
  forms: [],
  activeFormId: null,
  barPhases: [],
  phaseImageAssetId: null,
  patrol: null,
};

describe('tokenDto.stackOrder', () => {
  it('a positive integer travels with the token as sent', () => {
    expect(tokenDto.parse(LYRA).stackOrder).toBe(7);
  });

  it.each([
    ['absent', undefined],
    ['zero', 0],
    ['a fraction', 1.5],
  ])('a stackOrder that is %s is refused', (_case, stackOrder) => {
    const result = tokenDto.safeParse({ ...LYRA, stackOrder });

    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['stackOrder']);
  });
});
