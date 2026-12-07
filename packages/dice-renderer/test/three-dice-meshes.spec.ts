import { dieShapeOf } from '@lorkarium/game-core';
import * as three from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CustomFaceSkin } from '../src/dice-roll-input';
import { dieGeometryOf } from '../src/die-geometry';
import { ThreeDiceMeshes } from '../src/three-dice-meshes';
import { installCanvasContextFake, type CanvasContextOf } from './support/canvas-context-fake';
import { EMBER_HEX, TEST_DICE_LOOK } from './support/dice-roll-fixtures';

const COLORED = { color: 'ember', textureId: null, numberColor: null } as const;

function meshesOf(group: three.Group): three.Mesh[] {
  return group.children.filter((child): child is three.Mesh => child instanceof three.Mesh);
}

function materialOf(mesh: three.Mesh): three.MeshLambertMaterial {
  const material = mesh.material;
  if (!(material instanceof three.MeshLambertMaterial)) {
    throw new Error(`Mesh material is ${String(material)}: expected one MeshLambertMaterial.`);
  }
  return material;
}

describe('ThreeDiceMeshes.rollObjects', () => {
  it('one group per die in throw order, under the roll root', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d20', 'd6'],
      COLORED,
    );

    expect(roll.dice).toHaveLength(2);
    expect(roll.root.children).toEqual(roll.dice);
  });

  it('a d20 is its body plus one number per face; a d4 has three per face', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d20', 'd4'],
      COLORED,
    );
    const [d20, d4] = roll.dice;

    expect(meshesOf(d20!)).toHaveLength(1 + 20);
    expect(meshesOf(d4!)).toHaveLength(1 + 12);
  });

  it('the body is the die-geometry mesh in the profile color', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
    ).dice;
    const [body] = meshesOf(die!);

    const position = body!.geometry.getAttribute('position');
    expect(position.array).toBe(dieGeometryOf('d6').positions);
    expect(materialOf(body!).color.getHex()).toBe(EMBER_HEX);
  });

  it('a custom profile color becomes the color of the body', () => {
    const appearance = { ...COLORED, color: '#336699' } as const;
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      appearance,
    ).dice;

    expect(materialOf(meshesOf(die!)[0]!).color.getHex()).toBe(0x336699);
  });

  it('a color the look has no tone for is refused citing the value and the kinds', () => {
    const appearance = { ...COLORED, color: '#123456' } as const;
    const meshes = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK);

    expect(() => meshes.rollObjects(['d6', 'd20'], appearance)).toThrow(
      'Dice color "#123456" of d6, d20 has no hex in the look: expected colorHex("#123456") to return 0xrrggbb.',
    );
  });

  it('each number faces out of its face: the plane +z is the label normal', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d8'],
      COLORED,
    ).dice;
    const [, firstLabel] = meshesOf(die!);
    const expected = dieGeometryOf('d8').labels[0]!.normal;

    const facing = new three.Vector3(0, 0, 1).applyQuaternion(firstLabel!.quaternion);
    expect(facing.x).toBeCloseTo(expected.x, 5);
    expect(facing.y).toBeCloseTo(expected.y, 5);
    expect(facing.z).toBeCloseTo(expected.z, 5);
  });

  it('the same number on two dice of a roll shares one material', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6', 'd6'],
      COLORED,
    );
    const [first, second] = roll.dice.map((die) => meshesOf(die)[1]!);

    expect(first!.material).toBe(second!.material);
  });

  it('setOpacity fades the body and every number of the roll', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(['d6'], COLORED);

    roll.setOpacity(0.5);

    const opacities = meshesOf(roll.dice[0]!).map((mesh) => materialOf(mesh).opacity);
    expect(new Set(opacities)).toEqual(new Set([0.5]));
  });

  it('two rolls never share a material, so one fading leaves the other alone', () => {
    const meshes = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK);
    const fading = meshes.rollObjects(['d6'], COLORED);
    const steady = meshes.rollObjects(['d6'], COLORED);

    fading.setOpacity(0.2);

    expect(materialOf(meshesOf(steady.dice[0]!)[0]!).opacity).toBe(1);
  });

  it('dispose frees the materials of that roll', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(['d6'], COLORED);
    const body = materialOf(meshesOf(roll.dice[0]!)[0]!);
    let disposed = 0;
    body.addEventListener('dispose', () => (disposed += 1));

    roll.dispose();

    expect(disposed).toBe(1);
  });
});

const BLANK: CustomFaceSkin = {
  bands: [{ color: null, fraction: 1, rank: 2 }],
  label: '',
  times: 1,
  imageId: null,
};

