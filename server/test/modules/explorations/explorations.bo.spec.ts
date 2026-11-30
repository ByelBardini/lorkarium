import { describe, expect, it } from 'vitest';
import {
  CampaignAccessBo,
  type CampaignRole,
} from '../../../src/modules/campaigns/campaign-access.bo';
import {
  ExplorationRulesBo,
  type ExploredGrid,
} from '../../../src/modules/explorations/explorations.bo';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, CAIO_ID, VHARN_ID } from '../../support/campaigns-factories';
import { VHARN_SCENE_ID } from '../../support/scenes-factories';

const DARK_GRID: ExploredGrid = { id: VHARN_SCENE_ID, visionMode: 'dark', rememberExplored: true };

function rulesOf(userId: string, role: CampaignRole | null): ExplorationRulesBo {
  return new ExplorationRulesBo(new CampaignAccessBo({ campaignId: VHARN_ID, userId, role }));
}

describe('ExplorationRulesBo', () => {
  describe('requireExplorer', () => {
    it('lets Bia, a player, explore a dark grid that remembers', () => {
      expect(rulesOf(BIA_ID, 'player').requireExplorer(DARK_GRID)).toBeUndefined();
    });

    it('lets a player explore a daylight grid that remembers', () => {
      const daylight = { ...DARK_GRID, visionMode: 'daylight' } as const;
      expect(rulesOf(BIA_ID, 'player').requireExplorer(daylight)).toBeUndefined();
    });

    it('refuses Ana, the master, with FORBIDDEN: the master sees everything already', () => {
      expect(() => rulesOf(ANA_ID, 'master').requireExplorer(DARK_GRID)).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN', action: 'explore as master or spectator' }),
      );
    });

    it('refuses a spectator with FORBIDDEN', () => {
      expect(() => rulesOf(CAIO_ID, 'spectator').requireExplorer(DARK_GRID)).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });

    it('refuses someone outside the table with CAMPAIGN_NOT_FOUND', () => {
      expect(() => rulesOf(CAIO_ID, null).requireExplorer(DARK_GRID)).toThrow(
        expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
      );
    });

    it('refuses a grid with the vision off with EXPLORATION_OFF citing the mode', () => {
      const off = { ...DARK_GRID, visionMode: 'off' } as const;
      expect(() => rulesOf(BIA_ID, 'player').requireExplorer(off)).toThrow(
        expect.objectContaining({
          code: 'EXPLORATION_OFF',
          message: expect.stringContaining('vision off'),
        }),
      );
    });

    it('refuses a grid whose master turned remember off with EXPLORATION_OFF', () => {
      const forgetful = { ...DARK_GRID, rememberExplored: false };
      expect(() => rulesOf(BIA_ID, 'player').requireExplorer(forgetful)).toThrow(
        expect.objectContaining({
          code: 'EXPLORATION_OFF',
          message: expect.stringContaining('remember false'),
        }),
      );
    });
  });

  describe('requireEraser', () => {
    it('lets a co-master (master role, not the owner) erase', () => {
      expect(rulesOf(CAIO_ID, 'master').requireEraser()).toBeUndefined();
    });

    it('refuses Bia, a player, with FORBIDDEN', () => {
      expect(() => rulesOf(BIA_ID, 'player').requireEraser()).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN', required: 'the master role' }),
      );
    });

    it('refuses a spectator with FORBIDDEN', () => {
      expect(() => rulesOf(CAIO_ID, 'spectator').requireEraser()).toThrow(
        expect.objectContaining({ code: 'FORBIDDEN' }),
      );
    });
  });

  describe('requireErasedPlayer', () => {
    it('accepts a player of the table', () => {
      expect(rulesOf(ANA_ID, 'master').requireErasedPlayer(BIA_ID, 'player')).toBeUndefined();
    });

    it.each([['master'], ['spectator'], [null]] as const)(
      'refuses a seat of %s with PLAYER_NOT_FOUND citing the id',
      (role) => {
        expect(() => rulesOf(ANA_ID, 'master').requireErasedPlayer(CAIO_ID, role)).toThrow(
          expect.objectContaining({
            code: 'PLAYER_NOT_FOUND',
            message: expect.stringContaining(CAIO_ID),
          }),
        );
      },
    );
  });
});
