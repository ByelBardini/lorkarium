import { afterEach, describe, expect, it, vi } from 'vitest';
import { dieShapeOf } from '@lorkarium/game-core';
import {
  bandStopsOf,
  cornerLabelSpotsOf,
  cornerTipsOf,
  cornerSkinsOf,
  cssHexOf,
  customFaceSkinOf,
  paintCornerSkins,
  paintFaceSkin,
  type CanvasPoint,
  type CornerPainting,
  type FaceLabelPainting,
} from '../src/custom-face-skin';
import { faceColorBandsOf } from '../src/face-color-bands';
import type { CustomFaceInput, CustomSymbolInput } from '../src/dice-roll-input';
import { installCanvasContextFake } from './support/canvas-context-fake';

const SUCESSO = '11111111-1111-4111-8111-111111111111';
const FALHA = '22222222-2222-4222-8222-222222222222';
const VANTAGEM = '33333333-3333-4333-8333-333333333333';

const SYMBOLS: readonly CustomSymbolInput[] = [
  { id: SUCESSO, color: 'gold' },
  { id: FALHA, color: '#aa0000' },
  { id: VANTAGEM, color: 'teal' },
];

const BLANK_SKIN = {
  bands: [{ color: null, fraction: 1, rank: 0 }],
  label: '',
  times: 1,
  imageId: null,
} as const;

