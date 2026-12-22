import { beforeEach, describe, expect, it } from 'vitest';
import { PortalCrossingService } from '../../../src/modules/portals/portal-crossing.service';
import type { TokenRow } from '../../../src/modules/tokens/tokens.dao';
import { ANA_ID } from '../../support/auth-factories';
import { ClockFake } from '../../support/auth-fakes';
import {
  BIA_ID,
  CAIO_ID,
  DUDA_ID,
  VHARN_ID,
  campaignMemberPo,
} from '../../support/campaigns-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import { planAccount } from '../../support/plan-account-fakes';
import { TOWER_STAIRS_ID, towerStairsOn, towerStairsPo } from '../../support/portals-factories';
import { CrossingTransactionRunnerFake, PortalsDaoFake } from '../../support/portals-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { BoardPublisherFake, ScenesDaoFake } from '../../support/scenes-fakes';
import {
  BRAM_ID,
  LOBO_ID,
  LYRA_ID,
  bramRow,
  loboRow,
  lyraPo,
  lyraRow,
  squarePatrolPo,
} from '../../support/tokens-factories';
import { TokensDaoFake } from '../../support/tokens-fakes';
import { SceneWallsFake, WallsDaoFake } from '../../support/walls-fakes';
import { northWallPo } from '../../support/walls-factories';

const NOW = new Date('2026-12-22T21:00:00Z');
const CRYPT_SCENE_ID = 'cripta-scene';
const CRYPT_TOKEN_ID = 'cripta-token';
const KAEL_ID = 'kael';
const UNKNOWN_PORTAL_ID = '0f1e2d3c-4b5a-4968-8776-655443322110';
const LYRA_CROSSES = { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID] };

/** Lyra (Bia's) stands on A, 2×1 at (3, 4), and Bram (Caio's) at (6, 4), off it; B is 1×3 at
 *  (12, 7), centered on (12, 8). */
