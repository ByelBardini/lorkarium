import { BindGroup, Mesh, Texture, TextureSource, type UniformGroup } from 'pixi.js';
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ExploredWash, washedFloorOf, type ExploredWashInput } from '@/renderer/explored-wash';

const SCENE = { width: 1920, height: 1280 };

function textureOf(width: number, height: number): Texture {
  return new Texture({ source: new TextureSource({ width, height }) });
}

function meshOf(wash: ExploredWash): Mesh {
  const mesh = wash.container.children[0];
  if (!(mesh instanceof Mesh)) throw new Error('the wash container holds no Mesh');
  return mesh;
}

type WashResources = {
  uBackground: TextureSource;
  uExplored: TextureSource;
  washUniforms: UniformGroup;
};

function resourcesOf(wash: ExploredWash): WashResources {
  return meshOf(wash).shader!.resources as WashResources;
}

function uniformOf(wash: ExploredWash, name: string): number[] {
  return Array.from(resourcesOf(wash).washUniforms.uniforms[name] as Float32Array);
}

function inputOf(overrides: Partial<ExploredWashInput> = {}): ExploredWashInput {
  return {
    background: { texture: textureOf(1280, 640), width: 1280, height: 640 },
    floor: 0x336699,
    scene: SCENE,
    mask: textureOf(1920, 1280),
    ...overrides,
  };
}

function resourceWrites(): MockInstance<BindGroup['setResource']> {
  return vi.spyOn(BindGroup.prototype, 'setResource');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('washedFloorOf', () => {
  it.each([
    ['#336699', 0x336699, 0x5f5f5f],
    ['white', 0xffffff, 0xffffff],
    ['black', 0x000000, 0x000000],
  ])('the floor color %s becomes its Rec. 709 grey', (_name, floor, grey) => {
    expect(washedFloorOf(floor)).toBe(grey);
  });
});

describe('ExploredWash', () => {
  it('a sync with a background covers the whole scene and hands the shader the background, the mask and the grey floor', () => {
    const wash = new ExploredWash();
    const input = inputOf();
    wash.sync(input);
    expect(Array.from(meshOf(wash).geometry.positions)).toEqual([
      0, 0, 1920, 0, 1920, 1280, 0, 1280,
    ]);
    expect(resourcesOf(wash).uBackground).toBe(input.background!.texture.source);
    expect(resourcesOf(wash).uExplored).toBe(input.mask!.source);
    expect(uniformOf(wash, 'uBackgroundRect')).toEqual([0, 0, 1280, 640]);
    expect(uniformOf(wash, 'uSceneSize')).toEqual([1920, 1280]);
    expect(uniformOf(wash, 'uFloor').map((v) => Math.round(v * 255))).toEqual([95, 95, 95]);
    expect(wash.container.visible).toBe(true);
  });

  it('a sync without a background image samples the white texture over an empty rectangle, so only the floor shows', () => {
    const wash = new ExploredWash();
    wash.sync(inputOf({ background: null }));
    expect(resourcesOf(wash).uBackground).toBe(Texture.WHITE.source);
    expect(uniformOf(wash, 'uBackgroundRect')).toEqual([0, 0, 0, 0]);
    expect(wash.container.visible).toBe(true);
  });

  it('a sync without a mask hides the wash and touches no shader resource', () => {
    const wash = new ExploredWash();
    wash.sync(inputOf());
    const writes = resourceWrites();
    wash.sync(inputOf({ mask: null }));
    expect(wash.container.visible).toBe(false);
    expect(writes).not.toHaveBeenCalled();
  });

  it('the same sync twice writes no shader resource the second time', () => {
    const wash = new ExploredWash();
    const input = inputOf();
    wash.sync(input);
    const writes = resourceWrites();
    wash.sync({ ...input });
    expect(writes).not.toHaveBeenCalled();
  });

  it('a new mask alone rewrites only the mask resource', () => {
    const wash = new ExploredWash();
    const input = inputOf();
    wash.sync(input);
    const writes = resourceWrites();
    const mask = textureOf(1920, 1280);
    wash.sync({ ...input, mask });
    expect(writes.mock.calls.map(([resource]) => resource)).toEqual([mask.source]);
  });

  it('the wash shows again with the last mask after a sync without one', () => {
    const wash = new ExploredWash();
    const input = inputOf();
    wash.sync(input);
    wash.sync({ ...input, mask: null });
    wash.sync(input);
    expect(wash.container.visible).toBe(true);
  });

  it('the mesh is an ordinary draw: normal blend and no filters', () => {
    const wash = new ExploredWash();
    wash.sync(inputOf());
    expect(meshOf(wash).blendMode).toBe('normal');
    expect(meshOf(wash).filters ?? []).toEqual([]);
    expect(wash.container.filters ?? []).toEqual([]);
  });

  it.each([
    [0, 1280],
    [1920, 0],
  ])('a scene of %i × %i px is refused with the size it got', (width, height) => {
    const wash = new ExploredWash();
    const sync = (): void => wash.sync(inputOf({ scene: { width, height } }));
    expect(sync).toThrow(`${width} × ${height}`);
  });

  it('destroy frees the geometry and the shader but leaves the background and the mask alive', () => {
    const wash = new ExploredWash();
    const input = inputOf();
    wash.sync(input);
    const mesh = meshOf(wash);
    const geometry = mesh.geometry;
    const shader = mesh.shader!;
    wash.destroy();
    expect(geometry.attributes).toBeNull();
    expect(shader.resources).toBeNull();
    expect(input.background!.texture.source.destroyed).toBe(false);
    expect(input.mask!.source.destroyed).toBe(false);
  });
});

describe('ExploredWash fragment shader', () => {
  function fragmentOf(): string {
    return meshOf(new ExploredWash()).shader!.glProgram!.fragment ?? '';
  }

  // Pixi drops `out vec4 finalColor;` and maps it to gl_FragColor only on WebGL1, by its defines.
  it('is Pixi GLSL ES 3: reads vPosition and writes finalColor, never gl_FragColor itself', () => {
    const fragment = fragmentOf();
    expect(fragment).toMatch(/in\s+vec2\s+vPosition\s*;/);
    expect(fragment).toMatch(/finalColor\s*=\s*vec4\(/);
    expect(fragment).not.toMatch(/gl_FragColor\s*=/);
  });

  it('weighs the background by the Rec. 709 luma', () => {
    expect(fragmentOf()).toMatch(/vec3\(\s*0\.2126\s*,\s*0\.7152\s*,\s*0\.0722\s*\)/);
  });

  // The canvas is premultiplied: an unmultiplied grey would brighten the soft edge of the mask.
  it('premultiplies the grey by the mask alpha', () => {
    const fragment = fragmentOf();
    expect(fragment).toMatch(/float\s+alpha\s*=\s*texture\(\s*uExplored\b[^;]*\)\.a/);
    expect(fragment).toMatch(/finalColor\s*=\s*vec4\(\s*\w+\s*\*\s*alpha\s*,\s*alpha\s*\)/);
  });
});
