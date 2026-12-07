import { describe, expect, it } from 'vitest';
import {
  DICE_CHOICE_ERROR_CODES,
  DICE_CHOICE_PICKS_MAX,
  diceChooseAckDto,
  diceChooseCommandDto,
  diceChosenDto,
} from '../../src/dice/dice-choice.dto';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';
const CAMPAIGN_ID = '3b9c1a7e-5d2f-4e8a-b6c4-1f0e9d8c7b6a';
const ROLL_ID = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';
const CAIO_ID = '6e5d4c3b-2a1f-4e0d-9c8b-7a6f5e4d3c2b';
const SUCESSO_ID = '7f6e5d4c-3b2a-4f1e-8d0c-9b8a7f6e5d4c';
const AT = '2026-10-25T12:01:00.000Z';

const PICK = { part: 0, die: 1, option: 1 };
const COMMAND = { actionId: ACTION_ID, campaignId: CAMPAIGN_ID, rollId: ROLL_ID, picks: [PICK] };
const TALLY = { raw: { [SUCESSO_ID]: 2 }, net: { [SUCESSO_ID]: 2 }, value: 0, pending: 0 };

function messagesOf(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe('diceChooseCommandDto', () => {
  it('a pick per mixed die, by part and die, is accepted', () => {
    expect(diceChooseCommandDto.parse(COMMAND)).toEqual(COMMAND);
  });

  it('a forged userId is refused: who chooses comes from the connection', () => {
    expect(diceChooseCommandDto.safeParse({ ...COMMAND, userId: CAIO_ID }).success).toBe(false);
  });

  it.each([
    ['no pick', []],
    ['one pick past the limit', Array.from({ length: DICE_CHOICE_PICKS_MAX + 1 }, () => PICK)],
  ])('a choice with %s is refused', (_label, picks) => {
    expect(diceChooseCommandDto.safeParse({ ...COMMAND, picks }).success).toBe(false);
  });

  it.each([
    ['option 2: a mixed face has two options', { ...PICK, option: 2 }],
    ['part 10: a roll has ten parts', { ...PICK, part: 10 }],
    ['a negative die', { ...PICK, die: -1 }],
    ['a fractional die', { ...PICK, die: 0.5 }],
  ])('a pick with %s is refused', (_label, pick) => {
    expect(diceChooseCommandDto.safeParse({ ...COMMAND, picks: [pick] }).success).toBe(false);
  });

  it('two picks for the same die are refused citing the part and the die', () => {
    const picks = [PICK, { ...PICK, option: 0 }];

    const messages = messagesOf(diceChooseCommandDto.safeParse({ ...COMMAND, picks }));

    expect(messages).toEqual(['pick of part 0 die 1 repeats; expected one pick per die']);
  });

  it('the same die index in two parts is two dice, accepted', () => {
    const picks = [PICK, { ...PICK, part: 1 }];

    expect(diceChooseCommandDto.safeParse({ ...COMMAND, picks }).success).toBe(true);
  });
});

describe('diceChooseAckDto', () => {
  it('a success carries the tally of each part, null where the part has no custom die', () => {
    const success = { ok: true, parts: [{ tally: TALLY }, { tally: null }] };

    expect(diceChooseAckDto.parse(success)).toEqual(success);
  });

  it('a success without parts is refused', () => {
    expect(diceChooseAckDto.safeParse({ ok: true, parts: [] }).success).toBe(false);
  });

  it('a failure carries the API error, as an expired choice', () => {
    const failure = {
      ok: false,
      error: { code: DICE_CHOICE_ERROR_CODES.expired, message: 'The choice closed.' },
    };

    expect(diceChooseAckDto.parse(failure)).toEqual(failure);
  });
});

describe('DICE_CHOICE_ERROR_CODES', () => {
  it('names the expired and the repeated choice', () => {
    expect(DICE_CHOICE_ERROR_CODES).toEqual({
      expired: 'ROLL_CHOICE_EXPIRED',
      alreadyChosen: 'ROLL_ALREADY_CHOSEN',
    });
  });
});

describe('diceChosenDto', () => {
  const chosen = {
    campaignId: CAMPAIGN_ID,
    rollId: ROLL_ID,
    chooserId: CAIO_ID,
    picks: [PICK],
    parts: [{ tally: TALLY }],
    at: AT,
  };

  it('the event carries who chose, the picks and the final tally of each part', () => {
    expect(diceChosenDto.parse(chosen)).toEqual(chosen);
  });

  it('an event without who chose is refused', () => {
    const rest: Record<string, unknown> = { ...chosen };
    delete rest['chooserId'];

    expect(diceChosenDto.safeParse(rest).success).toBe(false);
  });

  it('an event whose tally still has a negative count is refused', () => {
    const parts = [{ tally: { ...TALLY, net: { [SUCESSO_ID]: -1 } } }];

    expect(diceChosenDto.safeParse({ ...chosen, parts }).success).toBe(false);
  });
});
