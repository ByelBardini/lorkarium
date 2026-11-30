import { BOARD_EVENTS, type SceneGridDto, type SceneVisionDto } from '@lorkarium/contracts';
import type { BoardCommandResult, BoardCommandSender, BoardScope } from './board-command-sender';

/** The master's settings of one grid; answers with its ack, never throws.
 *
 *  Example: `await commands.configureScene(scope, grid, undefined, 'dark')` */
export interface SceneCommands {
  /** `backgroundAssetId`: an asset of the table sets the background, `null` takes it away,
   *  absent keeps it; `vision`, `freeMovement` and `rememberExplored` absent keep the scene's. */
  configureScene(
    scope: BoardScope,
    grid: SceneGridDto,
    backgroundAssetId?: string | null,
    vision?: SceneVisionDto,
    freeMovement?: boolean,
    rememberExplored?: boolean,
  ): Promise<BoardCommandResult>;
}

/** `SceneCommands` over the board command sender; an absent setting sends no field.
 *
 *  Example: `new RealtimeSceneCommands(sender).configureScene(scope, grid, null)` */
export class RealtimeSceneCommands implements SceneCommands {
  constructor(private readonly sender: BoardCommandSender) {}

  configureScene(
    scope: BoardScope,
    grid: SceneGridDto,
    backgroundAssetId?: string | null,
    vision?: SceneVisionDto,
    freeMovement?: boolean,
    rememberExplored?: boolean,
  ): Promise<BoardCommandResult> {
    const settings = { backgroundAssetId, vision, freeMovement, rememberExplored };
    return this.sender.send(BOARD_EVENTS.configureScene, scope, sceneFieldsOf(grid, settings));
  }
}

/** The fields of `scene:configure`: the grid and each setting given (`null` included); an absent
 *  one sends no field, so the scene keeps it.
 *
 *  Example: `sceneFieldsOf(grid, { vision: 'dark', freeMovement: undefined }) // { ...grid, vision }` */
export function sceneFieldsOf(grid: SceneGridDto, settings: object): object {
  const given = Object.entries(settings).filter(([, value]) => value !== undefined);
  return { ...grid, ...Object.fromEntries(given) };
}
