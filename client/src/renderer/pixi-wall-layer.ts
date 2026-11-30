import type { DoorStateDto, WallKindDto } from '@lorkarium/contracts';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  DOOR_ICON_SCREEN_PX,
  WALL_LINE_SCREEN_PX,
  dashesOf,
  showsPlayerLines,
  type DoorIconView,
  type WallStroke,
  type WallView,
} from './wall-view';

// Design system colors (client/src/index.css): the canvas cannot read CSS variables.
const GOLD = 0xc5a46d;
const STEEL = 0x8a9bb8;
const VIOLET = 0x9a86b8;
const EMBER = 0xb5654f;
const MOSS = 0x7f9a7a;
const BONE = 0xeae5da;
const PANEL = 0x0c0e11;

const HALO_SCREEN_PX = 9;
const FAINT_ALPHA = 0.35;
// The players found the opaque lines heavy: their grate is a hint, not a drawing.
const PLAYER_ALPHA = 0.5;
const PLAYER_LINE_SCREEN_PX = 2;
// [on, off] in screen px: Grade dashed, Cortina dotted, the others solid.
const DASH_SCREEN_PX: Readonly<Record<WallKindDto, readonly [number, number] | null>> = {
  wall: null,
  grate: [12, 8],
  curtain: [3, 6],
  door: null,
};

/** The walls on the canvas: the lines (above the tokens and the fog, at 3 px of screen whatever
 *  the zoom; the master's faint without the walls tool, a player's grates thinner, translucent
 *  and masked by the area they know) and the door icons (16 px of screen). Redrawn on each draw and camera change; the
 *  strokes an erase would take glow ember. Proven by `pixi-wall-layer.spec.ts` and the e2e. */
export class PixiWallLayer {
  readonly lines = new Graphics();
  /** The area the player sees or explored (white where known), in world px: add it beside the
   *  lines, under the same transform. Only a mask, never drawn. */
  readonly knownMask = new Sprite(Texture.EMPTY);
  readonly doors = new Container();
  private readonly doorShapes = new Graphics();
  private drawn: Readonly<{
    walls: readonly WallView[];
    doors: readonly DoorIconView[];
    zoom: number;
    known: Texture;
  }> = {
    walls: [],
    doors: [],
    zoom: 1,
    known: Texture.EMPTY,
  };
  private erased: readonly WallStroke[] = [];

  constructor() {
    this.doors.addChild(this.doorShapes);
  }

  /** `known`: the texture of the area the player knows (`PixiFogLayer.knownArea`), the mask of
   *  `player` lines. */
  draw(
    walls: readonly WallView[],
    doors: readonly DoorIconView[],
    zoom: number,
    known: Texture = Texture.EMPTY,
  ): void {
    this.drawn = { walls, doors, zoom, known };
    this.maskPlayerLines(walls, known);
    this.lines.clear();
    for (const wall of walls) this.drawWall(wall, zoom);
    this.drawErased(zoom);
    this.doorShapes.clear();
    for (const door of doors) drawDoorIcon(this.doorShapes, door, zoom);
  }

  /** The strokes under the pointer an erase would take (none: nothing lit). */
  lightErase(strokes: readonly WallStroke[]): void {
    if (strokes.length === 0 && this.erased.length === 0) return;
    this.erased = strokes;
    this.redraw();
  }

  private redraw(): void {
    const { walls, doors, zoom, known } = this.drawn;
    this.draw(walls, doors, zoom, known);
  }

  private maskPlayerLines(walls: readonly WallView[], known: Texture): void {
    const masked = showsPlayerLines(walls);
    if (masked) this.knownMask.texture = known;
    this.lines.mask = masked ? this.knownMask : null;
  }

  private drawErased(zoom: number): void {
    if (this.erased.length === 0) return;
    for (const stroke of this.erased) strokeOf(this.lines, stroke);
    this.lines.stroke({ width: HALO_SCREEN_PX / zoom, color: EMBER, alpha: 0.7, cap: 'round' });
  }

  private drawWall(wall: WallView, zoom: number): void {
    if (wall.selected) {
      for (const stroke of wall.segments) strokeOf(this.lines, stroke);
      this.lines.stroke({ width: HALO_SCREEN_PX / zoom, color: GOLD, alpha: 0.4, cap: 'round' });
    }
    const pattern = scaled(DASH_SCREEN_PX[wall.kind], zoom);
    for (const stroke of wall.segments) {
      for (const piece of dashesOf(stroke, pattern)) strokeOf(this.lines, piece);
    }
    const color = wallColor(wall.kind, wall.doorState);
    const { width, alpha } = lineLookOf(wall.emphasis);
    this.lines.stroke({ width: width / zoom, color, alpha, cap: 'round' });
  }
}

function lineLookOf(emphasis: WallView['emphasis']): Readonly<{ width: number; alpha: number }> {
  if (emphasis === 'player') return { width: PLAYER_LINE_SCREEN_PX, alpha: PLAYER_ALPHA };
  return { width: WALL_LINE_SCREEN_PX, alpha: emphasis === 'faint' ? FAINT_ALPHA : 1 };
}

function strokeOf(graphics: Graphics, { from, to }: WallStroke): void {
  graphics.moveTo(from.x, from.y).lineTo(to.x, to.y);
}

function scaled(pattern: readonly [number, number] | null, zoom: number) {
  return pattern && ([pattern[0] / zoom, pattern[1] / zoom] as const);
}

function wallColor(kind: WallKindDto, doorState: DoorStateDto | null): number {
  if (kind === 'grate') return STEEL;
  if (kind === 'curtain') return VIOLET;
  if (kind === 'door') return doorState === 'open' ? MOSS : EMBER;
  return GOLD;
}

// Closed: an ember block. Open: a moss frame. Locked: the ember block with a bone padlock.
function drawDoorIcon(graphics: Graphics, door: DoorIconView, zoom: number): void {
  const size = DOOR_ICON_SCREEN_PX / zoom;
  const left = door.x - size / 2;
  const top = door.y - size / 2;
  graphics.rect(left, top, size, size);
  if (door.state === 'open') {
    graphics.fill({ color: PANEL, alpha: 0.85 }).stroke({ width: 2 / zoom, color: MOSS });
    return;
  }
  graphics.fill(EMBER).stroke({ width: 1 / zoom, color: PANEL });
  if (door.state !== 'locked') return;
  const unit = size / 8;
  graphics.rect(door.x - 2 * unit, door.y - unit / 2, 4 * unit, 3 * unit).fill(BONE);
  // PixiJS 8 opens the path after a fill at the last point (the origin after a rect): without
  // this moveTo the shackle is stroked from (0, 0), a long white line across the map.
  const shackle = 1.3 * unit;
  graphics.moveTo(door.x - shackle, door.y - unit / 2);
  graphics.arc(door.x, door.y - unit / 2, shackle, Math.PI, 0);
  graphics.stroke({ width: unit / 1.5, color: BONE });
}
