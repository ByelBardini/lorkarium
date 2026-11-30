import type { BoardViewerDto, SceneDto, TokenDto } from '@lorkarium/contracts';
import { unionOfMaps, type ExploredMap } from '@lorkarium/game-core';
import type { BoardSight } from '@/lib/board-sight';
import type { ExploredState } from '@/stores/explored-reducer';

export type ShownExploredInput = Readonly<{
  /** The memory of the open grid, by player (`board-store`'s `explored`). */
  explored: ExploredState;
  viewer: BoardViewerDto;
  scene: Pick<SceneDto, 'vision' | 'rememberExplored' | 'widthCells' | 'heightCells'>;
  sight: BoardSight;
  tokens: readonly TokenDto[];
}>;

type RememberedUnion = Readonly<{
  explored: ExploredState;
  key: string;
  union: ExploredMap;
}>;

// The preview and the spectator ask again at every build: the union is kept while the memory
// (one instance while nothing changes) and the players summed are the same.
let lastUnion: RememberedUnion | null = null;

/** The memory this viewer shows dimmed under the fog: a player their own map; the master's
 *  preview the sum of the owners of the tokens previewed; a spectator the sum of every player.
 *  `null` (nothing dimmed) for the master outside the preview, a scene with vision off and one
 *  that does not remember. The same input gives back the same instance.
 *
 *  Example: `shownExploredOf({ explored, viewer: board.viewer, scene, sight, tokens })` */
export function shownExploredOf(input: ShownExploredInput): ExploredMap | null {
  const { explored, scene } = input;
  if (scene.vision === 'off' || !scene.rememberExplored) return null;
  const userIds = summedUserIdsOf(input);
  const maps = userIds.flatMap((userId) => explored.get(userId) ?? []);
  if (maps.length < 2) return maps[0] ?? null;
  return unionOf(explored, maps, userIds, scene);
}

// Whose memory this viewer looks through, sorted: the key of the union.
function summedUserIdsOf({ explored, viewer, sight, tokens }: ShownExploredInput): string[] {
  if (viewer.role === 'player') return [viewer.userId];
  if (viewer.role === 'spectator') return [...explored.keys()].sort();
  const previewed = tokens.filter(({ id }) => sight.eyeTokenIds.includes(id));
  const owners = new Set(previewed.flatMap(({ controllerIds }) => controllerIds));
  return [...owners].sort();
}

function unionOf(
  explored: ExploredState,
  maps: readonly ExploredMap[],
  userIds: readonly string[],
  { widthCells, heightCells }: ShownExploredInput['scene'],
): ExploredMap {
  const key = [widthCells, heightCells, ...userIds].join(',');
  if (lastUnion?.explored === explored && lastUnion.key === key) return lastUnion.union;
  const union = unionOfMaps(maps, widthCells, heightCells);
  lastUnion = { explored, key, union };
  return union;
}
