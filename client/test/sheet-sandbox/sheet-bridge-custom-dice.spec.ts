import type { CustomDiceCatalogDto, SheetFrameTrayRollDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { frameCustomDiceOf } from '@/sheet-sandbox/sheet-bridge-custom-dice';
import { SHEET_CHOICE_RATE } from '@/sheet-sandbox/sheet-bridge-host';
import { VHARN } from '../support/campaigns-api-fake';
import {
  FALHA_ID,
  LORK,
  LORK_ROLL_ID,
  lorkChosen,
  lorkRolled,
  SUCESSO_ID,
  vharnCatalog,
} from '../support/custom-dice-fakes';
import { sheetBridgeHarness, settledHost } from '../support/sheet-bridge-harness';

const IMAGE_ID = '6d7e8f9a-0b1c-4d3e-8f4a-5b6c7d8e9f0a';
const PICKS = [{ part: 0, die: 1, option: 1 }];
const choose = { type: 'dice.choose', requestId: '1', rollId: LORK_ROLL_ID, picks: PICKS };
const list = { type: 'dice.custom.list', requestId: '2' };
const CHOSEN_PARTS = lorkChosen().parts;

// The Lork die with a picture on its first face: the frame never gets the image's id.
function catalogWithImage(): CustomDiceCatalogDto {
  const [first, ...rest] = LORK.faces;
  const faces = [{ ...first!, imageAssetId: IMAGE_ID }, ...rest];
  return vharnCatalog({ dice: [{ ...LORK, faces }] });
}

describe('frameCustomDiceOf', () => {
  it('keeps the symbols and each die with its id, code and lock, the faces without image', () => {
    const framed = frameCustomDiceOf(catalogWithImage());
    expect(framed.symbols.map(({ id }) => id)).toEqual([SUCESSO_ID, FALHA_ID]);
    expect(framed.dice[0]).toMatchObject({ id: LORK.id, code: 'L', planLocked: false });
    expect(framed.dice[0]?.faces[0]).toEqual({ label: '', options: LORK.faces[0]!.options });
  });
});

describe('dice.choose from the sheet', () => {
  it('sends dice:choose for the sheet’s table and answers each part’s tally', async () => {
    const harness = await sheetBridgeHarness();
    harness.dice.chooseAnswer = { ok: true, parts: CHOSEN_PARTS };
    await harness.frameSends(choose);
    expect(harness.dice.choices).toEqual([
      { campaignId: VHARN.id, rollId: LORK_ROLL_ID, picks: PICKS },
    ]);
    expect(harness.port.ofType('result')).toEqual([
      { type: 'result', requestId: '1', value: { parts: CHOSEN_PARTS } },
    ]);
  });

  it.each([
    ['roll_choice_expired', 'ROLL_CHOICE_EXPIRED'],
    ['roll_already_chosen', 'ROLL_ALREADY_CHOSEN'],
    ['forbidden', 'FORBIDDEN'],
    ['offline', 'OFFLINE'],
  ] as const)('a %s refusal is %s citing the roll', async (kind, code) => {
    const harness = await sheetBridgeHarness();
    harness.dice.chooseAnswer = { ok: false, failure: { kind } };
    await harness.frameSends(choose);
    expect(harness.port.ofType('error')).toEqual([
      expect.objectContaining({ code, message: expect.stringContaining(LORK_ROLL_ID) }),
    ]);
  });

  it('needs no permission in the manifest nor edit rights: the server decides who chooses', async () => {
    const harness = await sheetBridgeHarness({ permissions: [], canEdit: false });
    harness.dice.chooseAnswer = { ok: true, parts: CHOSEN_PARTS };
    await harness.frameSends(choose);
    expect(harness.dice.choices).toHaveLength(1);
  });

  it(`more than ${SHEET_CHOICE_RATE.limit} in ${SHEET_CHOICE_RATE.windowMs / 1000} s is RATE_LIMITED, nothing sent`, async () => {
    const harness = await sheetBridgeHarness();
    harness.dice.chooseAnswer = { ok: true, parts: CHOSEN_PARTS };
    for (let index = 0; index <= SHEET_CHOICE_RATE.limit; index += 1)
      await harness.frameSends(choose);
    expect(harness.dice.choices).toHaveLength(SHEET_CHOICE_RATE.limit);
    expect(harness.port.ofType('error').map(({ code }) => code)).toEqual(['RATE_LIMITED']);
  });

  it('its pace is its own: rolls do not use it up', async () => {
    const harness = await sheetBridgeHarness();
    harness.dice.chooseAnswer = { ok: true, parts: CHOSEN_PARTS };
    for (let index = 0; index < 10; index += 1)
      await harness.frameSends({ type: 'dice.roll', requestId: `r${index}`, expression: '1d20' });
    await harness.frameSends(choose);
    expect(harness.dice.choices).toHaveLength(1);
  });
});

describe('rolls of custom dice from the sheet', () => {
  function lorkAck() {
    const { rollId, parts, total, customDice, customSymbols } = lorkRolled();
    return { ok: true as const, rollId, parts, total, settlesInMs: 0, customDice, customSymbols };
  }

  it('dice.tray.roll answers the roll id and each part’s tally and faces', async () => {
    const harness = await sheetBridgeHarness();
    await harness.frameSends({ type: 'dice.tray.add', requestId: '1', expression: '2dL' });
    harness.dice.answer = lorkAck();
    await harness.frameSends({ type: 'dice.tray.roll', requestId: '2' });
    harness.clock.advance(0);
    await settledHost();
    const value = harness.port.ofType('result').at(-1)?.value as SheetFrameTrayRollDto;
    expect(value.rollId).toBe(LORK_ROLL_ID);
    expect(value.parts[0]?.tally).toEqual(lorkRolled().parts[0]?.tally);
    expect(value.parts[0]?.dice[1]).toMatchObject({ custom: 'L', face: { label: '?' } });
  });
});

describe('dice.custom.list from the sheet', () => {
  it('answers the table’s catalog from the shared store, faces without image', async () => {
    const harness = await sheetBridgeHarness();
    harness.customDiceApi.catalogs.set(VHARN.id, catalogWithImage());
    await harness.frameSends(list);
    expect(harness.port.ofType('result')).toEqual([
      { type: 'result', requestId: '2', value: frameCustomDiceOf(catalogWithImage()) },
    ]);
  });

  it('a store already ready answers without reading the list again', async () => {
    const harness = await sheetBridgeHarness();
    harness.customDiceApi.catalogs.set(VHARN.id, vharnCatalog());
    await harness.customDice.getState().load();
    await harness.frameSends(list);
    expect(harness.customDiceApi.answers.callsOf('list')).toHaveLength(1);
    expect(harness.port.ofType('result')[0]?.value).toEqual(frameCustomDiceOf(vharnCatalog()));
  });

  it('a store still loading is waited for', async () => {
    const harness = await sheetBridgeHarness();
    const release = harness.customDiceApi.answers.hold('list');
    void harness.customDice.getState().load();
    await harness.frameSends(list);
    expect(harness.port.ofType('result')).toEqual([]);
    release({ ok: true, value: vharnCatalog() });
    await settledHost();
    expect(harness.port.ofType('result')[0]?.value).toEqual(frameCustomDiceOf(vharnCatalog()));
  });

  it('a second read while it waits keeps it waiting for the catalog', async () => {
    const harness = await sheetBridgeHarness();
    const release = harness.customDiceApi.answers.hold('list');
    void harness.customDice.getState().load();
    await harness.frameSends(list);
    void harness.customDice.getState().load();
    await settledHost();
    expect(harness.port.sent).toEqual([]);
    release({ ok: true, value: vharnCatalog() });
    await settledHost();
    expect(harness.port.ofType('result')[0]?.value).toEqual(frameCustomDiceOf(vharnCatalog()));
  });

  it('a list that fails is UNAVAILABLE', async () => {
    const harness = await sheetBridgeHarness();
    harness.customDiceApi.answers.answer('list', { ok: false, failure: { kind: 'offline' } });
    await harness.frameSends(list);
    expect(harness.port.ofType('error')).toEqual([
      expect.objectContaining({ requestId: '2', code: 'UNAVAILABLE' }),
    ]);
  });

  it('a room without the catalog is UNAVAILABLE', async () => {
    const harness = await sheetBridgeHarness({ withCustomDice: false });
    await harness.frameSends(list);
    expect(harness.port.ofType('error').map(({ code }) => code)).toEqual(['UNAVAILABLE']);
  });

  it('needs no permission nor edit rights', async () => {
    const harness = await sheetBridgeHarness({ permissions: [], canEdit: false });
    await harness.frameSends(list);
    expect(harness.port.ofType('result')).toHaveLength(1);
  });
});
