import type { ImportSceneRequestDto, LightPlacementDto } from '@lorkarium/contracts';
import { wall, type Wall } from '@lorkarium/game-core';
import type { NewScenePo } from '../scenes/scenes.po';

const EVERY_SIDE = 360;

/** The imported grid's row: private, as any grid born in the library; the ruler is the table's
 *  default.
 *
 *  Example: `await scenes.insert(toImportedScenePo(campaignId, input))` */
export function toImportedScenePo(campaignId: string, input: ImportSceneRequestDto): NewScenePo {
  const { name, folderId, backgroundAssetId, grid, vision } = input;
  return {
    campaignId,
    name,
    folderId,
    visibility: 'private',
    widthCells: grid.widthCells,
    heightCells: grid.heightCells,
    gridVisible: grid.visible,
    gridOpacity: grid.opacity,
    backgroundAssetId,
    visionMode: vision,
  };
}

/** The walls of the file as game-core walls, a door keeping the state it came with.
 *
 *  Example: `importedWallsOf(input.walls).forEach((value) => rules.place(value))` */
export function importedWallsOf(walls: ImportSceneRequestDto['walls']): Wall[] {
  return walls.map((imported) => wall({ ...imported }));
}

/** The lights of the file as the master would place them: shining every side.
 *
 *  Example: `toNewLightPo(scene.id, importedPlacementsOf(input.lights)[0])` */
export function importedPlacementsOf(lights: ImportSceneRequestDto['lights']): LightPlacementDto[] {
  return lights.map((light) => ({ ...light, facing: 0, angle: EVERY_SIDE }));
}
