import { Container, Graphics, Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { cell } from '@lorkarium/game-core';
import { PixiPortalLayer } from '@/renderer/pixi-portal-layer';
import { PixiTextureCache } from '@/renderer/pixi-texture-cache';
import { portalViewsOf, type PortalBoardInput } from '@/renderer/portal-view';
import {
  CELLAR_HATCH_ID,
  TOWER_STAIRS_ID,
  cellarHatch,
  towerStairs,
} from '../support/portal-fixtures';
import { TextureAssetsFake } from '../support/texture-assets-fake';
import { TokenTexturesFake } from '../support/token-textures-fake';

const RUNE_ID = '4a3b2c1d-0e9f-4a8b-9c7d-6e5f4a3b2c1d';
const RUNE_URL = `/api/assets/${RUNE_ID}`;
const STAIRS_A = `${TOWER_STAIRS_ID}:a`;
const STAIRS_B = `${TOWER_STAIRS_ID}:b`;

function masterViews(input: PortalBoardInput) {
  return portalViewsOf({ viewer: { isMaster: true }, tool: 'portals', ...input });
}

function stairsWithRune() {
  const stairs = towerStairs();
  return { ...stairs, a: { ...stairs.a, imageAssetId: RUNE_ID } };
}

let textures: TokenTexturesFake;
let layer: PixiPortalLayer;

beforeEach(() => {
  textures = new TokenTexturesFake();
  layer = new PixiPortalLayer(textures);
});

function endOf(id: string): Container {
  const root = layer.container.getChildByLabel(`portal:${id}`, true);
  if (!root) throw new Error(`expected the end portal:${id} on the layer, found none`);
  return root;
}

function partOf(id: string, part: 'ring' | 'spiral' | 'outline'): Graphics {
  const shape = endOf(id).getChildByLabel(part);
  if (!(shape instanceof Graphics)) throw new Error(`expected the ${part} of ${id}, found none`);
  return shape;
}

// Drawn again, a Graphics holds new instructions: the first one says whether it was touched.
function inkOf(id: string): unknown {
  return partOf(id, 'ring').context.instructions[0];
}

function imageOf(id: string): Sprite | null {
  return endOf(id).children.find((child): child is Sprite => child instanceof Sprite) ?? null;
}

function linkOf(): Graphics {
  const link = layer.container.getChildByLabel('portal-link');
  if (!(link instanceof Graphics)) throw new Error('expected the portal-link shape, found none');
  return link;
}

describe('PixiPortalLayer draws the ends', () => {
  it('each end stands on its cells, with its ring inside them', () => {
    layer.sync(masterViews({ portals: [towerStairs()] }));

    expect(endOf(STAIRS_A).position).toMatchObject({ x: 5 * 64, y: 4 * 64 });
    const ring = partOf(STAIRS_A, 'ring').bounds;
    expect(ring.width).toBeGreaterThan(100);
    expect(ring.maxX).toBeLessThanOrEqual(128);
    expect(ring.maxY).toBeLessThanOrEqual(64);
  });

  it('a hidden pair is dim and its ring is dashed', () => {
    layer.sync(masterViews({ portals: [towerStairs({ hidden: true }), cellarHatch()] }));

    expect(endOf(STAIRS_B).alpha).toBeCloseTo(0.45, 2);
    expect(endOf(`${CELLAR_HATCH_ID}:a`).alpha).toBe(1);
    const strokeSteps = (id: string) => {
      const stroke = partOf(id, 'ring').context.instructions.find(
        ({ action }) => action === 'stroke',
      );
      return (stroke?.data as { path: { instructions: unknown[] } }).path.instructions.length;
    };
    expect(strokeSteps(STAIRS_B)).toBeGreaterThan(10);
    expect(strokeSteps(`${CELLAR_HATCH_ID}:a`)).toBe(1);
  });

  it('picking the pair outlines its ends and links them; letting go wipes both', () => {
    const portals = [towerStairs()];
    layer.sync(masterViews({ portals, selectedPortalId: TOWER_STAIRS_ID }));
    expect(partOf(STAIRS_A, 'outline').bounds.width).toBeGreaterThan(120);
    expect(linkOf().bounds.width).toBeGreaterThan(6 * 64);

    layer.sync(masterViews({ portals }));

    expect(partOf(STAIRS_A, 'outline').bounds.width).toBe(0);
    expect(linkOf().bounds.width).toBe(0);
  });

  it('a pair deleted leaves the canvas', () => {
    layer.sync(masterViews({ portals: [towerStairs(), cellarHatch()] }));

    layer.sync(masterViews({ portals: [cellarHatch()] }));

    expect(layer.container.getChildByLabel(`portal:${STAIRS_A}`, true)).toBeNull();
    expect(endOf(`${CELLAR_HATCH_ID}:b`).destroyed).toBe(false);
  });

  it('the newest pair is drawn over the others, over the link', () => {
    layer.sync(masterViews({ portals: [towerStairs(), cellarHatch()] }));

    expect(layer.container.children.map(({ label }) => label)).toEqual([
      'portal-link',
      `portal:${STAIRS_A}`,
      `portal:${STAIRS_B}`,
      `portal:${CELLAR_HATCH_ID}:a`,
      `portal:${CELLAR_HATCH_ID}:b`,
    ]);
  });
});

describe('PixiPortalLayer draws again only the end that changed', () => {
  it('a taller B is drawn again and the A is left alone', () => {
    const stairs = towerStairs();
    layer.sync(masterViews({ portals: [stairs] }));
    const [inkA, inkB] = [inkOf(STAIRS_A), inkOf(STAIRS_B)];

    layer.sync(masterViews({ portals: [{ ...stairs, b: { ...stairs.b, height: 3 } }] }));

    expect(inkOf(STAIRS_A)).toBe(inkA);
    expect(inkOf(STAIRS_B)).not.toBe(inkB);
  });

  it('an end being dragged moves without being drawn again', () => {
    const portals = [towerStairs()];
    layer.sync(masterViews({ portals }));
    const ink = inkOf(STAIRS_B);

    const portalPreview = { portalId: TOWER_STAIRS_ID, side: 'b', cell: cell(14, 3) } as const;
    layer.sync(masterViews({ portals, portalPreview }));

    expect(endOf(STAIRS_B).position).toMatchObject({ x: 14 * 64, y: 3 * 64 });
    expect(inkOf(STAIRS_B)).toBe(ink);
  });
});

describe('PixiPortalLayer and the image of an end', () => {
  it('until the image arrives the end shows the spiral', () => {
    layer.sync(masterViews({ portals: [stairsWithRune()] }));

    expect(imageOf(STAIRS_A)).toBeNull();
    expect(partOf(STAIRS_A, 'spiral').bounds.width).toBeGreaterThan(20);
  });

  it('the image that arrives later takes the place of the spiral, centered, on that end alone', () => {
    layer.sync(masterViews({ portals: [stairsWithRune()] }));
    const inkB = inkOf(STAIRS_B);
    const texture = textures.arrive(RUNE_URL);

    layer.refreshArt(RUNE_URL);

    const image = imageOf(STAIRS_A);
    expect(image?.texture).toBe(texture);
    expect(image?.position).toMatchObject({ x: 64, y: 32 });
    expect(partOf(STAIRS_A, 'spiral').bounds.width).toBe(0);
    expect(imageOf(STAIRS_B)).toBeNull();
    expect(inkOf(STAIRS_B)).toBe(inkB);
  });

  it('taking the image off brings the spiral back', () => {
    textures.arrive(RUNE_URL);
    layer.sync(masterViews({ portals: [stairsWithRune()] }));
    expect(imageOf(STAIRS_A)).not.toBeNull();

    layer.sync(masterViews({ portals: [towerStairs()] }));

    expect(imageOf(STAIRS_A)).toBeNull();
    expect(partOf(STAIRS_A, 'spiral').bounds.width).toBeGreaterThan(20);
  });

  it('destroying the layer lets go of its texture, which the cache then unloads', async () => {
    const assets = new TextureAssetsFake();
    const cache = new PixiTextureCache((url) => layer.refreshArt(url), assets, 0);
    layer = new PixiPortalLayer(cache);
    layer.sync(masterViews({ portals: [stairsWithRune()] }));
    const texture = await assets.arrive(RUNE_URL);
    const image = imageOf(STAIRS_A);
    expect(image?.texture).toBe(texture);

    layer.destroy();
    cache.destroy();

    expect(image?.destroyed).toBe(true);
    expect(texture.destroyed).toBe(false);
    expect(assets.unloaded).toEqual([RUNE_URL]);
  });
});