function bandsOf(
  ...colors: [CustomFaceSkin['bands'][number]['color'], number][]
): CustomFaceSkin['bands'] {
  return colors.map(([color, fraction], rank) => ({ color, fraction, rank }));
}
const IMAGE_ID = '55555555-5555-4555-8555-555555555555';

function skinsOf(
  count: number,
  overrides: Readonly<Record<number, Partial<CustomFaceSkin>>> = {},
): CustomFaceSkin[] {
  return Array.from({ length: count }, (_, index) => ({ ...BLANK, ...overrides[index] }));
}

function faceMaterialsOf(die: three.Group): three.MeshLambertMaterial[] {
  const material = meshesOf(die)[0]!.material;
  if (!Array.isArray(material)) throw new Error('Body material is single: expected one per face.');
  return material.map((each) => {
    if (each instanceof three.MeshLambertMaterial) return each;
    throw new Error(`Face material is ${String(each)}: expected a MeshLambertMaterial.`);
  });
}

function textureOf(material: three.MeshLambertMaterial): three.Texture {
  if (material.map === null) throw new Error('Material has no map: expected the skin texture.');
  return material.map;
}

function fontPxOf(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  if (match === null) throw new Error(`Font "${font}" has no px size: expected "<n>px".`);
  return Number(match[1]);
}

