import { describe, expect, it } from 'vitest';
import {
  CUSTOM_DICE_EVENTS,
  CUSTOM_DICE_MAX,
  CUSTOM_DIE_SHAPES,
  CUSTOM_DIE_SYMBOLS_MAX,
  createCustomDieRequestDto,
  createCustomDieSymbolRequestDto,
  customDiceCatalogDto,
  customDiceChangedDto,
  customDieDto,
  customDieFaceDto,
  customDieSymbolDto,
  updateCustomDieRequestDto,
  updateCustomDieSymbolRequestDto,
} from '../../src/dice/custom-die.dto';

const CAMPAIGN_ID = '0f6c2a1e-7b3d-4c5e-8f9a-1b2c3d4e5f60';
const DIE_ID = '3b1e9a52-6c4d-4f8a-9e2b-1a7c5d3f8e10';
const SUCCESS_ID = '7d2f4b8a-1c3e-4a5b-9d6f-2e8c1a4b7d90';
const FAILURE_ID = '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d';
const AT = '2026-12-06T12:00:00.000Z';

function issuesOf(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

function pathsOf(result: { error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path.join('.')) ?? [];
}

function successFace(count: number) {
  return {
    label: '',
    imageAssetId: null,
    options: [{ symbols: [{ symbolId: SUCCESS_ID, count }], value: null }],
  };
}

const FATE_PLUS = { label: '+', imageAssetId: null, options: [{ symbols: [], value: 1 }] };
const SUCCESS = { id: SUCCESS_ID, name: 'Sucesso', color: 'gold', cancels: FAILURE_ID };
const NEW_DIE = { code: 'F', name: 'Fate', shape: 'd6', faces: [FATE_PLUS] };

describe('customDieSymbolDto', () => {
  it('trims the name of a symbol', () => {
    expect(customDieSymbolDto.parse({ ...SUCCESS, name: '  Sucesso ' }).name).toBe('Sucesso');
  });

  it.each([
    ['empty after trim', '   '],
    ['25 characters', 'x'.repeat(25)],
  ])('refuses a name %s', (_case, name) => {
    expect(customDieSymbolDto.safeParse({ ...SUCCESS, name }).success).toBe(false);
  });

  it('accepts a symbol that cancels nothing', () => {
    expect(customDieSymbolDto.parse({ ...SUCCESS, cancels: null }).cancels).toBeNull();
  });

  it('normalizes a custom hex color to lower case', () => {
    expect(customDieSymbolDto.parse({ ...SUCCESS, color: '#AA3300' }).color).toBe('#aa3300');
  });

  it('refuses a color out of the palette and not a hex', () => {
    expect(customDieSymbolDto.safeParse({ ...SUCCESS, color: 'chartreuse' }).success).toBe(false);
  });
});

describe('customDieFaceDto', () => {
  it('trims the label of a face', () => {
    expect(customDieFaceDto.parse({ ...FATE_PLUS, label: ' + ' }).label).toBe('+');
  });

  it('accepts a blank face: no label, no image, no option', () => {
    const blank = { label: '', imageAssetId: null, options: [] };
    expect(customDieFaceDto.parse(blank)).toEqual(blank);
  });

  it('keeps the choice of hiding the count mark, and reads a face without it as before', () => {
    expect(customDieFaceDto.parse({ ...FATE_PLUS, hidesCount: true }).hidesCount).toBe(true);
    expect(customDieFaceDto.parse(FATE_PLUS)).not.toHaveProperty('hidesCount');
  });

  it('refuses a hidesCount that is not a boolean', () => {
    expect(customDieFaceDto.safeParse({ ...FATE_PLUS, hidesCount: 'yes' }).success).toBe(false);
  });

  it('refuses a label of 4 characters', () => {
    expect(customDieFaceDto.safeParse({ ...FATE_PLUS, label: 'ABCD' }).success).toBe(false);
  });

  it('accepts a mixed face of two options', () => {
    const mixed = {
      ...successFace(1),
      options: [successFace(1).options[0], { symbols: [], value: 2 }],
    };
    expect(customDieFaceDto.parse(mixed).options).toHaveLength(2);
  });

  it('refuses a face of 3 options', () => {
    const option = { symbols: [], value: 1 };
    const result = customDieFaceDto.safeParse({ ...FATE_PLUS, options: [option, option, option] });
    expect(pathsOf(result)).toEqual(['options']);
  });

  it.each([0, 10, 1.5])('refuses a symbol count of %s', (count) => {
    expect(customDieFaceDto.safeParse(successFace(count)).success).toBe(false);
  });

  it.each([1, 9])('accepts a symbol count of %s', (count) => {
    expect(customDieFaceDto.parse(successFace(count)).options[0]?.symbols[0]?.count).toBe(count);
  });

  it.each([-99, 0, 99])('accepts a value of %s', (value) => {
    const face = { ...FATE_PLUS, options: [{ symbols: [], value }] };
    expect(customDieFaceDto.parse(face).options[0]?.value).toBe(value);
  });

  it.each([-100, 100, 0.5])('refuses a value of %s', (value) => {
    const face = { ...FATE_PLUS, options: [{ symbols: [], value }] };
    expect(customDieFaceDto.safeParse(face).success).toBe(false);
  });

  it('refuses a symbol id that is not a uuid', () => {
    const face = {
      ...FATE_PLUS,
      options: [{ symbols: [{ symbolId: 's', count: 1 }], value: null }],
    };
    expect(customDieFaceDto.safeParse(face).success).toBe(false);
  });
});

describe('customDieDto', () => {
  const DIE = { id: DIE_ID, ...NEW_DIE, planLocked: false };

  it('reads a die with its faces and the plan lock', () => {
    expect(customDieDto.parse({ ...DIE, planLocked: true }).planLocked).toBe(true);
  });

  it('offers the shapes d4 to d20, without the d100', () => {
    expect(CUSTOM_DIE_SHAPES).toEqual(['d4', 'd6', 'd8', 'd10', 'd12', 'd20']);
  });

  it('refuses the d100 as a shape', () => {
    expect(customDieDto.safeParse({ ...DIE, shape: 'd100' }).success).toBe(false);
  });

  it('refuses a name of 33 characters', () => {
    expect(customDieDto.safeParse({ ...DIE, name: 'x'.repeat(33) }).success).toBe(false);
  });
});

describe('customDiceCatalogDto', () => {
  it('reads the symbols and the dice of the table', () => {
    const catalog = { symbols: [SUCCESS], dice: [{ id: DIE_ID, ...NEW_DIE, planLocked: false }] };
    expect(customDiceCatalogDto.parse(catalog)).toEqual(catalog);
  });

  it('refuses more symbols than the technical ceiling of 30', () => {
    expect(CUSTOM_DIE_SYMBOLS_MAX).toBe(30);
    const symbols = Array.from({ length: 31 }, () => SUCCESS);
    expect(customDiceCatalogDto.safeParse({ symbols, dice: [] }).success).toBe(false);
  });

  it('refuses more dice than the technical ceiling of 50', () => {
    expect(CUSTOM_DICE_MAX).toBe(50);
    const dice = Array.from({ length: 51 }, () => ({ id: DIE_ID, ...NEW_DIE, planLocked: false }));
    expect(customDiceCatalogDto.safeParse({ symbols: [], dice }).success).toBe(false);
  });
});

describe('createCustomDieRequestDto', () => {
  it.each(['F', 'L8', 'Boost', 'abcdefgh'])('accepts the code %s', (code) => {
    expect(createCustomDieRequestDto.parse({ ...NEW_DIE, code }).code).toBe(code);
  });

  it.each(['8x', 'abcdefghi', 'L-8', ''])('refuses the code "%s", citing it', (code) => {
    const messages = issuesOf(createCustomDieRequestDto.safeParse({ ...NEW_DIE, code }));
    expect(messages.join()).toContain(`"${code}"`);
    expect(messages.join()).toContain('expected a letter then up to 7 letters or digits');
  });

  it('trims the name of the die', () => {
    expect(createCustomDieRequestDto.parse({ ...NEW_DIE, name: ' Fate ' }).name).toBe('Fate');
  });

  it('refuses a campaignId in the body: the table comes from the route', () => {
    const result = createCustomDieRequestDto.safeParse({ ...NEW_DIE, campaignId: CAMPAIGN_ID });
    expect(result.success).toBe(false);
  });

  it('leaves the number of faces to the server: a d6 with one face passes here', () => {
    expect(createCustomDieRequestDto.parse(NEW_DIE).faces).toHaveLength(1);
  });

  it('refuses more faces than the d20 has', () => {
    const faces = Array.from({ length: 21 }, () => FATE_PLUS);
    expect(createCustomDieRequestDto.safeParse({ ...NEW_DIE, faces }).success).toBe(false);
  });
});

describe('updateCustomDieRequestDto', () => {
  it('accepts a rename alone', () => {
    expect(updateCustomDieRequestDto.parse({ name: ' Fudge ' })).toEqual({ name: 'Fudge' });
  });

  it('refuses an empty change, naming the keys it expects', () => {
    const messages = issuesOf(updateCustomDieRequestDto.safeParse({}));
    expect(messages).toEqual(['changes is empty; expected at least one of name, faces']);
  });

  it.each([
    ['code', { code: 'G' }],
    ['shape', { shape: 'd8' }],
    ['campaignId', { campaignId: CAMPAIGN_ID }],
  ])('refuses %s: fixed after creation', (_key, change) => {
    expect(updateCustomDieRequestDto.safeParse({ name: 'Fate', ...change }).success).toBe(false);
  });
});

describe('symbol requests', () => {
  const BODY = { name: ' Falha ', color: 'violet', cancels: SUCCESS_ID };

  it.each([
    ['create', createCustomDieSymbolRequestDto],
    ['update', updateCustomDieSymbolRequestDto],
  ])('%s trims the name and keeps the pair', (_kind, dto) => {
    expect(dto.parse(BODY)).toEqual({ name: 'Falha', color: 'violet', cancels: SUCCESS_ID });
  });

  it.each([
    ['create', createCustomDieSymbolRequestDto],
    ['update', updateCustomDieSymbolRequestDto],
  ])('%s refuses a campaignId in the body', (_kind, dto) => {
    expect(dto.safeParse({ ...BODY, campaignId: CAMPAIGN_ID }).success).toBe(false);
  });

  it('update without the pair is refused: the symbol is replaced whole, cancels: null included', () => {
    const result = updateCustomDieSymbolRequestDto.safeParse({ name: 'Falha', color: 'violet' });
    expect(pathsOf(result)).toEqual(['cancels']);
  });
});

describe('customDiceChangedDto', () => {
  it('names the event customDice:changed', () => {
    expect(CUSTOM_DICE_EVENTS).toEqual({ changed: 'customDice:changed' });
  });

  it('carries the whole catalog of the table', () => {
    const event = { campaignId: CAMPAIGN_ID, catalog: { symbols: [SUCCESS], dice: [] }, at: AT };
    expect(customDiceChangedDto.parse(event)).toEqual(event);
  });

  it('refuses an event without the time', () => {
    const event = { campaignId: CAMPAIGN_ID, catalog: { symbols: [], dice: [] } };
    expect(pathsOf(customDiceChangedDto.safeParse(event))).toEqual(['at']);
  });
});
