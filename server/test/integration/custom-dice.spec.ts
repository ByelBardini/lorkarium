import {
  CUSTOM_DICE_EVENTS,
  customDiceCatalogDto,
  customDiceChangedDto,
  type CustomDieFaceDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { AssetsDao } from '../../src/modules/assets/assets.dao';
import { CustomDiceDao } from '../../src/modules/custom-dice/custom-dice.dao';
import { setAccountPlan } from '../support/account-plans';
import { newAssetPo } from '../support/assets-factories';
import { faceOf, fateFaces } from '../support/custom-dice-fakes';
import { eventPayload } from '../support/live-table';
import { recordEventsOf } from '../support/realtime-client';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(() => setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono'));

const catalogUrl = (table: Table = live.vharn): string => `/api/campaigns/${table.id}/custom-dice`;
const fate = { code: 'F', name: 'Fate', shape: 'd6', faces: fateFaces() };

type Payload = Record<string, unknown>;

function createDie(payload: Payload = fate, user = live.ana, table: Table = live.vharn) {
  return live.http(user, { method: 'POST', url: catalogUrl(table), payload });
}

function createSymbol(payload: Payload, user = live.ana) {
  return live.http(user, { method: 'POST', url: `${catalogUrl()}/symbols`, payload });
}

function facesGiving(symbolId: string): CustomDieFaceDto[] {
  const faces = fateFaces();
  faces[0] = faceOf('S', [{ symbols: [{ symbolId, count: 1 }], value: null }]);
  return faces;
}

async function dieFaceImage(table: Table): Promise<string> {
  const asset = newAssetPo({ campaignId: table.id, purpose: 'die_face', width: 128, height: 128 });
  return (await new AssetsDao(live.connection.db).insert(asset)).id;
}

describe('the custom dice of a table over HTTP', () => {
  it('the master creates a die and Caio, a player, gets the whole catalog live', async () => {
    const caio = recordEventsOf(await live.atTable(live.caio, live.vharn));

    const response = await createDie();

    expect(response.statusCode, response.body).toBe(201);
    const event = customDiceChangedDto.parse(await eventPayload(caio, CUSTOM_DICE_EVENTS.changed));
    expect(event.campaignId).toBe(live.vharn.id);
    expect(event.catalog.dice).toEqual([response.json()]);
  });

  it('Caio, a player, cannot create a die: 403 FORBIDDEN', async () => {
    const response = await createDie(fate, live.caio);

    expect(response.statusCode, response.body).toBe(403);
    expect(response.json()).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('a spectator reads the catalog', async () => {
    expect((await createDie()).statusCode).toBe(201);
    const duda = await live.signUp('Duda');
    await live.joinAsSpectator(duda, live.vharn);

    const response = await live.http(duda, { method: 'GET', url: catalogUrl() });

    expect(response.statusCode, response.body).toBe(200);
    const catalog = customDiceCatalogDto.parse(response.json());
    expect(catalog.dice.map((die) => die.code)).toEqual(['F']);
  });

  it('a code already in the table, whatever its case, is 409 CUSTOM_DIE_CODE_TAKEN', async () => {
    expect((await createDie()).statusCode).toBe(201);

    const response = await createDie({ ...fate, code: 'f' });

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json()).toMatchObject({ code: 'CUSTOM_DIE_CODE_TAKEN' });
  });

  it('a d6 with 5 faces is 400 INVALID_CUSTOM_DIE with the domain message', async () => {
    const response = await createDie({ ...fate, faces: fateFaces().slice(0, 5) });

    expect(response.statusCode, response.body).toBe(400);
    expect(response.json()).toEqual({
      code: 'INVALID_CUSTOM_DIE',
      message: 'Custom die F has 5 faces: expected 6 for d6.',
    });
  });

  it('a campaignId in the body is 400 and creates nothing', async () => {
    const response = await createDie({ ...fate, campaignId: live.quelm.id });

    expect(response.statusCode, response.body).toBe(400);
    expect(response.json()).toMatchObject({ code: 'INVALID_BODY' });
    expect(await new CustomDiceDao(live.connection.db).countOf(live.vharn.id)).toBe(0);
  });

  it('a face image of another table is 404 ASSET_NOT_FOUND', async () => {
    const faces = fateFaces();
    faces[0] = faceOf('+', [{ symbols: [], value: 1 }], await dieFaceImage(live.quelm));

    const response = await createDie({ ...fate, faces });

    expect(response.statusCode, response.body).toBe(404);
    expect(response.json()).toMatchObject({ code: 'ASSET_NOT_FOUND' });
  });

  it('a face image of the table is kept by the die', async () => {
    const imageId = await dieFaceImage(live.vharn);
    const faces = fateFaces();
    faces[0] = faceOf('+', [{ symbols: [], value: 1 }], imageId);

    const response = await createDie({ ...fate, faces });

    expect(response.statusCode, response.body).toBe(201);
    expect(response.json().faces[0].imageAssetId).toBe(imageId);
  });
});

describe('the symbols of a table over HTTP', () => {
  it('Falha cancelling Sucesso is written on both symbols', async () => {
    const sucesso = (await createSymbol({ name: 'Sucesso', color: 'gold', cancels: null })).json();

    const falha = await createSymbol({ name: 'Falha', color: 'violet', cancels: sucesso.id });

    expect(falha.statusCode, falha.body).toBe(201);
    const catalog = (await live.http(live.ana, { method: 'GET', url: catalogUrl() })).json();
    expect(catalog.symbols).toEqual([
      { ...sucesso, cancels: falha.json().id },
      { id: falha.json().id, name: 'Falha', color: 'violet', cancels: sucesso.id },
    ]);
  });

  it('deleting a symbol a die gives is 409 SYMBOL_IN_USE with the names of the dice', async () => {
    const sucesso = (await createSymbol({ name: 'Sucesso', color: 'gold', cancels: null })).json();
    const lork = { code: 'L', name: 'Lork', shape: 'd6', faces: facesGiving(sucesso.id) };
    expect((await createDie(lork)).statusCode).toBe(201);
    const url = `${catalogUrl()}/symbols/${sucesso.id}`;

    const response = await live.http(live.ana, { method: 'DELETE', url });

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json()).toMatchObject({ code: 'SYMBOL_IN_USE', usedByDice: ['Lork'] });
  });

  it('renaming a symbol to a name already used is 409 SYMBOL_NAME_TAKEN', async () => {
    await createSymbol({ name: 'Sucesso', color: 'gold', cancels: null });
    const falha = (await createSymbol({ name: 'Falha', color: 'rose', cancels: null })).json();
    const url = `${catalogUrl()}/symbols/${falha.id}`;
    const payload = { name: 'SUCESSO', color: 'rose', cancels: null };

    const response = await live.http(live.ana, { method: 'PATCH', url, payload });

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json()).toMatchObject({ code: 'SYMBOL_NAME_TAKEN' });
  });
});

describe('the catalog of one table is closed to another (§2.6)', () => {
  let fateId: string;

  beforeEach(async () => {
    fateId = (await createDie()).json().id;
  });

  it('Quelm does not see the dice of Vharn', async () => {
    const response = await live.http(live.caio, { method: 'GET', url: catalogUrl(live.quelm) });

    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ symbols: [], dice: [] });
  });

  it.each(['PATCH', 'DELETE'] as const)(
    'the master of Quelm cannot %s a die of Vharn through Quelm: 404',
    async (method) => {
      const url = `${catalogUrl(live.quelm)}/${fateId}`;
      const payload = method === 'PATCH' ? { name: 'Roubado' } : undefined;

      const response = await live.http(live.caio, { method, url, payload });

      expect(response.statusCode, response.body).toBe(404);
      expect(response.json()).toMatchObject({ code: 'CUSTOM_DIE_NOT_FOUND' });
      const [die] = await new CustomDiceDao(live.connection.db).listOf(live.vharn.id);
      expect(die?.name).toBe('Fate');
    },
  );

  it('someone outside Vharn cannot read its catalog: 404', async () => {
    const edu = await live.signUp('Edu');

    const response = await live.http(edu, { method: 'GET', url: catalogUrl() });

    expect(response.statusCode, response.body).toBe(404);
    expect(response.json()).toMatchObject({ code: 'CAMPAIGN_NOT_FOUND' });
  });
});
