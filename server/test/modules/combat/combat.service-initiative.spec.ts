import type { CombatEntryInput } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { CombatService } from '../../../src/modules/combat/combat.service';
import { ClockFake } from '../../support/auth-fakes';
import { ANA_ID } from '../../support/auth-factories';
import { CampaignMembersDaoFake, CampaignsDaoFake } from '../../support/campaigns-fakes';
import { BIA_ID, CAIO_ID, VHARN_ID, campaignMemberPo } from '../../support/campaigns-factories';
import { CharacterPublisherFake } from '../../support/characters-fakes';
import {
  CombatDaoFake,
  CombatTransactionRunnerFake,
  InitiativeRulesFake,
} from '../../support/combat-fakes';
import { ConditionsDaoFake } from '../../support/conditions-fakes';
import { RoundCyclePublisherFake } from '../../support/round-cycles-fakes';
import { BoardPublisherFake, ScenesDaoFake } from '../../support/scenes-fakes';
import { VHARN_SCENE_ID, scenePo } from '../../support/scenes-factories';
import { TokensDaoFake } from '../../support/tokens-fakes';
import { lyraPo, lyraRow } from '../../support/tokens-factories';

const NOW = new Date('2026-12-07T21:00:00Z');
// Kael (Bia's) rolled 21, the Orc 14, Lyra (Caio's) has not rolled yet.
const ROLLED: CombatEntryInput[] = [
  { name: null, tokenIds: ['lyra'], initiative: null },
  { name: null, tokenIds: ['kael'], initiative: 21 },
  { name: null, tokenIds: ['orc'], initiative: 14 },
];
const RULE_ON = { playersRoll: true, formula: '1d20' } as const;
const RULE_OFF = { playersRoll: false, formula: '1d20' } as const;

