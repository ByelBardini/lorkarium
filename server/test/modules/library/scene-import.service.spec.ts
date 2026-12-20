import {
  PLAN_LIMITS,
  SCENE_FOLDER_DEPTH_MAX,
  type ImportSceneRequestDto,
  type UserPlan,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { SceneImportService } from '../../../src/modules/library/scene-import.service';
import type { NewLightPo } from '../../../src/modules/lights/lights.po';
import type { NewTokenRow } from '../../../src/modules/tokens/tokens.dao';
import type { NewWallPo } from '../../../src/modules/walls/walls.po';
import { AssetsDaoFake } from '../../support/assets-fakes';
import { lyraPortraitPo } from '../../support/assets-factories';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import {
  BIA_ID,
  QUELM_ID,
  VHARN_ID,
  campaignMemberPo,
  campaignPo,
} from '../../support/campaigns-factories';
import { ATO_1_ID, librarySceneRow, sceneFolderPo } from '../../support/library-factories';
import {
  LibraryPublisherFake,
  LibraryScenesDaoFake,
  OwnerPlanCampaignsDaoFake,
  SceneFoldersDaoFake,
} from '../../support/library-fakes';
import { LightsDaoFake } from '../../support/lights-fakes';
import { planAccount } from '../../support/plan-account-fakes';
import { WallsDaoFake } from '../../support/walls-fakes';
import { ClockFake } from '../../support/auth-fakes';
import { VHARN_SCENE_ID } from '../../support/scenes-factories';

const BACKGROUND_ID = '6f1c1f0e-1d2a-4c57-9f36-2a3b4c5d6e7f';
const TABLE_IMAGE_ID = '7a2d2f1f-2e3b-4d68-8a47-3b4c5d6e7f80';
const ANA = { userId: ANA_ID, campaignId: VHARN_ID };
const BIA = { userId: BIA_ID, campaignId: VHARN_ID };

class JournaledWalls extends WallsDaoFake {
  readonly inserted: NewWallPo[] = [];
  constructor(private readonly events: string[]) {
    super([]);
  }
  override async insertMany(rows: readonly NewWallPo[]) {
    this.events.push('walls');
    this.inserted.push(...rows);
    return super.insertMany(rows);
  }
}

class JournaledLights extends LightsDaoFake {
  readonly inserted: NewLightPo[] = [];
  constructor(private readonly events: string[]) {
    super([]);
  }
  override async insertMany(rows: readonly NewLightPo[]) {
    this.events.push('lights');
    this.inserted.push(...rows);
    return super.insertMany(rows);
  }
}

class JournaledTokens {
  readonly inserted: NewTokenRow[] = [];
  constructor(private readonly events: string[]) {}
  async insertMany(rows: readonly NewTokenRow[]) {
    if (rows.length > 0) this.events.push('tokens');
    this.inserted.push(...rows);
    return [];
  }
}

function tableToken(changes: Partial<ImportSceneRequestDto['tokens'][number]> = {}) {
  const box = { col: 1, row: 2, width: 2, height: 1 };
  return { name: 'Mesa de Carvalho', ...box, imageAssetId: TABLE_IMAGE_ID, ...changes };
}

function request(changes: Partial<ImportSceneRequestDto> = {}): ImportSceneRequestDto {
  return {
    name: 'Cripta do Rei Afogado',
    folderId: null,
    backgroundAssetId: BACKGROUND_ID,
    grid: { widthCells: 12, heightCells: 8, visible: false, opacity: 25 },
    vision: 'dark',
    walls: [doorWall('open'), doorWall('closed')],
    lights: [{ x: 6, y: 4, bright: 2, dim: 2, color: '#ffd9a0' }],
    tokens: [],
    ...changes,
  };
}

function doorWall(doorState: 'open' | 'closed'): ImportSceneRequestDto['walls'][number] {
  const points: [number, number][] = [
    [0, 0],
    [1, 0],
  ];
  return { kind: 'door', shape: 'line', x: 5.5, y: 7, width: 1, height: 0, points, doorState };
}

describe('SceneImportService', () => {
  let journal: string[];
  let campaigns: OwnerPlanCampaignsDaoFake;
  let scenes: LibraryScenesDaoFake;
  let walls: JournaledWalls;
  let lights: JournaledLights;
  let tokens: JournaledTokens;
  let assets: AssetsDaoFake;
  let publisher: LibraryPublisherFake;
  let service: SceneImportService;

  beforeEach(() => {
    journal = [];
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
    ]);
    campaigns = new OwnerPlanCampaignsDaoFake(journal, [
      campaignPo({ id: VHARN_ID, activeSceneId: VHARN_SCENE_ID }),
    ]);
    campaigns.owner = planAccount({ plan: 'lenda' });
    scenes = new LibraryScenesDaoFake(journal, [librarySceneRow()]);
    walls = new JournaledWalls(journal);
    lights = new JournaledLights(journal);
    assets = new AssetsDaoFake(
      [],
      [
        lyraPortraitPo({ id: BACKGROUND_ID, campaignId: VHARN_ID, purpose: 'background' }),
        lyraPortraitPo({ id: TABLE_IMAGE_ID, campaignId: VHARN_ID, purpose: 'token' }),
      ],
    );
    publisher = new LibraryPublisherFake(journal);
    const folders = new SceneFoldersDaoFake(journal, [sceneFolderPo()]);
    tokens = new JournaledTokens(journal);
    const daos = { campaigns, folders, scenes, assets, walls, lights, tokens };
    service = new SceneImportService({
      members,
      transaction: async (work) => {
        const result = await work(daos);
        journal.push('commit');
        return result;
      },
      publisher,
      clock: new ClockFake(new Date('2026-12-19T12:00:00Z')),
      maxFolderDepth: SCENE_FOLDER_DEPTH_MAX,
    });
  });

  it('a Lenda master imports: lock, grid, walls, lights, commit and only then the table hears', async () => {
    const card = await service.importScene(ANA, request({ folderId: ATO_1_ID }));

    expect(journal).toEqual(['lock', 'save', 'walls', 'lights', 'commit', 'publish']);
    expect(card).toMatchObject({ name: 'Cripta do Rei Afogado', folderId: ATO_1_ID });
    expect(publisher.changes).toHaveLength(1);
  });

  it('saves a private grid with the size, the grid lines, the vision and the background', async () => {
    const card = await service.importScene(ANA, request());

    expect(scenes.rows.find((row) => row.id === card.id)).toMatchObject({
      visibility: 'private',
      widthCells: 12,
      heightCells: 8,
      gridVisible: false,
      gridOpacity: 25,
      visionMode: 'dark',
      backgroundAssetId: BACKGROUND_ID,
    });
  });

  it('saves an open door open and a closed one closed', async () => {
    await service.importScene(ANA, request());

    expect(walls.inserted.map((wall) => wall.doorState)).toEqual(['open', 'closed']);
  });

  it('saves a light lit to every side with its color', async () => {
    await service.importScene(ANA, request());

    expect(lights.inserted[0]).toMatchObject({ color: '#ffd9a0', facing: 0, angle: 360 });
  });

  it('saves each token as a neutral object showing its whole image, in the order of the file', async () => {
    const sent = [tableToken(), tableToken({ name: 'a', col: 4 })];

    await service.importScene(ANA, request({ tokens: sent }));

    expect(journal).toEqual(['lock', 'save', 'walls', 'lights', 'tokens', 'commit', 'publish']);
    expect(tokens.inserted.map(({ token }) => token.initials)).toEqual(['MC', 'A']);
    expect(tokens.inserted[0]).toMatchObject({ controllerIds: [], bars: [] });
    expect(tokens.inserted[0]?.token).toMatchObject({
      ...{ name: 'Mesa de Carvalho', col: 1, row: 2, width: 2, height: 1, layer: 'objects' },
      ...{ side: 'neutral', imageAssetId: TABLE_IMAGE_ID, frame: 'square', facing: 0 },
      ...{ flipX: false, flipY: false, hidden: false, blocksSight: false, createdBy: ANA_ID },
    });
    for (const column of ['sightBright', 'lightBright', 'auraKind', 'magicSight'] as const) {
      expect(tokens.inserted[0]?.token[column] ?? null).toBeNull();
    }
  });

  it.each([
    ['was sent as a background', BACKGROUND_ID],
    ['is not of the table', '00000000-0000-4000-8000-000000000002'],
  ])('refuses a token image that %s with ASSET_NOT_FOUND', async (_case, imageAssetId) => {
    const sent = request({ tokens: [tableToken({ imageAssetId })] });

    await expect(service.importScene(ANA, sent)).rejects.toMatchObject({
      code: 'ASSET_NOT_FOUND',
    });
    expect(journal).toEqual(['lock']);
  });

  it('refuses a token outside the grid with OUT_OF_SCENE, saving nothing', async () => {
    const sent = request({ tokens: [tableToken({ col: 11 })] });

    await expect(service.importScene(ANA, sent)).rejects.toMatchObject({ code: 'OUT_OF_SCENE' });
    expect(journal).toEqual(['lock']);
  });

  it('refuses a player with FORBIDDEN before locking anything', async () => {
    await expect(service.importScene(BIA, request())).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(journal).toEqual([]);
  });

  it.each<UserPlan>(['free', 'apoiador', 'narrador'])(
    'refuses a table of a %s owner with PLAN_LIMIT mapImport, saving nothing',
    async (plan) => {
      campaigns.owner = planAccount({ plan });

      await expect(service.importScene(ANA, request())).rejects.toMatchObject({
        code: 'PLAN_LIMIT',
        resource: 'mapImport',
      });
      expect(journal).toEqual(['lock']);
    },
  );

  it('refuses the grid past the ceiling of the plan with PLAN_LIMIT scenes', async () => {
    for (let index = 1; index < PLAN_LIMITS.lenda.maxScenes!; index += 1) {
      scenes.rows.push(librarySceneRow({ id: `grid-${index}` }));
    }

    await expect(service.importScene(ANA, request())).rejects.toMatchObject({
      code: 'PLAN_LIMIT',
      resource: 'scenes',
    });
    expect(journal).toEqual(['lock']);
  });

  it('refuses an unknown folder with FOLDER_NOT_FOUND', async () => {
    const folderId = '00000000-0000-4000-8000-000000000001';

    await expect(service.importScene(ANA, request({ folderId }))).rejects.toMatchObject({
      code: 'FOLDER_NOT_FOUND',
    });
    expect(journal).toEqual(['lock']);
  });

  it.each([
    ['is missing', {}],
    ['is of another table', { campaignId: QUELM_ID, purpose: 'background' as const }],
    ['was sent as a token', { campaignId: VHARN_ID, purpose: 'token' as const }],
  ])('refuses a background that %s with ASSET_NOT_FOUND', async (_case, row) => {
    assets.rows.splice(0);
    if ('campaignId' in row) assets.rows.push(lyraPortraitPo({ id: BACKGROUND_ID, ...row }));

    await expect(service.importScene(ANA, request())).rejects.toMatchObject({
      code: 'ASSET_NOT_FOUND',
    });
    expect(journal).toEqual(['lock']);
  });

  it('refuses a wall outside the grid with OUT_OF_SCENE, saving nothing', async () => {
    const outside = { ...doorWall('open'), x: 12 };

    await expect(service.importScene(ANA, request({ walls: [outside] }))).rejects.toMatchObject({
      code: 'OUT_OF_SCENE',
    });
    expect(journal).toEqual(['lock']);
  });

  it('refuses a light outside the grid with OUT_OF_SCENE, saving nothing', async () => {
    const lightsOut = [{ x: 6, y: 9, bright: 2, dim: 2, color: '#ffd9a0' as const }];

    await expect(service.importScene(ANA, request({ lights: lightsOut }))).rejects.toMatchObject({
      code: 'OUT_OF_SCENE',
    });
    expect(journal).toEqual(['lock']);
  });
});
