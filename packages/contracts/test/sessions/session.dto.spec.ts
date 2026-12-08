import { describe, expect, it } from 'vitest';
import {
  sessionActivityCommandDto,
  sessionCampaignDeletedDto,
  sessionCampaignUpdatedDto,
  sessionCommandDto,
  sessionJoinAckDto,
  sessionMemberActivityDto,
  sessionMemberDto,
  sessionRemovedFromTableDto,
} from '../../src/sessions/session.dto';
import { PLAN_LIMITS } from '../../src/plans/plan-limits';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';
const CAMPAIGN_ID = '3b9c1a7e-5d2f-4e8a-b6c4-1f0e9d8c7b6a';
const STATE = { campaignId: CAMPAIGN_ID, version: 1, members: [], at: '2026-10-15T12:00:00.000Z' };
const ERROR = { code: 'CAMPAIGN_NOT_FOUND', message: 'Essa mesa não existe.' };

function commandIssuePathsOf(input: unknown): string[] {
  const result = sessionCommandDto.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => [...issue.path, ...keysOf(issue)].join('.'));
}

function keysOf(issue: object): string[] {
  return 'keys' in issue && Array.isArray(issue.keys) ? issue.keys : [];
}

describe('sessionCommandDto', () => {
  it('a session:join carrying a forged userId is refused on the userId key', () => {
    const forged = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, userId: ACTION_ID };
    expect(commandIssuePathsOf(forged)).toEqual(['userId']);
  });

  it('a session:join carrying a forged role is refused on the role key', () => {
    const forged = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, role: 'master' };
    expect(commandIssuePathsOf(forged)).toEqual(['role']);
  });

  it('an actionId and a campaignId, both uuids, are accepted as sent', () => {
    expect(sessionCommandDto.parse({ actionId: ACTION_ID, campaignId: CAMPAIGN_ID })).toEqual({
      actionId: ACTION_ID,
      campaignId: CAMPAIGN_ID,
    });
  });

  it('a campaignId that is not a uuid is refused on the campaignId path', () => {
    expect(commandIssuePathsOf({ actionId: ACTION_ID, campaignId: 'vharn' })).toEqual([
      'campaignId',
    ]);
  });
});

describe('sessionJoinAckDto', () => {
  it('a successful ack carries the session state', () => {
    expect(sessionJoinAckDto.parse({ ok: true, state: STATE })).toEqual({ ok: true, state: STATE });
  });

  it('a failed ack carries the api error', () => {
    expect(sessionJoinAckDto.parse({ ok: false, error: ERROR })).toEqual({
      ok: false,
      error: ERROR,
    });
  });

  it('a successful ack carrying an error instead of the state is refused', () => {
    expect(sessionJoinAckDto.safeParse({ ok: true, error: ERROR }).success).toBe(false);
  });

  it('a snapshot with a negative version is refused', () => {
    const ack = { ok: true, state: { ...STATE, version: -1 } };
    expect(sessionJoinAckDto.safeParse(ack).success).toBe(false);
  });
});

describe('sessionActivityCommandDto', () => {
  it('a command saying the tab went away is accepted as sent', () => {
    const command = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, away: true };

    expect(sessionActivityCommandDto.parse(command)).toEqual(command);
  });

  it('a command carrying a forged userId is refused (who asks comes from the connection, §7.3)', () => {
    const forged = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, away: true, userId: ACTION_ID };

    expect(sessionActivityCommandDto.safeParse(forged).success).toBe(false);
  });

  it('a command without away is refused', () => {
    const command = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID };

    expect(sessionActivityCommandDto.safeParse(command).success).toBe(false);
  });
});

describe('sessionMemberActivityDto', () => {
  it('coming back is an event with awaySince null', () => {
    const event = {
      campaignId: CAMPAIGN_ID,
      version: 4,
      userId: ACTION_ID,
      awaySince: null,
      at: '2026-10-22T12:00:00.000Z',
    };

    expect(sessionMemberActivityDto.parse(event)).toEqual(event);
  });
});

