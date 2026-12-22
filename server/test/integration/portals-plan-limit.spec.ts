import type { UserPlan } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { planRefusal } from '../support/board-plan';
import { envelope, send } from '../support/live-table';
import { towerStairs } from '../support/portals-factories';
import { cellsOf, cross, portalOn, portalsSeen, tokenOnStairs } from '../support/portals-live';
import type { RealtimeClient } from '../support/realtime-client';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();
const CREATION = { portal: towerStairs(), hidden: false };

async function anaOn(plan: UserPlan): Promise<RealtimeClient> {
  await setAccountPlan(live.connection.db, live.ana.id, plan);
  return live.atTable(live.ana, live.vharn);
}

describe('the portals and the plan of the owner of the table', () => {
  it('on the narrador the 5th pair of the grid is created and the 6th is PLAN_LIMIT', async () => {
    const ana = await anaOn('narrador');
    for (let count = 0; count < 5; count += 1) await portalOn(ana, live.vharn);

    const sixth = await send(ana, 'portal:create', { ...envelope(live.vharn.id), ...CREATION });

    expect(sixth).toEqual(planRefusal('portals', 5, 'narrador'));
    expect(await portalsSeen(ana, live.vharn)).toHaveLength(5);
  });

  it('on the free plan not even the 1st is created', async () => {
    const ana = await anaOn('free');

    const first = await send(ana, 'portal:create', { ...envelope(live.vharn.id), ...CREATION });

    expect(first).toEqual(planRefusal('portals', 0));
  });

  it('down to free, editing is readOnly, while crossing, hiding and deleting go on', async () => {
    const ana = await anaOn('narrador');
    const portalId = await portalOn(ana, live.vharn);
    const lyraId = await tokenOnStairs(ana, live.vharn, live.bia.id);
    await setAccountPlan(live.connection.db, live.ana.id, 'free');
    const base = (): object => ({ ...envelope(live.vharn.id), portalId });
    const bia = await live.atTable(live.bia, live.vharn);

    const portal = towerStairs({ name: 'Alçapão' });
    expect(await send(ana, 'portal:update', { ...base(), portal })).toEqual(
      planRefusal('portals', 0, 'free', 'readOnly'),
    );
    expect(await portalsSeen(ana, live.vharn)).toMatchObject([{ name: 'Escada da torre' }]);

    expect(await cross(bia, live.vharn, portalId, [lyraId])).toMatchObject({ ok: true });
    expect(await cellsOf(bia, live.vharn, [lyraId])).toEqual([[12, 8]]);
    const hiding = { ...base(), hidden: true };
    expect(await send(ana, 'portal:setHidden', hiding)).toMatchObject({ ok: true });
    expect(await portalsSeen(bia, live.vharn)).toEqual([]);
    expect(await send(ana, 'portal:delete', base())).toMatchObject({ ok: true });
    expect(await portalsSeen(ana, live.vharn)).toEqual([]);
  });
});