function canvasOf(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function fontPxOf(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  if (match === null) throw new Error(`Font "${font}" has no px size: expected "<n>px".`);
  return Number(match[1]);
}

function faceOf(overrides: Partial<CustomFaceInput>): CustomFaceInput {
  return { label: '', imageAssetId: null, options: [], ...overrides };
}

describe('customFaceSkinOf', () => {
  it('a blank face is the die color whole, its label and no mark', () => {
    expect(customFaceSkinOf(faceOf({ label: '' }), SYMBOLS)).toEqual({
      bands: [{ color: null, fraction: 1, rank: 3 }],
      label: '',
      times: 1,
      imageId: null,
    });
  });

  it('the bands are the color bands of the face, mixed options weighed together', () => {
    const face = faceOf({
      options: [
        { symbols: [{ symbolId: FALHA, count: 1 }], value: null },
        { symbols: [{ symbolId: SUCESSO, count: 1 }], value: null },
      ],
    });

    expect(customFaceSkinOf(face, SYMBOLS).bands).toEqual(faceColorBandsOf(face, SYMBOLS));
  });

  it('the mark is the largest count of the face: 2 for the double of the Lork', () => {
    const face = faceOf({
      options: [
        { symbols: [{ symbolId: SUCESSO, count: 2 }], value: null },
        { symbols: [{ symbolId: FALHA, count: 1 }], value: null },
      ],
    });

    expect(customFaceSkinOf(face, SYMBOLS).times).toBe(2);
  });

  it('a face that hides its count has no mark, whatever it gives', () => {
    const face = faceOf({
      hidesCount: true,
      options: [{ symbols: [{ symbolId: SUCESSO, count: 2 }], value: null }],
    });

    expect(customFaceSkinOf(face, SYMBOLS).times).toBe(1);
  });

  it('the image of the face passes through as its asset id', () => {
    const face = faceOf({ imageAssetId: VANTAGEM });

    expect(customFaceSkinOf(face, SYMBOLS).imageId).toBe(VANTAGEM);
  });

  it('a symbol missing from the list is refused citing its id', () => {
    const missing = '44444444-4444-4444-8444-444444444444';
    const face = faceOf({ options: [{ symbols: [{ symbolId: missing, count: 1 }], value: null }] });

    expect(() => customFaceSkinOf(face, SYMBOLS)).toThrow(
      `Custom die symbol "${missing}" is not in the roll's symbols: expected one of ${SUCESSO}, ${FALHA}, ${VANTAGEM}.`,
    );
  });
});

// An equilateral face of radius 100 around (128, 128), the first corner straight up.
const CORNERS = [-90, 150, 30].map((degrees) => ({
  x: 128 + 100 * Math.cos((degrees * Math.PI) / 180),
  y: 128 + 100 * Math.sin((degrees * Math.PI) / 180),
}));
const SQUARE: CanvasPoint[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];
const LABEL: FaceLabelPainting = { label: 'x', times: 1, numberColor: '#ffffff' };

const midpointOf = (a: CanvasPoint, b: CanvasPoint): CanvasPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

function expectPointsClose(actual: readonly CanvasPoint[], expected: readonly CanvasPoint[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((point, index) => {
    expect(point.x).toBeCloseTo(expected[index]!.x, 6);
    expect(point.y).toBeCloseTo(expected[index]!.y, 6);
  });
}

describe('bandStopsOf', () => {
  it('on a square across its side, the edge sits at the fraction', () => {
    const stops = bandStopsOf(SQUARE, { x: 1, y: 0 }, [0.25, 0.75]);

    expect(stops.line).toEqual([0, 0, 100, 0]);
    expect(stops.edges[0]).toBeCloseTo(0.25, 6);
  });

  it('on a triangle from its apex the area grows squared: a quarter of it is half the way', () => {
    const apexFirst: CanvasPoint[] = [
      { x: 0, y: 50 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];

    const stops = bandStopsOf(apexFirst, { x: 1, y: 0 }, [0.25, 0.75]);

    expect(stops.edges[0]).toBeCloseTo(0.5, 6);
  });

  it('three bands have two edges, in order', () => {
    const stops = bandStopsOf(SQUARE, { x: 1, y: 0 }, [1 / 3, 1 / 3, 1 / 3]);

    expect(stops.edges.map((edge) => Number(edge.toFixed(6)))).toEqual([0.333333, 0.666667]);
  });

  it('the line runs along the direction across the whole outline', () => {
    const stops = bandStopsOf(SQUARE, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, [0.5, 0.5]);

    stops.line.forEach((value, index) => expect(value).toBeCloseTo([0, 0, 100, 100][index]!, 6));
    expect(stops.edges[0]).toBeCloseTo(0.5, 6);
  });
});

describe('paintFaceSkin', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('one color fills the whole face, the label on top, no mark for a single count', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);

    paintFaceSkin(
      canvas,
      { bands: [{ color: '#336699', fraction: 1 }], outline: SQUARE },
      { ...LABEL, label: '+' },
      null,
    );

    expect(contextOf(canvas).fills).toEqual(['#336699']);
    expect(contextOf(canvas).texts.map((call) => call.text)).toEqual(['+']);
  });

  it('two colors are straight bands with a hard edge, 135° as the label reads', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const bands = [
      { color: '#aa0000', fraction: 2 / 3 },
      { color: '#0000aa', fraction: 1 / 3 },
    ];

    paintFaceSkin(canvas, { bands, outline: SQUARE }, LABEL, null);

    const [gradient] = contextOf(canvas).gradients;
    const direction = { x: -Math.SQRT1_2, y: Math.SQRT1_2 };
    const expected = bandStopsOf(SQUARE, direction, [2 / 3, 1 / 3]);
    expect(gradient!.line).toEqual(expected.line);
    expect(gradient!.stops).toEqual([
      [0, '#aa0000'],
      [expected.edges[0], '#aa0000'],
      [expected.edges[0], '#0000aa'],
      [1, '#0000aa'],
    ]);
  });

  it('the count mark stands clear of a longer label: farther out for two letters', () => {
    const contextOf = installCanvasContextFake();
    const [one, two] = [canvasOf(256), canvasOf(256)];
    const face = { bands: [{ color: '#336699', fraction: 1 }], outline: SQUARE };

    paintFaceSkin(one, face, { ...LABEL, label: 'S', times: 2 }, null);
    paintFaceSkin(two, face, { ...LABEL, label: 'PC', times: 2 }, null);

    const markOf = (canvas: HTMLCanvasElement): number => contextOf(canvas).texts[1]!.x;
    expect(markOf(two)).toBeGreaterThan(markOf(one));
  });

  it('a blank label writes no text', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);

    paintFaceSkin(
      canvas,
      { bands: [{ color: '#336699', fraction: 1 }], outline: SQUARE },
      { ...LABEL, label: '' },
      null,
    );

    expect(contextOf(canvas).texts).toEqual([]);
  });
});

describe('cornerTipsOf', () => {
  it('one tip per corner: the midpoint of the edge before, the corner, the midpoint after', () => {
    const [first] = cornerTipsOf(CORNERS);
    const [c0, c1, c2] = CORNERS as [CanvasPoint, CanvasPoint, CanvasPoint];

    expectPointsClose(first!, [midpointOf(c2, c0), c0, midpointOf(c0, c1)]);
    expect(cornerTipsOf(CORNERS)).toHaveLength(3);
  });
});

describe('cornerLabelSpotsOf', () => {
  it('the label sits near its corner, as the numbers of a plain d4', () => {
    const [first] = cornerLabelSpotsOf(CORNERS);

    expectPointsClose([first!.labelAt], [{ x: 128, y: 128 - 55 }]);
  });

  it('the label top points at its corner', () => {
    const [up, , right] = cornerLabelSpotsOf(CORNERS);

    expect(up!.labelAngle).toBeCloseTo(0, 6);
    expect(right!.labelAngle).toBeCloseTo((2 * Math.PI) / 3, 6);
  });

  it('the label is as large as a plain d4 number: 0.6 / 0.72 of the inradius', () => {
    const [first] = cornerLabelSpotsOf(CORNERS);

    expect(first!.labelPx).toBeCloseTo((50 * 0.6) / 0.72, 6);
  });
});

