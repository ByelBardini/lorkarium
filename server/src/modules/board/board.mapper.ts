import type {
  BoardStateDto,
  BoardViewerDto,
  CombatDto,
  ConditionDefinitionDto,
  DrawingDto,
  EffectAreaDto,
  ExploredOfUserDto,
  TokenDto,
  WallDto,
  LightDto,
  PortalDto,
  VeiledLightDto,
} from '@lorkarium/contracts';
import { toSceneDto } from '../scenes/scenes.mapper';
import type { SceneRow } from '../scenes/scenes.dao';

export type BoardSnapshotParts = Readonly<{
  campaignId: string;
  viewer: BoardViewerDto;
  scene: SceneRow;
  /** The grid is past the owner's plan (`gridPlanLockOf`). */
  planLocked: boolean;
  /** Already redacted for the viewer. */
  tokens: readonly TokenDto[];
  drawings: readonly DrawingDto[];
  effectAreas: readonly EffectAreaDto[];
  walls: readonly WallDto[];
  lights: readonly LightDto[];
  /** The lights of the hidden tokens the viewer does not receive. */
  veiledLights: readonly VeiledLightDto[];
  /** Without the hidden pairs, unless the viewer is a master. */
  portals: readonly PortalDto[];
  combat: CombatDto | null;
  conditionDefinitions: readonly ConditionDefinitionDto[];
  /** Every player's memory of the grid: no secret, so the same for every viewer. */
  explored: readonly ExploredOfUserDto[];
  at: Date;
}>;

/** The parts read for one viewer → the `board:sync` snapshot; the version is the scene's.
 *
 *  Example: `toBoardStateDto({ campaignId, viewer, scene, tokens, at: clock.now() }).version` */
export function toBoardStateDto(parts: BoardSnapshotParts): BoardStateDto {
  return {
    campaignId: parts.campaignId,
    version: parts.scene.version,
    at: parts.at.toISOString(),
    viewer: parts.viewer,
    scene: toSceneDto(parts.scene, parts.planLocked),
    tokens: [...parts.tokens],
    drawings: [...parts.drawings],
    effectAreas: [...parts.effectAreas],
    walls: [...parts.walls],
    lights: [...parts.lights],
    veiledLights: [...parts.veiledLights],
    portals: [...parts.portals],
    combat: parts.combat,
    conditionDefinitions: [...parts.conditionDefinitions],
    explored: [...parts.explored],
  };
}
