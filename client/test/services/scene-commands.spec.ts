import { describe, expect, it } from 'vitest';
import { sceneFieldsOf } from '@/services/scene-commands';

const GRID = {
  widthCells: 30,
  heightCells: 20,
  cellDistance: 1.5,
  cellUnit: 'm',
  gridVisible: true,
  gridOpacity: 15,
};

describe('sceneFieldsOf', () => {
  it('an absent setting sends no field, so the scene keeps it', () => {
    expect(sceneFieldsOf(GRID, { vision: undefined, rememberExplored: undefined })).toEqual(GRID);
  });

  it('a given setting goes as is, false and null included', () => {
    const settings = { backgroundAssetId: null, freeMovement: false, rememberExplored: false };

    expect(sceneFieldsOf(GRID, settings)).toEqual({ ...GRID, ...settings });
  });
});
