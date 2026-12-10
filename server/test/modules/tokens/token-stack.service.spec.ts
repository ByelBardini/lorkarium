import { beforeEach, describe, expect, it } from 'vitest';
import type { StackMove } from '@lorkarium/game-core';
import { TokenStackService } from '../../../src/modules/tokens/token-stack.service';
import type { TokenRow } from '../../../src/modules/tokens/tokens.dao';
import { ClockFake } from '../../support/auth-fakes';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import {
  BIA_ID,
  CAIO_ID,
  QUELM_ID,
  VHARN_ID,
  campaignMemberPo,
} from '../../support/campaigns-factories';
import { BoardPublisherFake, ScenesDaoFake } from '../../support/scenes-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { TokenTransactionRunnerFake, TokensDaoFake } from '../../support/tokens-fakes';
import {
  BRAM_ID,
  LYRA_ID,
  SOMBRA_ID,
  bramRow,
  lyraPo,
  lyraRow,
  sombraRow,
  squarePatrolPo,
} from '../../support/tokens-factories';

const STARTED = new Date('2026-11-08T12:00:00.000Z');
const NOW = new Date('2026-11-08T12:00:02.500Z');
const DUDA_ID = 'duda-spectator';
const SEER_ID = 'seer-token';
const QUELM_TOKEN_ID = 'quelm-token';

// Lyra (1), Sombra (2, hidden, nobody's) and Bram (3) share the cell (3, 4).
function lyra(overrides: Partial<TokenRow['token']> = {}): TokenRow {
  return lyraRow({ token: lyraPo({ stackOrder: 1, ...overrides }) });
}

function bram(stackOrder = 3, overrides: Partial<TokenRow> = {}): TokenRow {
  const row = bramRow(overrides);
  return { ...row, token: { ...row.token, col: 3, row: 4, stackOrder } };
}

function sombra(stackOrder = 2): TokenRow {
  const row = sombraRow();
  return { ...row, token: { ...row.token, col: 3, row: 4, stackOrder } };
}

function seer(): TokenRow {
  const token = lyraPo({ id: SEER_ID, col: 10, row: 10, stackOrder: 4, magicSight: '6.00' });
  return lyraRow({ token });
}