describe('PortalCrossingService', () => {
  let scenes: ScenesDaoFake;
  let portals: PortalsDaoFake;
  let tokens: TokensDaoFake;
  let walls: WallsDaoFake;
  let publisher: BoardPublisherFake;
  let service: PortalCrossingService;

  beforeEach(() => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: DUDA_ID, role: 'spectator' }),
    ]);
    scenes = new ScenesDaoFake([
      scenePo({ version: 4 }),
      scenePo({ id: CRYPT_SCENE_ID, name: 'Cripta', version: 8 }),
    ]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    portals = new PortalsDaoFake(scenes.journal, [towerStairsPo()]);
    tokens = new TokensDaoFake(scenes.journal, [
      lyraRow(),
      bramRow(),
      lyraRow({ token: lyraPo({ id: CRYPT_TOKEN_ID, sceneId: CRYPT_SCENE_ID }) }),
    ]);
    walls = new WallsDaoFake(scenes.journal);
    publisher = new BoardPublisherFake(scenes.journal);
    service = new PortalCrossingService({
      members,
      transaction: new CrossingTransactionRunnerFake(scenes, portals, tokens, walls).run,
      sceneWalls: new SceneWallsFake(),
      publisher,
      clock: new ClockFake(NOW),
    });
  });

  const base = { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, version: 5, at: NOW.toISOString() };

  function cellOf(tokenId: string) {
    const { col, row } = tokens.rowOf(tokenId).token;
    return { col, row };
  }

  function standAt(tokenId: string, col: number, row: number): void {
    tokens.store(tokenId, (found: TokenRow) => ({
      ...found,
      token: { ...found.token, col, row },
    }));
  }

  // A closed room around (12, 8) and (13, 8): the exit has two cells.
  function roomForTwoAtTheExit(): void {
    const box = { x: '12.00', y: '8.00', width: '2.00', height: '1.00' };
    walls.rows.push(northWallPo({ shape: 'rectangle', ...box, points: null }));
  }

  function expectNothingDone(): void {
    expect(scenes.journal).not.toContain('save');
    expect(scenes.journal).not.toContain('bump');
    expect(publisher.published).toBe(0);
  }

  describe('who crosses', () => {
    it('a player crosses with the token they control: one version, published after the commit', async () => {
      expect(await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES)).toBe(5);

      expect(cellOf(LYRA_ID)).toEqual({ col: 12, row: 8 });
      expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
      expect(publisher.tokensTeleports).toEqual([
        { ...base, moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }] },
      ]);
    });

    it('crossing again brings the token back to the first end', async () => {
      await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES);
      expect(await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES)).toBe(6);

      expect(cellOf(LYRA_ID)).toEqual({ col: 4, row: 4 });
    });

    it('the master crosses a group in one version and one event', async () => {
      standAt(BRAM_ID, 4, 4);
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID, BRAM_ID] };

      expect(await service.cross(ANA_ID, VHARN_ID, command)).toBe(5);

      expect(publisher.tokensTeleports.map(({ moves }) => moves)).toEqual([
        [
          { tokenId: LYRA_ID, col: 12, row: 8 },
          { tokenId: BRAM_ID, col: 13, row: 8 },
        ],
      ]);
      expect(cellOf(BRAM_ID)).toEqual({ col: 13, row: 8 });
    });

    it.each([
      ['a player who does not control the token', CAIO_ID],
      ['a spectator', DUDA_ID],
    ])('%s is FORBIDDEN and nothing moves', async (_who, userId) => {
      await expect(service.cross(userId, VHARN_ID, LYRA_CROSSES)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expectNothingDone();
    });

    it('one token of the group they do not control refuses the whole group', async () => {
      standAt(BRAM_ID, 4, 4);
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID, BRAM_ID] };

      await expect(service.cross(BIA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expectNothingDone();
    });

    it('a player with their token on the objects layer is FORBIDDEN, as when moving it', async () => {
      tokens.store(LYRA_ID, (row) => ({ ...row, token: { ...row.token, layer: 'objects' } }));

      await expect(service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expectNothingDone();
    });

    it.each([
      ['an unknown token', 'nobody'],
      ['a token of another grid', CRYPT_TOKEN_ID],
    ])('%s is TOKEN_NOT_FOUND', async (_which, tokenId) => {
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID, tokenId] };

      await expect(service.cross(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'TOKEN_NOT_FOUND',
        tokenId,
      });
      expectNothingDone();
    });

    it('a token off the portal is NOT_ON_PORTAL and nothing moves', async () => {
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [BRAM_ID] };

      await expect(service.cross(CAIO_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'NOT_ON_PORTAL',
        tokenId: BRAM_ID,
      });
      expectNothingDone();
    });
  });

  describe('which pair', () => {
    it('a hidden pair answers a player exactly as an id that does not exist', async () => {
      portals.rows.splice(0, 1, towerStairsPo({ hidden: true }));
      const unknown = { ...LYRA_CROSSES, portalId: UNKNOWN_PORTAL_ID };

      for (const command of [LYRA_CROSSES, unknown]) {
        await expect(service.cross(BIA_ID, VHARN_ID, command)).rejects.toMatchObject({
          code: 'PORTAL_NOT_FOUND',
          message: `campaign ${VHARN_ID} has no portal ${command.portalId} in that scene`,
        });
      }
      expectNothingDone();
    });

    it('a hidden pair refuses a player before the token is looked at', async () => {
      portals.rows.splice(0, 1, towerStairsPo({ hidden: true }));

      await expect(service.cross(CAIO_ID, VHARN_ID, LYRA_CROSSES)).rejects.toMatchObject({
        code: 'PORTAL_NOT_FOUND',
      });
    });

    it('the master crosses a hidden pair, and the event does not name it', async () => {
      portals.rows.splice(0, 1, towerStairsPo({ hidden: true }));

      await service.cross(ANA_ID, VHARN_ID, LYRA_CROSSES);

      expect(cellOf(LYRA_ID)).toEqual({ col: 12, row: 8 });
      expect(JSON.stringify(publisher.tokensTeleports)).not.toContain(TOWER_STAIRS_ID);
    });

    it('a pair of another grid is PORTAL_NOT_FOUND', async () => {
      portals.rows.splice(0, 1, towerStairsPo({ sceneId: CRYPT_SCENE_ID }));

      await expect(service.cross(ANA_ID, VHARN_ID, LYRA_CROSSES)).rejects.toMatchObject({
        code: 'PORTAL_NOT_FOUND',
      });
      expectNothingDone();
    });

    it('a pair past the plan, on a grid past it too, still crosses', async () => {
      scenes.owners.set(VHARN_ID, planAccount({ plan: 'free' }));
      const olderGrids = Array.from({ length: 10 }, (_, index) => scenePo({ id: `grid-${index}` }));
      scenes.rows.unshift(...olderGrids);
      portals.sceneRanks.set(VHARN_SCENE_ID, 10);
      portals.rows.splice(0, 1, ...towerStairsOn(VHARN_SCENE_ID, 6));

      await service.cross(BIA_ID, VHARN_ID, { portalId: 'portal-6', tokenIds: [LYRA_ID] });

      expect(cellOf(LYRA_ID)).toEqual({ col: 12, row: 8 });
    });
  });

  describe('where they land', () => {
    it('the master lands on this side of a wall beside the exit, never past it', async () => {
      standAt(BRAM_ID, 12, 8);
      // Along x = 13, the whole height: (13, 8) would be the nearest free cell.
      const box = { x: '13.00', y: '0.00', width: '0.00', height: '12.00' };
      const points: [number, number][] = [
        [0, 0],
        [0, 12],
      ];
      walls.rows.push(northWallPo({ ...box, points }));

      await service.cross(ANA_ID, VHARN_ID, LYRA_CROSSES);

      expect(cellOf(LYRA_ID)).toEqual({ col: 12, row: 9 });
    });

    it('a wall between the two ends does not stop a player', async () => {
      const box = { x: '8.00', y: '0.00', width: '0.00', height: '12.00' };
      const points: [number, number][] = [
        [0, 0],
        [0, 12],
      ];
      walls.rows.push(northWallPo({ ...box, points }));

      await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES);

      expect(cellOf(LYRA_ID)).toEqual({ col: 12, row: 8 });
    });

    it('three tokens and room for two: nobody moves, no version, nothing published', async () => {
      roomForTwoAtTheExit();
      standAt(BRAM_ID, 4, 4);
      tokens.rows.push(lyraRow({ token: lyraPo({ id: KAEL_ID, col: 3, row: 4 }) }));
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LYRA_ID, BRAM_ID, KAEL_ID] };

      await expect(service.cross(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'NO_FREE_CELLS',
        missing: 1,
      });
      expect(cellOf(LYRA_ID)).toEqual({ col: 3, row: 4 });
      expect(scenes.rows.find(({ id }) => id === VHARN_SCENE_ID)?.version).toBe(4);
      expectNothingDone();
    });
  });

  describe('patrols', () => {
    // 2.5 s into the 2×2 square from (0, 0), at 1 cell/s: it is on (2, 0), looking right.
    function patrolling(tokenId: string): void {
      const startedAt = new Date(NOW.getTime() - 2500);
      tokens.store(tokenId, (row) => ({
        ...row,
        token: { ...row.token, col: 0, row: 0 },
        patrol: squarePatrolPo({ tokenId, startedAt }),
      }));
    }

    function stairsAt(aCol: number, aRow: number): void {
      portals.rows.splice(0, 1, towerStairsPo({ aCol, aRow, aWidth: 1 }));
    }

    it('a patrolling token crosses from where it is now, paused, and the pause goes in the event', async () => {
      patrolling(LYRA_ID);
      stairsAt(2, 0);

      await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES);

      const pause = { tokenId: LYRA_ID, col: 12, row: 8, facing: 0, step: 2 };
      expect(publisher.tokensTeleports).toEqual([
        { ...base, moves: [{ tokenId: LYRA_ID, col: 12, row: 8 }], patrolPauses: [pause] },
      ]);
      expect(tokens.rowOf(LYRA_ID).patrol).toMatchObject({ step: 2, startedAt: null });
    });

    it('where the patrol started is not where the token stands: NOT_ON_PORTAL', async () => {
      patrolling(LYRA_ID);
      stairsAt(0, 0);

      await expect(service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES)).rejects.toMatchObject({
        code: 'NOT_ON_PORTAL',
      });
    });

    it('a patrol passing over the exit takes the cell it is on now', async () => {
      patrolling(BRAM_ID);
      const exit = { bCol: 2, bRow: 0, bWidth: 1, bHeight: 1 };
      portals.rows.splice(0, 1, towerStairsPo(exit));

      await service.cross(BIA_ID, VHARN_ID, LYRA_CROSSES);

      expect(cellOf(LYRA_ID)).toEqual({ col: 3, row: 0 });
      expect(tokens.rowOf(BRAM_ID).patrol?.startedAt).not.toBeNull();
    });
  });

  describe('hidden tokens', () => {
    beforeEach(() => {
      tokens.rows.push(loboRow());
    });

    const wolfMove = { tokenId: LOBO_ID, col: 12, row: 8 };

    it('only the masters and its controller get the new cell; the rest get none of it', async () => {
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LOBO_ID] };

      await service.cross(ANA_ID, VHARN_ID, command);

      const event = { ...base, moves: [wolfMove] };
      expect(publisher.veilOf('tokensTeleported')).toEqual([
        { audience: { kind: 'masters' }, event },
        { audience: { kind: 'controller', userId: BIA_ID }, event },
        { audience: { kind: 'rest', controllerIds: [BIA_ID] }, event: null },
      ]);
    });

    it('with a visible one, the rest get the visible move alone', async () => {
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LOBO_ID, LYRA_ID] };

      await service.cross(ANA_ID, VHARN_ID, command);

      const rest = publisher
        .veilOf('tokensTeleported')
        ?.find(({ audience }) => audience.kind === 'rest');
      expect(rest?.event).toEqual({
        ...base,
        moves: [{ tokenId: LYRA_ID, ...cellOf(LYRA_ID) }],
      });
    });

    it('the pause of a hidden patrol is cut from who does not see the token', async () => {
      const startedAt = new Date(NOW.getTime() - 500);
      const path: [number, number][] = [
        [3, 4],
        [5, 4],
      ];
      tokens.store(LOBO_ID, (row) => ({
        ...row,
        patrol: squarePatrolPo({ tokenId: LOBO_ID, startedAt, path }),
      }));
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LOBO_ID, LYRA_ID] };

      await service.cross(ANA_ID, VHARN_ID, command);

      expect(publisher.tokensTeleports[0]?.patrolPauses).toHaveLength(1);
      const cuts = publisher.veilOf('tokensTeleported') ?? [];
      const rest = cuts.find(({ audience }) => audience.kind === 'rest');
      expect(JSON.stringify(rest)).not.toContain(LOBO_ID);
    });

    it('its torch shines at the exit for who only sees the light', async () => {
      const command = { portalId: TOWER_STAIRS_ID, tokenIds: [LOBO_ID] };

      await service.cross(ANA_ID, VHARN_ID, command);

      // The Lobo is 2×2: from (12, 8) its center is (13, 9).
      const torch = { x: 13, y: 9, bright: 4, dim: 4, color: 'torch', facing: 0, angle: 360 };
      expect(publisher.veiledLightsChanges).toEqual([
        {
          campaignId: VHARN_ID,
          sceneId: VHARN_SCENE_ID,
          at: NOW.toISOString(),
          cuts: [{ audience: { kind: 'rest', controllerIds: [BIA_ID] }, lights: [torch] }],
        },
      ]);
    });
  });
});
