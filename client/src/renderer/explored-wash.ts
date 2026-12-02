import { Container, GlProgram, Mesh, MeshGeometry, Shader, Texture, UniformGroup } from 'pixi.js';

/** What the wash reads each frame: the scene background (null without an image), the floor color
 *  drawn where the image does not reach, the scene size in world px and the explored sheet (null
 *  when no memory is shown).
 *
 *  Example: `{ background: { texture, width: 1280, height: 640 }, floor: 0x336699, scene, mask }` */
export interface ExploredWashInput {
  background: { texture: Texture; width: number; height: number } | null;
  floor: number;
  scene: { width: number; height: number };
  mask: Texture | null;
}

// Rec. 709 luma: the same weights the shader puts on the background.
const LUMA_RED = 0.2126;
const LUMA_GREEN = 0.7152;
const LUMA_BLUE = 0.0722;

// No `#version 300 es`: Pixi then adds the WebGL1 defines (`in` → varying, finalColor →
// gl_FragColor), so the same source also runs on a WebGL1 fallback (see aura-prelude.ts).
const WASH_VERTEX = `
in vec2 aPosition;
out vec2 vPosition;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main(void) {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vPosition = aPosition;
}
`;

// The background is premultiplied: where the image is transparent the floor shows through, as
// it does under the sprite.
const WASH_FRAGMENT = `
in vec2 vPosition;
out vec4 finalColor;

uniform sampler2D uBackground;
uniform sampler2D uExplored;
uniform vec2 uSceneSize;
uniform vec4 uBackgroundRect;
uniform vec4 uBackgroundUvs;
uniform vec4 uExploredUvs;
uniform vec3 uFloor;
uniform vec4 uColor;

const vec3 WASH_LUMA = vec3(0.2126, 0.7152, 0.0722);

vec3 washGroundAt(vec2 world) {
  vec2 local = (world - uBackgroundRect.xy) / max(uBackgroundRect.zw, vec2(1.0));
  bool outside = uBackgroundRect.z <= 0.0 || any(lessThan(local, vec2(0.0))) || any(greaterThan(local, vec2(1.0)));
  if (outside) return uFloor;
  vec4 texel = texture(uBackground, mix(uBackgroundUvs.xy, uBackgroundUvs.zw, local));
  return vec3(dot(texel.rgb, WASH_LUMA)) + uFloor * (1.0 - texel.a);
}

void main(void) {
  vec2 sceneUv = vPosition / uSceneSize;
  float alpha = texture(uExplored, mix(uExploredUvs.xy, uExploredUvs.zw, sceneUv)).a * uColor.a;
  vec3 grey = washGroundAt(vPosition);
  finalColor = vec4(grey * alpha, alpha);
}
`;

// GLSL only: the board renderer runs on WebGL (`preference: 'webgl'`). highp because the
// positions are world px, past what mediump keeps exact on a large scene.
const WASH_PROGRAM = GlProgram.from({
  vertex: WASH_VERTEX,
  fragment: WASH_FRAGMENT,
  name: 'explored-wash',
  preferredFragmentPrecision: 'highp',
});

const QUAD_UVS = [0, 0, 1, 0, 1, 1, 0, 1];
const QUAD_INDICES = [0, 1, 2, 0, 2, 3];

/** The floor color as the grey the wash paints it (Rec. 709 luma, rounded), so the floor outside
 *  the image matches the washed image.
 *
 *  Example: `washedFloorOf(0x336699)` → `0x5f5f5f` */
export function washedFloorOf(floor: number): number {
  const luma =
    LUMA_RED * ((floor >> 16) & 0xff) +
    LUMA_GREEN * ((floor >> 8) & 0xff) +
    LUMA_BLUE * (floor & 0xff);
  const grey = Math.min(255, Math.round(luma));
  return (grey << 16) | (grey << 8) | grey;
}

function washUniformGroupOf(): UniformGroup {
  return new UniformGroup({
    uSceneSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uBackgroundRect: { value: new Float32Array(4), type: 'vec4<f32>' },
    uBackgroundUvs: { value: new Float32Array(4), type: 'vec4<f32>' },
    uExploredUvs: { value: new Float32Array(4), type: 'vec4<f32>' },
    uFloor: { value: new Float32Array(3), type: 'vec3<f32>' },
  });
}

