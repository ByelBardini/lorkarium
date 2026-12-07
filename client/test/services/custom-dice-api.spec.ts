import { beforeEach, describe, expect, it } from 'vitest';
import { HttpCustomDiceApi } from '@/services/custom-dice-api';
import { VHARN } from '../support/campaigns-api-fake';
import {
  FALHA,
  FATE,
  FATE_ID,
  SUCESSO,
  SUCESSO_ID,
  dieInputOf,
  symbolInputOf,
  vharnCatalog,
} from '../support/custom-dice-fakes';
import { HttpTransportFake } from '../support/http-transport-fake';

const CATALOG = `/campaigns/${VHARN.id}/custom-dice`;
const FATE_PATH = `${CATALOG}/${FATE_ID}`;
const SYMBOLS = `${CATALOG}/symbols`;
const SUCESSO_PATH = `${SYMBOLS}/${SUCESSO_ID}`;

function apiError(code: string, extra: object = {}) {
  return { code, message: 'x', ...extra };
}

const PLAN_LIMIT = { resource: 'customDice', limit: 5, plan: 'narrador', holder: 'table' };

describe('HttpCustomDiceApi', () => {
  let transport: HttpTransportFake;
  let api: HttpCustomDiceApi;

  beforeEach(() => {
    transport = new HttpTransportFake();
    api = new HttpCustomDiceApi(transport);
  });

  it('list gets the catalog of the table', async () => {
    transport.respondWith(200, vharnCatalog());
    expect(await api.list(VHARN.id)).toEqual({ ok: true, value: vharnCatalog() });
    expect(transport.requests).toEqual([{ method: 'GET', path: CATALOG, body: undefined }]);
  });

  it('list of a body outside the DTO is unexpected', async () => {
    transport.respondWith(200, { symbols: [SUCESSO] });
    expect(await api.list(VHARN.id)).toEqual({ ok: false, failure: { kind: 'unexpected' } });
  });

  it('createDie posts the die and yields it as created', async () => {
    const input = dieInputOf(FATE);
    transport.respondWith(201, FATE);
    expect(await api.createDie(VHARN.id, input)).toEqual({ ok: true, value: FATE });
    expect(transport.requests).toEqual([{ method: 'POST', path: CATALOG, body: input }]);
  });

  it('updateDie patches that die with the changes alone', async () => {
    const renamed = { ...FATE, name: 'Fudge' };
    transport.respondWith(200, renamed);
    expect(await api.updateDie(VHARN.id, FATE_ID, { name: 'Fudge' })).toEqual({
      ok: true,
      value: renamed,
    });
    expect(transport.requests).toEqual([
      { method: 'PATCH', path: FATE_PATH, body: { name: 'Fudge' } },
    ]);
  });

  it('deleteDie deletes that die and a 204 yields ok', async () => {
    transport.respondWith(204, null);
    expect(await api.deleteDie(VHARN.id, FATE_ID)).toEqual({ ok: true, value: null });
    expect(transport.requests).toEqual([{ method: 'DELETE', path: FATE_PATH, body: undefined }]);
  });

  it('createSymbol posts the symbol and yields it', async () => {
    const input = symbolInputOf(FALHA);
    transport.respondWith(201, FALHA);
    expect(await api.createSymbol(VHARN.id, input)).toEqual({ ok: true, value: FALHA });
    expect(transport.requests).toEqual([{ method: 'POST', path: SYMBOLS, body: input }]);
  });

  it('updateSymbol patches that symbol with the whole body', async () => {
    const input = symbolInputOf(SUCESSO);
    transport.respondWith(200, SUCESSO);
    expect(await api.updateSymbol(VHARN.id, SUCESSO_ID, input)).toEqual({
      ok: true,
      value: SUCESSO,
    });
    expect(transport.requests).toEqual([{ method: 'PATCH', path: SUCESSO_PATH, body: input }]);
  });

  it('deleteSymbol deletes that symbol and a 204 yields ok', async () => {
    transport.respondWith(204, null);
    expect(await api.deleteSymbol(VHARN.id, SUCESSO_ID)).toEqual({ ok: true, value: null });
    expect(transport.requests).toEqual([{ method: 'DELETE', path: SUCESSO_PATH, body: undefined }]);
  });

  it('a 201 body outside the DTO is unexpected', async () => {
    transport.respondWith(201, { ...FATE, shape: 'd100' });
    const input = dieInputOf(FATE);
    expect(await api.createDie(VHARN.id, input)).toEqual({
      ok: false,
      failure: { kind: 'unexpected' },
    });
  });

  it('SYMBOL_IN_USE answers symbol_in_use with the names of the dice that use it', async () => {
    transport.respondWith(409, apiError('SYMBOL_IN_USE', { usedByDice: ['Lork', 'Fate'] }));
    expect(await api.deleteSymbol(VHARN.id, SUCESSO_ID)).toEqual({
      ok: false,
      failure: { kind: 'symbol_in_use', dice: ['Lork', 'Fate'] },
    });
  });

  it('SYMBOL_IN_USE without the names answers symbol_in_use with none', async () => {
    transport.respondWith(409, apiError('SYMBOL_IN_USE'));
    expect(await api.deleteSymbol(VHARN.id, SUCESSO_ID)).toEqual({
      ok: false,
      failure: { kind: 'symbol_in_use', dice: [] },
    });
  });

  it('PLAN_LIMIT answers plan_limit with what the sentence needs', async () => {
    transport.respondWith(403, apiError('PLAN_LIMIT', { planLimit: PLAN_LIMIT }));
    const input = dieInputOf(FATE);
    expect(await api.createDie(VHARN.id, input)).toEqual({
      ok: false,
      failure: { kind: 'plan_limit', planLimit: PLAN_LIMIT },
    });
  });

  it.each([
    [409, 'CUSTOM_DIE_CODE_TAKEN', 'code_taken'],
    [404, 'CUSTOM_DIE_NOT_FOUND', 'not_found'],
    [400, 'INVALID_CUSTOM_DIE', 'invalid_die'],
    [400, 'CUSTOM_DICE_LIMIT', 'limit'],
    [404, 'SYMBOL_NOT_FOUND', 'not_found'],
    [409, 'SYMBOL_NAME_TAKEN', 'symbol_name_taken'],
    [400, 'SYMBOL_LIMIT', 'symbol_limit'],
    [400, 'INVALID_SYMBOL_PAIR', 'invalid_symbol_pair'],
    [404, 'ASSET_NOT_FOUND', 'image_not_found'],
    [404, 'CAMPAIGN_NOT_FOUND', 'not_found'],
    [403, 'FORBIDDEN', 'forbidden'],
    [400, 'INVALID_BODY', 'invalid'],
    [401, 'UNAUTHENTICATED', 'unauthenticated'],
    [500, 'INTERNAL_ERROR', 'unexpected'],
  ])('a %i %s answers %s', async (status, code, kind) => {
    transport.respondWith(status, apiError(code));
    expect(await api.updateDie(VHARN.id, FATE_ID, { name: 'Fudge' })).toEqual({
      ok: false,
      failure: { kind },
    });
  });

  it('a 429 answers rate_limited with the seconds of Retry-After', async () => {
    transport.respondWith(429, apiError('RATE_LIMITED'), { 'retry-after': '7' });
    expect(await api.deleteDie(VHARN.id, FATE_ID)).toEqual({
      ok: false,
      failure: { kind: 'rate_limited', retryAfterSeconds: 7 },
    });
  });

  it('a network down answers offline', async () => {
    transport.failWithNetworkDown();
    expect(await api.list(VHARN.id)).toEqual({ ok: false, failure: { kind: 'offline' } });
  });
});
