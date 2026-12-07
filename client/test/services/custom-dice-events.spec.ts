import { beforeEach, describe, expect, it } from 'vitest';
import type { CustomDiceCatalogDto } from '@lorkarium/contracts';
import { RealtimeCustomDiceEvents } from '@/services/custom-dice-events';
import { QUELM, VHARN } from '../support/campaigns-api-fake';
import { FATE, vharnCatalog } from '../support/custom-dice-fakes';
import { RealtimeTransportFake } from '../support/realtime-transport-fake';

const EVENT = 'customDice:changed';
const AT = '2026-10-25T20:00:00.000Z';

function changed(campaignId: string, catalog: unknown) {
  return { campaignId, catalog, at: AT };
}

describe('RealtimeCustomDiceEvents', () => {
  let transport: RealtimeTransportFake;
  let heard: CustomDiceCatalogDto[];

  beforeEach(() => {
    transport = new RealtimeTransportFake();
    heard = [];
  });

  function listen(campaignId = VHARN.id) {
    return new RealtimeCustomDiceEvents(transport).onChanged(campaignId, (catalog) =>
      heard.push(catalog),
    );
  }

  it('a customDice:changed of the table reaches the listener with the whole catalog', () => {
    listen();
    transport.serverEmits(EVENT, changed(VHARN.id, vharnCatalog()));
    expect(heard).toEqual([vharnCatalog()]);
  });

  it('a customDice:changed of another table is not heard', () => {
    listen();
    transport.serverEmits(EVENT, changed(QUELM.id, vharnCatalog()));
    expect(heard).toEqual([]);
  });

  it('a customDice:changed outside the DTO is dropped', () => {
    listen();
    const brokenDie = { ...FATE, shape: 'd100' };
    transport.serverEmits(EVENT, changed(VHARN.id, vharnCatalog({ dice: [brokenDie as never] })));
    expect(heard).toEqual([]);
  });

  it('after unsubscribing nothing more is heard and the socket stops listening', () => {
    const stop = listen();
    stop();
    transport.serverEmits(EVENT, changed(VHARN.id, vharnCatalog()));
    expect(heard).toEqual([]);
    expect(transport.listenedEvents()).not.toContain(EVENT);
  });
});
