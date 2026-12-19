import { z } from 'zod';
import { SCENE_NAME_MAX_LENGTH } from './library.dto';
import {
  importedGridDto,
  importedLightsDto,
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

/** Body of `POST /campaigns/:campaignId/scenes/imports`: the content of a `.lkmap`, its image
 *  already uploaded as a `background` asset of the campaign. `folderId: null` = the root.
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
});
export type ImportSceneRequestDto = z.infer<typeof importSceneRequestDto>;
