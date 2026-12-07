import { beforeEach, describe, expect, it } from 'vitest';
import { SHEET_BRIDGE_BOOTSTRAP } from '@/sheet-sandbox/sheet-bridge-bootstrap';
import { frameCustomDiceOf } from '@/sheet-sandbox/sheet-bridge-custom-dice';
import {
  LORK,
  LORK_ROLL_ID,
  lorkChosen,
  lorkRolled,
  vharnCatalog,
} from '../support/custom-dice-fakes';
import { SheetFrameWindowFake, SheetPortFake } from '../support/sheet-frame-fakes';

const PICKS = [{ part: 0, die: 1, option: 1 as const }];
const TALLY = lorkRolled().parts[0]!.tally!;
const MIXED = { label: LORK.faces[3]!.label, options: LORK.faces[3]!.options };

let frame: SheetFrameWindowFake;
let port: SheetPortFake;

// The exact text the srcdoc embeds, run with the fake as its `window`.
beforeEach(() => {
  frame = new SheetFrameWindowFake();
  new Function('window', SHEET_BRIDGE_BOOTSTRAP)(frame);
  port = new SheetPortFake();
  frame.handOff(port);
});

describe('sheet bridge bootstrap: custom dice', () => {
  it('dice.choose sends the roll id and the picks', () => {
    void frame.sdk.dice.choose(LORK_ROLL_ID, PICKS);
    expect(port.sent).toEqual([
      { type: 'dice.choose', requestId: '1', rollId: LORK_ROLL_ID, picks: PICKS },
    ]);
  });

  it('dice.choose resolves with the tally of each part', async () => {
    const chosen = frame.sdk.dice.choose(LORK_ROLL_ID, PICKS);
    const parts = lorkChosen().parts;
    port.deliver({ type: 'result', requestId: '1', value: { parts } });
    await expect(chosen).resolves.toEqual({ parts });
  });

  it('dice.choose rejects with the host’s code', async () => {
    const chosen = frame.sdk.dice.choose(LORK_ROLL_ID, PICKS);
    port.deliver({ type: 'error', requestId: '1', code: 'ROLL_CHOICE_EXPIRED', message: 'late' });
    await expect(chosen).rejects.toMatchObject({ code: 'ROLL_CHOICE_EXPIRED' });
  });

  it('dice.custom.list sends its request and resolves with symbols and dice', async () => {
    const listed = frame.sdk.dice.custom.list();
    expect(port.sent).toEqual([{ type: 'dice.custom.list', requestId: '1' }]);
    const catalog = frameCustomDiceOf(vharnCatalog());
    port.deliver({ type: 'result', requestId: '1', value: catalog });
    await expect(listed).resolves.toEqual(catalog);
  });

  it('dice.roll resolves with the roll id, the tally and each custom face', async () => {
    const rolled = frame.sdk.dice.roll({ expression: '2dL' });
    const value = {
      rollId: LORK_ROLL_ID,
      expression: '2dL',
      total: 0,
      dice: [{ sides: 4, value: 4, status: 'kept', custom: 'L', face: MIXED }],
      tally: TALLY,
    };
    port.deliver({ type: 'result', requestId: '1', value });
    await expect(rolled).resolves.toEqual(value);
  });

  it('dice.tray.roll keeps the roll id', async () => {
    const rolled = frame.sdk.dice.tray.roll();
    const part = { label: null, expression: '2dL', total: 0, dice: [], tally: TALLY };
    const value = { rollId: LORK_ROLL_ID, total: 0, parts: [part] };
    port.deliver({ type: 'result', requestId: '1', value });
    await expect(rolled).resolves.toEqual(value);
  });

  it('a roll’s value is a copy: changing it changes no later answer', async () => {
    const value = { parts: lorkChosen().parts };
    const chosen = frame.sdk.dice.choose(LORK_ROLL_ID, PICKS);
    port.deliver({ type: 'result', requestId: '1', value });
    const answer = await chosen;
    expect(answer).not.toBe(value);
    expect(answer).toEqual(value);
  });
});
