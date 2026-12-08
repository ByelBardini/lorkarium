import {
  combatStartedDto,
  combatUpdatedDto,
  diceRolledDto,
  type CombatDto,
  type CombatEntryInput,
} from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { envelope, eventPayload, send, silence } from '../support/live-table';
import {
  recordEventsOf,
  type EventRecorder,
  type RealtimeClient,
} from '../support/realtime-client';
import type { SignedInUser } from '../support/sign-in';
import type { Table } from '../support/tables';
import { createdTokenOf, tokenCommandFor, useTokenTable } from '../support/token-table';

type Vharn = Readonly<{
  ana: RealtimeClient;
  bia: RealtimeClient;
  anaEvents: EventRecorder;
  caioEvents: EventRecorder;
  dudaEvents: EventRecorder;
  duda: RealtimeClient;
  combat: CombatDto;
  kael: string;
  orc: string;
  goblin: string;
  spy: string;
}>;

describe('combat:rollInitiative over Socket.IO, with the real physics', () => {
  const live = useTokenTable();

  async function tokenOn(master: RealtimeClient, table: Table, name: string, to: SignedInUser) {
    const recorder = recordEventsOf(master);
    await send(master, 'token:create', tokenCommandFor(table, to.id, { name, bars: [] }));
    return (await createdTokenOf(recorder)).id;
  }

  // Ana masters; Bia runs Kael; the Orc, the Goblin and the hidden Espiã are Ana's NPCs; Caio
  // plays and Duda watches. Every entry starts blank, with the players rolling their own.
  async function vharnTable(): Promise<Vharn> {
    const ana = await live.atTable(live.ana, live.vharn);
    const bia = await live.atTable(live.bia, live.vharn);
    const caioEvents = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const dudaUser = await live.signUp('Duda');
    await live.joinAsSpectator(dudaUser, live.vharn);
    const duda = await live.atTable(dudaUser, live.vharn);
    const kael = await tokenOn(ana, live.vharn, 'Kael', live.bia);
    const orc = await tokenOn(ana, live.vharn, 'Orc', live.ana);
    const goblin = await tokenOn(ana, live.vharn, 'Goblin', live.ana);
    const spy = await tokenOn(ana, live.vharn, 'Espiã', live.ana);
    const hide = { ...envelope(live.vharn.id), tokenIds: [spy], hidden: true };
    expect((await send(ana, 'token:setHiddenMany', hide)).ok).toBe(true);
    const patch = { method: 'PATCH', url: `/api/campaigns/${live.vharn.id}` } as const;
    const rule = await live.http(live.ana, { ...patch, payload: { playersRollInitiative: true } });
    expect(rule.statusCode).toBe(200);
    const anaEvents = recordEventsOf(ana);
    const entries: CombatEntryInput[] = [kael, orc, goblin, spy].map((tokenId) => ({
      name: null,
      tokenIds: [tokenId],
      initiative: null,
    }));
    expect((await send(ana, 'combat:start', { ...envelope(live.vharn.id), entries })).ok).toBe(
      true,
    );
    const started = await eventPayload(anaEvents, 'combat:started');
    const combat = combatStartedDto.parse(started).combat;
    const dudaEvents = recordEventsOf(duda);
    return { ana, bia, anaEvents, caioEvents, dudaEvents, duda, combat, kael, orc, goblin, spy };
  }

  function entryOf(combat: CombatDto, tokenId: string): string {
    const found = combat.combatants.find(({ tokenIds }) => tokenIds.includes(tokenId));
    if (!found) throw new Error(`no entry holds ${tokenId} in ${JSON.stringify(combat)}`);
    return found.id;
  }

  function rollCommand(...rolls: Readonly<{ combatantId: string; modifier: string }>[]) {
    return { ...envelope(live.vharn.id), rolls };
  }

  function named(recorder: EventRecorder, name: string): unknown[] {
    return recorder.events.filter((event) => event.name === name).map(({ payload }) => payload);
  }

  it('Bia rolls her Kael: the table hears dice:rolled "Iniciativa · Kael" and combat:updated with its total', async () => {
    const table = await vharnTable();
    const kael = entryOf(table.combat, table.kael);

    const ack = await send(
      table.bia,
      'combat:rollInitiative',
      rollCommand({ combatantId: kael, modifier: '5' }),
    );

    expect(ack).toEqual({ ok: true, version: expect.any(Number) });
    for (const recorder of [table.anaEvents, table.caioEvents, table.dudaEvents]) {
      const rolled = diceRolledDto.parse(await eventPayload(recorder, 'dice:rolled'));
      expect(rolled).toMatchObject({ label: 'Iniciativa · Kael', visibility: 'public' });
      const updated = combatUpdatedDto.parse(await eventPayload(recorder, 'combat:updated'));
      const entry = updated.combat.combatants.find(({ id }) => id === kael);
      expect(entry?.initiative).toBe(rolled.total);
      expect(rolled.total).toBeGreaterThanOrEqual(6);
      expect(rolled.total).toBeLessThanOrEqual(25);
    }
  });

  it('a second roll of Bia is INITIATIVE_ALREADY_SET, with no event', async () => {
    const table = await vharnTable();
    const command = rollCommand({ combatantId: entryOf(table.combat, table.kael), modifier: '' });
    await send(table.bia, 'combat:rollInitiative', command);
    await eventPayload(table.caioEvents, 'combat:updated');
    const before = table.caioEvents.events.length;

    const again = await send(table.bia, 'combat:rollInitiative', command);
    await silence();

    expect(again).toEqual({
      ok: false,
      error: { code: 'INITIATIVE_ALREADY_SET', message: expect.not.stringMatching(/Unexpected/) },
    });
    expect(table.caioEvents.events.length).toBe(before);
  });

  it('Ana rolls the Orc and the Goblin in one command: two dice:rolled and one combat:updated', async () => {
    const table = await vharnTable();
    const orc = entryOf(table.combat, table.orc);
    const goblin = entryOf(table.combat, table.goblin);

    const ack = await send(
      table.ana,
      'combat:rollInitiative',
      rollCommand({ combatantId: orc, modifier: '' }, { combatantId: goblin, modifier: '2+1d4' }),
    );
    await eventPayload(table.caioEvents, 'combat:updated');
    await silence();

    expect(ack.ok).toBe(true);
    const rolled = named(table.caioEvents, 'dice:rolled').map((event) =>
      diceRolledDto.parse(event),
    );
    expect(rolled.map(({ label }) => label)).toEqual(['Iniciativa · Orc', 'Iniciativa · Goblin']);
    const updates = named(table.caioEvents, 'combat:updated');
    expect(updates).toHaveLength(1);
    const combat = combatUpdatedDto.parse(updates[0]).combat;
    const initiativeOf = (id: string) =>
      combat.combatants.find((entry) => entry.id === id)?.initiative;
    expect([initiativeOf(orc), initiativeOf(goblin)]).toEqual(rolled.map(({ total }) => total));
  });

  it('the hidden Espiã rolls for the masters: Caio hears only dice:rolledSecretly', async () => {
    const table = await vharnTable();

    await send(
      table.ana,
      'combat:rollInitiative',
      rollCommand({ combatantId: entryOf(table.combat, table.spy), modifier: '' }),
    );
    await eventPayload(table.caioEvents, 'dice:rolledSecretly');
    await silence();

    expect(named(table.caioEvents, 'dice:rolled')).toEqual([]);
    expect(JSON.stringify(named(table.caioEvents, 'dice:rolledSecretly'))).not.toContain('Espiã');
    const masters = diceRolledDto.parse(await eventPayload(table.anaEvents, 'dice:rolled'));
    expect(masters).toMatchObject({ label: 'Iniciativa · Espiã', visibility: 'masters' });
  });

  it('Duda, a spectator, rolling is FORBIDDEN', async () => {
    const table = await vharnTable();

    const ack = await send(
      table.duda,
      'combat:rollInitiative',
      rollCommand({ combatantId: entryOf(table.combat, table.orc), modifier: '' }),
    );

    expect(ack).toEqual({ ok: false, error: expect.objectContaining({ code: 'FORBIDDEN' }) });
  });

  it("Quelm hears nothing, and a Vharn entry asked through Quelm's combat is COMBATANT_NOT_FOUND", async () => {
    const table = await vharnTable();
    const caio = await live.atTable(live.caio, live.quelm);
    const quelmEvents = recordEventsOf(caio);
    const own = await tokenOn(caio, live.quelm, 'Bandido', live.caio);
    const entries = [{ name: null, tokenIds: [own], initiative: null }];
    await send(caio, 'combat:start', { ...envelope(live.quelm.id), entries });
    const foreign = { combatantId: entryOf(table.combat, table.orc), modifier: '' };
    const before = quelmEvents.events.length;

    await send(table.ana, 'combat:rollInitiative', rollCommand(foreign));
    const crossed = await send(caio, 'combat:rollInitiative', {
      ...envelope(live.quelm.id),
      rolls: [foreign],
    });
    await silence();

    expect(crossed).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'COMBATANT_NOT_FOUND' }),
    });
    const heard = quelmEvents.events.slice(before).map(({ name }) => name);
    expect(heard.filter((name) => name.startsWith('dice:') || name === 'combat:updated')).toEqual(
      [],
    );
  });

  it('a forged userId in the payload is INVALID_BODY', async () => {
    const table = await vharnTable();
    const command = rollCommand({ combatantId: entryOf(table.combat, table.orc), modifier: '' });

    const ack = await send(table.bia, 'combat:rollInitiative', { ...command, userId: live.ana.id });

    expect(ack).toEqual({ ok: false, error: expect.objectContaining({ code: 'INVALID_BODY' }) });
  });

  it('the 7th command of a burst is RATE_LIMITED, with the time to wait', async () => {
    const table = await vharnTable();
    const command = rollCommand({ combatantId: entryOf(table.combat, table.orc), modifier: '' });

    const acks = await Promise.all(
      Array.from({ length: 7 }, () => send(table.ana, 'combat:rollInitiative', command)),
    );

    expect(acks.slice(0, 6).every((ack) => ack.ok)).toBe(true);
    expect(acks[6]).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED', retryAfterSeconds: expect.any(Number) },
    });
  });
});
