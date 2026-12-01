import { describe, expect, it } from 'vitest';
import {
  gridFormOf,
  parseGridForm,
  sceneTabOfErrors,
  tabHasErrors,
  unitOptionsOf,
} from '@/features/board/grid-form';
import { VHARN_SCENE } from '../../support/table-session-fixtures';

describe('grid form', () => {
  it('starts from the scene, with the distance written in pt-BR', () => {
    expect(gridFormOf(VHARN_SCENE)).toEqual({
      widthCells: '20',
      heightCells: '12',
      cellDistance: '1,5',
      cellUnit: 'm',
      gridVisible: true,
      gridOpacity: '30',
      freeMovement: false,
      rememberExplored: true,
    });
  });

  it('carries freeMovement from the scene to the command, apart from the grid', () => {
    const form = gridFormOf({ ...VHARN_SCENE, freeMovement: true });
    expect(form.freeMovement).toBe(true);
    expect(parseGridForm(form)).toEqual({
      ok: true,
      grid: VHARN_SCENE_GRID,
      freeMovement: true,
      rememberExplored: true,
    });
  });

  it('parses "1,5" and "1.5" alike and trims the unit', () => {
    const form = { ...gridFormOf(VHARN_SCENE), cellDistance: ' 2.5 ', cellUnit: ' ft ' };
    expect(parseGridForm(form)).toEqual({
      ok: true,
      grid: { ...VHARN_SCENE_GRID, cellDistance: 2.5, cellUnit: 'ft' },
      freeMovement: false,
      rememberExplored: true,
    });
  });

  it('carries rememberExplored from the scene to the command, apart from the grid', () => {
    const form = gridFormOf({ ...VHARN_SCENE, rememberExplored: false });
    expect(form.rememberExplored).toBe(false);
    expect(parseGridForm(form)).toMatchObject({ ok: true, rememberExplored: false });
  });

  it.each([
    ['widthCells', '0', 'Use de 1 a 100 casas.'],
    ['heightCells', '101', 'Use de 1 a 100 casas.'],
    ['widthCells', '2,5', 'Use de 1 a 100 casas.'],
    ['cellDistance', '', 'Use uma distância maior que zero, como 1,5.'],
    ['cellDistance', 'abc', 'Use uma distância maior que zero, como 1,5.'],
    ['cellUnit', 'quadrados', 'Escolha cm, m ou km.'],
    ['gridOpacity', '150', 'Use de 0 a 100.'],
  ] as const)('%s = "%s" reads "%s"', (field, value, message) => {
    const result = parseGridForm({ ...gridFormOf(VHARN_SCENE), [field]: value });
    expect(result).toEqual({ ok: false, errors: { [field]: message } });
  });
});

const VHARN_SCENE_GRID = {
  widthCells: 20,
  heightCells: 12,
  cellDistance: 1.5,
  cellUnit: 'm',
  gridVisible: true,
  gridOpacity: 30,
};

describe('unitOptionsOf', () => {
  it('a scene in m offers cm, m and km', () => {
    expect(unitOptionsOf('m')).toEqual(['cm', 'm', 'km']);
  });

  it('a scene saved in ft keeps ft as one more option', () => {
    expect(unitOptionsOf('ft')).toEqual(['cm', 'm', 'km', 'ft']);
  });
});

describe('sceneTabOfErrors', () => {
  it('no error is no tab', () => {
    expect(sceneTabOfErrors({})).toBeNull();
  });

  it.each(['widthCells', 'heightCells'] as const)('%s is on "Fundo e tamanho"', (field) => {
    expect(sceneTabOfErrors({ [field]: 'x' })).toBe('size');
  });

  it.each(['cellDistance', 'cellUnit', 'gridOpacity'] as const)('%s is on "Grid"', (field) => {
    expect(sceneTabOfErrors({ [field]: 'x' })).toBe('grid');
  });

  it('errors on two tabs go to the first one in the order of the tabs', () => {
    expect(sceneTabOfErrors({ gridOpacity: 'x', heightCells: 'x' })).toBe('size');
  });
});

describe('tabHasErrors', () => {
  it('"Grid" has errors with a blank distance, "Fundo e tamanho" and "Visão" do not', () => {
    const errors = { cellDistance: 'x' };
    expect(tabHasErrors(errors, 'grid')).toBe(true);
    expect(tabHasErrors(errors, 'size')).toBe(false);
    expect(tabHasErrors(errors, 'vision')).toBe(false);
  });

  it('no error marks no tab', () => {
    expect(tabHasErrors({}, 'size')).toBe(false);
  });
});
