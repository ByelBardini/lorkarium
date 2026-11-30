import { beforeEach, describe, expect, it } from 'vitest';
import { BoardCommandSender } from '@/services/board-command-sender';
import { RealtimeFogCommands } from '@/services/fog-commands';
import { BIA_ID } from '../support/exploration-fixtures';
import { RealtimeTransportFake } from '../support/realtime-transport-fake';
import { VHARN_GRID } from '../support/table-session-fixtures';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';

describe('RealtimeFogCommands', () => {
  let transport: RealtimeTransportFake;
  let fog: RealtimeFogCommands;

  beforeEach(() => {
    transport = new RealtimeTransportFake();
    fog = new RealtimeFogCommands(new BoardCommandSender(transport, () => ACTION_ID));
  });

  it('explore emits fog:explore with the grid and the runs, never who explores', async () => {
    const result = fog.explore(VHARN_GRID, [[0, 0, 4]]);

    expect(transport.sent).toEqual([
      { event: 'fog:explore', payload: { actionId: ACTION_ID, ...VHARN_GRID, runs: [[0, 0, 4]] } },
    ]);
    expect(transport.sent[0]?.payload).not.toHaveProperty('userId');
    await transport.answerAck({ ok: true }, 'fog:explore');
    expect(await result).toEqual({ ok: true });
  });

  it.each([
    ["one player's", BIA_ID],
    ["everyone's", null],
  ])('resetExplored of %s memory sends that userId', async (_whose, userId) => {
    const result = fog.resetExplored(VHARN_GRID, userId);

    expect(transport.sent).toEqual([
      { event: 'fog:resetExplored', payload: { actionId: ACTION_ID, ...VHARN_GRID, userId } },
    ]);
    await transport.answerAck({ ok: true }, 'fog:resetExplored');
    expect(await result).toEqual({ ok: true });
  });

  it.each([
    ['FORBIDDEN', 'forbidden'],
    ['RATE_LIMITED', 'rate_limited'],
  ])('a refusal with %s is the failure %s, never a throw', async (code, failure) => {
    const result = fog.resetExplored(VHARN_GRID, null);

    await transport.answerAck({ ok: false, error: { code, message: 'x' } }, 'fog:resetExplored');

    expect(await result).toEqual({ ok: false, failure });
  });

  it('an ack outside the DTO is unexpected', async () => {
    const result = fog.explore(VHARN_GRID, [[0, 0, 4]]);

    await transport.answerAck({ ok: true, version: 3 }, 'fog:explore');

    expect(await result).toEqual({ ok: false, failure: 'unexpected' });
  });

  it('no ack in time is offline', async () => {
    const result = fog.explore(VHARN_GRID, [[0, 0, 4]]);

    await transport.timeOutAck('fog:explore');

    expect(await result).toEqual({ ok: false, failure: 'offline' });
  });
});
