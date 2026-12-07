import type * as Three from 'three';
import { dieShapeOf, type DieKind, type DieShape } from '@lorkarium/game-core';
import type { CustomFaceSkin, DiceAppearance } from './dice-roll-input';
import {
  cornerSkinsOf,
  cssHexOf,
  DICE_FONT_FAMILY,
  outlineOf,
  paintCornerSkins,
  paintFaceSkin,
  skinOfValue,
  type CanvasPoint,
  type CornerPainting,
  type PaintedBand,
} from './custom-face-skin';
import { type ColorBand } from './face-color-bands';
import { dieGeometryOf, type DieLabel } from './die-geometry';
import { labelRightOf } from './dice-stage';

export type ThreeModule = typeof Three;

/** How the roller's appearance becomes colors and images. Injected because the palette and
 *  the texture address belong to the page hosting the dice (the app, the landing).
 *
 *  Example: `{ colorHex: memberColorNumber, numberColorOf: diceNumberColorOf, textureUrlOf: diceTextureUrlOf }` */
export interface DiceLook {
  /** The `0xrrggbb` of a profile color, a name or a custom hex; `undefined` if the page has none. */
  readonly colorHex: (color: DiceAppearance['color']) => number | undefined;
  /** The `#rrggbb` of the numbers for an appearance. */
  readonly numberColorOf: (appearance: DiceAppearance) => string;
  /** Where an uploaded texture is fetched from. */
  readonly textureUrlOf: (textureId: string) => string;
  /** Where the image of a custom die face is fetched from; absent, faces stay in their colors. */
  readonly faceImageUrlOf?: (assetId: string) => string;
}

export const FACE_SKIN_CANVAS_PX = 256;
const LABEL_CANVAS_PX = 128;
const LABEL_FONT_PX = 92;
// The label's `size` is the text height; the square plane leaves room for two digits.
const LABEL_PLANE_PER_SIZE = LABEL_CANVAS_PX / (LABEL_FONT_PX * 0.72);
// Off the face just enough to win the depth test without floating visibly.
const LABEL_LIFT = 0.004;

/** The 3D objects of one roll: a group per die (moved by its pose) and the materials whose
 *  opacity follows the fade. Nothing here is shared, so `dispose` frees only this roll. */
export interface DiceRollObjects {
  readonly root: Three.Group;
  readonly dice: readonly Three.Group[];
  setOpacity(opacity: number): void;
  dispose(): void;
}

/** What a roll's custom faces need from the roll: its colors, and whether it was disposed (an
 *  image that loads late draws into nothing). */
interface RollSkinScope {
  readonly kinds: readonly DieKind[];
  readonly dieColor: string;
  readonly numberColor: string;
  readonly materials: Map<string, Three.MeshLambertMaterial>;
  readonly textures: Three.Texture[];
  disposed: boolean;
}

/** What one face material of a custom die paints, from its skins: one (a whole face, in its
 *  bands) or the three corners of a d4 face (each tip in its corner's bands, the middle in the
 *  die color), each skin with its label and image. */
interface FaceArt {
  readonly outline: readonly CanvasPoint[];
  readonly skins: readonly CornerPainting[];
  readonly imageIds: readonly (string | null)[];
  readonly corners: boolean;
  readonly dieColor: string;
}

function paintFaceArt(
  canvas: HTMLCanvasElement,
  art: FaceArt,
  images: readonly (HTMLImageElement | null)[],
): void {
  const [whole] = art.skins;
  if (art.corners) {
    paintCornerSkins(canvas, art.outline, art.skins, images, art.dieColor);
    return;
  }
  if (whole === undefined) return;
  const bands = { bands: whole.bands, outline: art.outline };
  paintFaceSkin(canvas, bands, whole.label, images[0] ?? null);
}

// The outline of a face on its skin canvas, from the UV of its fan of triangles (corner 0,
// then the far corner of each triangle); the texture is flipped on upload, so the canvas y
// runs down from v = 1.
function faceOutlineOf(kind: DieKind, faceIndex: number, size: number): CanvasPoint[] {
  const { uvs } = dieGeometryOf(kind);
  const faces = dieShapeOf(kind).faces;
  const first = faces.slice(0, faceIndex).reduce((sum, face) => sum + face.vertices.length - 2, 0);
  const triangles = (faces[faceIndex]?.vertices.length ?? 3) - 2;
  const vertices = [first * 3, first * 3 + 1];
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    vertices.push((first + triangle) * 3 + 2);
  }
  return vertices.map((vertex) => ({
    x: (uvs[vertex * 2] ?? 0) * size,
    y: (1 - (uvs[vertex * 2 + 1] ?? 0)) * size,
  }));
}

