import { describe, expect, it } from 'vitest';
import {
  SHEET_CONSOLE_MESSAGE_MAX_LENGTH,
  SHEET_CONSOLE_POSITIONS_MAX,
  sheetFrameMessageDto,
  sheetHostMessageDto,
} from '../../src';

const id = '00000000-0000-4000-8000-000000000001';
const adjust = {
  type: 'bars.adjust',
  requestId: '1',
  bar: 'PV',
  change: { op: 'add', amount: -5 },
};
const hp = {
  id,
  position: 0,
  label: 'PV',
  current: 20,
  max: 20,
  color: 'ember',
  visibility: 'everyone',
  display: 'number',
};

function withoutKey(source: Record<string, unknown>, key: string): Record<string, unknown> {
  const rest = { ...source };
  delete rest[key];
  return rest;
}

function stateWith(image: unknown): unknown {
  return {
    type: 'state',
    token: { name: 'Lyra', image },
    bars: [hp],
    values: { forca: 16 },
    canEdit: true,
    character: null,
    view: null,
  };
}

describe('frame to host messages', () => {
  it('accepts bars.adjust naming the bar by its label', () =>
    expect(sheetFrameMessageDto.parse(adjust)).toEqual(adjust));
  it('accepts bars.adjust naming the bar by its id', () =>
    expect(sheetFrameMessageDto.parse({ ...adjust, bar: id })).toEqual({ ...adjust, bar: id }));
  it('accepts a bar reference of 64 characters and refuses 65 or an empty one', () => {
    expect(sheetFrameMessageDto.safeParse({ ...adjust, bar: 'b'.repeat(64) }).success).toBe(true);
    expect(sheetFrameMessageDto.safeParse({ ...adjust, bar: 'b'.repeat(65) }).success).toBe(false);
    expect(sheetFrameMessageDto.safeParse({ ...adjust, bar: '' }).success).toBe(false);
  });
  it('refuses the old barId field in bars.adjust', () =>
    expect(
      sheetFrameMessageDto.safeParse({
        type: 'bars.adjust',
        requestId: '1',
        barId: id,
        change: { op: 'add', amount: -5 },
      }).success,
    ).toBe(false));
  it('accepts dice.roll with an expression, a label and a visibility', () =>
    expect(
      sheetFrameMessageDto.parse({
        type: 'dice.roll',
        requestId: '2',
        expression: ' 1d20+5 ',
        label: 'Ataque',
        visibility: 'public',
      }),
    ).toEqual({
      type: 'dice.roll',
      requestId: '2',
      expression: '1d20+5',
      label: 'Ataque',
      visibility: 'public',
    }));
  it('rolls in public when the frame sends no visibility', () =>
    expect(
      sheetFrameMessageDto.parse({ type: 'dice.roll', requestId: '2', expression: '1d6' }),
    ).toEqual({ type: 'dice.roll', requestId: '2', expression: '1d6', visibility: 'public' }));
  it('accepts values.set and ready', () => {
    expect(
      sheetFrameMessageDto.parse({ type: 'values.set', requestId: '3', changes: { notas: null } }),
    ).toEqual({ type: 'values.set', requestId: '3', changes: { notas: null } });
    expect(sheetFrameMessageDto.parse({ type: 'ready', requestId: '0' })).toEqual({
      type: 'ready',
      requestId: '0',
    });
  });
  it.each(['chat.send', 'token.move', 'values.get'])('refuses the unknown type %s', (type) =>
    expect(sheetFrameMessageDto.safeParse({ ...adjust, type }).success).toBe(false),
  );
  it.each(['tokenId', 'campaignId', 'sheetId'])('refuses a frame message choosing %s', (field) =>
    expect(sheetFrameMessageDto.safeParse({ ...adjust, [field]: id }).success).toBe(false),
  );
  it('accepts a requestId of 64 characters and refuses 65 or none', () => {
    expect(sheetFrameMessageDto.safeParse({ ...adjust, requestId: 'r'.repeat(64) }).success).toBe(
      true,
    );
    expect(sheetFrameMessageDto.safeParse({ ...adjust, requestId: 'r'.repeat(65) }).success).toBe(
      false,
    );
    expect(sheetFrameMessageDto.safeParse({ type: 'ready' }).success).toBe(false);
  });
  it('refuses values.set with a forbidden key', () =>
    expect(
      sheetFrameMessageDto.safeParse({
        type: 'values.set',
        requestId: '3',
        changes: JSON.parse('{"__proto__":{"admin":true}}') as unknown,
      }).success,
    ).toBe(false));
});

const logLine = { type: 'console', level: 'error', message: 'x is not defined', at: [] };

