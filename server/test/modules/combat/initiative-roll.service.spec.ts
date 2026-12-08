import { beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenActionError } from '../../../src/modules/campaigns/campaigns.error';
import {
  InitiativeAlreadySetError,
  InvalidInitiativeError,
} from '../../../src/modules/combat/combat.error';
import { InitiativeRollService } from '../../../src/modules/combat/initiative-roll.service';
import { ClockFake } from '../../support/auth-fakes';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import { BIA_ID, DUDA_ID, VHARN_ID, campaignMemberPo } from '../../support/campaigns-factories';
import { CombatDaoFake, InitiativeRulesFake, soloEntries } from '../../support/combat-fakes';
import { InitiativeDiceFake, InitiativeRollTransactionFake } from '../../support/initiative-fakes';
import { BoardPublisherFake, ScenesDaoFake } from '../../support/scenes-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { TokensDaoFake } from '../../support/tokens-fakes';
import { lyraPo, lyraRow } from '../../support/tokens-factories';

const NOW = new Date('2026-12-08T21:00:00Z');
const NPCS = [
  { combatantId: 'c-orc', modifier: '' },
  { combatantId: 'c-goblin', modifier: '2' },
  { combatantId: 'c-lobo', modifier: '-1' },
];

describe('InitiativeRollService.roll', () => {
  let scenes: ScenesDaoFake;
  let combat: CombatDaoFake;
  let publisher: BoardPublisherFake;
  let rules: InitiativeRulesFake;

  beforeEach(async () => {
    scenes = new ScenesDaoFake([scenePo({ version: 4 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    combat = new CombatDaoFake(scenes.journal);
    await combat.start(VHARN_SCENE_ID, soloEntries('kael', 'orc', 'goblin', 'lobo'));
    publisher = new BoardPublisherFake(scenes.journal);
    rules = new InitiativeRulesFake();
    rules.set(VHARN_ID, { playersRoll: true, formula: '1d20' });
    scenes.journal.splice(0);
  });

  function serviceWith(totals: number[]): {
    service: InitiativeRollService;
    dice: InitiativeDiceFake;
  } {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: DUDA_ID, role: 'spectator' }),
    ]);
    const tokens = new TokensDaoFake(scenes.journal, [
      lyraRow({ token: lyraPo({ id: 'kael', name: 'Kael' }), controllerIds: [BIA_ID] }),
      lyraRow({ token: lyraPo({ id: 'orc', name: 'Orc' }), controllerIds: [] }),
      lyraRow({ token: lyraPo({ id: 'goblin', name: 'Goblin' }), controllerIds: [] }),
      lyraRow({ token: lyraPo({ id: 'lobo', name: 'Lobo', hidden: true }), controllerIds: [] }),
    ]);
    const dice = new InitiativeDiceFake(scenes.journal, totals);
    const transaction = new InitiativeRollTransactionFake({ scenes, tokens, combat });
    const service = new InitiativeRollService({
      members,
      transaction: transaction.run,
      dice,
      publisher,
      initiativeRules: rules,
      clock: new ClockFake(NOW),
    });
    return { service, dice };
  }

  function initiatives(): Record<string, number | null> {
    const row = combat.rows.get(VHARN_SCENE_ID);
    return Object.fromEntries(
      (row?.combatants ?? []).map(({ id, initiative }) => [id, initiative]),
    );
  }

  it('"Rolar NPCs" with three entries: three rolls, one version, publish after the commit, one combat:updated', async () => {
    const { service, dice } = serviceWith([14, 9, 20]);

    const version = await service.roll(ANA_ID, VHARN_ID, { rolls: NPCS });

    expect(version).toBe(5);
    expect(dice.requests.map(({ parts }) => parts[0]?.expression)).toEqual([
      '1d20',
      '1d20+2',
      '1d20-1',
    ]);
    expect(initiatives()).toMatchObject({
      'c-orc': 14,
      'c-goblin': 9,
      'c-lobo': 20,
      'c-kael': null,
    });
    const order = scenes.journal.filter((step) =>
      ['prepare', 'bump', 'commit', 'dice:publish', 'publish'].includes(step),
    );
    expect(order).toEqual([
      'prepare',
      'prepare',
      'prepare',
      'bump',
      'commit',
      'dice:publish',
      'dice:publish',
      'dice:publish',
      'publish',
    ]);
    expect(publisher.combatEvents).toHaveLength(1);
    expect(publisher.combatEvents[0]).toMatchObject({
      name: 'combat:updated',
      event: { campaignId: VHARN_ID, sceneId: VHARN_SCENE_ID, version: 5, at: NOW.toISOString() },
    });
  });

  it('each roll carries the label, the visibility, the table and the roller', async () => {
    const { service, dice } = serviceWith([14, 9, 20]);

    await service.roll(ANA_ID, VHARN_ID, { rolls: NPCS });

    expect(dice.requests.map(({ label, visibility }) => [label, visibility])).toEqual([
      ['Iniciativa · Orc', 'public'],
      ['Iniciativa · Goblin', 'public'],
      ['Iniciativa · Lobo', 'masters'],
    ]);
    expect(dice.requests[0]).toMatchObject({ campaignId: VHARN_ID, aspect: 16 / 9 });
    expect(dice.rollers).toEqual([ANA_ID, ANA_ID, ANA_ID]);
  });

  it("the formula is the table's, read on the command", async () => {
    rules.set(VHARN_ID, { playersRoll: true, formula: '2d6' });
    const { service, dice } = serviceWith([7]);

    await service.roll(BIA_ID, VHARN_ID, { rolls: [{ combatantId: 'c-kael', modifier: '5+1d6' }] });

    expect(dice.requests[0]?.parts).toEqual([{ label: null, expression: '2d6+5+1d6' }]);
    expect(initiatives()['c-kael']).toBe(7);
  });

  it('one refused item (Bia rolls her Kael and the Orc): nothing rolls, nothing is saved', async () => {
    const { service, dice } = serviceWith([14, 9]);
    const rolls = [
      { combatantId: 'c-kael', modifier: '' },
      { combatantId: 'c-orc', modifier: '' },
    ];

    await expect(service.roll(BIA_ID, VHARN_ID, { rolls })).rejects.toThrow(ForbiddenActionError);

    expect(dice.requests).toEqual([]);
    expect(initiatives()['c-kael']).toBeNull();
    expect(scenes.journal).not.toContain('commit');
    expect(publisher.combatEvents).toEqual([]);
  });

  it('Bia rolling her Kael again once it has a value: INITIATIVE_ALREADY_SET, no roll', async () => {
    await combat.setInitiative('c-kael', 21);
    const { service, dice } = serviceWith([3]);

    await expect(
      service.roll(BIA_ID, VHARN_ID, { rolls: [{ combatantId: 'c-kael', modifier: '' }] }),
    ).rejects.toThrow(InitiativeAlreadySetError);

    expect(dice.requests).toEqual([]);
    expect(initiatives()['c-kael']).toBe(21);
  });

  it('a total of 1000: INVALID_INITIATIVE, nothing saved and no roll published', async () => {
    const { service, dice } = serviceWith([14, 1000, 20]);

    await expect(service.roll(ANA_ID, VHARN_ID, { rolls: NPCS })).rejects.toThrow(
      InvalidInitiativeError,
    );

    expect(dice.published).toEqual([]);
    expect(initiatives()).toMatchObject({ 'c-orc': null, 'c-goblin': null, 'c-lobo': null });
    expect(scenes.journal).not.toContain('commit');
    expect(publisher.combatEvents).toEqual([]);
  });

  it('a spectator is FORBIDDEN before anything rolls', async () => {
    const { service, dice } = serviceWith([14]);

    await expect(service.roll(DUDA_ID, VHARN_ID, { rolls: NPCS })).rejects.toThrow(
      ForbiddenActionError,
    );

    expect(dice.requests).toEqual([]);
  });

  it('the hidden entry leaves the combat:updated of who may not see it', async () => {
    const { service } = serviceWith([14, 9, 20]);

    await service.roll(ANA_ID, VHARN_ID, { rolls: NPCS });

    const cuts = publisher.veilOf('combatUpdated') ?? [];
    const players = cuts.find(({ audience }) => audience.kind === 'rest');
    expect(JSON.stringify(players?.event)).not.toContain('c-lobo');
  });
});
