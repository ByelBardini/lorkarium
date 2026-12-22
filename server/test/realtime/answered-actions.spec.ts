import { beforeEach, describe, expect, it } from 'vitest';
import { AnsweredActions, type SentAction } from '../../src/realtime/answered-actions';

const CROSSING: SentAction = {
  userId: 'bia',
  campaignId: 'vharn',
  event: 'portal:cross',
  actionId: 'action-1',
};

describe('AnsweredActions', () => {
  let runs: number;
  const work = async (): Promise<number> => (runs += 1);

  beforeEach(() => {
    runs = 0;
  });

  it('the same action again gets the first answer, and its work does not run twice', async () => {
    const answered = new AnsweredActions<number>();

    expect(await answered.once(CROSSING, work)).toBe(1);
    expect(await answered.once({ ...CROSSING }, work)).toBe(1);
    expect(runs).toBe(1);
  });

  it.each([
    ['actionId', 'action-2'],
    ['userId', 'caio'],
    ['campaignId', 'quelm'],
    ['event', 'portal:create'],
  ])('another %s is another action, and runs', async (field, value) => {
    const answered = new AnsweredActions<number>();
    await answered.once(CROSSING, work);

    expect(await answered.once({ ...CROSSING, [field]: value }, work)).toBe(2);
  });

  it('a refused action had no effect: sent again, it is tried again', async () => {
    const answered = new AnsweredActions<number>();
    const refusal = new Error('no free cells for token lyra');

    await expect(answered.once(CROSSING, () => Promise.reject(refusal))).rejects.toBe(refusal);

    expect(await answered.once(CROSSING, work)).toBe(1);
  });

  it('past the limit the oldest answer is forgotten and the newer ones stay', async () => {
    const answered = new AnsweredActions<number>(2);
    const actionOf = (actionId: string): SentAction => ({ ...CROSSING, actionId });
    for (const id of ['first', 'second', 'third']) await answered.once(actionOf(id), work);

    expect(await answered.once(actionOf('second'), work)).toBe(2);
    expect(await answered.once(actionOf('third'), work)).toBe(3);
    expect(await answered.once(actionOf('first'), work)).toBe(4);
  });
});