// One draw group per face, in shape order: a custom die gives each its own material (a plain
// die has one material, and three draws the whole geometry then).
function addFaceGroups(geometry: Three.BufferGeometry, shape: DieShape): void {
  let start = 0;
  shape.faces.forEach((face, index) => {
    const count = (face.vertices.length - 2) * 3;
    geometry.addGroup(start, count, index);
    start += count;
  });
}

function checkFaceCount(kind: DieKind, skins: readonly CustomFaceSkin[]): void {
  const expected = dieShapeOf(kind).faces.length;
  if (skins.length === expected) return;
  throw new RangeError(
    `Custom faces of ${kind} are ${skins.length}: expected ${expected}, one per face of the shape.`,
  );
}

/** The meshes of the dice over three.js: geometry per kind, a canvas texture per number and
 *  color, and the uploaded texture and face image per id, each built once and freed by
 *  `dispose`. The skins of custom faces are per roll, shared between equal faces of it. */
export class ThreeDiceMeshes {
  private readonly geometries = new Map<DieKind, Three.BufferGeometry>();
  private readonly labelTextures = new Map<string, Three.CanvasTexture>();
  private readonly baseTextures = new Map<string, Promise<Three.Texture | null>>();
  private readonly faceImages = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly labelPlane: Three.PlaneGeometry;

  constructor(
    private readonly three: ThreeModule,
    private readonly ownerDocument: Document,
    private readonly look: DiceLook,
  ) {
    this.labelPlane = new three.PlaneGeometry(1, 1);
  }

  /** The objects of one roll, `kinds` in the order of `throw.models`; `faces[i]` paints die `i`
   *  as a custom die (absent: the numbers).
   *
   *  Example: `meshes.rollObjects(['d20'], event.appearance).dice[0].position.set(0, 1, 0)` */
  rollObjects(
    kinds: readonly DieKind[],
    appearance: DiceAppearance,
    faces: readonly (readonly CustomFaceSkin[] | undefined)[] = [],
  ): DiceRollObjects {
    const colorHex = this.colorHexOf(appearance.color, kinds);
    const base = this.baseMaterialOf(appearance, colorHex);
    const labels = new Map<string, Three.MeshLambertMaterial>();
    const numberColor = this.look.numberColorOf(appearance);
    const scope: RollSkinScope = {
      kinds,
      dieColor: cssHexOf(colorHex),
      numberColor,
      materials: new Map(),
      textures: [],
      disposed: false,
    };
    const labelMaterialOf = (text: string): Three.MeshLambertMaterial =>
      this.labelMaterialIn(labels, text, numberColor);
    const root = new this.three.Group();
    const dice = kinds.map((kind, index) => {
      const skins = faces[index];
      if (skins === undefined) return this.dieObject(kind, base, labelMaterialOf);
      return this.customDieObject(kind, skins, scope);
    });
    dice.forEach((die) => root.add(die));
    const materials = (): Three.Material[] => [
      base,
      ...labels.values(),
      ...scope.materials.values(),
    ];
    return {
      root,
      dice,
      setOpacity: (opacity) => materials().forEach((material) => (material.opacity = opacity)),
      dispose: () => {
        scope.disposed = true;
        materials().forEach((material) => material.dispose());
        scope.textures.forEach((texture) => texture.dispose());
      },
    };
  }

  /** Frees every geometry and texture; the meshes are unusable afterwards. */
  dispose(): void {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.labelTextures.forEach((texture) => texture.dispose());
    this.baseTextures.forEach((loading) => void loading.then((texture) => texture?.dispose()));
    this.labelPlane.dispose();
    this.geometries.clear();
    this.labelTextures.clear();
    this.baseTextures.clear();
    this.faceImages.clear();
  }

