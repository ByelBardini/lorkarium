import { BitmapText, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { CELL_WORLD_SIZE, type Point, type Size } from './camera';
import { INITIALS_FONT_NAME } from './pixi-initials-font';
import type { PixiTextureCache } from './pixi-texture-cache';
import {
  PORTAL_RING_INSET,
  PORTAL_RING_WIDTH,
  portalImageSizeOf,
  type PortalBoardView,
  type PortalEndView,
  type PortalLinkView,
} from './portal-view';
import { ringDashesOf } from './sight-blocker-outline-view';
import { dashesOf, type WallStroke } from './wall-view';

// Design system tokens (client/src/index.css): the canvas cannot read CSS variables.
const GOLD_COLOR = 0xc5a46d;
const PANEL_COLOR = 0x0c0e11;
const BONE_COLOR = 0xeae5da;

// World px: a portal is part of the map and grows with it.
const VEIL_ALPHA = 0.22;
const FADED_ALPHA = 0.45;
const RING_DASH = { dash: 9, period: 16 } as const;
const OUTLINE = { inset: 1, width: 2, dash: 7, period: 12 } as const;
const LINK_DASH: readonly [number, number] = [11, 8];
const LINK_WIDTH = 2.5;
const LETTER_SIDE = 20;
const LETTER_FONT = 14;
// Shares of the short side of the end: the two turns of the spiral and its line.
const SPIRAL = { outer: 0.26, inner: 0.13, width: 0.05 } as const;
const ARC_STEPS = 12;

type EndSprite = Readonly<{
  root: Container;
  ring: Graphics;
  spiral: Graphics;
  outline: Graphics;
}> & { image: Sprite | null; letter: Container | null; key: string; view: PortalEndView };

/** The ends of the portals on the canvas, over the background and the grid and under every token:
 *  a ring that follows the cells (round on 1×1, a capsule on 2×1) with a veil of its color, the
 *  spiral or the image inside, the letter for the master and the gold outline of the pair picked,
 *  its two ends joined by a dashed line. One `Container` per end, kept by id: an end dragged only
 *  moves, and a change draws again that end alone.
 *
 *  Example: `world.addChild(portals.container); portals.sync(view.portals)` */
export class PixiPortalLayer {
  readonly container = new Container();
  private readonly link = new Graphics({ label: 'portal-link' });
  private readonly sprites = new Map<string, EndSprite>();
  private shown: PortalBoardView | null = null;

  /** `textures`: where the images of the ends come from (the board's cache owns them). */
  constructor(private readonly textures: Pick<PixiTextureCache, 'textureOf'>) {
    this.container.addChild(this.link);
  }

  /** The same view again (the board is built on every hover) touches nothing. */
  sync(view: PortalBoardView): void {
    if (view === this.shown) return;
    this.shown = view;
    this.removeGone(new Set(view.ends.map(({ id }) => id)));
    view.ends.forEach((end, index) => this.place(end, index + 1));
    drawLink(this.link, view.link);
  }

  /** The image `url` arrived: only the ends that show it are drawn again.
   *
   *  Example: `portals.refreshArt(assetUrlOf(imageAssetId))` */
  refreshArt(url: string): void {
    for (const sprite of this.sprites.values()) {
      if (sprite.view.imageUrl === url) this.drawArt(sprite);
    }
  }

  /** The textures stay with the cache, which unloads them. */
  destroy(): void {
    this.container.destroy({ children: true });
    this.sprites.clear();
    this.shown = null;
  }

  private removeGone(alive: ReadonlySet<string>): void {
    for (const [id, { root }] of this.sprites) {
      if (alive.has(id)) continue;
      root.destroy({ children: true });
      this.sprites.delete(id);
    }
  }

  // Index 0 is the link, under every end.
  private place(view: PortalEndView, index: number): void {
    const sprite = this.sprites.get(view.id) ?? this.add(view);
    if (this.container.children[index] !== sprite.root) {
      this.container.setChildIndex(sprite.root, index);
    }
    sprite.root.position.set(view.area.col * CELL_WORLD_SIZE, view.area.row * CELL_WORLD_SIZE);
    sprite.view = view;
    const key = lookKeyOf(view);
    if (sprite.key === key) return;
    sprite.key = key;
    this.draw(sprite);
  }

  private add(view: PortalEndView): EndSprite {
    const root = new Container({ label: `portal:${view.id}` });
    const ring = new Graphics({ label: 'ring' });
    const spiral = new Graphics({ label: 'spiral' });
    const outline = new Graphics({ label: 'outline' });
    root.addChild(ring, spiral, outline);
    this.container.addChild(root);
    const sprite = { root, ring, spiral, outline, image: null, letter: null, key: '', view };
    this.sprites.set(view.id, sprite);
    return sprite;
  }

  private draw(sprite: EndSprite): void {
    const { view, root, ring, outline } = sprite;
    const size = sizeOf(view);
    root.alpha = view.faded ? FADED_ALPHA : 1;
    drawRing(ring, size, view);
    outline.clear();
    if (view.selected) drawOutline(outline, size);
    this.drawArt(sprite);
    sprite.letter?.destroy({ children: true });
    sprite.letter = view.letter ? letterTag(view.letter, size) : null;
    if (sprite.letter) root.addChild(sprite.letter);
  }

  // The spiral stands in while the image loads, and when it fails.
  private drawArt(sprite: EndSprite): void {
    const { view, root, spiral } = sprite;
    const texture = view.imageUrl ? this.textures.textureOf(view.imageUrl) : null;
    sprite.image?.destroy();
    sprite.image = texture ? imageSprite(texture, sizeOf(view)) : null;
    spiral.clear();
    if (sprite.image) root.addChildAt(sprite.image, root.getChildIndex(spiral));
    else drawSpiral(spiral, sizeOf(view), view.color);
  }
}

// Everything the drawing reads but the place: dragging an end only moves it.
function lookKeyOf({ area, color, imageUrl, letter, faded, selected }: PortalEndView): string {
  return JSON.stringify([area.width, area.height, color, imageUrl, letter, faded, selected]);
}

function sizeOf({ area }: PortalEndView): Size {
  return { width: area.width * CELL_WORLD_SIZE, height: area.height * CELL_WORLD_SIZE };
}

function drawRing(graphics: Graphics, size: Size, { color, faded }: PortalEndView): void {
  const width = size.width - 2 * PORTAL_RING_INSET;
  const height = size.height - 2 * PORTAL_RING_INSET;
  const radius = Math.min(width, height) / 2;
  const stroke = { width: PORTAL_RING_WIDTH, color };
  graphics
    .clear()
    .roundRect(PORTAL_RING_INSET, PORTAL_RING_INSET, width, height, radius)
    .fill({ color, alpha: VEIL_ALPHA });
  if (!faded) return void graphics.stroke(stroke);
  const { dash, period } = RING_DASH;
  strokeLines(graphics, ringDashesOf(capsuleOf(size), dash, period));
  graphics.stroke(stroke);
}

// The middle of the ring as a closed line (PixiJS 8 has no dashed stroke): a quarter turn at each
// corner, clockwise from the top right.
function capsuleOf(size: Size): Point[] {
  const radius = Math.min(size.width, size.height) / 2 - PORTAL_RING_INSET;
  const near = PORTAL_RING_INSET + radius;
  const far = { x: size.width - near, y: size.height - near };
  const corners = [
    { x: far.x, y: near },
    { x: far.x, y: far.y },
    { x: near, y: far.y },
    { x: near, y: near },
  ];
  return corners.flatMap((center, index) =>
    Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
      const angle = (Math.PI / 2) * (index - 1 + step / ARC_STEPS);
      return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
    }),
  );
}