async function settledPromises(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function shapeFaceIndexOf(kind: 'd6' | 'd20', value: number): number {
  return dieShapeOf(kind).faces.findIndex((face) => face.value === value);
}

describe('ThreeDiceMeshes.rollObjects with custom faces', () => {
  let contextOf: CanvasContextOf;
  beforeEach(() => {
    contextOf = installCanvasContextFake();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('a custom die is its body alone, one material per face, the label in the texture', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { label: 'A' } })],
    ).dice;

    expect(meshesOf(die!)).toHaveLength(1);
    expect(faceMaterialsOf(die!)).toHaveLength(6);
  });

  it('the body groups cover every triangle, one group per face of the shape', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d20'],
      COLORED,
      [skinsOf(20)],
    ).dice;
    const { groups } = meshesOf(die!)[0]!.geometry;

    expect(groups.map((group) => group.materialIndex)).toEqual([...Array(20).keys()]);
    expect(groups.reduce((sum, group) => sum + group.count, 0)).toBe(20 * 3);
  });

  it('the skin of face n goes on the face of the shape whose value is n + 1', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 2: { label: 'X' } })],
    ).dice;
    const material = faceMaterialsOf(die!)[shapeFaceIndexOf('d6', 3)]!;

    const texts = contextOf(textureOf(material).image).texts.map((call) => call.text);
    expect(texts).toEqual(['X']);
  });

  it('equal faces share one material and one texture in the roll', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { label: 'A' } })],
    ).dice;

    expect(new Set(faceMaterialsOf(die!)).size).toBe(2);
  });

  it('a neutral face is painted in the die color, a symbol face in the symbol color', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      { ...COLORED, color: 'rose' },
      [skinsOf(6, { 0: { bands: bandsOf(['#336699', 1]) } })],
    ).dice;
    const materials = faceMaterialsOf(die!);
    const fillsOf = (value: number): unknown[] =>
      contextOf(textureOf(materials[shapeFaceIndexOf('d6', value)]!).image).fills;

    expect(fillsOf(1)).toEqual(['#336699']);
    expect(fillsOf(2)).toEqual(['#e58fb4']);
  });

  it('two colors of a face are straight bands with one hard edge, in band order', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { bands: bandsOf(['ember', 2 / 3], ['#336699', 1 / 3]) } })],
    ).dice;
    const context = contextOf(textureOf(faceMaterialsOf(die!)[shapeFaceIndexOf('d6', 1)]!).image);
    const [gradient] = context.gradients;
    const [start, endFirst, startSecond, end] = gradient!.stops;

    expect(gradient!.stops.map(([, color]) => color)).toEqual([
      '#e0704f',
      '#e0704f',
      '#336699',
      '#336699',
    ]);
    expect([start![0], end![0]]).toEqual([0, 1]);
    expect(endFirst![0]).toBe(startSecond![0]);
    expect(context.fills).toEqual([gradient]);
  });

  it('a d4 face keeps the die color in the middle and paints each tip in its corner value', () => {
    const colors = ['ember', 'ember', '#336699', '#336699'] as const;
    const hexes = ['#e0704f', '#e0704f', '#336699', '#336699'];
    const skins = colors.map((color) => ({ ...BLANK, bands: bandsOf([color, 1]) }));
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d4'],
      { ...COLORED, color: 'rose' },
      [skins],
    ).dice;
    const shape = dieShapeOf('d4');
    const materials = faceMaterialsOf(die!);

    shape.faces.forEach((face, index) => {
      const values = face.vertices.map((vertex) => shape.vertexValues![vertex]!);
      const fills = contextOf(textureOf(materials[index]!).image).fills;
      expect(fills).toEqual(['#e58fb4', ...values.map((value) => hexes[value - 1])]);
    });
  });

  it('the count mark is written at half the size of the label', () => {
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { label: 'S', times: 2 } })],
    ).dice;
    const { texts } = contextOf(textureOf(faceMaterialsOf(die!)[shapeFaceIndexOf('d6', 1)]!).image);
    const [label, mark] = texts;

    expect(texts.map((call) => call.text)).toEqual(['S', '×2']);
    expect(fontPxOf(mark!.font)).toBe(fontPxOf(label!.font) / 2);
  });

  it('a custom d4 writes on each face the labels of its three corner values', () => {
    const labels = ['a', 'b', 'c', 'd'];
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d4'],
      COLORED,
      [labels.map((label) => ({ ...BLANK, label }))],
    ).dice;
    const shape = dieShapeOf('d4');
    const materials = faceMaterialsOf(die!);

    expect(meshesOf(die!)).toHaveLength(1);
    shape.faces.forEach((face, index) => {
      const texts = contextOf(textureOf(materials[index]!).image).texts.map((call) => call.text);
      const values = face.vertices.map((vertex) => shape.vertexValues![vertex]!);
      expect(texts).toEqual(values.map((value) => labels[value - 1]));
    });
  });

  it('a d4 corner image is drawn on its face once it loads', async () => {
    const created = vi.spyOn(document, 'createElement');
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d4'],
      COLORED,
      [skinsOf(4, { 0: { imageId: IMAGE_ID } })],
    ).dice;
    const shape = dieShapeOf('d4');
    const withValueOne = shape.faces.findIndex((face) =>
      face.vertices.some((vertex) => shape.vertexValues![vertex] === 1),
    );
    const texture = textureOf(faceMaterialsOf(die!)[withValueOne]!);
    const image = created.mock.results
      .map((result) => result.value as unknown)
      .find((element): element is HTMLImageElement => element instanceof HTMLImageElement);

    image!.dispatchEvent(new Event('load'));
    await settledPromises();

    expect(contextOf(texture.image).images).toEqual([image]);
  });

  it('faces that do not match the shape are refused citing both counts', () => {
    const meshes = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK);

    expect(() => meshes.rollObjects(['d6'], COLORED, [skinsOf(4)])).toThrow(
      'Custom faces of d6 are 4: expected 6, one per face of the shape.',
    );
  });

  it('the face image comes from the look and is drawn into the face once it loads', async () => {
    const created = vi.spyOn(document, 'createElement');
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { imageId: IMAGE_ID } })],
    ).dice;
    const texture = textureOf(faceMaterialsOf(die!)[shapeFaceIndexOf('d6', 1)]!);
    const image = created.mock.results
      .map((result) => result.value as unknown)
      .find((element): element is HTMLImageElement => element instanceof HTMLImageElement);
    const versionBefore = texture.version;

    image!.dispatchEvent(new Event('load'));
    await settledPromises();

    expect(image!.getAttribute('src')).toBe(`/face-images/${IMAGE_ID}`);
    expect(contextOf(texture.image).images).toEqual([image]);
    expect(texture.version).toBeGreaterThan(versionBefore);
  });

  it('a face image that fails to load leaves the face in its color', async () => {
    const created = vi.spyOn(document, 'createElement');
    const [die] = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(
      ['d6'],
      COLORED,
      [skinsOf(6, { 0: { imageId: IMAGE_ID } })],
    ).dice;
    const texture = textureOf(faceMaterialsOf(die!)[shapeFaceIndexOf('d6', 1)]!);
    const image = created.mock.results
      .map((result) => result.value as unknown)
      .find((element): element is HTMLImageElement => element instanceof HTMLImageElement);
    const versionBefore = texture.version;

    image!.dispatchEvent(new Event('error'));
    await settledPromises();

    expect(contextOf(texture.image).images).toEqual([]);
    expect(texture.version).toBe(versionBefore);
  });

  it('dispose frees the skin textures of that roll', () => {
    const roll = new ThreeDiceMeshes(three, document, TEST_DICE_LOOK).rollObjects(['d6'], COLORED, [
      skinsOf(6, { 0: { label: 'A' } }),
    ]);
    let disposed = 0;
    new Set(faceMaterialsOf(roll.dice[0]!).map(textureOf)).forEach((texture) =>
      texture.addEventListener('dispose', () => (disposed += 1)),
    );

    roll.dispose();

    expect(disposed).toBe(2);
  });
});
