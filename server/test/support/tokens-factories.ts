import type { TokenRow } from '../../src/modules/tokens/tokens.dao';
import type { TokenAuraDto } from '@lorkarium/contracts';
import type {
  TokenAuraPo,
  TokenBarPo,
  TokenFormPo,
  TokenPo,
} from '../../src/modules/tokens/tokens.po';
import type { TokenPatrolPo } from '../../src/modules/tokens/token-patrols.po';
import { BIA_ID, CAIO_ID } from './campaigns-factories';
import { VHARN_SCENE_ID } from './scenes-factories';

export const LYRA_ID = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';
export const LYRA_PV_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
export const LYRA_INSPIRATION_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
export const BRAM_ID = '6e5d4c3b-2a1f-4e0d-9c8b-7a6f5e4d3c2b';
export const LOBO_ID = '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f';
export const SOMBRA_ID = '8a7f6e5d-4c3b-4a2f-9e1d-1c2b3a4d5e6f';
export const STATUE_ID = '9b8a7f6e-5d4c-4b3a-8f2e-2d3c4b5a6f7e';

export const LYRA_ELF_FORM_ID = 'c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f';
export const LYRA_WOLF_FORM_ID = 'd4e5f6a7-b8c9-4d0e-9f1a-3b4c5d6e7f8a';
export const LYRA_RAVEN_FORM_ID = 'e5f6a7b8-c9d0-4e1f-8a2b-4c5d6e7f8a9b';
export const WOLF_IMAGE_ID = 'f6a7b8c9-d0e1-4f2a-9b3c-5d6e7f8a9b0c';

const CREATED = new Date('2026-10-15T12:00:00Z');

