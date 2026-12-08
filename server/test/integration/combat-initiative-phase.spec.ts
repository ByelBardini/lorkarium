import {
  combatStartedDto,
  combatTurnChangedDto,
  type CombatDto,
  type CombatEntryInput,
} from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { envelope, eventPayload, send, silence, synced } from '../support/live-table';
import {
  recordEventsOf,
  type EventRecorder,
  type RealtimeClient,
} from '../support/realtime-client';
import type { SignedInUser } from '../support/sign-in';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

type Vharn = Readonly<{
  ana: RealtimeClient;
  bia: RealtimeClient;
  biaEvents: EventRecorder;
  caioEvents: EventRecorder;
  kael: string;
  orc: string;
  lyra: string;
}>;

describe('the "Rolando iniciativa" phase over Socket.IO', () => {
  const live = useTokenTable();

  // The settings change only while the table is open: call it once Ana is at the table.
  async function turnRuleOn(): Promise<void> {
    const response = await live.http(live.ana, {
      method: 'PATCH',
      url: `/api/campaigns/${live.vharn.id}`,
      payload: { playersRollInitiative: true },
    });
    expect(response.statusCode).toBe(200);
  }

  async function tokenOn(master: RealtimeClient, name: string, controller: SignedInUser) {
    const recorder = recordEventsOf(master);
    const command = tokenCommandFor(live.vharn, controller.id, { name, bars: [] });
    await send(master, 'token:create', command);
    return (await createdTokenOf(recorder)).id;
  }

  // Ana masters; Bia controls Kael, Caio controls Lyra and the Orc (nobody else's).
  async function vharnTable(): Promise<Vharn> {
    const ana = await live.atTable(live.ana, live.vharn);
    const bia = await live.atTable(live.bia, live.vharn);
    const biaEvents = recordEventsOf(bia);
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const kael = await tokenOn(ana, 'Kael', live.bia);
    const orc = await tokenOn(ana, 'Orc', live.ana);
    const lyra = await tokenOn(ana, 'Lyra', live.caio);
    return { ana, bia, biaEvents, caioEvents, kael, orc, lyra };
  }

  // Kael 21 and the Orc 14 already rolled; Lyra still blank.
  async function startRolling(table: Vharn): Promise<CombatDto> {
    const entries: CombatEntryInput[] = [
      { name: null, tokenIds: [table.lyra], initiative: null },
      { name: null, tokenIds: [table.kael], initiative: 21 },
      { name: null, tokenIds: [table.orc], initiative: 14 },
    ];
    const ack = await send(table.ana, 'combat:start', { ...envelope(live.vharn.id), entries });
    expect(ack.ok).toBe(true);
    return combatStartedDto.parse(await eventPayload(table.biaEvents, 'combat:started')).combat;
  }

  function entryOf(combat: CombatDto, tokenId: string): string {
    const found = combat.combatants.find(({ tokenIds }) => tokenIds.includes(tokenId));
    if (!found) throw new Error(`no entry holds ${tokenId} in ${JSON.stringify(combat)}`);
    return found.id;
  }

  it('with the rule on, Bia and Caio hear combat:started rolling initiative with nobody on turn', async () => {
    const table = await vharnTable();
    await turnRuleOn();

    const combat = await startRolling(table);

    expect(combat).toMatchObject({ round: 1, rollingInitiative: true, currentCombatantId: null });
    const caio = combatStartedDto.parse(await eventPayload(table.caioEvents, 'combat:started'));
    expect(caio.combat).toMatchObject({ rollingInitiative: true, currentCombatantId: null });
  });

  it('with the rule off, the combat starts on Kael (21) as before', async () => {
    const table = await vharnTable();

    const combat = await startRolling(table);

    expect(combat).toMatchObject({
      rollingInitiative: false,
      currentCombatantId: entryOf(combat, table.kael),
    });
  });

  it('"Começar rodada 1" goes out as combat:turnChanged one version later, Kael on turn, Lyra last', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    await startRolling(table);
    const startedAt = (await synced(table.bia, live.vharn)).version;
    const before = table.biaEvents.events.length;

    const ack = await send(table.ana, 'combat:beginRounds', envelope(live.vharn.id));

    expect(ack).toEqual({ ok: true, version: startedAt + 1 });
    await table.biaEvents.until(before + 1);
    const since = { ...table.biaEvents, events: table.biaEvents.events.slice(before) };
    const turned = combatTurnChangedDto.parse(await eventPayload(since, 'combat:turnChanged'));
    expect(turned).toMatchObject({ version: startedAt + 1, conditionChanges: [] });
    expect(turned.combat).toMatchObject({
      round: 1,
      rollingInitiative: false,
      currentCombatantId: entryOf(turned.combat, table.kael),
    });
    expect(turned.combat.combatants.at(-1)?.tokenIds).toEqual([table.lyra]);
  });

  it('after an F5 (board:sync) Bia still sees the table rolling initiative', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    await startRolling(table);

    const state = await synced(await live.atTable(live.bia, live.vharn), live.vharn);

    expect(state.combat).toMatchObject({ rollingInitiative: true, currentCombatantId: null });
  });

  it('Bia typing her Kael’s initiative is FORBIDDEN; the turn moves only by "Começar rodada 1"', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    const combat = await startRolling(table);
    const kael = entryOf(combat, table.kael);

    const typed = await send(table.bia, 'combat:setInitiative', {
      ...envelope(live.vharn.id),
      combatantId: kael,
      initiative: 20,
    });
    const passed = await send(table.ana, 'combat:nextTurn', {
      ...envelope(live.vharn.id),
      fromCombatantId: kael,
    });

    expect(typed).toEqual({ ok: false, error: expect.objectContaining({ code: 'FORBIDDEN' }) });
    expect(passed).toEqual({
      ok: false,
      error: { code: 'ROLLING_INITIATIVE', message: expect.not.stringMatching(/Unexpected/) },
    });
  });

  it('a second "Começar rodada 1" is INITIATIVE_PHASE_OVER, with its own message', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    await startRolling(table);
    await send(table.ana, 'combat:beginRounds', envelope(live.vharn.id));

    const again = await send(table.ana, 'combat:beginRounds', envelope(live.vharn.id));

    expect(again).toEqual({
      ok: false,
      error: { code: 'INITIATIVE_PHASE_OVER', message: expect.not.stringMatching(/Unexpected/) },
    });
  });

  it('Duda, a spectator, beginning the rounds is FORBIDDEN', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    await startRolling(table);
    const duda = await live.signUp('Duda');
    await live.joinAsSpectator(duda, live.vharn);

    const ack = await send(
      await live.atTable(duda, live.vharn),
      'combat:beginRounds',
      envelope(live.vharn.id),
    );

    expect(ack).toEqual({ ok: false, error: expect.objectContaining({ code: 'FORBIDDEN' }) });
  });

  it('Caio at Quelm hears nothing of Vharn’s combat', async () => {
    const table = await vharnTable();
    await turnRuleOn();
    const quelm = recordEventsOf(await live.atTable(live.caio, live.quelm));
    await startRolling(table);

    await send(table.ana, 'combat:beginRounds', envelope(live.vharn.id));
    await silence();

    expect(quelm.events.filter(({ name }) => name.startsWith('combat:'))).toEqual([]);
  });
});
