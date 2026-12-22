import { beforeEach, describe, expect, it } from 'vitest';
import { BoardService, type BoardReadDaos } from '../../../src/modules/board/board.service';
import { ClockFake } from '../../support/auth-fakes';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import { BIA_ID, CAIO_ID, VHARN_ID, campaignMemberPo } from '../../support/campaigns-factories';
import { CombatDaoFake, soloEntries } from '../../support/combat-fakes';
import { ConditionsDaoFake } from '../../support/conditions-fakes';
import { DrawingsDaoFake } from '../../support/drawings-fakes';
import { EffectAreasDaoFake } from '../../support/effect-areas-fakes';
import { ExploredOfSceneFake } from '../../support/explorations-fakes';
import { LightsDaoFake } from '../../support/lights-fakes';
import { TOWER_STAIRS_ID, towerStairsPo } from '../../support/portals-factories';
import { PortalsDaoFake } from '../../support/portals-fakes';
import { ScenesDaoFake } from '../../support/scenes-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { TokensDaoFake } from '../../support/tokens-fakes';
import {
  LOBO_ID,
  LYRA_ID,
  loboRow,
  lyraPo,
  lyraRow,
  sombraRow,
  SOMBRA_ID,
} from '../../support/tokens-factories';
import { WallsDaoFake } from '../../support/walls-fakes';
import { planAccount } from '../../support/plan-account-fakes';

const NOW = new Date('2026-10-24T21:00:00Z');
const TORCH = { x: 4, y: 5, bright: 4, dim: 4, color: 'torch', facing: 0, angle: 360 };

describe('BoardService.snapshotFor with hidden tokens', () => {
  let combat: CombatDaoFake;
  let service: BoardService;

  beforeEach(async () => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
    ]);
    const scenes = new ScenesDaoFake([scenePo({ version: 7 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    const journal: string[] = [];
    combat = new CombatDaoFake(journal);
    await combat.start(VHARN_SCENE_ID, soloEntries(LOBO_ID, LYRA_ID));
    const daos: BoardReadDaos = {
      scenes,
      tokens: new TokensDaoFake(journal, [lyraRow(), loboRow(), sombraRow()]),
      conditions: new ConditionsDaoFake(),
      combat,
      drawings: new DrawingsDaoFake(journal),
      effectAreas: new EffectAreasDaoFake(journal),
      walls: new WallsDaoFake(journal),
      lights: new LightsDaoFake(journal),
      portals: new PortalsDaoFake(journal),
    };
    service = new BoardService({
      members,
      snapshot: (work) => work(daos),
      explorations: new ExploredOfSceneFake(),
      clock: new ClockFake(NOW),
    });
  });

  it('Caio gets neither the Lobo nor the Sombra, nor them in the combat', async () => {
    const state = await service.snapshotFor(CAIO_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID]);
    expect(state.combat?.combatants.map(({ tokenIds }) => tokenIds)).toEqual([[LYRA_ID]]);
    expect(JSON.stringify(state)).not.toContain(LOBO_ID);
    expect(JSON.stringify(state)).not.toContain(SOMBRA_ID);
  });

  it('Caio gets the torch of the Lobo as a veiled light (the Sombra has none)', async () => {
    expect((await service.snapshotFor(CAIO_ID, VHARN_ID)).veiledLights).toEqual([TORCH]);
  });

  it('the turn on the hidden Lobo is nobody on the turn for Caio', async () => {
    const row = await combat.findOfScene(VHARN_SCENE_ID);
    const loboEntry = row?.combatants.find(({ tokenIds }) => tokenIds.includes(LOBO_ID));
    await combat.setTurn(row?.combat.id ?? '', 1, loboEntry?.id ?? null);

    expect((await service.snapshotFor(CAIO_ID, VHARN_ID)).combat?.currentCombatantId).toBeNull();
    expect((await service.snapshotFor(BIA_ID, VHARN_ID)).combat?.currentCombatantId).toBe(
      loboEntry?.id,
    );
  });

  it('Bia, who controls the Lobo, gets it and not its light; the Sombra stays out', async () => {
    const state = await service.snapshotFor(BIA_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID, LOBO_ID]);
    expect(state.veiledLights).toEqual([]);
  });

  it('Ana, the master, gets every token and no veiled light', async () => {
    const state = await service.snapshotFor(ANA_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID, LOBO_ID, SOMBRA_ID]);
    expect(state.tokens.filter(({ hidden }) => hidden)).toHaveLength(2);
    expect(state.veiledLights).toEqual([]);
    expect(state.combat?.combatants).toHaveLength(2);
  });
});