  // Each face gets its own material: the skin of face n on the face of value n + 1, and on a
  // d4 (which reads its corners) the skins of its three corners' values, one per tip.
  private customDieObject(
    kind: DieKind,
    skins: readonly CustomFaceSkin[],
    scope: RollSkinScope,
  ): Three.Group {
    checkFaceCount(kind, skins);
    const shape = dieShapeOf(kind);
    const materials = shape.faces.map((face, index) => {
      const outline = faceOutlineOf(kind, index, FACE_SKIN_CANVAS_PX);
      if (shape.vertexValues === null) {
        const skin = skinOfValue(skins, face.value, kind);
        return this.skinMaterialIn(scope, [skin], outline);
      }
      return this.skinMaterialIn(scope, cornerSkinsOf(shape, index, skins), outline, true);
    });
    const die = new this.three.Group();
    die.add(new this.three.Mesh(this.geometryOf(kind), materials));
    return die;
  }

  private dieObject(
    kind: DieKind,
    base: Three.Material,
    labelMaterialOf: (text: string) => Three.Material,
  ): Three.Group {
    const die = new this.three.Group();
    die.add(new this.three.Mesh(this.geometryOf(kind), base));
    for (const label of dieGeometryOf(kind).labels) {
      die.add(this.labelMesh(label, labelMaterialOf(label.text)));
    }
    return die;
  }

  private labelMesh(label: DieLabel, material: Three.Material): Three.Mesh {
    const { Matrix4, Mesh, Vector3 } = this.three;
    const mesh = new Mesh(this.labelPlane, material);
    const right = labelRightOf(label.up, label.normal);
    const basis = new Matrix4().makeBasis(
      new Vector3(right.x, right.y, right.z),
      new Vector3(label.up.x, label.up.y, label.up.z),
      new Vector3(label.normal.x, label.normal.y, label.normal.z),
    );
    mesh.quaternion.setFromRotationMatrix(basis);
    const { position: at, normal } = label;
    mesh.position.set(
      at.x + normal.x * LABEL_LIFT,
      at.y + normal.y * LABEL_LIFT,
      at.z + normal.z * LABEL_LIFT,
    );
    mesh.scale.setScalar(label.size * LABEL_PLANE_PER_SIZE);
    mesh.renderOrder = 1;
    return mesh;
  }

  private geometryOf(kind: DieKind): Three.BufferGeometry {
    const known = this.geometries.get(kind);
    if (known !== undefined) return known;
    const { BufferAttribute, BufferGeometry } = this.three;
    const mesh = dieGeometryOf(kind);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(mesh.normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(mesh.uvs, 2));
    addFaceGroups(geometry, dieShapeOf(kind));
    this.geometries.set(kind, geometry);
    return geometry;
  }

  private colorHexOf(color: DiceAppearance['color'], kinds: readonly DieKind[]): number {
    const hex = this.look.colorHex(color);
    if (hex !== undefined) return hex;
    throw new RangeError(
      `Dice color "${color}" of ${kinds.join(', ')} has no hex in the look: expected colorHex("${color}") to return 0xrrggbb.`,
    );
  }

  private baseMaterialOf(appearance: DiceAppearance, colorHex: number): Three.MeshLambertMaterial {
    const material = new this.three.MeshLambertMaterial({
      color: colorHex,
      transparent: true,
    });
    if (appearance.textureId === null) return material;
    void this.baseTextureOf(appearance.textureId).then((texture) => {
      if (texture === null) return;
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    });
    return material;
  }

  // A texture that fails to load leaves the die in the profile color.
  private baseTextureOf(textureId: string): Promise<Three.Texture | null> {
    const known = this.baseTextures.get(textureId);
    if (known !== undefined) return known;
    const loading = new Promise<Three.Texture | null>((resolve) => {
      new this.three.TextureLoader().load(
        this.look.textureUrlOf(textureId),
        (texture) => {
          texture.colorSpace = this.three.SRGBColorSpace;
          resolve(texture);
        },
        undefined,
        () => resolve(null),
      );
    });
    this.baseTextures.set(textureId, loading);
    return loading;
  }

