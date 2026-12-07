import { beforeEach, describe, expect, it } from 'vitest';
import { customDiceStoreOf, type CustomDiceSources } from '@/stores/custom-dice-store';
import { QUELM, VHARN } from '../support/campaigns-api-fake';
import {
  CustomDiceApiFake,
  CustomDiceEventsFake,
  FATE,
  LORK,
  SUCESSO,
  vharnCatalog,
} from '../support/custom-dice-fakes';

const EMPTY = { symbols: [], dice: [] };

describe('custom dice store', () => {
  let api: CustomDiceApiFake;
  let events: CustomDiceEventsFake;
  let sources: CustomDiceSources;

  beforeEach(() => {
    api = new CustomDiceApiFake();
    events = new CustomDiceEventsFake();
    sources = { api, events };
    api.catalogs.set(VHARN.id, vharnCatalog());
  });

  it('the same table gets the same store; another table or other sources, another one', () => {
    const vharn = customDiceStoreOf(sources, VHARN.id);
    expect(customDiceStoreOf(sources, VHARN.id)).toBe(vharn);
    expect(customDiceStoreOf(sources, QUELM.id)).not.toBe(vharn);
    expect(customDiceStoreOf({ api, events }, VHARN.id)).not.toBe(vharn);
  });

  it('starts idle and empty', () => {
    const state = customDiceStoreOf(sources, VHARN.id).getState();
    expect({ status: state.status, catalog: state.catalog, failure: state.failure }).toEqual({
      status: 'idle',
      catalog: EMPTY,
      failure: null,
    });
  });

  it('load is loading while the list is on its way, then ready with the catalog of the table', async () => {
    const release = api.answers.hold('list');
    const store = customDiceStoreOf(sources, VHARN.id);

    const loading = store.getState().load();
    expect(store.getState().status).toBe('loading');
    release({ ok: true, value: vharnCatalog() });
    await loading;

    expect(store.getState().status).toBe('ready');
    expect(store.getState().catalog).toEqual(vharnCatalog());
    expect(api.answers.callsOf('list')).toEqual([VHARN.id]);
  });

  it('a list that fails leaves it failed with the failure and the catalog it had', async () => {
    api.answers.answer('list', { ok: false, failure: { kind: 'offline' } });
    const store = customDiceStoreOf(sources, VHARN.id);

    await store.getState().load();

    expect(store.getState().status).toBe('failed');
    expect(store.getState().failure).toEqual({ kind: 'offline' });
    expect(store.getState().catalog).toEqual(EMPTY);
  });

  it('a load that succeeds after a failure clears the failure', async () => {
    api.answers.answer('list', { ok: false, failure: { kind: 'offline' } });
    const store = customDiceStoreOf(sources, VHARN.id);
    await store.getState().load();
    api.answers.clear('list');

    await store.getState().load();

    expect(store.getState().failure).toBeNull();
    expect(store.getState().status).toBe('ready');
  });

  it('customDice:changed replaces the whole list and makes it ready', () => {
    const store = customDiceStoreOf(sources, VHARN.id);
    const onlyFate = { symbols: [], dice: [FATE] };

    events.changed(VHARN.id, vharnCatalog());
    events.changed(VHARN.id, onlyFate);

    expect(store.getState().catalog).toEqual(onlyFate);
    expect(store.getState().status).toBe('ready');
  });

  it('customDice:changed of another table leaves this one alone', () => {
    const store = customDiceStoreOf(sources, VHARN.id);
    events.changed(QUELM.id, vharnCatalog());
    expect(store.getState().catalog).toEqual(EMPTY);
  });

  it('a load asked before an event answers late and is dropped: the event is newer', async () => {
    const release = api.answers.hold('list');
    const store = customDiceStoreOf(sources, VHARN.id);
    const newer = { symbols: [SUCESSO], dice: [LORK] };

    const loading = store.getState().load();
    events.changed(VHARN.id, newer);
    release({ ok: true, value: vharnCatalog() });
    await loading;

    expect(store.getState().catalog).toEqual(newer);
    expect(store.getState().status).toBe('ready');
  });

  it('a failed load asked before an event does not undo the ready list', async () => {
    const release = api.answers.hold('list');
    const store = customDiceStoreOf(sources, VHARN.id);

    const loading = store.getState().load();
    events.changed(VHARN.id, vharnCatalog());
    release({ ok: false, failure: { kind: 'offline' } });
    await loading;

    expect(store.getState().status).toBe('ready');
    expect(store.getState().failure).toBeNull();
  });

  it('a load asked after an event is applied', async () => {
    const store = customDiceStoreOf(sources, VHARN.id);
    events.changed(VHARN.id, { symbols: [], dice: [FATE] });

    await store.getState().load();

    expect(store.getState().catalog).toEqual(vharnCatalog());
  });

  it('listens once per table, however many times the store is asked for', () => {
    customDiceStoreOf(sources, VHARN.id);
    customDiceStoreOf(sources, VHARN.id);
    expect(events.listening(VHARN.id)).toBe(1);
  });
});