describe('cornerSkinsOf', () => {
  it('each corner of a d4 face wears the skin of the value of that corner', () => {
    const shape = dieShapeOf('d4');
    const skins = ['a', 'b', 'c', 'd'].map((label) => ({ ...BLANK_SKIN, label }));
    const values = shape.faces[2]!.vertices.map((vertex) => shape.vertexValues![vertex]!);

    const labels = cornerSkinsOf(shape, 2, skins).map((skin) => skin.label);

    expect(labels).toEqual(values.map((value) => skins[value - 1]!.label));
  });

  it('a shape without corner values is refused citing its kind', () => {
    expect(() => cornerSkinsOf(dieShapeOf('d6'), 0, [])).toThrow(
      'Die d6 has no corner values: expected a shape that reads its corners (the d4).',
    );
  });
});

describe('paintCornerSkins', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const DIE = '#d9c9a3';
  const labelOf = (label: string, times = 1): FaceLabelPainting => ({ ...LABEL, label, times });
  const cornerOf = (color: string, label = 'x', times = 1): CornerPainting => ({
    bands: [{ color, fraction: 1 }],
    label: labelOf(label, times),
  });

  it('the middle is the die color and each tip the color of its corner, in corner order', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const corners = [cornerOf('#aa0000', 'a'), cornerOf('#00aa00', 'b'), cornerOf('#0000aa', 'c')];

    paintCornerSkins(canvas, CORNERS, corners, [null, null, null], DIE);

    expect(contextOf(canvas).fills).toEqual([DIE, '#aa0000', '#00aa00', '#0000aa']);
    expect(contextOf(canvas).texts.map((call) => call.text)).toEqual(['a', 'b', 'c']);
  });

  it('each tip is painted inside its own clip, undone before the labels, so no color leaks to the middle', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const plain = cornerOf('#aa0000');

    paintCornerSkins(canvas, CORNERS, [plain, plain, plain], [null, null, null], DIE);

    expect(contextOf(canvas).clips).toBe(3);
    expect(contextOf(canvas).clippedTexts).toBe(0);
  });

  it('a tip of two colors is split in bands by area of the tip, with a hard edge', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const bands = [
      { color: '#aa0000', fraction: 2 / 3 },
      { color: '#0000aa', fraction: 1 / 3 },
    ];
    const mixed: CornerPainting = { bands, label: labelOf('m') };

    paintCornerSkins(
      canvas,
      CORNERS,
      [mixed, cornerOf('#00aa00'), cornerOf('#00aa00')],
      [null, null, null],
      DIE,
    );

    const [tip] = cornerTipsOf(CORNERS);
    const expected = bandStopsOf(tip!, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, [2 / 3, 1 / 3]);
    const [gradient] = contextOf(canvas).gradients;
    expect(gradient!.line).toEqual(expected.line);
    expect(gradient!.stops).toEqual([
      [0, '#aa0000'],
      [expected.edges[0], '#aa0000'],
      [expected.edges[0], '#0000aa'],
      [1, '#0000aa'],
    ]);
  });

  it('a thin dark line rims the middle, between the three tips', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const plain = cornerOf('#aa0000');

    paintCornerSkins(canvas, CORNERS, [plain, plain, plain], [null, null, null], DIE);

    expect(contextOf(canvas).strokes).toBe(1);
    expect(contextOf(canvas).lineSegments).toBe(3);
  });

  it('the mark sits by the label at half its size', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const blank = cornerOf('#aa0000', '');

    paintCornerSkins(
      canvas,
      CORNERS,
      [cornerOf('#aa0000', 'S', 2), blank, blank],
      [null, null, null],
      DIE,
    );

    const [label, mark] = contextOf(canvas).texts;
    expect(mark!.text).toBe('×2');
    expect(fontPxOf(mark!.font)).toBeCloseTo(fontPxOf(label!.font) / 2, 6);
  });

  it('an image takes the place of the label of its corner', () => {
    const contextOf = installCanvasContextFake();
    const canvas = canvasOf(256);
    const image = document.createElement('img');
    const plain = cornerOf('#aa0000');

    paintCornerSkins(canvas, CORNERS, [plain, plain, plain], [null, image, null], DIE);

    expect(contextOf(canvas).images).toEqual([image]);
    expect(contextOf(canvas).texts.map((call) => call.text)).toEqual(['x', 'x']);
  });
});

describe('cssHexOf', () => {
  it('pads the hex to six digits', () => {
    expect(cssHexOf(0x0000ff)).toBe('#0000ff');
  });
});
