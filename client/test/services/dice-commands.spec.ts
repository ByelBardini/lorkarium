import { beforeEach, describe, expect, it } from 'vitest';
import { RealtimeDiceCommands, type DiceRollRequest } from '@/services/dice-commands';
import { VHARN } from '../support/campaigns-api-fake';
import { LORK_ROLL_ID, lorkChosen } from '../support/custom-dice-fakes';
import { BIA_ROLL_ID, biaRollAck } from '../support/dice-fixtures';
import { RealtimeTransportFake } from '../support/realtime-transport-fake';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';
const EVENT = 'dice:roll';
const ACERTO: DiceRollRequest = {
  label: 'Acerto',
  parts: [{ label: null, expression: '1d20+5' }],
  visibility: 'public',
  aspect: 1.78,
};

function refusal(code: string, extra: object = {}) {
  return { ok: false, error: { code, message: `refused: ${code}`, ...extra } };
}

describe('RealtimeDiceCommands', () => {
  let transport: RealtimeTransportFake;
  let dice: RealtimeDiceCommands;

  beforeEach(() => {
    transport = new RealtimeTransportFake();
    dice = new RealtimeDiceCommands(transport, () => ACTION_ID);
  });

  it('"dice:roll" goes out with a new action id, the table and the roll as asked', () => {
    void dice.roll(VHARN.id, ACERTO);
    expect(transport.sent).toEqual([
      { event: EVENT, payload: { actionId: ACTION_ID, campaignId: VHARN.id, ...ACERTO } },
    ]);
  });

  it('an ok ack answers ok with the id of the roll and its result', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck(biaRollAck(), EVENT);
    expect(await result).toEqual(biaRollAck());
  });

  it('an ok ack without the result is unexpected', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck({ ok: true, rollId: BIA_ROLL_ID }, EVENT);
    expect(await result).toEqual({ ok: false, failure: { kind: 'unexpected' } });
  });

  it('INVALID_DICE_EXPRESSION answers invalid_expression with the server message', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck(refusal('INVALID_DICE_EXPRESSION'), EVENT);
    expect(await result).toEqual({
      ok: false,
      failure: { kind: 'invalid_expression', message: 'refused: INVALID_DICE_EXPRESSION' },
    });
  });

  it('RATE_LIMITED answers rate_limited with the seconds to wait', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck(refusal('RATE_LIMITED', { retryAfterSeconds: 3 }), EVENT);
    expect(await result).toEqual({
      ok: false,
      failure: { kind: 'rate_limited', retryAfterSeconds: 3 },
    });
  });

  it('RATE_LIMITED without the seconds waits 1 s', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck(refusal('RATE_LIMITED'), EVENT);
    expect(await result).toEqual({
      ok: false,
      failure: { kind: 'rate_limited', retryAfterSeconds: 1 },
    });
  });

  it.each([
    ['FORBIDDEN', 'forbidden'],
    ['CAMPAIGN_NOT_FOUND', 'not_found'],
    ['UNAUTHENTICATED', 'unauthenticated'],
    ['INVALID_BODY', 'invalid'],
    ['INTERNAL_ERROR', 'unexpected'],
  ])('a refusal with %s answers %s', async (code, kind) => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck(refusal(code), EVENT);
    expect(await result).toEqual({ ok: false, failure: { kind } });
  });

  it('no ack in 5 s answers offline', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.timeOutAck(EVENT);
    expect(await result).toEqual({ ok: false, failure: { kind: 'offline' } });
  });

  it('an ack outside the DTO (no roll id) answers unexpected', async () => {
    const result = dice.roll(VHARN.id, ACERTO);
    await transport.answerAck({ ok: true }, EVENT);
    expect(await result).toEqual({ ok: false, failure: { kind: 'unexpected' } });
  });
});

describe('RealtimeDiceCommands.choose', () => {
  const CHOOSE = 'dice:choose';
  const PICKS = [{ part: 0, die: 1, option: 1 }] as const;
  let transport: RealtimeTransportFake;
  let dice: RealtimeDiceCommands;

  beforeEach(() => {
    transport = new RealtimeTransportFake();
    dice = new RealtimeDiceCommands(transport, () => ACTION_ID);
  });

  it('"dice:choose" goes out with a new action id, the table, the roll and every pick', () => {
    void dice.choose(VHARN.id, LORK_ROLL_ID, PICKS);
    expect(transport.sent).toEqual([
      {
        event: CHOOSE,
        payload: { actionId: ACTION_ID, campaignId: VHARN.id, rollId: LORK_ROLL_ID, picks: PICKS },
      },
    ]);
  });

  it('an ok ack answers ok with the final tally of each part', async () => {
    const result = dice.choose(VHARN.id, LORK_ROLL_ID, PICKS);
    await transport.answerAck({ ok: true, parts: lorkChosen().parts }, CHOOSE);
    expect(await result).toEqual({ ok: true, parts: lorkChosen().parts });
  });

  it.each([
    ['ROLL_CHOICE_EXPIRED', 'roll_choice_expired'],
    ['ROLL_ALREADY_CHOSEN', 'roll_already_chosen'],
    ['FORBIDDEN', 'forbidden'],
    ['INVALID_BODY', 'invalid'],
    ['UNAUTHENTICATED', 'unauthenticated'],
    ['INTERNAL_ERROR', 'unexpected'],
  ])('a refusal with %s answers %s', async (code, kind) => {
    const result = dice.choose(VHARN.id, LORK_ROLL_ID, PICKS);
    await transport.answerAck(refusal(code), CHOOSE);
    expect(await result).toEqual({ ok: false, failure: { kind } });
  });

  it('no ack in 5 s answers offline', async () => {
    const result = dice.choose(VHARN.id, LORK_ROLL_ID, PICKS);
    await transport.timeOutAck(CHOOSE);
    expect(await result).toEqual({ ok: false, failure: { kind: 'offline' } });
  });

  it('an ok ack without the parts answers unexpected', async () => {
    const result = dice.choose(VHARN.id, LORK_ROLL_ID, PICKS);
    await transport.answerAck({ ok: true }, CHOOSE);
    expect(await result).toEqual({ ok: false, failure: { kind: 'unexpected' } });
  });
});
