import type { Texture } from 'pixi.js';
import type { BoardView } from './board-view';
import type { ExploredWashInput } from './explored-wash';
import { SCENE_COLOR } from './pixi-scene-grid';

type LoadedTextures = Readonly<{ textureOf(url: string): Texture | null }>;

/** What the `ExploredWash` reads this frame from the board: the background image once loaded
 *  (`null` without one or while it loads, so the floor shows grey alone), the scene floor color
 *  and size, and the fog's explored `mask`. A background that arrives later draws the view again,
 *  which asks this again.
 *
 *  Example: `wash.sync(exploredWashInputOf(view, textures, fog.exploredMask()))` */
export function exploredWashInputOf(
  view: Pick<BoardView, 'background' | 'sceneSize'>,
  textures: LoadedTextures,
  mask: Texture | null,
): ExploredWashInput {
  const scene = { width: view.sceneSize.width, height: view.sceneSize.height };
  const texture = view.background ? textures.textureOf(view.background.url) : null;
  if (!view.background || !texture) return { background: null, floor: SCENE_COLOR, scene, mask };
  const { width, height } = view.background;
  return { background: { texture, width, height }, floor: SCENE_COLOR, scene, mask };
}
