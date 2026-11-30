import { beforeEach, describe, expect, it } from 'vitest';
import {
  RealtimeTableSessionApi,
  type GridUpdate,
  type TableSessionHandle,
  type TableSessionUpdate,
} from '@/services/table-session-api';
import { QUELM, VHARN } from '../support/campaigns-api-fake';
import { BIA_ID, fogExplorationReset, fogExplored } from '../support/exploration-fixtures';
import { RealtimeTransportFake } from '../support/realtime-transport-fake';
import { TORRE_SCENE, torreBoard } from '../support/scene-tab-fixtures';
import { vharnBoard, vharnState } from '../support/table-session-fixtures';

const ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';

describe('explored fog of a table visit', () => {
  let transport: RealtimeTransportFake;
  let tableUpdates: TableSessionUpdate[];
  let torreUpdates: GridUpdate[];
  let handle: TableSessionHandle;

  beforeEach(async () => {
    transport = new RealtimeTransportFake();
    tableUpdates = [];
    torreUpdates = [];
    handle = new RealtimeTableSessionApi(transport, () => ACTION_ID).open(VHARN.id, (update) =>
      tableUpdates.push(update),
    );
    transport.lifecycle({ kind: 'connected' });
    await transport.answerAck({ ok: true, state: vharnState() });
    await transport.answerAck({ ok: true, state: vharnBoard() }, 'board:sync');
  });

  function fogOf(updates: readonly (TableSessionUpdate | GridUpdate)[]) {
    return updates.filter(({ kind }) => kind === 'fogExplored' || kind === 'fogExplorationReset');
  }

  it('fog:explored and fog:explorationReset of the group grid reach the table', () => {
    transport.serverEmits('fog:explored', fogExplored());
    transport.serverEmits('fog:explorationReset', fogExplorationReset(BIA_ID));

    expect(fogOf(tableUpdates)).toEqual([
      { kind: 'fogExplored', event: fogExplored() },
      { kind: 'fogExplorationReset', event: fogExplorationReset(BIA_ID) },
    ]);
  });

  it('the fog of a grid open in an extra tab reaches only that tab', async () => {
    handle.watch(TORRE_SCENE.id, (update) => torreUpdates.push(update));
    await transport.answerAck({ ok: true, state: torreBoard() }, 'scene:watch');
    const onTorre = fogExplored(undefined, { sceneId: TORRE_SCENE.id });

    transport.serverEmits('fog:explored', onTorre);

    expect(fogOf(torreUpdates)).toEqual([{ kind: 'fogExplored', event: onTorre }]);
    expect(fogOf(tableUpdates)).toEqual([]);
  });

  it('a malformed one is dropped with no resync: unversioned, it confirmed nothing', () => {
    transport.serverEmits('fog:explored', { ...fogExplored(), runs: [] });
    transport.serverEmits('fog:explorationReset', { ...fogExplorationReset(null), userId: 7 });

    expect(fogOf(tableUpdates)).toEqual([]);
    expect(transport.pendingAcksOf('board:sync')).toBe(0);
  });

  it('the fog of another table is not this one', () => {
    transport.serverEmits('fog:explored', fogExplored(undefined, { campaignId: QUELM.id }));

    expect(fogOf(tableUpdates)).toEqual([]);
  });
});
