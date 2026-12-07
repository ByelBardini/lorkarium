import type { UserPlan } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { CustomDiceDao } from '../../src/modules/custom-dice/custom-dice.dao';
import { setAccountPlan } from '../support/account-plans';
import { fateFaces } from '../support/custom-dice-fakes';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();

const catalogUrl = (): string => `/api/campaigns/${live.vharn.id}/custom-dice`;

// Stored straight, as dice created before the plan went down; returns their ids, oldest first.
async function fillDice(total: number): Promise<string[]> {
  const dice = new CustomDiceDao(live.connection.db);
  const ids: string[] = [];
  for (let index = 0; index < total; index += 1) {
    const write = { code: `D${index}`, name: `Dado ${index}`, shape: 'd6' as const };
    ids.push((await dice.insertDie(live.vharn.id, { ...write, faces: fateFaces() })).id);
  }
  return ids;
}

function createDie() {
  const payload = { code: 'F', name: 'Fate', shape: 'd6', faces: fateFaces() };
  return live.http(live.ana, { method: 'POST', url: catalogUrl(), payload });
}

function anaOn(plan: UserPlan): Promise<void> {
  return setAccountPlan(live.connection.db, live.ana.id, plan);
}

function planLimit(limit: number, plan: UserPlan, reason: 'room' | 'readOnly' = 'room') {
  return { code: 'PLAN_LIMIT', planLimit: { resource: 'customDice', limit, plan, reason } };
}

describe("the custom dice follow the owner's plan", () => {
  it('a free table refuses its first die with 403 PLAN_LIMIT, limit 0', async () => {
    await anaOn('free');

    const response = await createDie();

    expect(response.statusCode, response.body).toBe(403);
    expect(response.json()).toMatchObject(planLimit(0, 'free'));
  });

  it('a lenda table with 20 dice refuses the 21st with 403 PLAN_LIMIT', async () => {
    await anaOn('lenda');
    await fillDice(20);

    const response = await createDie();

    expect(response.statusCode, response.body).toBe(403);
    expect(response.json()).toMatchObject(planLimit(20, 'lenda'));
    expect(await new CustomDiceDao(live.connection.db).countOf(live.vharn.id)).toBe(20);
  });

  it('a narrador table fallen from 6 dice: the 6th is read only, still deleted', async () => {
    await anaOn('narrador');
    const ids = await fillDice(6);
    const sixth = `${catalogUrl()}/${ids[5]}`;

    const edit = await live.http(live.ana, { method: 'PATCH', url: sixth, payload: { name: 'X' } });
    const read = await live.http(live.ana, { method: 'GET', url: catalogUrl() });
    const remove = await live.http(live.ana, { method: 'DELETE', url: sixth });

    expect(edit.statusCode, edit.body).toBe(403);
    expect(edit.json()).toMatchObject(planLimit(5, 'narrador', 'readOnly'));
    expect(read.json().dice.map((die: { planLocked: boolean }) => die.planLocked)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(remove.statusCode, remove.body).toBe(204);
  });

  it('an amigo_do_dono table stops at the technical ceiling: the 51st is 400 CUSTOM_DICE_LIMIT', async () => {
    await anaOn('amigo_do_dono');
    await fillDice(50);

    const response = await createDie();

    expect(response.statusCode, response.body).toBe(400);
    expect(response.json()).toMatchObject({ code: 'CUSTOM_DICE_LIMIT' });
  });
});