/** Lyra, Bia's ally on the VHARN scene, at (3, 4). */
export function lyraPo(overrides: Partial<TokenPo> = {}): TokenPo {
  return {
    id: LYRA_ID,
    sceneId: VHARN_SCENE_ID,
    name: 'Lyra',
    initials: 'LY',
    side: 'ally',
    width: 1,
    height: 1,
    col: 3,
    row: 4,
    layer: 'tokens',
    stackOrder: 1,
    imageAssetId: null,
    frame: 'square',
    framingX: null,
    framingY: null,
    framingZoom: null,
    flipX: false,
    flipY: false,
    facing: 0,
    defeated: false,
    sightAngle: 360,
    sightBright: null,
    sightDim: null,
    lightBright: null,
    lightDim: null,
    lightLit: true,
    lightColor: null,
    lightAngle: 360,
    auraKind: null,
    auraRadius: null,
    auraColor: null,
    auraEffect: null,
    auraImageAssetId: null,
    auraOpacity: null,
    auraImageShape: null,
    hidden: false,
    blocksSight: false,
    magicSight: null,
    characterId: null,
    createdBy: null,
    activeFormId: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

/** A fire aura of 2 cells past the edge, in its natural tone, fully opaque. */
export const FIRE_AURA: Extract<TokenAuraDto, { kind: 'effect' }> = {
  kind: 'effect',
  radius: 2,
  effect: 'fire',
  color: null,
  opacity: 100,
};

/** A gold tint of 2 cells past the edge, at half opacity. */
export const GOLD_AURA: Extract<TokenAuraDto, { kind: 'color' }> = {
  kind: 'color',
  radius: 2,
  color: 'gold',
  opacity: 50,
};

/** The six columns of `FIRE_AURA` as Postgres reads them back.
 *
 *  Example: `lyraPo(fireAuraColumns({ auraColor: 'steel' }))` */
export function fireAuraColumns(overrides: Partial<TokenAuraPo> = {}): TokenAuraPo {
  return {
    auraKind: 'effect',
    auraRadius: '2.00',
    auraColor: null,
    auraEffect: 'fire',
    auraImageAssetId: null,
    auraOpacity: 100,
    auraImageShape: null,
    ...overrides,
  };
}

/** A bar of Lyra; `pvBar()` is the hidden 32/45 PV at position 0. */
export function pvBar(overrides: Partial<TokenBarPo> = {}): TokenBarPo {
  return {
    id: LYRA_PV_ID,
    tokenId: LYRA_ID,
    position: 0,
    label: 'PV',
    current: 32,
    max: 45,
    temp: 0,
    color: 'ember',
    visibility: 'controllers',
    display: 'number',
    ...overrides,
  };
}

/** Lyra's visible Inspiração at position 1. */
export function inspirationBar(overrides: Partial<TokenBarPo> = {}): TokenBarPo {
  return pvBar({
    id: LYRA_INSPIRATION_ID,
    position: 1,
    label: 'Inspiração',
    current: 1,
    max: 1,
    color: 'gold',
    visibility: 'everyone',
    ...overrides,
  });
}

/** Lyra with both bars, controlled by Bia.
 *
 *  Example: `lyraRow({ controllerIds: [] })` */
export function lyraRow(overrides: Partial<TokenRow> = {}): TokenRow {
  return {
    token: lyraPo(),
    bars: [pvBar(), inspirationBar()],
    controllerIds: [BIA_ID],
    forms: [],
    barPhases: [],
    patrol: null,
    ...overrides,
  };
}

/** Bram, Caio's ally on the VHARN scene at (6, 4), with no bars.
 *
 *  Example: `new TokensDaoFake(journal, [lyraRow(), bramRow()])` */
export function bramRow(overrides: Partial<TokenRow> = {}): TokenRow {
  return {
    token: lyraPo({ id: BRAM_ID, name: 'Bram', initials: 'BR', col: 6, row: 4 }),
    bars: [],
    controllerIds: [CAIO_ID],
    forms: [],
    barPhases: [],
    patrol: null,
    ...overrides,
  };
}

/** The Lobo, hidden from the players: Bia controls it, 2×2 at (3, 4) with a lit torch (4/4).
 *
 *  Example: `veilOf([loboRow()])` */
export function loboRow(overrides: Partial<TokenRow> = {}): TokenRow {
  const box = { col: 3, row: 4, width: 2, height: 2 };
  const torch = { lightBright: '4.00', lightDim: '4.00', lightColor: 'torch' as const };
  return {
    token: lyraPo({
      id: LOBO_ID,
      name: 'Lobo',
      initials: 'LO',
      side: 'enemy',
      ...box,
      ...torch,
      hidden: true,
    }),
    bars: [],
    controllerIds: [BIA_ID],
    forms: [],
    barPhases: [],
    patrol: null,
    ...overrides,
  };
}

/** The Sombra, hidden and controlled by nobody, at (8, 2), without light.
 *
 *  Example: `veilOf([loboRow(), sombraRow()])` */
export function sombraRow(overrides: Partial<TokenRow> = {}): TokenRow {
  return {
    token: lyraPo({
      id: SOMBRA_ID,
      name: 'Sombra',
      initials: 'SO',
      side: 'enemy',
      col: 8,
      row: 2,
      hidden: true,
    }),
    bars: [],
    controllerIds: [],
    forms: [],
    barPhases: [],
    patrol: null,
    ...overrides,
  };
}

/** The Estátua, which blocks sight: 1×4 at (5, 3), between Lyra and the cell door, with no image.
 *
 *  Example: `statueRow({ col: 10 })` */
export function statueRow(overrides: Partial<TokenPo> = {}): TokenRow {
  const statue = { id: STATUE_ID, name: 'Estátua', initials: 'ES', side: 'neutral' as const };
  const box = { col: 5, row: 3, width: 1, height: 4 };
  return {
    token: lyraPo({ ...statue, ...box, blocksSight: true, ...overrides }),
    bars: [],
    controllerIds: [],
    forms: [],
    barPhases: [],
    patrol: null,
  };
}

/** A form of Lyra; `elfForm()` is her base: no image, 1×1, at position 0. */
export function elfForm(overrides: Partial<TokenFormPo> = {}): TokenFormPo {
  return {
    id: LYRA_ELF_FORM_ID,
    tokenId: LYRA_ID,
    position: 0,
    name: 'Elfa',
    imageAssetId: null,
    width: 1,
    height: 1,
    frame: 'square',
    framingX: null,
    framingY: null,
    framingZoom: null,
    phases: [],
    ...overrides,
  };
}

/** Lyra's "Lobo atroz": the wolf image, 2×2 and round, at position 1. */
export function wolfForm(overrides: Partial<TokenFormPo> = {}): TokenFormPo {
  const look = {
    name: 'Lobo atroz',
    imageAssetId: WOLF_IMAGE_ID,
    width: 2,
    height: 2,
    frame: 'round' as const,
  };
  return elfForm({ id: LYRA_WOLF_FORM_ID, position: 1, ...look, ...overrides });
}

/** Lyra's "Corvo": no image, half a cell, at position 2. */
export function ravenForm(overrides: Partial<TokenFormPo> = {}): TokenFormPo {
  const look = { name: 'Corvo', width: 0.5, height: 0.5 };
  return elfForm({ id: LYRA_RAVEN_FORM_ID, position: 2, ...look, ...overrides });
}

/** Lyra's three forms, the base first.
 *
 *  Example: `lyraRow({ forms: lyraForms() })` */
export function lyraForms(): TokenFormPo[] {
  return [elfForm(), wolfForm(), ravenForm()];
}

/** A 2 × 2 square circuit of Lyra from (0, 0), 1 cell/s, turning, paused at step 0.
 *
 *  Example: `lyraRow({ token: lyraPo({ col: 0, row: 0 }), patrol: squarePatrolPo({ startedAt }) })` */
export function squarePatrolPo(overrides: Partial<TokenPatrolPo> = {}): TokenPatrolPo {
  const path: [number, number][] = [
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ];
  const route = {
    tokenId: LYRA_ID,
    path,
    repeat: 'loop' as const,
    speed: '1.00',
    turns: true,
    gait: 'glide' as const,
  };
  return { ...route, step: 0, startedAt: null, ...overrides };
}
