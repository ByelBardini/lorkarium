import {
  newTokenDto,
  type ImportedSceneTokenDto,
  type ImportSceneRequestDto,
  type LightPlacementDto,
  type NewTokenDto,
} from '@lorkarium/contracts';
import { initialsOf, wall, type Wall } from '@lorkarium/game-core';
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

/** A token of the file as "New token" would send it, on the objects layer: the square frame shows
 *  the image with no disc nor side ring, facing 0 leaves it as drawn.
 *
 *  Example: `newTokenRowOf(scene.id, rules, importedTokenOf(input.tokens[0]!), userId)` */
export function importedTokenOf(token: ImportedSceneTokenDto): NewTokenDto {
  const { name, col, row, width, height, imageAssetId } = token;
  // A name of connectives only ("a") has no initials, and a token never has them empty.
  const initials = initialsOf(name) || name.slice(0, 2).toLocaleUpperCase('pt-BR');
  return newTokenDto.parse({
    ...{ name, initials, col, row, width, height, imageAssetId },
    ...{ side: 'neutral', layer: 'objects', frame: 'square', facing: 0 },
    controllerIds: [],
    bars: [],
  });
}