describe('BoardService.snapshotFor with magic sight', () => {
  const DORA_ID = '6d1f0c2e-8b4a-4e3d-9f1a-2c3b4d5e6f70';
  let service: BoardService;

  // Bia's mage (the Lyra) sees the invisible; Dora, a spectator, is listed in its control.
  beforeEach(() => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: DORA_ID, role: 'spectator' }),
    ]);
    const scenes = new ScenesDaoFake([scenePo({ version: 7 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    const journal: string[] = [];
    const mage = lyraRow({
      token: lyraPo({ magicSight: '6.00' }),
      controllerIds: [BIA_ID, DORA_ID],
    });
    const rows = [mage, loboRow({ controllerIds: [] }), sombraRow()];
    const daos: BoardReadDaos = {
      scenes,
      tokens: new TokensDaoFake(journal, rows),
      conditions: new ConditionsDaoFake(),
      combat: new CombatDaoFake(journal),
      drawings: new DrawingsDaoFake(journal),
      effectAreas: new EffectAreasDaoFake(journal),
      walls: new WallsDaoFake(journal),
      lights: new LightsDaoFake(journal),
      portals: new PortalsDaoFake(journal),
    };
    service = new BoardService({
      members,
      snapshot: (work) => work(daos),
      explorations: new ExploredOfSceneFake(),
      clock: new ClockFake(NOW),
    });
  });

  it('Bia, controlling the mage, gets the Lobo and the Sombra redacted as others, and no veiled light', async () => {
    const state = await service.snapshotFor(BIA_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID, LOBO_ID, SOMBRA_ID]);
    const lobo = state.tokens.find(({ id }) => id === LOBO_ID);
    expect([lobo?.hidden, lobo?.canControl]).toEqual([true, false]);
    expect(state.veiledLights).toEqual([]);
  });

  it('Caio, without magic sight, gets neither, and the torch as a veiled light', async () => {
    const state = await service.snapshotFor(CAIO_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID]);
    expect(state.veiledLights).toEqual([TORCH]);
  });

  it('Dora, a spectator listed in the control of the mage, gets neither', async () => {
    const state = await service.snapshotFor(DORA_ID, VHARN_ID);

    expect(state.tokens.map(({ id }) => id)).toEqual([LYRA_ID]);
  });
});

describe('BoardService.snapshotFor and the plan of the owner', () => {
  const GRID_IDS = [VHARN_SCENE_ID, 'grid-2', 'grid-3', 'grid-4'];

  function serviceOn(plan: 'free' | 'amigo_do_dono'): BoardService {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
    ]);
    const scenes = new ScenesDaoFake(GRID_IDS.map((id) => scenePo({ id })));
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    scenes.owners.set(VHARN_ID, planAccount({ plan }));
    const journal: string[] = [];
    const daos: BoardReadDaos = {
      scenes,
      tokens: new TokensDaoFake(journal, []),
      conditions: new ConditionsDaoFake(),
      combat: new CombatDaoFake(journal),
      drawings: new DrawingsDaoFake(journal),
      effectAreas: new EffectAreasDaoFake(journal),
      walls: new WallsDaoFake(journal),
      lights: new LightsDaoFake(journal),
      portals: new PortalsDaoFake(journal),
    };
    const explorations = new ExploredOfSceneFake();
    const clock = new ClockFake(NOW);
    return new BoardService({ members, snapshot: (work) => work(daos), explorations, clock });
  }

  it.each([
    ['grid-4', true],
    ['grid-3', false],
  ])('on a free table of 4 grids, the snapshot of %s has planLocked %s', async (id, locked) => {
    const state = await serviceOn('free').snapshotFor(ANA_ID, VHARN_ID, id);

    expect(state.scene).toMatchObject({ id, planLocked: locked });
  });

  it('above the plan (amigo_do_dono) the 4th grid is not planLocked', async () => {
    const state = await serviceOn('amigo_do_dono').snapshotFor(ANA_ID, VHARN_ID, 'grid-4');

    expect(state.scene.planLocked).toBe(false);
  });
});

