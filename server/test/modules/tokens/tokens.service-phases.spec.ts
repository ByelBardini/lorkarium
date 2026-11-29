import type { BarPhaseDto } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlanLimitError } from '../../../src/modules/plans/plans.error';
import {
  TokensService,
  type CreateToken,
  type UpdateToken,
} from '../../../src/modules/tokens/tokens.service';
import { SceneWallsService } from '../../../src/modules/walls/scene-walls.service';
import { lyraPortraitPo } from '../../support/assets-factories';
import { ANA_ID } from '../../support/auth-factories';
import { BIA_ID, VHARN_ID } from '../../support/campaigns-factories';
import { CharacterTableFake } from '../../support/character-fakes';
import { planAccount } from '../../support/plan-account-fakes';
import { DragGroupsFake, TableTokenRightsFake } from '../../support/tokens-fakes';
import { LYRA_ID } from '../../support/tokens-factories';

const HURT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';
const RAGE_ID = '6c7d8e9f-0a1b-4c2d-9e3f-4a5b6c7d8e9f';
const QUELM_IMAGE_ID = '7d8e9f0a-1b2c-4d3e-8f4a-5b6c7d8e9f0a';
const BAR = {
  label: 'PV',
  current: 40,
  max: 100,
  temp: 0,
  color: 'ember',
  visibility: 'controllers',
  display: 'number',
} as const;

function phases(...pairs: (readonly [number, string])[]): BarPhaseDto[] {
  return pairs.map(([upTo, imageAssetId]) => ({ upTo, imageAssetId }));
}

describe('token:create and token:update with the bar phases', () => {
  let table: CharacterTableFake;
  let tokens: TokensService;

  beforeEach(() => {
    table = new CharacterTableFake();
    table.assets.rows.push(lyraPortraitPo({ id: HURT_ID }), lyraPortraitPo({ id: RAGE_ID }));
    const { members, publisher, clock } = table;
    tokens = new TokensService({
      members,
      transaction: table.transaction.run,
      dragGroups: new DragGroupsFake(table.scenes, table.tokens),
      sceneWalls: new SceneWallsService(),
      publisher,
      characterPublisher: table.characterPublisher,
      clock,
      barLimit: 99_999,
      tokenLimit: 500,
      blockerLimit: 50,
      tokenRights: new TableTokenRightsFake(),
    });
  });

  function lyraUpdate(overrides: Partial<UpdateToken> = {}): UpdateToken {
    const fields = { name: 'Lyra', initials: 'LY', side: 'ally', width: 1, height: 1 } as const;
    return { tokenId: LYRA_ID, ...fields, controllerIds: [BIA_ID], bars: [BAR], ...overrides };
  }

  const lyra = () => table.tokens.rowOf(LYRA_ID);

  it('Ana saves two phases: stored highest first, Bia gets the list, the others only the image', async () => {
    await tokens.update(
      ANA_ID,
      VHARN_ID,
      lyraUpdate({ barPhases: phases([20, RAGE_ID], [50, HURT_ID]) }),
    );

    expect(lyra().barPhases).toEqual(phases([50, HURT_ID], [20, RAGE_ID]));
    const [change] = table.publisher.tokenChanges;
    expect(change?.privileged.token.barPhases).toEqual(phases([50, HURT_ID], [20, RAGE_ID]));
    expect(change?.others.token.barPhases).toEqual([]);
    expect(change?.others.token.bars).toEqual([]);
    expect(change?.others.token.phaseImageAssetId).toBe(HURT_ID);
  });

  it('an edit without phases keeps the ones Lyra has', async () => {
    table.tokens.store(LYRA_ID, (row) => ({ ...row, barPhases: phases([50, HURT_ID]) }));

    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate());

    expect(lyra().barPhases).toEqual(phases([50, HURT_ID]));
  });

  it('a phase with an image of another table is ASSET_NOT_FOUND before anything is saved', async () => {
    const updating = tokens.update(
      ANA_ID,
      VHARN_ID,
      lyraUpdate({ barPhases: phases([50, QUELM_IMAGE_ID]) }),
    );

    await expect(updating).rejects.toMatchObject({ code: 'ASSET_NOT_FOUND' });
    expect(table.journal).not.toContain('save');
    expect(lyra().barPhases).toEqual([]);
  });

  it('a free table refuses a phase sent by a free master, without reading more than its plan', async () => {
    table.scenes.owners.set(VHARN_ID, planAccount({ plan: 'free' }));

    const updating = tokens.update(
      ANA_ID,
      VHARN_ID,
      lyraUpdate({ barPhases: phases([50, HURT_ID]) }),
    );

    await expect(updating).rejects.toBeInstanceOf(PlanLimitError);
    await expect(updating).rejects.toMatchObject({ resource: 'tokenBarPhases', limit: 0 });
    expect(lyra().barPhases).toEqual([]);
  });

  it('an Apoiador master at a free table saves 2 phases from their own plan', async () => {
    table.scenes.owners.set(VHARN_ID, planAccount({ plan: 'free' }));
    table.transaction.accountPlans.plans.set(ANA_ID, 'apoiador');

    await tokens.update(
      ANA_ID,
      VHARN_ID,
      lyraUpdate({ barPhases: phases([50, HURT_ID], [20, RAGE_ID]) }),
    );

    expect(lyra().barPhases).toHaveLength(2);
  });

  it('a phase within the table ceiling never reads the editor plan', async () => {
    await tokens.update(ANA_ID, VHARN_ID, lyraUpdate({ barPhases: phases([50, HURT_ID]) }));

    expect(table.transaction.accountPlans.reads).toBe(0);
  });

  it('a new token is born with its phases and its phase image', async () => {
    const kael: CreateToken = {
      ...{ name: 'Kael', initials: 'KA', side: 'enemy', width: 1, height: 1, col: 4, row: 4 },
      ...{ layer: 'tokens', controllerIds: [], imageAssetId: null, frame: 'square', framing: null },
      ...{ flipX: false, flipY: false, facing: 0, sightAngle: 360, aura: null },
      bars: [{ ...BAR, current: 10 }],
      barPhases: phases([50, HURT_ID], [20, RAGE_ID]),
    };

    await tokens.create(ANA_ID, VHARN_ID, kael);

    const [created] = table.publisher.tokenChanges;
    expect(created?.others.token.phaseImageAssetId).toBe(RAGE_ID);
    expect(created?.privileged.token.barPhases).toEqual(phases([50, HURT_ID], [20, RAGE_ID]));
  });
});
