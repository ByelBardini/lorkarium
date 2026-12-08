import { sessionCampaignUpdatedDto, sessionJoinAckDto } from '@lorkarium/contracts';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app/build-app';
import { readEnv, type Env } from '../../src/config/env';
import type { DatabaseConnection } from '../../src/database/database';
import { CampaignsDao } from '../../src/modules/campaigns/campaigns.dao';
import { setAccountPlan } from '../support/account-plans';
import {
  connectRealtime,
  recordEventsOf,
  type RealtimeClient,
  type RecordedEvent,
} from '../support/realtime-client';
import { signUpAndLogin, type SignedInUser } from '../support/sign-in';
import { createTable, joinByCode, type Table } from '../support/tables';
import { openTestDatabase, truncateAllTables } from '../support/test-database';

// Long enough for an event already emitted to arrive on localhost; far below the 5 s grace.
const SILENCE_MS = 300;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const RULE_ON = { playersRollInitiative: true, initiativeFormula: '2d6' } as const;

describe('the initiative rule of the table, live and as the combat reads it', () => {
  const env: Env = { ...readEnv(process.env), adminSeed: null };
  const clients: RealtimeClient[] = [];
  let connection: DatabaseConnection;
  let app: FastifyInstance;
  let baseUrl: string;
  let ana: SignedInUser;
  let bia: SignedInUser;
  let caio: SignedInUser;
  let vharn: Table;
  let quelm: Table;

  beforeAll(async () => {
    connection = await openTestDatabase();
  });

  afterAll(() => connection.close());

  beforeEach(async () => {
    await truncateAllTables(connection.db);
    app = await buildApp({ env, db: connection.db });
    baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });
    ana = await signUpAndLogin(app, connection.db, 'Ana');
    bia = await signUpAndLogin(app, connection.db, 'Bia');
    caio = await signUpAndLogin(app, connection.db, 'Caio');
    await setAccountPlan(connection.db, ana.id, 'amigo_do_dono');
    vharn = await createTable(app, ana, 'Os Sinos de Vharn');
    quelm = await createTable(app, caio, 'Quelm');
    await joinByCode(app, bia, vharn);
  });

  afterEach(async () => {
    for (const client of clients.splice(0)) client.close();
    await app.close();
  });

  async function joined(user: SignedInUser, table: Table): Promise<RealtimeClient> {
    const client = await connectRealtime(baseUrl, { token: user.token });
    clients.push(client);
    const command = { actionId: crypto.randomUUID(), campaignId: table.id };
    const ack = sessionJoinAckDto.parse(
      await client.timeout(2000).emitWithAck('session:join', command),
    );
    if (!ack.ok) throw new Error(`join of ${table.id} refused with ${ack.error.code}`);
    return client;
  }

  function patch(table: Table, user: SignedInUser, body: object): Promise<LightMyRequestResponse> {
    const cookies = { lk_session: user.token };
    return app.inject({
      method: 'PATCH',
      url: `/api/campaigns/${table.id}`,
      cookies,
      payload: body,
    });
  }

  function eventsNamed(events: readonly RecordedEvent[], name: string): unknown[] {
    return events.filter((event) => event.name === name).map(({ payload }) => payload);
  }

  describe('session:campaignUpdated', () => {
    it('Bia at VHARN hears the rule turned on with the formula', async () => {
      await joined(ana, vharn);
      const biaEvents = recordEventsOf(await joined(bia, vharn));

      await patch(vharn, ana, RULE_ON);

      await biaEvents.until(1);
      const [event] = eventsNamed(biaEvents.events, 'session:campaignUpdated');
      expect(sessionCampaignUpdatedDto.parse(event).campaign).toMatchObject(RULE_ON);
    });

    it('Caio, only at QUELM, hears nothing of the rule changed at VHARN', async () => {
      await joined(ana, vharn);
      const caioEvents = recordEventsOf(await joined(caio, quelm));

      await patch(vharn, ana, RULE_ON);

      await new Promise((resolve) => setTimeout(resolve, SILENCE_MS));
      expect(eventsNamed(caioEvents.events, 'session:campaignUpdated')).toEqual([]);
    });
  });

  describe('CampaignsDao.initiativeRulesOf', () => {
    it('reads the rule saved for the table', async () => {
      await joined(ana, vharn);
      await patch(vharn, ana, RULE_ON);
      const rules = await new CampaignsDao(connection.db).initiativeRulesOf(vharn.id);
      expect(rules).toEqual({ playersRoll: true, formula: '2d6' });
    });

    it('another table keeps its own rule: nothing of VHARN leaks into QUELM', async () => {
      await joined(ana, vharn);
      await patch(vharn, ana, RULE_ON);
      const rules = await new CampaignsDao(connection.db).initiativeRulesOf(quelm.id);
      expect(rules).toEqual({ playersRoll: false, formula: '1d20' });
    });

    it('a table that does not exist reads undefined', async () => {
      expect(await new CampaignsDao(connection.db).initiativeRulesOf(UNKNOWN_ID)).toBeUndefined();
    });
  });
});