describe('BoardService.snapshotFor and the explored memory', () => {
  const BIA_MEMORY = [{ userId: BIA_ID, runs: [[0, 0, 4]] as Array<[number, number, number]> }];

  it("carries every player's memory of the grid opened, read with its table and size", async () => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
    ]);
    const scenes = new ScenesDaoFake([scenePo({ widthCells: 20, heightCells: 12 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    const journal: string[] = [];
    const daos: BoardReadDaos = {
      scenes,
      tokens: new TokensDaoFake(journal, []),
      conditions: new ConditionsDaoFake(),
      combat: new CombatDaoFake(journal),
      drawings: new DrawingsDaoFake(journal),
      effectAreas: new EffectAreasDaoFake(journal),
      walls: new WallsDaoFake(journal),
      lights: new LightsDaoFake(journal),
      portals: new PortalsDaoFake(journal),
    };
    const explorations = new ExploredOfSceneFake({
      [VHARN_SCENE_ID]: BIA_MEMORY,
      'grid-2': [{ userId: CAIO_ID, runs: [[1, 1, 1]] }],
    });
    const clock = new ClockFake(NOW);
    const service = new BoardService({ members, snapshot: (w) => w(daos), explorations, clock });

    const state = await service.snapshotFor(CAIO_ID, VHARN_ID);

    expect(state.explored).toEqual(BIA_MEMORY);
    expect(explorations.asked).toEqual([
      {
        campaignId: VHARN_ID,
        grid: expect.objectContaining({ id: VHARN_SCENE_ID, widthCells: 20, heightCells: 12 }),
      },
    ]);
  });
});

describe('BoardService.snapshotFor and the portals', () => {
  const TRAPDOOR_ID = '7e6d5c4b-3a29-4180-9f8e-7d6c5b4a3928';
  const OTHER_GRID_ID = 'c0ffee00-1a2b-4c3d-8e4f-5a6b7c8d9e0f';
  const DORA_ID = '6d1f0c2e-8b4a-4e3d-9f1a-2c3b4d5e6f70';
  let service: BoardService;

  beforeEach(() => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: DORA_ID, role: 'spectator' }),
    ]);
    const scenes = new ScenesDaoFake([scenePo({ version: 7 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    const journal: string[] = [];
    const daos: BoardReadDaos = {
      scenes,
      tokens: new TokensDaoFake(journal, []),
      conditions: new ConditionsDaoFake(),
      combat: new CombatDaoFake(journal),
      drawings: new DrawingsDaoFake(journal),
      effectAreas: new EffectAreasDaoFake(journal),
      walls: new WallsDaoFake(journal),
      lights: new LightsDaoFake(journal),
      portals: new PortalsDaoFake(journal, [
        towerStairsPo(),
        towerStairsPo({ id: TRAPDOOR_ID, name: 'Alçapão', hidden: true }),
        towerStairsPo({ id: 'elsewhere', sceneId: OTHER_GRID_ID }),
      ]),
    };
    service = new BoardService({
      members,
      snapshot: (work) => work(daos),
      explorations: new ExploredOfSceneFake(),
      clock: new ClockFake(NOW),
    });
  });

  it('Ana, the master, gets the visible and the hidden pair of this grid, oldest first', async () => {
    const { portals } = await service.snapshotFor(ANA_ID, VHARN_ID);

    expect(portals.map(({ id, hidden }) => [id, hidden])).toEqual([
      [TOWER_STAIRS_ID, false],
      [TRAPDOOR_ID, true],
    ]);
  });

  it.each([
    ['Caio, a player', CAIO_ID],
    ['Dora, a spectator', DORA_ID],
  ])('%s gets only the visible pair, and nothing of the hidden one', async (_who, userId) => {
    const state = await service.snapshotFor(userId, VHARN_ID);

    expect(state.portals.map(({ id }) => id)).toEqual([TOWER_STAIRS_ID]);
    expect(JSON.stringify(state)).not.toContain(TRAPDOOR_ID);
    expect(JSON.stringify(state)).not.toContain('Alçapão');
  });
});
