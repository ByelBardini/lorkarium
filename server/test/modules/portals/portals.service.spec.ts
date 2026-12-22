import { beforeEach, describe, expect, it } from 'vitest';
import { PortalsService } from '../../../src/modules/portals/portals.service';
import { AssetsDaoFake } from '../../support/assets-fakes';
import { LYRA_PORTRAIT_ID, QUELM_MAP_ID, lyraPortraitPo } from '../../support/assets-factories';
import { ANA_ID } from '../../support/auth-factories';
import { ClockFake } from '../../support/auth-fakes';
import {
  BIA_ID,
  CAIO_ID,
  DUDA_ID,
  QUELM_ID,
  VHARN_ID,
  campaignMemberPo,
} from '../../support/campaigns-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import { planAccount } from '../../support/plan-account-fakes';
import {
  TOWER_STAIRS_ID,
  towerStairs,
  towerStairsOn,
  towerStairsPo,
} from '../../support/portals-factories';
import { PortalTransactionRunnerFake, PortalsDaoFake } from '../../support/portals-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { BoardPublisherFake, ScenesDaoFake } from '../../support/scenes-fakes';

const NOW = new Date('2026-12-22T21:00:00Z');
const CRYPT_SCENE_ID = 'cripta-scene';
const CRYPT_PORTAL_ID = 'cripta-portal';
const TRAPDOOR = towerStairs({ name: 'Alçapão', color: 'moss' });

