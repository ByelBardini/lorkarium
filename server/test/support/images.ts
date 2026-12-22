import { assetResponseDto, type AssetDto, type AssetPurposeDto } from '@lorkarium/contracts';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import type { SignedInUser } from './sign-in';
import type { Table } from './tables';

/** A solid PNG generated on the spot (no binary in the repo).
 *
 *  Example: `await pngOf(1400, 700)` */
export async function pngOf(width: number, height: number): Promise<Buffer> {
  const background = { r: 120, g: 60, b: 200, alpha: 1 };
  return sharp({ create: { width, height, channels: 4, background } })
    .png()
    .toBuffer();
}

/** Sends a `width`×`height` PNG to `table` through the real HTTP edge, as `user`.
 *
 *  Example: `const map = await sendImage(app, ana, vharn, 1400, 700, 'background')` */
export async function sendImage(
  app: FastifyInstance,
  user: SignedInUser,
  table: Table,
  width: number,
  height: number,
  purpose: AssetPurposeDto = 'background',
): Promise<AssetDto> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/campaigns/${table.id}/assets?purpose=${purpose}`,
    cookies: { lk_session: user.token },
    headers: { 'content-type': 'image/png' },
    payload: await pngOf(width, height),
  });
  if (response.statusCode !== 201) throw new Error(`send to ${table.id} answered ${response.body}`);
  return assetResponseDto.parse(response.json()).asset;
}

const GIF_COLOURS = [
  { r: 220, g: 30, b: 30 },
  { r: 30, g: 30, b: 220 },
  { r: 30, g: 200, b: 60 },
];

/** An animated GIF of `frames` solid `side`×`side` frames, colours far apart so the encoder keeps
 *  every frame (no binary in the repo).
 *
 *  Example: `await animatedGifOf(3, 64) // 3 pages` */
export async function animatedGifOf(frames: number, side: number): Promise<Buffer> {
  const pictures = await Promise.all(
    Array.from({ length: frames }, (_, index) =>
      sharp({
        create: {
          width: side,
          height: side,
          channels: 3,
          background: GIF_COLOURS[index % 3] ?? '#f00',
        },
      })
        .png()
        .toBuffer(),
    ),
  );
  return sharp(pictures, { join: { animated: true } })
    .gif()
    .toBuffer();
}