describe('frame to host: custom dice', () => {
  const choose = {
    type: 'dice.choose',
    requestId: '4',
    rollId: id,
    picks: [{ part: 0, die: 1, option: 0 }],
  };
  it('accepts dice.choose with the roll id and a pick per mixed die', () =>
    expect(sheetFrameMessageDto.parse(choose)).toEqual(choose));
  it('refuses dice.choose without the roll id or with option 2', () => {
    const withoutRoll = withoutKey(choose, 'rollId');
    const optionTwo = { ...choose, picks: [{ part: 0, die: 1, option: 2 }] };
    for (const message of [withoutRoll, optionTwo])
      expect(sheetFrameMessageDto.safeParse(message).success).toBe(false);
  });
  it('accepts dice.custom.list with only its request id', () =>
    expect(sheetFrameMessageDto.parse({ type: 'dice.custom.list', requestId: '5' })).toEqual({
      type: 'dice.custom.list',
      requestId: '5',
    }));
});

describe('frame console lines', () => {
  it.each(['log', 'info', 'warn', 'error', 'debug'])(
    'accepts a %s line with no requestId',
    (level) =>
      expect(sheetFrameMessageDto.parse({ ...logLine, level })).toEqual({ ...logLine, level }),
  );
  it('refuses another level', () =>
    expect(sheetFrameMessageDto.safeParse({ ...logLine, level: 'trace' }).success).toBe(false));
  it('accepts a message at the limit and refuses one character more', () => {
    const at = 'm'.repeat(SHEET_CONSOLE_MESSAGE_MAX_LENGTH);
    expect(sheetFrameMessageDto.safeParse({ ...logLine, message: at }).success).toBe(true);
    expect(sheetFrameMessageDto.safeParse({ ...logLine, message: `${at}m` }).success).toBe(false);
  });
  it('takes srcdoc positions up to the limit, each a 1-based line and a column', () => {
    const position = { line: 12, column: 0 };
    const full = Array.from({ length: SHEET_CONSOLE_POSITIONS_MAX }, () => position);
    expect(sheetFrameMessageDto.safeParse({ ...logLine, at: full }).success).toBe(true);
    expect(sheetFrameMessageDto.safeParse({ ...logLine, at: [...full, position] }).success).toBe(
      false,
    );
    expect(
      sheetFrameMessageDto.safeParse({ ...logLine, at: [{ line: 0, column: 0 }] }).success,
    ).toBe(false);
    expect(
      sheetFrameMessageDto.safeParse({ ...logLine, at: [{ line: 1.5, column: 0 }] }).success,
    ).toBe(false);
  });
  it('refuses a line with a requestId or anything else the frame should not send', () => {
    expect(sheetFrameMessageDto.safeParse({ ...logLine, requestId: '1' }).success).toBe(false);
    expect(sheetFrameMessageDto.safeParse({ ...logLine, args: [{}] }).success).toBe(false);
  });
  it('accepts the count of dropped lines, at least one', () => {
    const dropped = { type: 'console.dropped', count: 30 };
    expect(sheetFrameMessageDto.parse(dropped)).toEqual(dropped);
    expect(sheetFrameMessageDto.safeParse({ ...dropped, count: 0 }).success).toBe(false);
  });
});

describe('frame to host: a key pressed in the frame', () => {
  it('accepts one letter, in either case', () => {
    expect(sheetFrameMessageDto.parse({ type: 'shortcut', key: 'F' })).toEqual({
      type: 'shortcut',
      key: 'F',
    });
    expect(sheetFrameMessageDto.safeParse({ type: 'shortcut', key: 'f' }).success).toBe(true);
  });
  it('refuses a key that is not one letter, or a requestId', () => {
    for (const key of ['', 'FF', '1', 'Enter', 'ç'])
      expect(sheetFrameMessageDto.safeParse({ type: 'shortcut', key }).success).toBe(false);
    expect(
      sheetFrameMessageDto.safeParse({ type: 'shortcut', key: 'F', requestId: '1' }).success,
    ).toBe(false);
  });
});

