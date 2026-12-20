import { z } from 'zod';
import { SCENE_NAME_MAX_LENGTH } from './library.dto';
import {
  importedGridDto,
  importedLightsDto,
  importedTokenListDto,
  importedTokenShape,
  importedVisionDto,
  importedWallsDto,
} from './lorkarium-map.dto';

const importedSceneNameDto = z
  .string()
  .trim()
  .min(1)
  .max(SCENE_NAME_MAX_LENGTH, {
    error: (issue) =>
      `name has ${String(issue.input).length} characters; expected 1 to ${SCENE_NAME_MAX_LENGTH}`,
  });

const importedSceneTokenDto = z.strictObject({ ...importedTokenShape, imageAssetId: z.uuid() });
export type ImportedSceneTokenDto = z.infer<typeof importedSceneTokenDto>;

/** Body of `POST /campaigns/:campaignId/scenes/imports`: the content of a `.lkmap`, its images
 *  already uploaded as assets of the campaign (`background`, and `token` for the tokens). `folderId: null` = the root.
 *
 *  Example: `importSceneRequestDto.parse({ name, folderId: null, backgroundAssetId, grid, vision: 'dark', walls: [], lights: [] })` */
export const importSceneRequestDto = z.strictObject({
  name: importedSceneNameDto,
  folderId: z.uuid().nullable(),
  backgroundAssetId: z.uuid(),
  grid: importedGridDto,
  vision: importedVisionDto,
  walls: importedWallsDto,
  lights: importedLightsDto,
  tokens: importedTokenListDto(importedSceneTokenDto),
});
export type ImportSceneRequestDto = z.infer<typeof importSceneRequestDto>;
