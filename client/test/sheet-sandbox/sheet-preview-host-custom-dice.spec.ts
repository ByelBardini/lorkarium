import { describe, expect, it } from 'vitest';
import { frameCustomDiceOf } from '@/sheet-sandbox/sheet-bridge-custom-dice';
import { createSheetPreviewHost } from '@/sheet-sandbox/sheet-preview-host';
import { VHARN } from '../support/campaigns-api-fake';
import {
  CustomDiceApiFake,
  CustomDiceEventsFake,
  LORK_ROLL_ID,
  vharnCatalog,
} from '../support/custom-dice-fakes';
import { noDocuments, settledHost } from '../support/sheet-bridge-harness';
import { SheetHostPortFake } from '../support/sheet-host-port-fake';

const list = { type: 'dice.custom.list', requestId: '2' };
const choose = {
  type: 'dice.choose',
  requestId: '3',
  rollId: LORK_ROLL_ID,
  picks: [{ part: 0, die: 1, option: 0 }],
};

function readyPreview(withTable: boolean) {
  const port = new SheetHostPortFake();
  const api = new CustomDiceApiFake();
  api.catalogs.set(VHARN.id, vharnCatalog());
  const customDice = { api, events: new CustomDiceEventsFake() };
  const documents = { sources: noDocuments(), campaignId: VHARN.id, customDice };
  createSheetPreviewHost(port, withTable ? { documents } : {});
  port.fromFrame({ type: 'ready', requestId: '1' });
  return { port, api };
}

describe('sheet preview host: custom dice', () => {
  it('dice.custom.list answers the table’s catalog, without a manifest permission', async () => {
    const { port } = readyPreview(true);
    port.fromFrame(list);
    await settledHost();
    expect(port.ofType('result').at(-1)).toEqual({
      type: 'result',
      requestId: '2',
      value: frameCustomDiceOf(vharnCatalog()),
    });
  });

  it('without the table, dice.custom.list is PREVIEW_ONLY', async () => {
    const { port } = readyPreview(false);
    port.fromFrame(list);
    await settledHost();
    expect(port.ofType('error').map(({ code }) => code)).toEqual(['PREVIEW_ONLY']);
  });

  it('with the documents but not the dice of the table, dice.custom.list is PREVIEW_ONLY', async () => {
    const port = new SheetHostPortFake();
    createSheetPreviewHost(port, { documents: { sources: noDocuments(), campaignId: VHARN.id } });
    port.fromFrame({ type: 'ready', requestId: '1' });
    port.fromFrame(list);
    await settledHost();
    expect(port.ofType('error').map(({ code }) => code)).toEqual(['PREVIEW_ONLY']);
  });

  it('dice.choose is PREVIEW_ONLY: the preview rolls nothing to choose on', async () => {
    const { port } = readyPreview(true);
    port.fromFrame(choose);
    await settledHost();
    expect(port.ofType('error')).toEqual([
      expect.objectContaining({ requestId: '3', code: 'PREVIEW_ONLY' }),
    ]);
  });
});