describe('TokenStackService.restack', () => {
  let scenes: ScenesDaoFake;
  let tokens: TokensDaoFake;
  let publisher: BoardPublisherFake;
  let service: TokenStackService;

  function seed(...rows: TokenRow[]): void {
    tokens.rows.splice(0, tokens.rows.length, ...rows);
  }

  function restack(userId: string, tokenIds: string[], move: StackMove): Promise<number> {
    return service.restack(userId, VHARN_ID, { tokenIds, move });
  }

  function stackOrders(): Record<string, number> {
    return Object.fromEntries(tokens.rows.map(({ token }) => [token.id, token.stackOrder]));
  }

  beforeEach(() => {
    const campaigns = new CampaignsDaoFake();
    const members = new CampaignMembersDaoFake(
      campaigns,
      { [ANA_ID]: 'Ana', [BIA_ID]: 'Bia', [CAIO_ID]: 'Caio', [DUDA_ID]: 'Duda' },
      [
        campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
        campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
        campaignMemberPo({ campaignId: VHARN_ID, userId: DUDA_ID, role: 'spectator' }),
        campaignMemberPo({ campaignId: QUELM_ID, userId: CAIO_ID, role: 'master' }),
      ],
    );
    scenes = new ScenesDaoFake([
      scenePo({ version: 4 }),
      scenePo({ id: 'quelm-scene', campaignId: QUELM_ID }),
    ]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    scenes.activeOf.set(QUELM_ID, 'quelm-scene');
    tokens = new TokensDaoFake(scenes.journal, [lyra(), bram(2)]);
    publisher = new BoardPublisherFake(scenes.journal);
    const transaction = new TokenTransactionRunnerFake(scenes, tokens);
    const clock = new ClockFake(NOW);
    service = new TokenStackService({ members, transaction: transaction.run, publisher, clock });
  });

  it('the master bringing Lyra to the front locks, saves and bumps, then publishes', async () => {
    const version = await restack(ANA_ID, [LYRA_ID], 'front');

    expect(version).toBe(5);
    expect(scenes.journal).toEqual(['lock', 'save', 'bump', 'commit', 'publish']);
    expect(stackOrders()).toEqual({ [LYRA_ID]: 2, [BRAM_ID]: 1 });
    expect(publisher.tokenRestacks).toEqual([
      {
        campaignId: VHARN_ID,
        sceneId: VHARN_SCENE_ID,
        version: 5,
        at: NOW.toISOString(),
        stacks: [
          { tokenId: BRAM_ID, stackOrder: 1 },
          { tokenId: LYRA_ID, stackOrder: 2 },
        ],
      },
    ]);
  });

  it('bringing the top token to the front writes nothing but still bumps and publishes []', async () => {
    const version = await restack(ANA_ID, [BRAM_ID], 'front');

    expect(version).toBe(5);
    expect(scenes.journal).toEqual(['lock', 'bump', 'commit', 'publish']);
    expect(publisher.tokenRestacks[0]?.stacks).toEqual([]);
  });

  it('a player restacks the token they control on the tokens layer', async () => {
    await restack(BIA_ID, [LYRA_ID], 'front');

    expect(stackOrders()).toEqual({ [LYRA_ID]: 2, [BRAM_ID]: 1 });
  });

  it.each([
    ['a token of another player', BIA_ID, [BRAM_ID], () => [lyra(), bram(2)]],
    ['their own token on objects', BIA_ID, [LYRA_ID], () => [lyra({ layer: 'objects' }), bram(2)]],
    ['a group with one token not theirs', BIA_ID, [LYRA_ID, BRAM_ID], () => [lyra(), bram(2)]],
    [
      'a spectator listed in the control',
      DUDA_ID,
      [LYRA_ID],
      () => [{ ...lyra(), controllerIds: [DUDA_ID] }, bram(2)],
    ],
  ])('%s is FORBIDDEN and nothing is written', async (_case, userId, ids, rows) => {
    seed(...rows());

    await expect(restack(userId, ids, 'front')).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(stackOrders()).toEqual({ [LYRA_ID]: 1, [BRAM_ID]: 2 });
    expect(publisher.tokenRestacks).toEqual([]);
  });

  it.each(['missing-token', QUELM_TOKEN_ID])(
    '%s is TOKEN_NOT_FOUND and the other token keeps its order',
    async (strayId) => {
      const quelm = lyraRow({ token: lyraPo({ id: QUELM_TOKEN_ID, sceneId: 'quelm-scene' }) });
      seed(lyra(), bram(2), quelm);

      await expect(restack(ANA_ID, [LYRA_ID, strayId], 'front')).rejects.toMatchObject({
        code: 'TOKEN_NOT_FOUND',
      });

      expect(stackOrders()).toMatchObject({ [LYRA_ID]: 1, [BRAM_ID]: 2 });
      expect(scenes.journal).not.toContain('bump');
    },
  );

  it('a player going up passes over the hidden token they cannot see, which keeps its order', async () => {
    seed(lyra(), sombra(), bram());

    await restack(BIA_ID, [LYRA_ID], 'up');

    expect(stackOrders()).toEqual({ [LYRA_ID]: 3, [SOMBRA_ID]: 2, [BRAM_ID]: 1 });
  });

  it.each([
    ['a seer', BIA_ID, () => [lyra(), sombra(), bram(), seer()]],
    ['the master', ANA_ID, () => [lyra(), sombra(), bram()]],
  ])('for %s the hidden token counts as the next one up', async (_case, userId, rows) => {
    seed(...rows());

    await restack(userId, [LYRA_ID], 'up');

    expect(stackOrders()).toMatchObject({ [LYRA_ID]: 2, [SOMBRA_ID]: 1, [BRAM_ID]: 3 });
  });

  it('overlaps a patrolling token where it is now and leaves the patrol running', async () => {
    const patrol = squarePatrolPo({ startedAt: STARTED });
    const walking = { ...lyra({ col: 0, row: 0 }), patrol };
    const waiting = bram(2);
    seed(walking, { ...waiting, token: { ...waiting.token, col: 2, row: 0 } });

    await restack(ANA_ID, [LYRA_ID], 'up');

    expect(stackOrders()).toEqual({ [LYRA_ID]: 2, [BRAM_ID]: 1 });
    expect(tokens.rowOf(LYRA_ID)).toMatchObject({ patrol, token: { col: 0, row: 0 } });
  });

  it('a hidden token in the event is left out of the cut of who does not see it', async () => {
    seed(lyra(), sombra());

    await restack(ANA_ID, [LYRA_ID], 'front');

    const cuts = publisher.veilOf('tokensRestacked') ?? [];
    const rest = cuts.find(({ audience }) => audience.kind === 'rest');
    expect(rest?.event).toMatchObject({ stacks: [{ tokenId: LYRA_ID, stackOrder: 2 }] });
    expect(JSON.stringify(rest?.event)).not.toContain(SOMBRA_ID);
    const masters = cuts.find(({ audience }) => audience.kind === 'masters');
    expect(masters?.event).toMatchObject({ stacks: [{ tokenId: SOMBRA_ID }, {}] });
  });

  it('when only hidden tokens change, who does not see them gets no event', async () => {
    const other = sombra(3);
    const shade = { ...other, token: { ...other.token, id: 'shade' } };
    seed(lyra(), sombra(), shade);

    await restack(ANA_ID, [SOMBRA_ID], 'front');

    const cuts = publisher.veilOf('tokensRestacked') ?? [];
    expect(cuts.find(({ audience }) => audience.kind === 'rest')?.event).toBeNull();
  });
});