function writeUvs(target: Float32Array, texture: Texture): void {
  target.set([texture.uvs.x0, texture.uvs.y0, texture.uvs.x2, texture.uvs.y2]);
}

function assertSceneSize(scene: ExploredWashInput['scene']): void {
  if (scene.width > 0 && scene.height > 0) return;
  throw new Error(
    `ExploredWash needs a scene of positive size, got ${scene.width} × ${scene.height}`,
  );
}

/** The explored memory without color: a mesh the size of the scene that paints the background
 *  (or the floor, outside the image) in grey wherever the explored sheet is opaque, premultiplied
 *  by its alpha. An ordinary draw: no filter, no advanced blend, so no back buffer.
 *
 *  Example: `memory.addChild(wash.container); wash.sync({ background, floor, scene, mask })` */
export class ExploredWash {
  readonly container = new Container({ eventMode: 'none' });
  private readonly uniforms = washUniformGroupOf();
  private readonly geometry: MeshGeometry;
  private readonly shader: Shader;

  constructor() {
    this.shader = new Shader({
      glProgram: WASH_PROGRAM,
      resources: {
        uBackground: Texture.WHITE.source,
        uExplored: Texture.EMPTY.source,
        washUniforms: this.uniforms,
      },
    });
    this.geometry = new MeshGeometry({
      positions: new Float32Array(QUAD_UVS.length),
      uvs: new Float32Array(QUAD_UVS),
      indices: new Uint32Array(QUAD_INDICES),
      topology: 'triangle-list',
    });
    const mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    // Never `inherit`: an advanced mode above would bring the back buffer back.
    mesh.blendMode = 'normal';
    this.container.addChild(mesh);
  }

  /** Points the wash at this frame's background, floor and mask; hides it without a mask. A
   *  texture already bound is not bound again.
   *
   *  Example: `wash.sync({ background: null, floor: 0x1f2937, scene: { width: 640, height: 640 }, mask })` */
  sync(input: ExploredWashInput): void {
    assertSceneSize(input.scene);
    this.container.visible = input.mask !== null;
    if (!input.mask) return;
    this.syncScene(input.scene);
    this.syncBackground(input.background);
    this.bind('uExplored', input.mask);
    writeUvs(this.values.uExploredUvs, input.mask);
    this.values.uFloor.set(this.floorRgbOf(input.floor));
  }

  /** Frees the quad and the shader; the background and the mask belong to their layers.
   *
   *  Example: `wash.destroy()` */
  destroy(): void {
    this.container.destroy({ children: true });
    this.shader.destroy(false);
    this.geometry.destroy(true);
  }

  private get values(): Record<
    'uSceneSize' | 'uBackgroundRect' | 'uBackgroundUvs' | 'uExploredUvs' | 'uFloor',
    Float32Array
  > {
    return this.uniforms.uniforms as Record<string, Float32Array>;
  }

  private syncScene(scene: ExploredWashInput['scene']): void {
    const size = this.values.uSceneSize;
    if (size[0] === scene.width && size[1] === scene.height) return;
    size.set([scene.width, scene.height]);
    this.geometry.positions.set([0, 0, scene.width, 0, scene.width, scene.height, 0, scene.height]);
    this.geometry.getBuffer('aPosition').update();
  }

  private syncBackground(background: ExploredWashInput['background']): void {
    const texture = background?.texture ?? Texture.WHITE;
    this.bind('uBackground', texture);
    writeUvs(this.values.uBackgroundUvs, texture);
    this.values.uBackgroundRect.set(
      background ? [0, 0, background.width, background.height] : [0, 0, 0, 0],
    );
  }

  private bind(name: 'uBackground' | 'uExplored', texture: Texture): void {
    const resources = this.shader.resources as Record<typeof name, unknown>;
    if (resources[name] === texture.source) return;
    resources[name] = texture.source;
  }

  private floorRgbOf(floor: number): number[] {
    const grey = (washedFloorOf(floor) & 0xff) / 255;
    return [grey, grey, grey];
  }
}
