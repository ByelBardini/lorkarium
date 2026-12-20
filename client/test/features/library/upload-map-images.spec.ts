import { describe, expect, it } from 'vitest';
import { uploadMapImages, type MapImagePorts } from '@/features/library/upload-map-images';
import { readLorkariumMapFile, type LorkariumMap } from '@/lib/lorkarium-map-file';
import type { AssetsResult } from '@/services/assets-api';
import { LYRA_PORTRAIT } from '../../support/assets-api-fake';
import { lkmapText } from '../../support/lorkarium-map-fixtures';

const SENT: AssetsResult = { ok: true, asset: LYRA_PORTRAIT };
const LIMITED: AssetsResult = {
  ok: false,
  failure: { kind: 'rate_limited', retryAfterSeconds: 7 },
};
const SQUARED = new Blob(['squared'], { type: 'image/webp' });

class MapImagePortsFake implements MapImagePorts {
  readonly purposes: string[] = [];
  readonly files: Blob[] = [];
  readonly squaredFrom: Blob[] = [];
  readonly waits: number[] = [];
  answers: AssetsResult[] = [];
  brokenImage = false;

  uploadImage = (image: Blob, purpose: string): Promise<AssetsResult> => {
    this.files.push(image);
    this.purposes.push(purpose);
    return Promise.resolve(this.answers.shift() ?? SENT);
  };

  squareImage = (image: Blob): Promise<Blob> => {
    this.squaredFrom.push(image);
    if (this.brokenImage) return Promise.reject(new Error('cannot decode'));
    return Promise.resolve(SQUARED);
  };

  wait = (milliseconds: number): Promise<void> => {
    this.waits.push(milliseconds);
    return Promise.resolve();
  };
}

function mapWith(sides: readonly [width: number, height: number, image: number][]): LorkariumMap {
  const tokens = sides.map(([width, height, image]) => ({
    ...{ name: 'Mesa', col: 0, row: 0, width, height, image },
  }));
  const image = { type: 'image/webp', data: 'UklGRg==' };
  const reading = readLorkariumMapFile(lkmapText({ tokens, tokenImages: [image, image] }));
  if (!reading.ok) throw new Error(`refused: ${reading.problem}`);
  return reading.map;
}

describe('uploadMapImages', () => {
  it('sends the background and then only the referenced images', async () => {
    const ports = new MapImagePortsFake();
    const map = mapWith([
      [1, 1, 1],
      [1, 1, 1],
    ]);

    const sent = await uploadMapImages(ports, map);

    expect(ports.purposes).toEqual(['background', 'token']);
    expect(ports.files[1]).toBe(map.tokenImages[1]);
    expect(sent.ok && sent.tokens).toHaveLength(2);
    expect(ports.squaredFrom).toEqual([]);
  });

  it('squares the image of a token that is not square', async () => {
    const ports = new MapImagePortsFake();

    await uploadMapImages(ports, mapWith([[2, 1, 0]]));

    expect(ports.files[1]).toBe(SQUARED);
  });

  it('stops at an image that cannot be squared', async () => {
    const ports = new MapImagePortsFake();
    ports.brokenImage = true;

    const sent = await uploadMapImages(ports, mapWith([[2, 1, 0]]));

    expect(sent).toEqual({ ok: false, failure: { kind: 'unsupported' } });
  });

  it('waits what the server asks and sends again', async () => {
    const ports = new MapImagePortsFake();
    ports.answers = [SENT, LIMITED];

    const sent = await uploadMapImages(ports, mapWith([[1, 1, 0]]));

    expect(sent.ok).toBe(true);
    expect(ports.waits).toEqual([7000]);
    expect(ports.purposes).toEqual(['background', 'token', 'token']);
  });

  it('gives up after three waits', async () => {
    const ports = new MapImagePortsFake();
    ports.answers = [LIMITED, LIMITED, LIMITED, LIMITED];

    const sent = await uploadMapImages(ports, mapWith([]));

    expect(sent).toEqual(LIMITED);
    expect(ports.waits).toHaveLength(3);
  });

  it('stops at the first refused token image', async () => {
    const ports = new MapImagePortsFake();
    const refusal: AssetsResult = { ok: false, failure: { kind: 'too_large' } };
    ports.answers = [SENT, refusal];

    const sent = await uploadMapImages(
      ports,
      mapWith([
        [1, 1, 0],
        [1, 1, 1],
      ]),
    );

    expect(sent).toEqual(refusal);
    expect(ports.purposes).toEqual(['background', 'token']);
  });
});
