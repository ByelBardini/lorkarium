import {
  diceChooseAckDto,
  diceChosenDto,
  diceRollAckDto,
  type CustomDieFaceDto,
  type DiceChooseAckDto,
  type DiceChosenDto,
  type DiceRollAckDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { faceOf } from '../support/custom-dice-fakes';
import { envelope, eventPayload, silence } from '../support/live-table';
import {
  recordEventsOf,
  type EventRecorder,
  type RealtimeClient,
} from '../support/realtime-client';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(() => setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono'));

type Emit = (event: string, payload: object) => Promise<unknown>;
type Picks = readonly Readonly<{ part: number; die: number; option: 0 | 1 }>[];
type MixedDice = Readonly<{ sucessoId: string; vantagemId: string }>;

const BOTH_SUCESSO: Picks = [
  { part: 0, die: 0, option: 0 },
  { part: 0, die: 1, option: 0 },
];

async function emitted(client: RealtimeClient, event: string, payload: object): Promise<unknown> {
  const timed = client.timeout(4000);
  const emit = timed.emitWithAck as Emit;
  return emit.call(timed, event, payload);
}

async function roll(client: RealtimeClient, visibility = 'public'): Promise<string> {
  const parts = [{ label: null, expression: '2dL8' }];
  const payload = { ...envelope(live.vharn.id), label: null, parts, visibility, aspect: 16 / 9 };
  const ack: DiceRollAckDto = diceRollAckDto.parse(await emitted(client, 'dice:roll', payload));
  if (!ack.ok) throw new Error(`roll refused with ${ack.error.code}`);
  expect(ack.choice?.pending).toBe(true);
  return ack.rollId;
}

async function choose(
  client: RealtimeClient,
  rollId: string,
  picks: Picks = BOTH_SUCESSO,
  table: Table = live.vharn,
  extra: object = {},
): Promise<DiceChooseAckDto> {
  const payload = { ...envelope(table.id), rollId, picks, ...extra };
  return diceChooseAckDto.parse(await emitted(client, 'dice:choose', payload));
}

async function created(path: string, payload: Record<string, unknown>): Promise<string> {
  const url = `/api/campaigns/${live.vharn.id}/custom-dice${path}`;
  const response = await live.http(live.ana, { method: 'POST', url, payload });
  expect(response.statusCode, response.body).toBe(201);
  return (response.json() as { id: string }).id;
}

// Every face of this d8 is mixed (Sucesso or Vantagem): any throw leaves a choice open.
async function mixedDice(): Promise<MixedDice> {
  const sucessoId = await created('/symbols', { name: 'Sucesso', color: 'gold', cancels: null });
  const vantagemId = await created('/symbols', { name: 'Vantagem', color: 'moss', cancels: null });
  const sucesso = { symbols: [{ symbolId: sucessoId, count: 1 }], value: null };
  const vantagem = { symbols: [{ symbolId: vantagemId, count: 1 }], value: null };
  const faces: CustomDieFaceDto[] = Array(8).fill(faceOf('S/V', [sucesso, vantagem]));
  await created('', { code: 'L8', name: 'Lork', shape: 'd8', faces });
  return { sucessoId, vantagemId };
}

async function chosenOf(recorder: EventRecorder): Promise<DiceChosenDto> {
  return diceChosenDto.parse(await eventPayload(recorder, 'dice:chosen'));
}

function heard(recorder: EventRecorder): number {
  return recorder.events.filter((event) => event.name === 'dice:chosen').length;
}

async function spectatorDuda(): Promise<RealtimeClient> {
  const duda = await live.signUp('Duda');
  await live.joinAsSpectator(duda, live.vharn);
  return live.atTable(duda, live.vharn);
}

describe('dice:choose of the mixed faces', () => {
  it('Bia picks: Caio and Duda hear dice:chosen with the final tally, as her ack', async () => {
    const { sucessoId, vantagemId } = await mixedDice();
    const caio = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const duda = recordEventsOf(await spectatorDuda());
    const bia = await live.atTable(live.bia, live.vharn);
    const rollId = await roll(bia);
    const picks: Picks = [
      { part: 0, die: 0, option: 0 },
      { part: 0, die: 1, option: 1 },
    ];

    const ack = await choose(bia, rollId, picks);

    const tally = {
      raw: { [sucessoId]: 1, [vantagemId]: 1 },
      net: { [sucessoId]: 1, [vantagemId]: 1 },
      value: 0,
      pending: 0,
    };
    expect(ack).toEqual({ ok: true, parts: [{ tally }] });
    const events = await Promise.all([caio, duda].map(chosenOf));
    for (const event of events) {
      expect(event).toMatchObject({ rollId, chooserId: live.bia.id, picks, parts: [{ tally }] });
    }
  });

  it('Ana, the master, chooses for Bia', async () => {
    await mixedDice();
    const bia = await live.atTable(live.bia, live.vharn);
    const heardByBia = recordEventsOf(bia);
    const ana = await live.atTable(live.ana, live.vharn);
    const rollId = await roll(bia);

    expect(await choose(ana, rollId)).toMatchObject({ ok: true });
    expect((await chosenOf(heardByBia)).chooserId).toBe(live.ana.id);
  });

  it('Caio, who did not roll, is FORBIDDEN and no one hears a choice', async () => {
    await mixedDice();
    const ana = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const caio = await live.atTable(live.caio, live.vharn);
    const bia = await live.atTable(live.bia, live.vharn);
    const rollId = await roll(bia);

    const ack = await choose(caio, rollId);

    expect(ack).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    await silence();
    expect(heard(ana)).toBe(0);
    expect(await choose(bia, rollId)).toMatchObject({ ok: true });
  });

  it('a secret roll is chosen to the masters and the roller; Caio hears nothing', async () => {
    await mixedDice();
    const ana = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const caio = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);
    const rollId = await roll(bia, 'masters');

    await choose(bia, rollId);

    expect((await chosenOf(ana)).rollId).toBe(rollId);
    await silence();
    expect(heard(caio)).toBe(0);
  });

  it('her next roll closes the first: choosing it is ROLL_CHOICE_EXPIRED, then ROLL_ALREADY_CHOSEN', async () => {
    await mixedDice();
    const bia = await live.atTable(live.bia, live.vharn);
    const first = await roll(bia);
    const second = await roll(bia);

    expect(await choose(bia, first)).toMatchObject({
      ok: false,
      error: { code: 'ROLL_CHOICE_EXPIRED' },
    });
    expect(await choose(bia, second)).toMatchObject({ ok: true });
    expect(await choose(bia, second)).toMatchObject({
      ok: false,
      error: { code: 'ROLL_ALREADY_CHOSEN' },
    });
  });

  it("a roll of Vharn chosen through Quelm's connection reads as expired", async () => {
    await mixedDice();
    const bia = await live.atTable(live.bia, live.vharn);
    const caioAtQuelm = await live.atTable(live.caio, live.quelm);
    const rollId = await roll(bia);

    const ack = await choose(caioAtQuelm, rollId, BOTH_SUCESSO, live.quelm);

    expect(ack).toMatchObject({ ok: false, error: { code: 'ROLL_CHOICE_EXPIRED' } });
    expect(await choose(bia, rollId)).toMatchObject({ ok: true });
  });

  it('a forged userId, or a mixed face left out, is INVALID_BODY', async () => {
    await mixedDice();
    const bia = await live.atTable(live.bia, live.vharn);
    const rollId = await roll(bia);

    const forged = await choose(bia, rollId, BOTH_SUCESSO, live.vharn, { userId: live.ana.id });
    const partial = await choose(bia, rollId, [{ part: 0, die: 0, option: 1 }]);

    expect(forged).toMatchObject({ ok: false, error: { code: 'INVALID_BODY' } });
    expect(partial).toEqual({
      ok: false,
      error: {
        code: 'INVALID_BODY',
        message: 'part 0 die 1 has a mixed face without a pick; expected one pick per mixed face',
      },
    });
    expect(await choose(bia, rollId)).toMatchObject({ ok: true });
  });

  it('the dice bucket counts dice:choose: after 6 rolls in a burst it is RATE_LIMITED', async () => {
    await mixedDice();
    const bia = await live.atTable(live.bia, live.vharn);
    const rollIds = await Promise.all(Array.from({ length: 6 }, () => roll(bia)));

    const ack = await choose(bia, rollIds[5]!);

    expect(ack).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED', retryAfterSeconds: expect.any(Number) },
    });
  });
});
