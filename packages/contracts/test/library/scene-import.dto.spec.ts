import { describe, expect, it } from 'vitest';
import { importSceneRequestDto } from '../../src/library/scene-import.dto';
import { referenceMapFile } from '../support/lorkarium-map';

function requestOf(changes: Record<string, unknown> = {}) {
  const { name, grid, vision, walls, lights } = referenceMapFile();
  const backgroundAssetId = '6f1c1f0e-1d2a-4c57-9f36-2a3b4c5d6e7f';
  return { name, folderId: null, backgroundAssetId, grid, vision, walls, lights, ...changes };
}

describe('importSceneRequestDto', () => {
  it('accepts the content of the reference file with the uploaded background', () => {
    expect(importSceneRequestDto.parse(requestOf()).walls).toHaveLength(3);
  });

  it('takes no tokens when none are sent', () => {
    expect(importSceneRequestDto.parse(requestOf()).tokens).toEqual([]);
  });

  it('refuses a token that carries the image index of the file', () => {
    const token = { name: 'Mesa', col: 1, row: 2, width: 1, height: 1, image: 0 };

    const result = importSceneRequestDto.safeParse(requestOf({ tokens: [token] }));

    expect(result.error?.issues.map((issue) => issue.path[2])).toContain('imageAssetId');
  });

  it('trims the name', () => {
    expect(importSceneRequestDto.parse(requestOf({ name: '  Cripta  ' })).name).toBe('Cripta');
  });

  it('refuses a name of 61 characters, citing the length', () => {
    const result = importSceneRequestDto.safeParse(requestOf({ name: 'a'.repeat(61) }));

    expect(result.error?.issues[0]?.message).toContain('61');
  });

  it('refuses a background that is not an asset id', () => {
    const result = importSceneRequestDto.safeParse(requestOf({ backgroundAssetId: 'x' }));

    expect(result.error?.issues[0]?.path).toEqual(['backgroundAssetId']);
  });

  it('refuses the file envelope, which never travels to the server', () => {
    const result = importSceneRequestDto.safeParse(requestOf({ format: 'lorkarium-map' }));

    expect(result.success).toBe(false);
  });
});
