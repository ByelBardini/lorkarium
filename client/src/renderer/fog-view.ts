import type { LightDto, SceneDto, TokenDto, VeiledLightDto, WallDto } from '@lorkarium/contracts';
import {
  type Eye,
  type ExploredMap,
  type LightSource,
  type SceneSize,
  type SightBlocker,
  type Wall,
} from '@lorkarium/game-core';
import { eyeOfToken, levelOf, type BoardSight } from '@/lib/board-sight';
import { lightSourcesOf, type TokenLanding } from '@/lib/light-sources';
import { wallsOnlyGeometryOf, type SightGeometry } from '@/lib/sight-geometry';
import { CELL_WORLD_SIZE, type Point } from './camera';
import { lightAreasOf } from './light-areas';
import { ignoresIdOf, rememberedWorldAreaOf, wallSetIdOf } from './world-area';

/** A rectangle in world px. */
export type FogRect = Readonly<{ x: number; y: number; width: number; height: number }>;
type FogAreas = readonly (readonly Point[])[];

/** The fog of this viewer, in world px: opaque black outside every `dim` area, darkened outside
 *  every `bright` area, with `holes` where the viewer's own tokens stand. What the lights light
 *  (`lit`, cut by the walls) opens the fog too, but only inside some eye's line of sight
 *  (`sightLines`, unlimited, cut by the walls): (∪ sight) ∩ (∪ light). A blocker the viewer sees
 *  shows its own body (`blockerHoles`), which is behind its own outline: on both sheets when seen,
 *  on the opaque one (`dim`) alone as a silhouette. `explored` is the memory shown dimmed (what
 *  the viewer already saw, `shownExploredOf`; `null`: none). `sightKey` changes only when the sight
 *  does, `key` when the sight or the memory does, so the canvas redraws only then (the memory
 *  alone, only the opaque sheet). */
export type FogView = Readonly<{
  width: number;
  height: number;
  dim: FogAreas;
  bright: FogAreas;
  holes: readonly FogRect[];
  lit: Readonly<{ bright: FogAreas; dim: FogAreas }>;
  sightLines: FogAreas;
  blockerHoles: Readonly<{ bright: FogAreas; dim: FogAreas }>;
  /** The walls the sight stops at, in cells: where the memory's known area stops too. */
  walls: readonly Wall[];
  explored: ExploredMap | null;
  sightKey: string;
  key: string;
}>;

export type FogViewInput = Readonly<{
  sight: BoardSight;
  scene: SceneDto;
  walls: readonly WallDto[];
  lights: readonly LightDto[];
  tokens: readonly TokenDto[];
  /** The lights of the hidden tokens this viewer does not receive (absent: none). */
  veiledLights?: readonly VeiledLightDto[];
  /** Where the viewer's tokens show and look (dragged, waiting, turned): the fog follows them. */
  landing: TokenLanding;
  /** The sight walls and the blockers of the board (absent: `walls`). */
  geometry?: SightGeometry;
  /** What this viewer already saw, shown dimmed (absent: nothing). */
  explored?: ExploredMap | null;
}>;

type PlacedEye = Readonly<{ eye: Eye; hole: FogRect }>;
type FogGeometry = Readonly<{
  walls: readonly Wall[];
  blockers: readonly SightBlocker[];
  size: SceneSize;
}>;

// A change that leaves the eyes, the walls and the lights alone (the ruler, a selection, a remote
// drag of anyone else) asks again with the same key: the last fog is handed back whole.
let lastFog: FogView | null = null;

/** The fog over the board, or `null` when nothing is hidden (sight off, the master not
 *  previewing). Each eye's areas come from the game-core `sightArea` (cut by the walls and the
 *  scene); by daylight the bright area has no limit, there is no penumbra and lights add nothing.
 *  The eyes and the lights are placed first (cheap) and the key worked out from them: the same key
 *  gives back the very same `FogView`, and only a new one goes to `sightArea`.
 *
 *  Example: `fogViewOf({ sight, scene, walls, lights, tokens, landing: new Map() })?.dim.length` */
export function fogViewOf(input: FogViewInput): FogView | null {
  const { sight, scene } = input;
  if (!sight.active) return null;
  const size = { widthCells: scene.widthCells, heightCells: scene.heightCells };
  const geometry = { ...(input.geometry ?? wallsOnlyGeometryOf(input.walls)), size };
  const placed = placedEyesOf(input, geometry.blockers);
  const sources =
    sight.mode === 'dark' ? lightSourcesOf(input, input.landing, geometry.blockers) : [];
  const sightKey = keyOf(sight, placed, geometry, sources);
  const explored = input.explored ?? null;
  const key = `${sightKey}|${exploredIdOf(explored)}`;
  if (lastFog?.key === key) return lastFog;
  // A new memory under the same sight keeps the areas: only the opaque sheet changes.
  const areas = lastFog?.sightKey === sightKey ? lastFog : null;
  lastFog = {
    ...(areas ?? fogGeometryOf(sight, placed, geometry, sources)),
    explored,
    sightKey,
    key,
  };
  return lastFog;
}

