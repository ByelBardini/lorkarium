import { describe, expect, it } from 'vitest';
import {
  EXPLORED_RUNS_MAX,
  EXPLORED_SUBCELLS_MAX,
  exploreAckDto,
  exploreCommandDto,
  exploredOfUserDto,
  fogExplorationResetEventDto,
  fogExploredEventDto,
  resetExploredAckDto,
  resetExploredCommandDto,
} from '../../src/board/exploration.dto';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';
const CAMPAIGN_ID = '3b9c1a7e-5d2f-4e8a-b6c4-1f0e9d8c7b6a';
const SCENE_ID = '9c8b7a6d-5e4f-4a3b-9c1d-0e9f8a7b6c5d';
const USER_ID = '6a1d2c3b-4e5f-4a7b-8c9d-0e1f2a3b4c5d';
const EXPLORE = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, sceneId: SCENE_ID };

function explorePathsOf(runs: unknown): string[] {
  const result = exploreCommandDto.safeParse({ ...EXPLORE, runs });
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join('.'));
}

describe('exploreCommandDto', () => {
  it('a fog:explore with one run of four subcells is accepted as sent', () => {
    const command = { ...EXPLORE, runs: [[0, 0, 4]] };
    expect(exploreCommandDto.parse(command)).toEqual(command);
  });

  it('a fog:explore without sceneId is accepted (the group grid)', () => {
    const command = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, runs: [[1, 2, 3]] };
    expect(exploreCommandDto.parse(command)).toEqual(command);
  });

  it('the last row and a run across the whole width are accepted', () => {
    expect(explorePathsOf([[EXPLORED_SUBCELLS_MAX - 1, 0, EXPLORED_SUBCELLS_MAX]])).toEqual([]);
  });

  it('row 400 is refused on the row of that run', () => {
    expect(explorePathsOf([[EXPLORED_SUBCELLS_MAX, 0, 1]])).toEqual(['runs.0.0']);
  });

  it('start 400 is refused on the start of that run', () => {
    expect(explorePathsOf([[0, EXPLORED_SUBCELLS_MAX, 1]])).toEqual(['runs.0.1']);
  });

  it.each([0, EXPLORED_SUBCELLS_MAX + 1, 1.5])('length %s is refused on the length', (length) => {
    expect(explorePathsOf([[0, 0, length]])).toEqual(['runs.0.2']);
  });

  it('a negative row is refused on the row', () => {
    expect(explorePathsOf([[-1, 0, 1]])).toEqual(['runs.0.0']);
  });

  it('a run with a fourth number is refused', () => {
    expect(explorePathsOf([[0, 0, 1, 2]])).not.toEqual([]);
  });

  it('an empty runs list is refused on runs', () => {
    expect(explorePathsOf([])).toEqual(['runs']);
  });

  it('the ceiling of runs is accepted and one more is refused on runs', () => {
    const atCeiling = Array.from({ length: EXPLORED_RUNS_MAX }, () => [0, 0, 1]);
    expect(explorePathsOf(atCeiling)).toEqual([]);
    expect(explorePathsOf([...atCeiling, [0, 0, 1]])).toEqual(['runs']);
  });

  it('a userId in the command is refused (the author comes from the connection)', () => {
    const forged = { ...EXPLORE, runs: [[0, 0, 4]], userId: USER_ID };
    expect(exploreCommandDto.safeParse(forged).success).toBe(false);
  });

  it('the ack is a bare ok, without version', () => {
    expect(exploreAckDto.parse({ ok: true })).toEqual({ ok: true });
    expect(exploreAckDto.safeParse({ ok: true, version: 1 }).success).toBe(false);
  });
});

describe('resetExploredCommandDto', () => {
  it.each([null, USER_ID])('a reset for userId %s is accepted as sent', (userId) => {
    const command = { ...EXPLORE, userId };
    expect(resetExploredCommandDto.parse(command)).toEqual(command);
  });

  it('a reset without userId is refused on userId (all players is an explicit null)', () => {
    const result = resetExploredCommandDto.safeParse(EXPLORE);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['userId']);
  });

  it('a reset with an extra field is refused', () => {
    const extra = { ...EXPLORE, userId: null, everyone: true };
    expect(resetExploredCommandDto.safeParse(extra).success).toBe(false);
  });

  it('the ack is a bare ok, without version', () => {
    expect(resetExploredAckDto.safeParse({ ok: true, version: 1 }).success).toBe(false);
  });
});

describe('exploration events', () => {
  const EXPLORED = {
    campaignId: CAMPAIGN_ID,
    sceneId: SCENE_ID,
    userId: USER_ID,
    runs: [[3, 0, 8]],
  };

  it('a fog:explored names the grid, the player and the runs, without version', () => {
    expect(fogExploredEventDto.parse(EXPLORED)).toEqual(EXPLORED);
    expect(fogExploredEventDto.safeParse({ ...EXPLORED, version: 2 }).success).toBe(false);
  });

  it('a fog:explored without sceneId is refused on sceneId', () => {
    const result = fogExploredEventDto.safeParse({ ...EXPLORED, sceneId: undefined });
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['sceneId']);
  });

  it.each([null, USER_ID])('a fog:explorationReset for userId %s is accepted', (userId) => {
    const event = { campaignId: CAMPAIGN_ID, sceneId: SCENE_ID, userId };
    expect(fogExplorationResetEventDto.parse(event)).toEqual(event);
  });

  it('a fog:explorationReset with an extra field is refused', () => {
    const extra = { campaignId: CAMPAIGN_ID, sceneId: SCENE_ID, userId: null, version: 1 };
    expect(fogExplorationResetEventDto.safeParse(extra).success).toBe(false);
  });
});

describe('exploredOfUserDto', () => {
  it('the memory of a player is the userId and the runs', () => {
    const memory = { userId: USER_ID, runs: [[0, 0, 4]] };
    expect(exploredOfUserDto.parse(memory)).toEqual(memory);
  });

  it('a player who explored nothing yet has an empty runs list', () => {
    expect(exploredOfUserDto.parse({ userId: USER_ID, runs: [] })).toEqual({
      userId: USER_ID,
      runs: [],
    });
  });

  it('a memory with an extra field is refused', () => {
    expect(exploredOfUserDto.safeParse({ userId: USER_ID, runs: [], name: 'Bia' }).success).toBe(
      false,
    );
  });
});