function drawSpiral(graphics: Graphics, size: Size, color: number): void {
  const side = Math.min(size.width, size.height);
  const [x, y] = [size.width / 2, size.height / 2];
  const [outer, inner] = [side * SPIRAL.outer, side * SPIRAL.inner];
  graphics
    .moveTo(x, y - outer)
    .arc(x, y, outer, -Math.PI / 2, Math.PI * 0.91)
    .moveTo(x, y - inner)
    .arc(x, y, inner, -Math.PI / 2, Math.PI * 0.1, true)
    .stroke({ width: side * SPIRAL.width, color, cap: 'round' });
}

function drawOutline(graphics: Graphics, { width, height }: Size): void {
  const { inset, dash, period } = OUTLINE;
  const corners = [
    { x: inset, y: inset },
    { x: width - inset, y: inset },
    { x: width - inset, y: height - inset },
    { x: inset, y: height - inset },
  ];
  strokeLines(graphics, ringDashesOf(corners, dash, period));
  graphics.stroke({ width: OUTLINE.width, color: GOLD_COLOR });
}

function drawLink(graphics: Graphics, link: PortalLinkView | null): void {
  graphics.clear();
  if (!link) return;
  strokeLines(graphics, dashesOf(link, LINK_DASH));
  graphics.stroke({ width: LINK_WIDTH, color: link.color });
}

function strokeLines(graphics: Graphics, lines: readonly WallStroke[]): void {
  for (const { from, to } of lines) graphics.moveTo(from.x, from.y).lineTo(to.x, to.y);
}

function imageSprite(texture: Texture, size: Size): Sprite {
  const sprite = new Sprite({ texture, anchor: 0.5 });
  const { width, height } = portalImageSizeOf(size, texture);
  sprite.setSize(width, height);
  sprite.position.set(size.width / 2, size.height / 2);
  return sprite;
}

// On a plate at the bottom right corner, so it reads over any map; the glyph is in the atlas.
function letterTag(letter: string, size: Size): Container {
  const tag = new Container({ label: 'letter' });
  const plate = new Graphics().roundRect(0, 0, LETTER_SIDE, LETTER_SIDE, 3).fill(PANEL_COLOR);
  const text = new BitmapText({
    text: letter,
    anchor: 0.5,
    style: { fontFamily: INITIALS_FONT_NAME, fontSize: LETTER_FONT, fill: BONE_COLOR },
  });
  text.position.set(LETTER_SIDE / 2, LETTER_SIDE / 2);
  tag.addChild(plate, text);
  tag.position.set(size.width - LETTER_SIDE, size.height - LETTER_SIDE);
  return tag;
}
