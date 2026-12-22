import { ASSET_MAX_SIDE } from '@lorkarium/contracts';

const WEBP_QUALITY = 0.95;

/** Redraws an image stretched into a square canvas. The board fits a token image in a square and
 *  stretches it with the token, so an image made with the token's ratio (2:1 for a 2 × 1 token)
 *  has to be sent squared to show as it was drawn.
 *
 *  Example: `await assets.upload(campaignId, await squareImage(table), 'token')` */
export async function squareImage(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const side = Math.min(Math.max(bitmap.width, bitmap.height), ASSET_MAX_SIDE.token);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, side, side);
  bitmap.close();
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error(`the ${side} px canvas gave no image; expected a Blob`));
    canvas.toBlob((blob) => (blob ? resolve(blob) : failed()), 'image/webp', WEBP_QUALITY);
  });
}
