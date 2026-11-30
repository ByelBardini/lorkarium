import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { PixiWallLayer } from '@/renderer/pixi-wall-layer';
import { DOOR_ICON_SCREEN_PX, type DoorIconView, type WallView } from '@/renderer/wall-view';

type Polygon = Readonly<{ type: string; points?: readonly number[] }>;

// The stroked points of the door icons, read from the context the way PixiJS keeps them.
function strokedPointsOf(layer: PixiWallLayer): number[][] {
  const [shape] = layer.doors.children as unknown as [
    { context: { instructions: { action: string; data: unknown }[] } },
  ];
  return shape.context.instructions
    .filter(({ action }) => action === 'stroke')
    .flatMap(({ data }) => {
      const { path } = data as { path: { shapePath: { shapePrimitives: { shape: Polygon }[] } } };
      return path.shapePath.shapePrimitives.flatMap(({ shape }) =>
        shape.type === 'polygon' ? [[...(shape.points ?? [])]] : [],
      );
    });
}

describe('PixiWallLayer door icons', () => {
  it('keeps the padlock shackle inside the locked door icon (no line from elsewhere)', () => {
    const closed: DoorIconView = { wallId: 'w1', x: 40, y: 40, state: 'closed' };
    const locked: DoorIconView = { wallId: 'w2', x: 500, y: 900, state: 'locked' };
    const layer = new PixiWallLayer();
    layer.draw([], [closed, locked], 1);

    const half = DOOR_ICON_SCREEN_PX / 2;
    const [shackle] = strokedPointsOf(layer);
    expect(shackle).toBeDefined();
    for (let i = 0; i < (shackle ?? []).length; i += 2) {
      expect(Math.abs((shackle?.[i] ?? 0) - locked.x)).toBeLessThanOrEqual(half);
      expect(Math.abs((shackle?.[i + 1] ?? 0) - locked.y)).toBeLessThanOrEqual(half);
    }
  });
});

type StrokeStyle = Readonly<{ color: number; alpha: number }>;

// The color and alpha of each stroke of the lines, in drawing order.
function lineStylesOf(layer: PixiWallLayer): StrokeStyle[] {
  const { instructions } = (
    layer.lines as unknown as { context: { instructions: { action: string; data: unknown }[] } }
  ).context;
  return instructions
    .filter(({ action }) => action === 'stroke')
    .map(({ data }) => {
      const { style } = data as { style: StrokeStyle };
      return { color: style.color, alpha: style.alpha };
    });
}

function wallView(id: string, kind: WallView['kind'], emphasis: WallView['emphasis']): WallView {
  return {
    id,
    kind,
    doorState: kind === 'door' ? 'closed' : null,
    segments: [{ from: { x: 0, y: 0 }, to: { x: 64, y: 0 } }],
    emphasis,
    selected: false,
  };
}

const GOLD = 0xc5a46d;
const STEEL = 0x8a9bb8;
const EMBER = 0xb5654f;

describe('PixiWallLayer player lines', () => {
  const playerViews = [
    wallView('wall', 'wall', 'player'),
    wallView('grate', 'grate', 'player'),
    wallView('door', 'door', 'player'),
  ];

  it('draws the player lines opaque, in the master colors: gold, steel, ember', () => {
    const layer = new PixiWallLayer();
    layer.draw(playerViews, [], 1, Texture.WHITE);

    expect(lineStylesOf(layer)).toEqual([
      { color: GOLD, alpha: 1 },
      { color: STEEL, alpha: 1 },
      { color: EMBER, alpha: 1 },
    ]);
  });

  it('the player lines take the known area as their mask, with its texture', () => {
    const layer = new PixiWallLayer();
    const known = Texture.WHITE;
    layer.draw(playerViews, [], 1, known);

    expect(layer.lines.mask).toBe(layer.knownMask);
    expect(layer.knownMask.texture).toBe(known);
  });

  it("the master's lines carry no mask, even after a player's view", () => {
    const layer = new PixiWallLayer();
    layer.draw(playerViews, [], 1, Texture.WHITE);
    layer.draw([wallView('wall', 'wall', 'faint')], [], 1, Texture.WHITE);

    expect(layer.lines.mask ?? null).toBeNull();
  });

  it('the master lines stay faint without the walls tool', () => {
    const layer = new PixiWallLayer();
    layer.draw([wallView('wall', 'wall', 'faint')], [], 1);

    expect(lineStylesOf(layer)).toEqual([{ color: GOLD, alpha: 0.35 }]);
  });
});