describe('host to frame messages', () => {
  it('accepts a state with the token image as an ArrayBuffer', () =>
    expect(
      sheetHostMessageDto.safeParse(stateWith({ type: 'image/webp', bytes: new ArrayBuffer(4) }))
        .success,
    ).toBe(true));
  it('accepts a state with no token and no bars (a sheet with no holder)', () =>
    expect(
      sheetHostMessageDto.safeParse({
        type: 'state',
        token: null,
        bars: [],
        values: {},
        canEdit: true,
        character: null,
        view: null,
      }).success,
    ).toBe(true));
  it('refuses a state without the token field', () =>
    expect(
      sheetHostMessageDto.safeParse({
        type: 'state',
        bars: [],
        values: {},
        canEdit: true,
        character: null,
        view: null,
      }).success,
    ).toBe(false));
  it('refuses image bytes that are a view instead of an ArrayBuffer', () =>
    expect(
      sheetHostMessageDto.safeParse(stateWith({ type: 'image/webp', bytes: new Uint8Array(4) }))
        .success,
    ).toBe(false));
  it('refuses an SVG token image', () =>
    expect(
      sheetHostMessageDto.safeParse(stateWith({ type: 'image/svg+xml', bytes: new ArrayBuffer(4) }))
        .success,
    ).toBe(false));
  const d20 = { sides: 20, value: 12, status: 'kept' };
  const rolled = { expression: '1d20+5', total: 17, dice: [d20] };
  it('accepts a result with the roll of dice.roll', () =>
    expect(sheetHostMessageDto.parse({ type: 'result', requestId: '2', value: rolled })).toEqual({
      type: 'result',
      requestId: '2',
      value: rolled,
    }));
  it('refuses a roll whose die carries the 3D model indices or a fractional total', () => {
    const withModel = { ...rolled, dice: [{ ...d20, model: [0] }] };
    const fractional = { ...rolled, total: 1.5 };
    for (const value of [withModel, fractional])
      expect(sheetHostMessageDto.safeParse({ type: 'result', requestId: '2', value }).success).toBe(
        false,
      );
  });
  const symbolId = '00000000-0000-4000-8000-000000000002';
  const tally = { raw: { [symbolId]: 2 }, net: { [symbolId]: 2 }, value: 0, pending: 1 };
  const mixedFace = {
    label: 'L',
    options: [
      { symbols: [{ symbolId, count: 2 }], value: null },
      { symbols: [], value: 1 },
    ],
  };
  const lorkDie = { sides: 8, value: 3, status: 'kept', face: mixedFace, custom: 'L8' };
  const customRoll = { rollId: id, expression: '1dL8', total: 0, dice: [lorkDie], tally };
  const resultOf = (value: unknown) => ({ type: 'result', requestId: '2', value });
  it('accepts a roll of dice.roll with its id, the face and code of a custom die and the tally', () =>
    expect(sheetHostMessageDto.parse(resultOf(customRoll))).toEqual(resultOf(customRoll)));
  it('refuses a custom die face carrying its image asset: the bytes do not cross', () => {
    const face = { ...mixedFace, imageAssetId: id };
    const value = { ...customRoll, dice: [{ ...lorkDie, face }] };
    expect(sheetHostMessageDto.safeParse(resultOf(value)).success).toBe(false);
  });
  it('refuses a die with a face but no code, or a code but no face', () => {
    for (const die of [withoutKey(lorkDie, 'custom'), withoutKey(lorkDie, 'face')])
      expect(sheetHostMessageDto.safeParse(resultOf({ ...customRoll, dice: [die] })).success).toBe(
        false,
      );
  });
  it('accepts a tray roll with its id and a tally on the custom part', () => {
    const part = { ...withoutKey(customRoll, 'rollId'), label: null };
    const value = { rollId: id, total: 0, parts: [part] };
    expect(sheetHostMessageDto.parse(resultOf(value))).toEqual(resultOf(value));
  });
  it('accepts the result of dice.choose: the tally of each part, null without custom dice', () => {
    const value = { parts: [{ tally: { ...tally, pending: 0 } }, { tally: null }] };
    expect(sheetHostMessageDto.parse(resultOf(value))).toEqual(resultOf(value));
  });
  const catalogDie = {
    id,
    code: 'L8',
    name: 'Lork',
    shape: 'd8',
    faces: [mixedFace],
    planLocked: false,
  };
  const symbol = { id: symbolId, name: 'Sucesso', color: 'gold', cancels: null };
  it('accepts the result of dice.custom.list: symbols and dice with label and options', () => {
    const value = { symbols: [symbol], dice: [catalogDie] };
    expect(sheetHostMessageDto.parse(resultOf(value))).toEqual(resultOf(value));
  });
  it('refuses a dice.custom.list face carrying its image asset', () => {
    const faces = [{ ...mixedFace, imageAssetId: null }];
    const value = { symbols: [symbol], dice: [{ ...catalogDie, faces }] };
    expect(sheetHostMessageDto.safeParse(resultOf(value)).success).toBe(false);
  });
  it('accepts an error without a requestId when the message could not be read', () =>
    expect(
      sheetHostMessageDto.parse({
        type: 'error',
        requestId: null,
        code: 'INVALID_MESSAGE',
        message: 'x',
      }),
    ).toEqual({ type: 'error', requestId: null, code: 'INVALID_MESSAGE', message: 'x' }));
  it('refuses an error code that is not UPPER_SNAKE', () =>
    expect(
      sheetHostMessageDto.safeParse({
        type: 'error',
        requestId: '1',
        code: 'rate limited',
        message: 'x',
      }).success,
    ).toBe(false));
});