describe('CombatService — the "Rolando iniciativa" phase', () => {
  let scenes: ScenesDaoFake;
  let combat: CombatDaoFake;
  let publisher: BoardPublisherFake;
  let rules: InitiativeRulesFake;
  let service: CombatService;

  beforeEach(() => {
    const members = new CampaignMembersDaoFake(new CampaignsDaoFake(), {}, [
      campaignMemberPo({ campaignId: VHARN_ID, userId: ANA_ID, role: 'master' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: BIA_ID, role: 'player' }),
      campaignMemberPo({ campaignId: VHARN_ID, userId: CAIO_ID, role: 'player' }),
    ]);
    scenes = new ScenesDaoFake([scenePo({ version: 4 })]);
    scenes.activeOf.set(VHARN_ID, VHARN_SCENE_ID);
    const tokens = new TokensDaoFake(scenes.journal, [
      lyraRow({ token: lyraPo({ id: 'kael' }), controllerIds: [BIA_ID] }),
      lyraRow({ token: lyraPo({ id: 'lyra' }), controllerIds: [CAIO_ID] }),
      lyraRow({ token: lyraPo({ id: 'orc' }), controllerIds: [] }),
    ]);
    combat = new CombatDaoFake(scenes.journal);
    publisher = new BoardPublisherFake(scenes.journal);
    rules = new InitiativeRulesFake();
    const conditions = new ConditionsDaoFake(scenes.journal);
    const transaction = new CombatTransactionRunnerFake({ scenes, tokens, combat, conditions });
    service = new CombatService({
      members,
      transaction: transaction.run,
      publisher,
      characterPublisher: new CharacterPublisherFake(scenes.journal),
      roundCyclePublisher: new RoundCyclePublisherFake(),
      initiativeRules: rules,
      clock: new ClockFake(NOW),
    });
  });

  function saved() {
    return combat.rows.get(VHARN_SCENE_ID)?.combat;
  }

  async function rolling(): Promise<void> {
    rules.set(VHARN_ID, RULE_ON);
    await service.start(ANA_ID, VHARN_ID, { entries: ROLLED });
    scenes.journal.splice(0);
    publisher.combatEvents.splice(0);
  }

  it('with the rule on, the combat starts rolling initiative with nobody on turn', async () => {
    rules.set(VHARN_ID, RULE_ON);

    await service.start(ANA_ID, VHARN_ID, { entries: ROLLED });

    expect(saved()).toMatchObject({ round: 1, rollingInitiative: true, currentCombatantId: null });
    expect(publisher.combatEvents[0]).toMatchObject({
      name: 'combat:started',
      event: { combat: { round: 1, rollingInitiative: true, currentCombatantId: null } },
    });
  });

  it('with the rule off, the combat starts on the highest initiative, not rolling', async () => {
    rules.set(VHARN_ID, RULE_OFF);

    await service.start(ANA_ID, VHARN_ID, { entries: ROLLED });

    expect(saved()).toMatchObject({ rollingInitiative: false, currentCombatantId: 'c-kael' });
    expect(publisher.combatEvents[0]).toMatchObject({
      event: { combat: { rollingInitiative: false, currentCombatantId: 'c-kael' } },
    });
  });

  it('"Começar rodada 1" puts Kael (21) on turn, Lyra in blank last, saved before combat:turnChanged', async () => {
    await rolling();

    const version = await service.beginRounds(ANA_ID, VHARN_ID, {});

    expect(version).toBe(6);
    expect(scenes.journal.at(-2)).toBe('commit');
    expect(scenes.journal.at(-1)).toBe('publish');
    expect(saved()).toMatchObject({
      round: 1,
      rollingInitiative: false,
      currentCombatantId: 'c-kael',
    });
    const turned = publisher.combatEvents[0];
    if (turned?.name !== 'combat:turnChanged') throw new Error('expected combat:turnChanged');
    expect(turned.event).toMatchObject({ version: 6, conditionChanges: [] });
    expect(turned.event.combat).toMatchObject({
      round: 1,
      rollingInitiative: false,
      currentCombatantId: 'c-kael',
    });
    expect(turned.event.combat.combatants.map(({ id }) => id)).toEqual([
      'c-kael',
      'c-orc',
      'c-lyra',
    ]);
  });

  it('Bia beginning the rounds is FORBIDDEN, and nothing is saved or published', async () => {
    await rolling();

    await expect(service.beginRounds(BIA_ID, VHARN_ID, {})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(saved()).toMatchObject({ rollingInitiative: true, currentCombatantId: null });
    expect(publisher.combatEvents).toEqual([]);
  });

  it('a second "Começar rodada 1" is INITIATIVE_PHASE_OVER', async () => {
    await rolling();
    await service.beginRounds(ANA_ID, VHARN_ID, {});

    await expect(service.beginRounds(ANA_ID, VHARN_ID, {})).rejects.toMatchObject({
      code: 'INITIATIVE_PHASE_OVER',
    });
  });

  it('"Próximo turno" while rolling is ROLLING_INITIATIVE, the turn stays with nobody', async () => {
    await rolling();

    await expect(
      service.nextTurn(ANA_ID, VHARN_ID, { fromCombatantId: 'c-kael' }),
    ).rejects.toMatchObject({ code: 'ROLLING_INITIATIVE' });
    expect(saved()?.currentCombatantId).toBeNull();
  });

  it('Bia typing her Kael’s initiative with the rule on is FORBIDDEN', async () => {
    await rolling();

    await expect(
      service.setInitiative(BIA_ID, VHARN_ID, { combatantId: 'c-kael', initiative: 20 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(combat.rows.get(VHARN_SCENE_ID)?.combatants[1]?.initiative).toBe(21);
  });

  it('the master types Lyra’s initiative with the rule on', async () => {
    await rolling();

    await service.setInitiative(ANA_ID, VHARN_ID, { combatantId: 'c-lyra', initiative: 9 });

    expect(combat.rows.get(VHARN_SCENE_ID)?.combatants[0]?.initiative).toBe(9);
  });

  it('the rule is read on every command: turned off, Bia types again; turned on, she is refused', async () => {
    rules.set(VHARN_ID, RULE_OFF);
    await service.start(ANA_ID, VHARN_ID, { entries: ROLLED });
    await service.setInitiative(BIA_ID, VHARN_ID, { combatantId: 'c-kael', initiative: 20 });

    rules.set(VHARN_ID, RULE_ON);

    await expect(
      service.setInitiative(BIA_ID, VHARN_ID, { combatantId: 'c-kael', initiative: 3 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(combat.rows.get(VHARN_SCENE_ID)?.combatants[1]?.initiative).toBe(20);
  });
});