// The memory goes in by identity: the store keeps the instance while nothing new is explored.
const exploredIds = new WeakMap<ExploredMap, number>();
let nextExploredId = 1;

function exploredIdOf(explored: ExploredMap | null): number {
  if (!explored) return 0;
  const known = exploredIds.get(explored);
  if (known !== undefined) return known;
  exploredIds.set(explored, nextExploredId);
  return nextExploredId++;
}

function fogGeometryOf(
  sight: BoardSight,
  placed: readonly PlacedEye[],
  geometry: FogGeometry,
  sources: readonly LightSource[],
): Omit<FogView, 'explored' | 'sightKey' | 'key'> {
  const own = ownAreasOf(placed, geometry, sight.mode === 'daylight');
  const lit = litAreasOf(sources, geometry);
  const sightLines =
    lit.dim.length > 0 ? placed.map(({ eye }) => areaOf(eye, geometry, Infinity)) : [];
  const holes = placed.map(({ hole }) => hole);
  const width = geometry.size.widthCells * CELL_WORLD_SIZE;
  const height = geometry.size.heightCells * CELL_WORLD_SIZE;
  const blockerHoles = blockerHolesOf(sight, geometry.blockers);
  return { width, height, ...own, holes, lit, sightLines, blockerHoles, walls: geometry.walls };
}

// The viewer's own tokens (or the master's preview) in the pose they show: every one is an eye
// (in its field) and a hole, with or without darkvision.
function placedEyesOf(
  { sight, tokens, landing }: FogViewInput,
  blockers: readonly SightBlocker[],
): PlacedEye[] {
  const watched = tokens.filter(({ id }) => sight.eyeTokenIds.includes(id));
  return watched.map((token) => {
    const at = landing.get(token.id) ?? token;
    const hole = {
      x: at.col * CELL_WORLD_SIZE,
      y: at.row * CELL_WORLD_SIZE,
      width: token.width * CELL_WORLD_SIZE,
      height: token.height * CELL_WORLD_SIZE,
    };
    return { eye: eyeOfToken(token, landing, blockers), hole };
  });
}

// What the eyes see by their own range (darkvision); an eye without one has no area of its own.
function ownAreasOf(placed: readonly PlacedEye[], geometry: FogGeometry, daylight: boolean) {
  const reachOf = ({ range }: Eye, part: 'bright' | 'both'): number => {
    if (daylight) return Infinity;
    if (!range) return 0;
    return part === 'bright' ? range.bright : range.bright + range.dim;
  };
  const areas = (part: 'bright' | 'both'): Point[][] =>
    placed.flatMap(({ eye }) => {
      const area = areaOf(eye, geometry, reachOf(eye, part));
      return area.length > 0 ? [area] : [];
    });
  const bright = areas('bright');
  return { bright, dim: daylight ? bright : areas('both') };
}

function litAreasOf(sources: readonly LightSource[], { walls, size }: FogGeometry): FogView['lit'] {
  const areas = sources.map((source) => lightAreasOf(source, walls, size));
  const present = (area: readonly Point[]): boolean => area.length > 0;
  return {
    bright: areas.map(({ bright }) => bright).filter(present),
    dim: areas.map(({ dim }) => dim).filter(present),
  };
}

function areaOf(eye: Eye, { walls, size }: FogGeometry, reach: number): Point[] {
  const { center, field, ignores } = eye;
  return rememberedWorldAreaOf(center, walls, size, reach, field ?? undefined, ignores);
}

function blockerHolesOf(
  sight: BoardSight,
  blockers: readonly SightBlocker[],
): FogView['blockerHoles'] {
  const bright: Point[][] = [];
  const dim: Point[][] = [];
  for (const { tokenId, polygons } of blockers) {
    const level = levelOf(sight, tokenId);
    if (level === 'hidden') continue;
    const body = polygons.map((polygon) =>
      polygon.map(({ x, y }) => ({ x: x * CELL_WORLD_SIZE, y: y * CELL_WORLD_SIZE })),
    );
    dim.push(...body);
    if (level === 'seen') bright.push(...body);
  }
  return { bright, dim };
}

// The walls go in by the identity of their array: a door opening hands a new one.
function keyOf(
  sight: BoardSight,
  placed: readonly PlacedEye[],
  { walls, blockers, size }: FogGeometry,
  sources: readonly LightSource[],
): string {
  const eyes = placed.map(({ eye, hole }) => [
    eye.center,
    eye.range,
    eye.field,
    hole.x,
    hole.y,
    ignoresIdOf(eye.ignores),
  ]);
  const lights = sources.map(({ center, range, cone, ignores }) => [
    center,
    range,
    cone,
    ignoresIdOf(ignores),
  ]);
  const bodies = blockers.map(({ tokenId }) => levelOf(sight, tokenId));
  return JSON.stringify([sight.mode, size, eyes, wallSetIdOf(walls), lights, bodies]);
}
