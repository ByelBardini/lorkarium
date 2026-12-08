import { describe, expect, it } from 'vitest';
import { CampaignAccessBo } from '../../../src/modules/campaigns/campaign-access.bo';
import { CampaignSettingsBo } from '../../../src/modules/campaigns/campaign-settings.bo';
import { ANA_ID } from '../../support/auth-factories';
import { VHARN_ID } from '../../support/campaigns-factories';

const COVER_ID = '7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a';

type Powers = Readonly<{ owner: boolean; juggernaut: boolean }>;

const OWNER: Powers = { owner: true, juggernaut: false };
const CO_MASTER: Powers = { owner: false, juggernaut: false };
const JUGGERNAUT: Powers = { owner: false, juggernaut: true };

// Ana by default, the owner of Vharn; `powers` turns her into a co-master or a juggernaut.
function settingsOf(
  role: 'master' | 'player' | null,
  atTable = true,
  powers: Powers = OWNER,
): CampaignSettingsBo {
  return new CampaignSettingsBo(
    new CampaignAccessBo({ campaignId: VHARN_ID, userId: ANA_ID, role }),
    atTable,
    powers,
  );
}

describe('CampaignSettingsBo.requireMasterAtTable', () => {
  it('lets the master with the table open through', () => {
    expect(() => settingsOf('master').requireMasterAtTable('delete the campaign')).not.toThrow();
  });

  it('refuses the master without the table open with CAMPAIGN_NOT_OPEN citing the table, the user and the action', () => {
    expect(() => settingsOf('master', false).requireMasterAtTable('delete the campaign')).toThrow(
      expect.objectContaining({
        code: 'CAMPAIGN_NOT_OPEN',
        message: expect.stringMatching(new RegExp(`${ANA_ID}.*delete the campaign.*${VHARN_ID}`)),
      }),
    );
  });

  it('a player away from the table still gets FORBIDDEN, not CAMPAIGN_NOT_OPEN', () => {
    expect(() => settingsOf('player', false).requireMasterAtTable('delete the campaign')).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('someone outside the table and away from it still gets CAMPAIGN_NOT_FOUND', () => {
    expect(() => settingsOf(null, false).requireMasterAtTable('delete the campaign')).toThrow(
      expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
    );
  });

  it('refuses a player with FORBIDDEN citing the table, the user and the action', () => {
    expect(() => settingsOf('player').requireMasterAtTable('delete the campaign')).toThrow(
      expect.objectContaining({
        code: 'FORBIDDEN',
        message: expect.stringMatching(new RegExp(`${ANA_ID}.*delete the campaign.*${VHARN_ID}`)),
      }),
    );
  });

  it('refuses someone outside the table with CAMPAIGN_NOT_FOUND, not FORBIDDEN', () => {
    expect(() => settingsOf(null).requireMasterAtTable('delete the campaign')).toThrow(
      expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
    );
  });
});

describe('CampaignSettingsBo.requireOwnerPowersAtTable (deleting the campaign)', () => {
  const DELETE = 'delete the campaign';

  it.each([
    ['the owner', OWNER],
    ['a juggernaut', JUGGERNAUT],
  ])('%s with the table open may delete it', (_who, powers) => {
    expect(settingsOf('master', true, powers).requireOwnerPowersAtTable(DELETE)).toBeUndefined();
  });

  it('a co-master with the table open is FORBIDDEN citing her, the action and owner powers', () => {
    expect(() => settingsOf('master', true, CO_MASTER).requireOwnerPowersAtTable(DELETE)).toThrow(
      expect.objectContaining({
        code: 'FORBIDDEN',
        message: expect.stringMatching(
          new RegExp(`${ANA_ID}.*${DELETE}.*${VHARN_ID}.*owner powers`),
        ),
      }),
    );
  });

  it('a co-master with the table open still edits and hands out a new code', () => {
    const coMaster = settingsOf('master', true, CO_MASTER);
    expect(coMaster.requireMasterAtTable('change the campaign settings')).toBeUndefined();
    expect(coMaster.requireMasterAtTable('generate another join code')).toBeUndefined();
  });

  it('the owner away from the table is CAMPAIGN_NOT_OPEN', () => {
    expect(() => settingsOf('master', false).requireOwnerPowersAtTable(DELETE)).toThrow(
      expect.objectContaining({ code: 'CAMPAIGN_NOT_OPEN' }),
    );
  });

  it('a player is FORBIDDEN citing the master role, and a stranger CAMPAIGN_NOT_FOUND', () => {
    expect(() => settingsOf('player').requireOwnerPowersAtTable(DELETE)).toThrow(
      expect.objectContaining({
        code: 'FORBIDDEN',
        message: expect.stringContaining('the master role'),
      }),
    );
    expect(() => settingsOf(null).requireOwnerPowersAtTable(DELETE)).toThrow(
      expect.objectContaining({ code: 'CAMPAIGN_NOT_FOUND' }),
    );
  });
});

describe('CampaignSettingsBo.passwordChange', () => {
  it('an absent password keeps the current one', () => {
    expect(settingsOf('master').passwordChange(undefined)).toEqual({ kind: 'keep' });
  });

  it('a null password removes it', () => {
    expect(settingsOf('master').passwordChange(null)).toEqual({ kind: 'remove' });
  });

  it('a text replaces it', () => {
    expect(settingsOf('master').passwordChange('sino')).toEqual({
      kind: 'replace',
      password: 'sino',
    });
  });
});

describe('CampaignSettingsBo.requireCampaignImage', () => {
  it.each([
    ['photo', 'campaign_photo'],
    ['cover', 'cover'],
    ['banner', 'campaign_banner'],
  ] as const)('a %s from a %s asset of this table passes', (slot, purpose) => {
    const check = () =>
      settingsOf('master').requireCampaignImage(slot, { assetId: COVER_ID, purpose });
    expect(check).not.toThrow();
  });

  it('a cover asset used as the banner is refused citing the asset, the slot and the purpose expected', () => {
    const check = () =>
      settingsOf('master').requireCampaignImage('banner', { assetId: COVER_ID, purpose: 'cover' });
    expect(check).toThrow(
      expect.objectContaining({
        code: 'INVALID_BODY',
        message: expect.stringMatching(
          new RegExp(
            `banner asset ${COVER_ID} of campaign ${VHARN_ID}.*purpose cover.*expected campaign_banner`,
          ),
        ),
      }),
    );
  });

  it('a campaign photo used as the cover is refused with INVALID_BODY', () => {
    const check = () =>
      settingsOf('master').requireCampaignImage('cover', {
        assetId: COVER_ID,
        purpose: 'campaign_photo',
      });
    expect(check).toThrow(
      expect.objectContaining({
        code: 'INVALID_BODY',
        message: expect.stringContaining('expected cover'),
      }),
    );
  });

  it('an asset of this table sent for a token is refused as the photo', () => {
    const check = () =>
      settingsOf('master').requireCampaignImage('photo', { assetId: COVER_ID, purpose: 'token' });
    expect(check).toThrow(expect.objectContaining({ code: 'INVALID_BODY' }));
  });

  it('an asset that is not of this table is refused with INVALID_BODY', () => {
    const check = () =>
      settingsOf('master').requireCampaignImage('photo', { assetId: COVER_ID, purpose: null });
    expect(check).toThrow(
      expect.objectContaining({
        code: 'INVALID_BODY',
        message: expect.stringContaining('no asset of this campaign'),
      }),
    );
  });
});

describe('CampaignSettingsBo.checkedInitiativeFormula', () => {
  it('a readable formula of numbered dice and numbers comes back trimmed', () => {
    expect(settingsOf('master').checkedInitiativeFormula(' 1d20+2 ')).toBe('1d20+2');
  });

  it('an absent formula stays absent, so the stored one is kept', () => {
    expect(settingsOf('master').checkedInitiativeFormula(undefined)).toBeUndefined();
  });

  it('an unreadable formula is refused with INVALID_BODY citing the table, the formula and the position', () => {
    expect(() => settingsOf('master').checkedInitiativeFormula('2d')).toThrow(
      expect.objectContaining({
        code: 'INVALID_BODY',
        message: expect.stringMatching(new RegExp(`campaign ${VHARN_ID}.*'2d'.*position 2`)),
      }),
    );
  });

  it('the public text of the refusal is the domain message under the initiativeFormula path', () => {
    expect(() => settingsOf('master').checkedInitiativeFormula('2d')).toThrow(
      expect.objectContaining({
        publicMessage: expect.stringMatching(
          /^initiativeFormula: Initiative formula '2d'.*position 2/,
        ),
      }),
    );
  });

  it('a formula with a table die is refused with INVALID_BODY: the total must be a number', () => {
    expect(() => settingsOf('master').checkedInitiativeFormula('1dF')).toThrow(
      expect.objectContaining({
        code: 'INVALID_BODY',
        message: expect.stringContaining("'1dF' uses a table die"),
      }),
    );
  });
});
