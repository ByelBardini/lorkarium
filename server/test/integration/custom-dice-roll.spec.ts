import {
  diceRollAckDto,
  diceRolledDto,
  diceRolledSecretlyDto,
  type CustomDieFaceDto,
  type DiceRollAckDto,
  type DiceRolledDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { faceOf, fateFaces } from '../support/custom-dice-fakes';
import { envelope, eventPayload, silence } from '../support/live-table';
import { recordEventsOf, type RealtimeClient } from '../support/realtime-client';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(() => setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono'));

type Emit = (event: string, payload: object) => Promise<unknown>;

async function roll(
  client: RealtimeClient,
  table: Table,
  expression: string,
  visibility = 'public',
): Promise<DiceRollAckDto> {
  const parts = [{ label: null, expression }];
  const payload = { ...envelope(table.id), label: null, parts, visibility, aspect: 16 / 9 };
  const timed = client.timeout(4000);
  const emit = timed.emitWithAck as Emit;
  return diceRollAckDto.parse(await emit.call(timed, 'dice:roll', payload));
}

const catalogUrl = (table: Table = live.vharn): string => `/api/campaigns/${table.id}/custom-dice`;

async function created(url: string, payload: Record<string, unknown>): Promise<string> {
  const response = await live.http(live.ana, { method: 'POST', url, payload });
  expect(response.statusCode, response.body).toBe(201);
  return (response.json() as { id: string }).id;
}

// Every face of the Lork d8 gives Sucesso: the tally of n dice is n, whatever the physics lands.
async function vharnDice(): Promise<Readonly<{ sucessoId: string; lorkId: string }>> {
  const symbol = { name: 'Sucesso', color: 'gold', cancels: null };
  const sucessoId = await created(`${catalogUrl()}/symbols`, symbol);
  const hit = faceOf('S', [{ symbols: [{ symbolId: sucessoId, count: 1 }], value: null }]);
  const faces: CustomDieFaceDto[] = Array(8).fill(hit);
  const lorkId = await created(catalogUrl(), { code: 'L8', name: 'Lork', shape: 'd8', faces });
  await created(catalogUrl(), { code: 'F', name: 'Fate', shape: 'd6', faces: fateFaces() });
  return { sucessoId, lorkId };
}

async function fullRollOf(recorder: ReturnType<typeof recordEventsOf>): Promise<DiceRolledDto> {
  return diceRolledDto.parse(await eventPayload(recorder, 'dice:rolled'));
}

describe('dice:roll with the custom dice of the table', () => {
  it('Bia rolls 2dL8+1dF: the table hears the faces, the copies and the count', async () => {
    const { sucessoId } = await vharnDice();
    const ana = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);

    const ack = await roll(bia, live.vharn, '2dL8+1dF');

    const event = await fullRollOf(ana);
    expect(ack).toMatchObject({ ok: true, customDice: event.customDice, choice: null });
    expect(event.customDice?.map((die) => [die.code, die.shape])).toEqual([
      ['L8', 'd8'],
      ['F', 'd6'],
    ]);
    expect(event.throw?.models.map((model) => model.kind)).toEqual(['d8', 'd8', 'd6']);
    const dice = event.parts[0]!.dice;
    expect(dice.map((die) => die.custom?.die)).toEqual([0, 0, 1]);
    dice.forEach((die) => expect(die.custom?.face).toBe(die.value - 1));
    expect(event.parts[0]!.tally).toMatchObject({ raw: { [sucessoId]: 2 }, pending: 0 });
    expect(event.customSymbols?.map((symbol) => symbol.name)).toEqual(['Sucesso']);
  });

  it('a code of Vharn rolled at Quelm is INVALID_DICE_EXPRESSION', async () => {
    await vharnDice();
    const caio = await live.atTable(live.caio, live.quelm);

    expect(await roll(caio, live.quelm, '1dF')).toEqual({
      ok: false,
      error: {
        code: 'INVALID_DICE_EXPRESSION',
        message: `part 1 ("1dF") cannot be read: Custom die 'F' does not exist at this table.`,
      },
    });
  });

  it('a secret roll carries the copies only to who sees it whole', async () => {
    await vharnDice();
    const ana = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const caio = recordEventsOf(await live.atTable(live.caio, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);

    await roll(bia, live.vharn, '1dL8', 'masters');

    expect((await fullRollOf(ana)).customDice?.map((die) => die.code)).toEqual(['L8']);
    const notice = await eventPayload(caio, 'dice:rolledSecretly');
    expect(Object.keys(diceRolledSecretlyDto.parse(notice))).not.toContain('customDice');
    await silence();
    expect(caio.events.some((event) => event.name === 'dice:rolled')).toBe(false);
  });

  it('editing the die later leaves a published roll as it was; the next roll reads the edit', async () => {
    const { lorkId } = await vharnDice();
    const ana = recordEventsOf(await live.atTable(live.ana, live.vharn));
    const bia = await live.atTable(live.bia, live.vharn);
    const before = await roll(bia, live.vharn, '1dL8');
    const published = await fullRollOf(ana);
    const url = `${catalogUrl()}/${lorkId}`;

    const edited = await live.http(live.ana, { method: 'PATCH', url, payload: { name: 'Lork 2' } });
    const after = await roll(bia, live.vharn, '1dL8');

    expect(edited.statusCode, edited.body).toBe(200);
    expect(published.customDice?.[0]?.name).toBe('Lork');
    expect(before.ok && before.customDice?.[0]?.name).toBe('Lork');
    expect(after.ok && after.customDice?.[0]?.name).toBe('Lork 2');
  });
});