  private skinMaterialIn(
    scope: RollSkinScope,
    skins: readonly CustomFaceSkin[],
    outline: readonly CanvasPoint[],
    corners = false,
  ): Three.MeshLambertMaterial {
    const art: FaceArt = {
      outline,
      skins: skins.map((skin) => this.cornerPaintingOf(scope, skin)),
      imageIds: skins.map((skin) => skin.imageId),
      corners,
      dieColor: scope.dieColor,
    };
    const key = JSON.stringify(art);
    const known = scope.materials.get(key);
    if (known !== undefined) return known;
    const texture = this.skinTextureOf(scope, art);
    const material = new this.three.MeshLambertMaterial({ map: texture, transparent: true });
    scope.materials.set(key, material);
    return material;
  }

  private cornerPaintingOf(scope: RollSkinScope, skin: CustomFaceSkin): CornerPainting {
    const { label, times } = skin;
    return {
      bands: skin.bands.map((band) => this.paintedBandOf(scope, band)),
      label: { label, times, numberColor: scope.numberColor },
    };
  }

  private paintedBandOf(scope: RollSkinScope, band: ColorBand): PaintedBand {
    const color =
      band.color === null ? scope.dieColor : cssHexOf(this.colorHexOf(band.color, scope.kinds));
    return { color, fraction: band.fraction };
  }

  private skinTextureOf(scope: RollSkinScope, art: FaceArt): Three.CanvasTexture {
    const canvas = this.ownerDocument.createElement('canvas');
    canvas.width = FACE_SKIN_CANVAS_PX;
    canvas.height = FACE_SKIN_CANVAS_PX;
    const images: (HTMLImageElement | null)[] = art.imageIds.map(() => null);
    paintFaceArt(canvas, art, images);
    const texture = new this.three.CanvasTexture(canvas);
    texture.colorSpace = this.three.SRGBColorSpace;
    texture.anisotropy = 4;
    scope.textures.push(texture);
    art.imageIds.forEach((imageId, index) => {
      if (imageId === null) return;
      void this.faceImageOf(imageId).then((image) => {
        if (image === null || scope.disposed) return;
        images[index] = image;
        paintFaceArt(canvas, art, images);
        texture.needsUpdate = true;
      });
    });
    return texture;
  }

  // An image that fails to load (or a look without face images) leaves the face in its color.
  private faceImageOf(assetId: string): Promise<HTMLImageElement | null> {
    const known = this.faceImages.get(assetId);
    if (known !== undefined) return known;
    const urlOf = this.look.faceImageUrlOf;
    const loading = new Promise<HTMLImageElement | null>((resolve) => {
      if (urlOf === undefined) return resolve(null);
      const image = this.ownerDocument.createElement('img');
      image.crossOrigin = 'anonymous';
      image.addEventListener('load', () => resolve(image), { once: true });
      image.addEventListener('error', () => resolve(null), { once: true });
      image.src = urlOf(assetId);
    });
    this.faceImages.set(assetId, loading);
    return loading;
  }

  private labelMaterialIn(
    materials: Map<string, Three.MeshLambertMaterial>,
    text: string,
    numberColor: string,
  ): Three.MeshLambertMaterial {
    const known = materials.get(text);
    if (known !== undefined) return known;
    const material = new this.three.MeshLambertMaterial({
      map: this.labelTextureOf(text, numberColor),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    materials.set(text, material);
    return material;
  }

  private labelTextureOf(text: string, numberColor: string): Three.CanvasTexture {
    const key = `${numberColor}|${text}`;
    const known = this.labelTextures.get(key);
    if (known !== undefined) return known;
    const texture = new this.three.CanvasTexture(this.labelCanvas(text, numberColor));
    texture.colorSpace = this.three.SRGBColorSpace;
    texture.anisotropy = 4;
    this.labelTextures.set(key, texture);
    return texture;
  }

  private labelCanvas(text: string, numberColor: string): HTMLCanvasElement {
    const canvas = this.ownerDocument.createElement('canvas');
    canvas.width = LABEL_CANVAS_PX;
    canvas.height = LABEL_CANVAS_PX;
    const context = canvas.getContext('2d');
    if (context === null) return canvas;
    const center = LABEL_CANVAS_PX / 2;
    context.font = `700 ${LABEL_FONT_PX}px ${DICE_FONT_FAMILY}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 6;
    context.strokeStyle = outlineOf(numberColor);
    context.strokeText(text, center, center, LABEL_CANVAS_PX - 8);
    context.fillStyle = numberColor;
    context.fillText(text, center, center, LABEL_CANVAS_PX - 8);
    return canvas;
  }
}
