import { EXPLORED_RUNS_MAX, type ExploredRunDto } from '@lorkarium/contracts';
import { exploredMapOf, mapWithRuns } from '@lorkarium/game-core';
import { beforeEach, describe, expect, it } from 'vitest';
import { toExplorationPo } from '../../../src/modules/explorations/explorations.mapper';
import { ExplorationsService } from '../../../src/modules/explorations/explorations.service';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import {
  BIA_ID,
  CAIO_ID,
  DUDA_ID,
  QUELM_ID,
  VHARN_ID,
  campaignMemberPo,
} from '../../support/campaigns-factories';
import { ExplorationTransactionFake, ExplorationsDaoFake } from '../../support/explorations-fakes';
import { FakeExplorationPublisher } from '../../support/fake-exploration-publisher';
import { ScenesDaoFake } from '../../support/scenes-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';

const CRYPT_ID = 'c1a2b3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const QUELM_SCENE_ID = 'f0e1d2c3-b4a5-4968-8776-655443322110';

describe('ExplorationsService', () => {
  let scenes: ScenesDaoFake;
  let explorations: ExplorationsDaoFake;
  let publisher: FakeExplorationPublisher;
  let service: ExplorationsService;

  beforeEach(() => {
    const members = new CampaignMembersDaoFake(
      new CampaignsDaoFake(),
      { [ANA_ID]: 'Ana', [BIA_ID]: 'Bia', [CAIO_ID]: 'Caio', [DUDA_ID]: 'Duda' },
      [
        campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
        campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
        campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'spectator' }),
        campaignMemberPo({ campaignId: VHARN_ID, userId: DUDA_ID, role: 'player' }),
      ],
    );
    scenes = new ScenesDaoFake([
      scenePo({ visionMode: 'dark' }),
      scenePo({ id: CRYPT_ID, visionMode: 'dark', visibility: 'private' }),
      scenePo({ id: QUELM_SCENE_ID, campaignId: QUELM_ID, visionMode: 'dark' }),
    ]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    scenes.activeOf.set(QUELM_ID, QUELM_SCENE_ID);
    explorations = new ExplorationsDaoFake(scenes.journal, scenes);
    publisher = new FakeExplorationPublisher(scenes.journal);
    service = new ExplorationsService({
      members,
      transaction: new ExplorationTransactionFake(scenes, members, explorations).run,
      explorations,
      publisher,
    });
  });

  function savedRunsOf(userId: string, runs: ExploredRunDto[]): void {
    const map = mapWithRuns(exploredMapOf(20, 12), runs);
    explorations.rows.push({
      ...toExplorationPo(VHARN_SCENE_ID, userId, map),
      updatedAt: new Date('2026-11-28T12:00:00Z'),
    });
  }

  describe('explore', () => {
    it("Bia's first exploration saves her map and, after the commit, publishes the strips", async () => {
      await service.explore(BIA_ID, VHARN_ID, { runs: [[0, 0, 4]] });

      expect(scenes.journal).toEqual(['lockExplored', 'saveExplored', 'commit', 'publish']);
      expect(publisher.exploredEvents).toEqual([
        { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, userId: BIA_ID, runs: [[0, 0, 4]] },
      ]);
      expect(await service.exploredOfScene(VHARN_ID, scenePo())).toEqual([
        { userId: BIA_ID, runs: [[0, 0, 4]] },
      ]);
    });

    it('the same strips again write nothing and publish nothing', async () => {
      savedRunsOf(BIA_ID, [[0, 0, 4]]);

      await service.explore(BIA_ID, VHARN_ID, { runs: [[0, 0, 4]] });

      expect(scenes.journal).toEqual(['lockExplored', 'commit']);
      expect(publisher.exploredEvents).toEqual([]);
    });

    it('a strip partly seen publishes only the new part', async () => {
      savedRunsOf(BIA_ID, [[0, 0, 4]]);

      await service.explore(BIA_ID, VHARN_ID, { sceneId: VHARN_SCENE_ID, runs: [[0, 2, 6]] });

      expect(publisher.exploredEvents.map(({ runs }) => runs)).toEqual([[[0, 4, 4]]]);
      expect(await service.exploredOfScene(VHARN_ID, scenePo())).toEqual([
        { userId: BIA_ID, runs: [[0, 0, 8]] },
      ]);
    });

    it("one player's exploration leaves another player's memory alone", async () => {
      savedRunsOf(DUDA_ID, [[1, 0, 2]]);

      await service.explore(BIA_ID, VHARN_ID, { runs: [[0, 0, 4]] });

      expect(await service.exploredOfScene(VHARN_ID, scenePo())).toEqual([
        { userId: DUDA_ID, runs: [[1, 0, 2]] },
        { userId: BIA_ID, runs: [[0, 0, 4]] },
      ]);
    });

    it('strips outside the grid are cut: nothing new, nothing published', async () => {
      await service.explore(BIA_ID, VHARN_ID, { runs: [[48, 0, 4]] });

      expect(publisher.exploredEvents).toEqual([]);
    });

    it(`more than ${EXPLORED_RUNS_MAX} new strips go in two events`, async () => {
      scenes.rows[0] = scenePo({ visionMode: 'dark', widthCells: 100, heightCells: 100 });
      const runs: ExploredRunDto[] = [];
      for (let row = 0; row < 101; row++) {
        for (let start = 0; start < 400; start += 2) runs.push([row, start, 1]);
      }

      await service.explore(BIA_ID, VHARN_ID, { runs });

      const sizes = publisher.exploredEvents.map((event) => event.runs.length);
      expect(sizes).toEqual([EXPLORED_RUNS_MAX, runs.length - EXPLORED_RUNS_MAX]);
    });

    it('Ana, the master, is refused with FORBIDDEN and nothing is saved', async () => {
      await expect(service.explore(ANA_ID, VHARN_ID, { runs: [[0, 0, 4]] })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(explorations.rows).toEqual([]);
      expect(publisher.exploredEvents).toEqual([]);
    });

    it('Caio, a spectator, is refused with FORBIDDEN', async () => {
      await expect(service.explore(CAIO_ID, VHARN_ID, { runs: [[0, 0, 4]] })).rejects.toMatchObject(
        { code: 'FORBIDDEN' },
      );
    });

    it('a grid with the vision off is refused with EXPLORATION_OFF', async () => {
      scenes.rows[0] = scenePo({ visionMode: 'off' });

      await expect(service.explore(BIA_ID, VHARN_ID, { runs: [[0, 0, 4]] })).rejects.toMatchObject({
        code: 'EXPLORATION_OFF',
      });
      expect(explorations.rows).toEqual([]);
    });

    it('a private grid out of the player reach is SCENE_NOT_FOUND', async () => {
      const command = { sceneId: CRYPT_ID, runs: [[0, 0, 4]] satisfies ExploredRunDto[] };

      await expect(service.explore(BIA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'SCENE_NOT_FOUND',
      });
    });

    it('a grid of another table is SCENE_NOT_FOUND', async () => {
      const command = { sceneId: QUELM_SCENE_ID, runs: [[0, 0, 4]] satisfies ExploredRunDto[] };

      await expect(service.explore(BIA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'SCENE_NOT_FOUND',
      });
    });

    it('a failed save publishes nothing', async () => {
      explorations.failing = true;

      await expect(service.explore(BIA_ID, VHARN_ID, { runs: [[0, 0, 4]] })).rejects.toThrow(
        'database down',
      );
      expect(publisher.exploredEvents).toEqual([]);
    });
  });

  describe('reset', () => {
    beforeEach(() => {
      savedRunsOf(BIA_ID, [[0, 0, 4]]);
      savedRunsOf(DUDA_ID, [[1, 0, 4]]);
    });

    it("erasing Bia's memory keeps Duda's and publishes her id after the commit", async () => {
      await service.reset(ANA_ID, VHARN_ID, { userId: BIA_ID });

      expect(scenes.journal).toEqual(['deleteExplored', 'commit', 'publish']);
      expect(publisher.resetEvents).toEqual([
        { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, userId: BIA_ID },
      ]);
      expect(explorations.rows.map(({ userId }) => userId)).toEqual([DUDA_ID]);
    });

    it("erasing everyone's memory publishes null", async () => {
      await service.reset(ANA_ID, VHARN_ID, { sceneId: VHARN_SCENE_ID, userId: null });

      expect(publisher.resetEvents).toEqual([
        { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, userId: null },
      ]);
      expect(explorations.rows).toEqual([]);
    });

    it('the master erases on a private grid too', async () => {
      await service.reset(ANA_ID, VHARN_ID, { sceneId: CRYPT_ID, userId: null });

      expect(publisher.resetEvents).toEqual([
        { campaignId: VHARN_ID, sceneId: CRYPT_ID, userId: null },
      ]);
    });

    it.each([
      ['the spectator Caio', CAIO_ID],
      ['the master Ana', ANA_ID],
    ])('naming %s is PLAYER_NOT_FOUND citing the id', async (_, named) => {
      await expect(service.reset(ANA_ID, VHARN_ID, { userId: named })).rejects.toMatchObject({
        code: 'PLAYER_NOT_FOUND',
        message: expect.stringContaining(named),
      });
      expect(explorations.rows).toHaveLength(2);
    });

    it('Bia, a player, is refused with FORBIDDEN', async () => {
      await expect(service.reset(BIA_ID, VHARN_ID, { userId: null })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(explorations.rows).toHaveLength(2);
    });

    it('a failed erase publishes nothing', async () => {
      explorations.failing = true;

      await expect(service.reset(ANA_ID, VHARN_ID, { userId: null })).rejects.toThrow(
        'database down',
      );
      expect(publisher.resetEvents).toEqual([]);
    });
  });

  describe('exploredOfScene', () => {
    it('crops a memory saved before the grid shrank and leaves out an empty one', async () => {
      savedRunsOf(BIA_ID, [[0, 0, 12]]);
      savedRunsOf(DUDA_ID, [[0, 8, 4]]);

      const read = await service.exploredOfScene(VHARN_ID, scenePo({ widthCells: 2 }));

      expect(read).toEqual([{ userId: BIA_ID, runs: [[0, 0, 8]] }]);
    });

    it('reads nothing of a grid asked under another table', async () => {
      savedRunsOf(BIA_ID, [[0, 0, 4]]);

      expect(await service.exploredOfScene(QUELM_ID, scenePo())).toEqual([]);
    });
  });
});
