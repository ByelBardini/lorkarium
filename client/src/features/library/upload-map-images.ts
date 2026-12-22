import type { ImportSceneRequestDto } from '@lorkarium/contracts';
import type { LorkariumMap } from '@/lib/lorkarium-map-file';
import type { AssetsFailure, AssetsResult } from '@/services/assets-api';

type MapImagePurpose = 'background' | 'token';

export type MapImagePorts = Readonly<{
  uploadImage: (image: Blob, purpose: MapImagePurpose) => Promise<AssetsResult>;
  /** See `squareImage`: only the images of tokens wider or taller than square go through it. */
  squareImage: (image: Blob) => Promise<Blob>;
  wait: (milliseconds: number) => Promise<void>;
}>;

export type UploadedMapImages =
  | Readonly<{ ok: true; backgroundAssetId: string; tokens: ImportSceneRequestDto['tokens'] }>
  | Readonly<{ ok: false; failure: AssetsFailure }>;

// A map may pass the sends per minute of the server: it waits what it is told, a few times.
const RATE_LIMIT_RETRIES = 3;

async function sendImage(
  ports: MapImagePorts,
  image: Blob,
  purpose: MapImagePurpose,
): Promise<AssetsResult> {
  let result = await ports.uploadImage(image, purpose);
  for (let retry = 0; retry < RATE_LIMIT_RETRIES; retry += 1) {
    if (result.ok || result.failure.kind !== 'rate_limited') return result;
    await ports.wait(result.failure.retryAfterSeconds * 1000);
    result = await ports.uploadImage(image, purpose);
  }
  return result;
}

async function sendTokenImage(
  ports: MapImagePorts,
  image: Blob,
  square: boolean,
): Promise<AssetsResult> {
  if (square) return sendImage(ports, image, 'token');
  const squared = await ports.squareImage(image).catch(() => null);
  if (!squared) return { ok: false, failure: { kind: 'unsupported' } };
  return sendImage(ports, squared, 'token');
}

/** Sends the background and then each token image the map uses, once, one at a time; the first
 *  refusal stops it.
 *
 *  Example: `const sent = await uploadMapImages(ports, map); if (!sent.ok) show(sent.failure)` */
export async function uploadMapImages(
  ports: MapImagePorts,
  map: LorkariumMap,
): Promise<UploadedMapImages> {
  const background = await sendImage(ports, map.background, 'background');
  if (!background.ok) return background;
  const assetIds = new Map<number, string>();
  const tokens: ImportSceneRequestDto['tokens'] = [];
  for (const { image, ...token } of map.tokens) {
    let imageAssetId = assetIds.get(image);
    if (imageAssetId === undefined) {
      const file = map.tokenImages[image];
      if (!file) return { ok: false, failure: { kind: 'invalid' } };
      const sent = await sendTokenImage(ports, file, token.width === token.height);
      if (!sent.ok) return sent;
      imageAssetId = sent.asset.id;
      assetIds.set(image, imageAssetId);
    }
    tokens.push({ ...token, imageAssetId });
  }
  return { ok: true, backgroundAssetId: background.asset.id, tokens };
}
