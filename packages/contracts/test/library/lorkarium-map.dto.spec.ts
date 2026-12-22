import { describe, expect, it } from 'vitest';
import { lorkariumMapFileDto } from '../../src/library/lorkarium-map.dto';
import { referenceMapFile } from '../support/lorkarium-map';

type MapFile = ReturnType<typeof referenceMapFile>;

function messagesOf(change: (file: MapFile) => unknown): string {
  const file = referenceMapFile();
  const result = lorkariumMapFileDto.safeParse(change(file) ?? file);
  return result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | ');
}

function lineWall(index: number) {
  return { ...referenceMapFile().walls[2]!, x: index % 10 };
}

function longWall() {
  const points = Array.from({ length: 500 }, (_, index) => [index % 2, 0]);
  return { ...referenceMapFile().walls[0]!, width: 1, height: 0, points };
}

const TABLE = { name: 'Mesa', col: 1, row: 2, width: 2, height: 1, image: 0 };
const IMAGE = { type: 'image/webp', data: 'UklGRg==' };

function withTokens(token: Record<string, unknown>, tokenImages: unknown[] = [IMAGE]) {
  return (file: MapFile) => ({ ...file, tokenImages, tokens: [{ ...TABLE, ...token }] });
}

describe('lorkariumMapFileDto', () => {
  it('reads a file from before the tokens with none', () => {
    const { tokens, tokenImages } = lorkariumMapFileDto.parse(referenceMapFile());

    expect([tokens, tokenImages]).toEqual([[], []]);
  });

  it('accepts a token that ends on the edge of the grid', () => {
    expect(messagesOf(withTokens({ col: 10, row: 7 }))).toBe('');
  });

  it.each([
    ['an image index out of range', withTokens({ image: 1 }), 'image 1'],
    ['a token past the right edge', withTokens({ col: 11 }), '(11, 2)'],
    ['a token past the bottom edge', withTokens({ row: 8 }), '8'],
    ['a half column', withTokens({ col: 1.5 }), '1.5'],
    ['a side of 0.7', withTokens({ width: 0.7 }), '0.7'],
    ['a side of 10.5', withTokens({ height: 10.5 }), '10.5'],
    ['a name of 61 characters', withTokens({ name: 'a'.repeat(61) }), '61'],
    ['an unknown token field', withTokens({ facing: 90 }), 'facing'],
    ['a PNG token image', withTokens({}, [{ ...IMAGE, type: 'image/png' }]), 'image/png'],
    [
      'a token image above 2 MiB',
      withTokens({}, [{ ...IMAGE, data: 'AAAA'.repeat(699_052) }]),
      '2097156',
    ],
    [
      '101 token images',
      withTokens(
        {},
        Array.from({ length: 101 }, () => IMAGE),
      ),
      '101',
    ],
    [
      '501 tokens',
      (file: MapFile) => ({ ...file, tokenImages: [IMAGE], tokens: Array(501).fill(TABLE) }),
      '501',
    ],
  ])('refuses %s, citing the value', (_case, change, cited) => {
    expect(messagesOf(change)).toContain(cited);
  });

  it('accepts the reference file of the contract', () => {
    expect(lorkariumMapFileDto.parse(referenceMapFile()).name).toBe('Cripta do Rei Afogado');
  });

  it.each([
    ['an unknown field', (file: MapFile) => ({ ...file, notes: 'x' }), 'notes'],
    ['formatVersion 2', (file: MapFile) => ({ ...file, formatVersion: 2 }), '2'],
    ['0 cells', (file: MapFile) => void (file.grid.widthCells = 0), 'widthCells 0'],
    ['101 cells', (file: MapFile) => void (file.grid.heightCells = 101), 'heightCells 101'],
    ['opacity 101', (file: MapFile) => void (file.grid.opacity = 101), 'opacity 101'],
    ['vision off', (file: MapFile) => void (file.vision = 'off'), 'off'],
    ['a name of 121 characters', (file: MapFile) => void (file.name = 'a'.repeat(121)), '121'],
    [
      'another image type',
      (file: MapFile) => void (file.background.type = 'image/png'),
      'image/png',
    ],
    ['a red light', (file: MapFile) => void (file.lights[0]!.color = 'red'), 'red'],
    ['an uppercase color', (file: MapFile) => void (file.lights[0]!.color = '#FFAA00'), '#FFAA00'],
    ['a light of 101 cells', (file: MapFile) => void (file.lights[0]!.dim = 101), '101'],
    ['a curtain', (file: MapFile) => void (file.walls[0]!.kind = 'curtain'), 'curtain'],
    ['a rectangle', (file: MapFile) => void (file.walls[0]!.shape = 'rectangle'), 'rectangle'],
    ['a freehand door', (file: MapFile) => void (file.walls[1]!.shape = 'freehand'), 'freehand'],
    ['a door without state', (file: MapFile) => void (file.walls[1]!.doorState = null), 'null'],
    ['a wall with state', (file: MapFile) => void (file.walls[0]!.doorState = 'open'), 'open'],
    ['a locked door', (file: MapFile) => void (file.walls[1]!.doorState = 'locked'), 'locked'],
    ['a point outside its box', (file: MapFile) => void (file.walls[0]!.points[1] = [11, 0]), '11'],
  ])('refuses %s, citing the value', (_case, change, cited) => {
    expect(messagesOf(change)).toContain(cited);
  });

  it('refuses 501 walls, citing the count', () => {
    const walls = Array.from({ length: 501 }, (_, index) => lineWall(index));

    expect(messagesOf((file) => ({ ...file, walls }))).toContain('501');
  });

  it('refuses walls adding up to more than 4000 segments, citing the count', () => {
    const walls = Array.from({ length: 9 }, longWall);

    expect(messagesOf((file) => ({ ...file, walls }))).toContain('4491');
  });

  it('refuses 101 lights, citing the count', () => {
    const lights = Array.from({ length: 101 }, () => referenceMapFile().lights[0]!);

    expect(messagesOf((file) => ({ ...file, lights }))).toContain('101');
  });
});