describe('PortalsService', () => {
  let scenes: ScenesDaoFake;
  let portals: PortalsDaoFake;
  let publisher: BoardPublisherFake;
  let service: PortalsService;

  beforeEach(() => {
    // Caio is the co-master: the same role as Ana, without owning the table.
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: DUDA_ID, role: 'spectator' }),
    ]);
    scenes = new ScenesDaoFake([
      scenePo({ version: 4 }),
      scenePo({ id: CRYPT_SCENE_ID, name: 'Cripta', version: 8 }),
    ]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    portals = new PortalsDaoFake(scenes.journal, [
      towerStairsPo(),
      towerStairsPo({ id: CRYPT_PORTAL_ID, sceneId: CRYPT_SCENE_ID }),
    ]);
    publisher = new BoardPublisherFake(scenes.journal);
    const assets = new AssetsDaoFake(
      [],
      [lyraPortraitPo(), lyraPortraitPo({ id: QUELM_MAP_ID, campaignId: QUELM_ID })],
    );
    service = new PortalsService({
      members,
      transaction: new PortalTransactionRunnerFake(scenes, portals, assets).run,
      publisher,
      clock: new ClockFake(NOW),
      limit: 20,
    });
  });

  const base = { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, version: 5, at: NOW.toISOString() };

  function rowOf(portalId: string) {
    return portals.rows.find(({ id }) => id === portalId);
  }

  function onPlan(plan: 'free' | 'narrador' | 'lenda', stored: number): void {
    scenes.owners.set(VHARN_ID, planAccount({ plan }));
    portals.rows.splice(0, portals.rows.length, ...towerStairsOn(VHARN_SCENE_ID, stored));
  }

  function withImage(imageAssetId: string) {
    const { b } = towerStairs();
    return towerStairs({ b: { ...b, imageAssetId } });
  }

  function expectNothingDone(): void {
    expect(scenes.journal).not.toContain('save');
    expect(scenes.journal).not.toContain('bump');
    expect(publisher.portalChanges).toEqual([]);
  }

  describe('create', () => {
    it.each([
      ['Ana, the owner,', ANA_ID],
      ['Caio, the co-master,', CAIO_ID],
    ])('%s saves the pair in one version and publishes after the commit', async (_who, userId) => {
      const created = await service.create(userId, VHARN_ID, { portal: TRAPDOOR, hidden: false });

      expect(created).toEqual({ version: 5, createdIds: ['portal-3'] });
      expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
      expect(publisher.portalChanges).toEqual([
        {
          kind: 'created',
          event: { ...base, portal: { ...TRAPDOOR, id: 'portal-3', hidden: false } },
        },
      ]);
    });

    it('a pair created hidden is saved and published hidden', async () => {
      await service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: true });

      expect(rowOf('portal-3')).toMatchObject({ hidden: true, name: 'Alçapão' });
      expect(publisher.portalChanges[0]).toMatchObject({ event: { portal: { hidden: true } } });
    });

    it('goes to the grid the command names', async () => {
      const command = { sceneId: CRYPT_SCENE_ID, portal: TRAPDOOR, hidden: false };

      expect(await service.create(ANA_ID, VHARN_ID, command)).toMatchObject({ version: 9 });
      expect(rowOf('portal-3')?.sceneId).toBe(CRYPT_SCENE_ID);
      expect(publisher.portalChanges[0]?.event.sceneId).toBe(CRYPT_SCENE_ID);
    });

    it('an end past the edge is OUT_OF_SCENE and nothing is saved', async () => {
      const { b } = towerStairs();
      const portal = towerStairs({ b: { ...b, col: 20 } });

      await expect(
        service.create(ANA_ID, VHARN_ID, { portal, hidden: false }),
      ).rejects.toMatchObject({ code: 'OUT_OF_SCENE' });
      expectNothingDone();
    });

    it('an image of the table passes and one of Quelm is ASSET_NOT_FOUND', async () => {
      await service.create(ANA_ID, VHARN_ID, {
        portal: withImage(LYRA_PORTRAIT_ID),
        hidden: false,
      });
      expect(rowOf('portal-3')?.bImageAssetId).toBe(LYRA_PORTRAIT_ID);

      const foreign = { portal: withImage(QUELM_MAP_ID), hidden: false };
      await expect(service.create(ANA_ID, VHARN_ID, foreign)).rejects.toMatchObject({
        code: 'ASSET_NOT_FOUND',
        assetId: QUELM_MAP_ID,
      });
      expect(portals.rows).toHaveLength(3);
    });

    it('a hex on a plan without custom colors is PLAN_LIMIT customColor', async () => {
      onPlan('free', 0);
      const command = { portal: towerStairs({ color: '#336699' }), hidden: false };

      await expect(service.create(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'PLAN_LIMIT',
        resource: 'customColor',
      });
      expectNothingDone();
    });

    it('the 6th pair of a narrador grid is PLAN_LIMIT portals', async () => {
      onPlan('narrador', 5);

      await expect(
        service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: false }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT', resource: 'portals', reason: 'room' });
      expectNothingDone();
    });

    it('the 21st pair of a lenda grid is PORTAL_LIMIT', async () => {
      onPlan('lenda', 20);

      await expect(
        service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: false }),
      ).rejects.toMatchObject({ code: 'PORTAL_LIMIT' });
      expectNothingDone();
    });

    it('on a grid past the plan it is PLAN_LIMIT scenes, read only', async () => {
      onPlan('narrador', 0);
      portals.sceneRanks.set(VHARN_SCENE_ID, 15);

      await expect(
        service.create(ANA_ID, VHARN_ID, { portal: TRAPDOOR, hidden: false }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT', resource: 'scenes', reason: 'readOnly' });
      expectNothingDone();
    });
  });

  describe('update', () => {
    it('replaces the whole content, keeps it hidden and publishes after the commit', async () => {
      await portals.setHidden(VHARN_SCENE_ID, TOWER_STAIRS_ID, true);
      scenes.journal.splice(0);

      const version = await service.update(ANA_ID, VHARN_ID, {
        portalId: TOWER_STAIRS_ID,
        portal: TRAPDOOR,
        expect: towerStairs(),
      });

      expect(version).toBe(5);
      expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
      expect(publisher.portalChanges).toEqual([
        {
          kind: 'updated',
          event: { ...base, portal: { ...TRAPDOOR, id: TOWER_STAIRS_ID, hidden: true } },
        },
      ]);
    });

    it('a pair of another grid is PORTAL_NOT_FOUND and stays as it was', async () => {
      const command = { portalId: CRYPT_PORTAL_ID, portal: TRAPDOOR };

      await expect(service.update(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'PORTAL_NOT_FOUND',
      });
      expect(rowOf(CRYPT_PORTAL_ID)?.name).toBe('Escada da torre');
      expectNothingDone();
    });

    it.each([
      ['a stale precondition', { expect: TRAPDOOR }, 'STALE_UNDO'],
      ['an image of Quelm', { portal: withImage(QUELM_MAP_ID) }, 'ASSET_NOT_FOUND'],
      [
        'ends sharing a cell',
        { portal: towerStairs({ b: towerStairs().a }) },
        'PORTAL_ENDS_OVERLAP',
      ],
    ])('%s refuses the edit and nothing is saved', async (_case, change, code) => {
      const command = { portalId: TOWER_STAIRS_ID, portal: TRAPDOOR, ...change };

      await expect(service.update(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({ code });
      expectNothingDone();
    });

    it('past the narrador the 5th pair changes and the 6th is read only', async () => {
      onPlan('narrador', 6);

      await service.update(ANA_ID, VHARN_ID, { portalId: 'portal-5', portal: TRAPDOOR });
      expect(rowOf('portal-5')?.name).toBe('Alçapão');

      await expect(
        service.update(ANA_ID, VHARN_ID, { portalId: 'portal-6', portal: TRAPDOOR }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT', resource: 'portals', reason: 'readOnly' });
      expect(rowOf('portal-6')?.name).toBe('Escada da torre');
    });

    it('on a grid past the plan it is PLAN_LIMIT scenes, read only', async () => {
      onPlan('narrador', 1);
      portals.sceneRanks.set(VHARN_SCENE_ID, 15);

      await expect(
        service.update(ANA_ID, VHARN_ID, { portalId: 'portal-1', portal: TRAPDOOR }),
      ).rejects.toMatchObject({ code: 'PLAN_LIMIT', resource: 'scenes', reason: 'readOnly' });
    });
  });

  describe('setHidden', () => {
    it.each([true, false])('hidden: %s on a pair that is not so changes only that', async (to) => {
      await portals.setHidden(VHARN_SCENE_ID, TOWER_STAIRS_ID, !to);
      scenes.journal.splice(0);

      const command = { portalId: TOWER_STAIRS_ID, hidden: to };

      expect(await service.setHidden(ANA_ID, VHARN_ID, command)).toBe(5);
      expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
      expect(publisher.portalChanges).toEqual([
        {
          kind: 'visibility',
          event: { ...base, portal: { ...towerStairs(), id: TOWER_STAIRS_ID, hidden: to } },
        },
      ]);
    });

    it('a pair already so keeps the version and publishes nothing', async () => {
      const command = { portalId: TOWER_STAIRS_ID, hidden: false };

      expect(await service.setHidden(ANA_ID, VHARN_ID, command)).toBe(4);
      expect(scenes.journal).toEqual(['lock', 'commit']);
      expect(publisher.portalChanges).toEqual([]);
    });

    it('a pair of another grid is PORTAL_NOT_FOUND', async () => {
      const command = { portalId: CRYPT_PORTAL_ID, hidden: true };

      await expect(service.setHidden(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'PORTAL_NOT_FOUND',
      });
      expect(rowOf(CRYPT_PORTAL_ID)?.hidden).toBe(false);
    });
  });

  describe('delete', () => {
    it.each([true, false])('of a pair with hidden: %s tells it to the publisher', async (was) => {
      await portals.setHidden(VHARN_SCENE_ID, TOWER_STAIRS_ID, was);
      scenes.journal.splice(0);

      const command = { portalId: TOWER_STAIRS_ID, expect: towerStairs() };

      expect(await service.delete(ANA_ID, VHARN_ID, command)).toBe(5);
      expect(rowOf(TOWER_STAIRS_ID)).toBeUndefined();
      expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
      expect(publisher.portalChanges).toEqual([
        { kind: 'deleted', event: { ...base, portalId: TOWER_STAIRS_ID }, wasHidden: was },
      ]);
    });

    it('a stale precondition is STALE_UNDO and the pair stays', async () => {
      const command = { portalId: TOWER_STAIRS_ID, expect: TRAPDOOR };

      await expect(service.delete(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'STALE_UNDO',
      });
      expect(rowOf(TOWER_STAIRS_ID)).toBeDefined();
      expectNothingDone();
    });

    it('a pair of another grid is PORTAL_NOT_FOUND and stays', async () => {
      const command = { portalId: CRYPT_PORTAL_ID };

      await expect(service.delete(ANA_ID, VHARN_ID, command)).rejects.toMatchObject({
        code: 'PORTAL_NOT_FOUND',
      });
      expect(rowOf(CRYPT_PORTAL_ID)).toBeDefined();
    });
  });

  it('past the plan, on a grid past it too, hiding, showing and deleting pass', async () => {
    onPlan('free', 1);
    portals.sceneRanks.set(VHARN_SCENE_ID, 3);
    const portalId = 'portal-1';

    expect(await service.setHidden(ANA_ID, VHARN_ID, { portalId, hidden: true })).toBe(5);
    expect(await service.setHidden(ANA_ID, VHARN_ID, { portalId, hidden: false })).toBe(6);
    expect(await service.delete(ANA_ID, VHARN_ID, { portalId })).toBe(7);
  });

  const portalId = TOWER_STAIRS_ID;
  const commands: Array<[string, (portalsOf: PortalsService, userId: string) => Promise<unknown>]> =
    [
      ['create', (s, user) => s.create(user, VHARN_ID, { portal: TRAPDOOR, hidden: false })],
      ['update', (s, user) => s.update(user, VHARN_ID, { portalId, portal: TRAPDOOR })],
      ['setHidden', (s, user) => s.setHidden(user, VHARN_ID, { portalId, hidden: true })],
      ['delete', (s, user) => s.delete(user, VHARN_ID, { portalId })],
    ];

  it.each(commands)(
    '%s by a player or a spectator is FORBIDDEN before the lock',
    async (_n, run) => {
      for (const userId of [BIA_ID, DUDA_ID])
        await expect(run(service, userId)).rejects.toMatchObject({ code: 'FORBIDDEN' });

      expect(scenes.journal).toEqual([]);
      expect(publisher.portalChanges).toEqual([]);
    },
  );
});