describe('the campaign events', () => {
  const CAMPAIGN = {
    id: CAMPAIGN_ID,
    name: 'Os Sinos de Vharn',
    system: 'D&D 5e',
    status: 'ongoing',
    description: null,
    visibility: 'private',
    ownerId: '9d0c1b2a-3e4f-4a5b-8c6d-7e8f9a0b1c2d',
    masterName: 'Ana',
    memberCount: 2,
    cover: { kind: 'drawn', drawing: 0, tone: 1 },
    photoAssetId: null,
    bannerAssetId: null,
    campaignArt: false,
    contentWarnings: [],
    tags: [],
    playersCreateTokens: false,
    playersDeleteTokens: false,
    playersRollInitiative: true,
    initiativeFormula: '1d20',
    limits: PLAN_LIMITS.narrador,
  } as const;

  it('session:campaignUpdated carries the campaign without what depends on the reader', () => {
    const event = { campaignId: CAMPAIGN_ID, version: 3, campaign: CAMPAIGN, at: STATE.at };
    expect(sessionCampaignUpdatedDto.parse(event)).toEqual(event);
  });

  it("session:campaignUpdated refuses a campaign without the owner's limits", () => {
    const campaign = { ...CAMPAIGN, limits: undefined };
    const event = { campaignId: CAMPAIGN_ID, version: 3, campaign, at: STATE.at };
    expect(sessionCampaignUpdatedDto.safeParse(event).success).toBe(false);
  });

  it('session:campaignUpdated refuses a campaign carrying myRole', () => {
    const campaign = { ...CAMPAIGN, myRole: 'master' };
    const event = { campaignId: CAMPAIGN_ID, version: 3, campaign, at: STATE.at };
    expect(sessionCampaignUpdatedDto.safeParse(event).success).toBe(false);
  });

  it('session:campaignDeleted carries only the campaign and the moment', () => {
    const event = { campaignId: CAMPAIGN_ID, at: STATE.at };
    expect(sessionCampaignDeletedDto.parse(event)).toEqual(event);
  });

  it('session:removedFromTable carries only the campaign and the moment', () => {
    const event = { campaignId: CAMPAIGN_ID, at: STATE.at };
    expect(sessionRemovedFromTableDto.parse(event)).toEqual(event);
  });

  it('session:removedFromTable refuses a forged userId', () => {
    const event = { campaignId: CAMPAIGN_ID, at: STATE.at, userId: ACTION_ID };
    expect(sessionRemovedFromTableDto.safeParse(event).success).toBe(false);
  });
});

describe('sessionMemberDto', () => {
  const ROOT = {
    userId: ACTION_ID,
    name: 'Root',
    username: 'root',
    color: 'rose',
    avatarId: null,
    bannerId: null,
    bio: null,
    role: 'master',
    juggernaut: true,
    plan: 'amigo_do_dono',
    admin: true,
    lorkariumOwner: false,
    online: true,
    awaySince: null,
  } as const;

  it('carries whether the member is a juggernaut', () => {
    expect(sessionMemberDto.parse(ROOT)).toEqual(ROOT);
  });

  it('refuses a member without the plan seals or with a plan outside the grid', () => {
    expect(sessionMemberDto.safeParse({ ...ROOT, plan: undefined }).success).toBe(false);
    expect(sessionMemberDto.safeParse({ ...ROOT, plan: 'pro' }).success).toBe(false);
  });

  it('refuses a member that does not say whether they are a global admin', () => {
    expect(sessionMemberDto.safeParse({ ...ROOT, admin: undefined }).success).toBe(false);
    const withoutOwner = { ...ROOT, lorkariumOwner: undefined };
    expect(sessionMemberDto.safeParse(withoutOwner).success).toBe(false);
  });

  it('refuses a member that does not say whether they are a juggernaut', () => {
    const withoutMode = { ...ROOT, juggernaut: undefined };
    expect(sessionMemberDto.safeParse(withoutMode).success).toBe(false);
  });
});
