import { rm } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env';
import { createDatabase, type DatabaseConnection } from '../../src/database/database';
import {
  databaseUrlNamed,
  migrationsUpTo,
  insertUserAtOldMigration,
} from '../support/migrations-up-to';

const SCRATCH_DATABASE = 'lorkarium_campaign_initiative_migration';
const LAST_MIGRATION_BEFORE_INITIATIVE = '0135_custom_dice';
const INITIATIVE_MIGRATION = '0136_campaign_initiative';

type MigratedRule = { players_roll_initiative: boolean; initiative_formula: string };

describe('migration 0136_campaign_initiative on a database with campaigns', () => {
  let admin: DatabaseConnection;
  let scratch: DatabaseConnection;
  let beforeFolder: string;
  let initiativeFolder: string;
  let ownerId: string;

  beforeAll(async () => {
    admin = createDatabase(readEnv(process.env).databaseUrl);
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH_DATABASE}`));
    await admin.db.execute(sql.raw(`CREATE DATABASE ${SCRATCH_DATABASE}`));
    scratch = createDatabase(databaseUrlNamed(SCRATCH_DATABASE));
    beforeFolder = await migrationsUpTo(LAST_MIGRATION_BEFORE_INITIATIVE);
    initiativeFolder = await migrationsUpTo(INITIATIVE_MIGRATION);
    await migrate(scratch.db, { migrationsFolder: beforeFolder });
    ownerId = await insertUserAtOldMigration(scratch.db);
    await scratch.db.execute(sql`
      INSERT INTO campaigns (owner_id, name, join_code) VALUES (${ownerId}, 'Antiga', 'OLD00001')`);
    await migrate(scratch.db, { migrationsFolder: initiativeFolder });
  });

  afterAll(async () => {
    await scratch.close();
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH_DATABASE}`));
    await admin.close();
    await rm(beforeFolder, { recursive: true, force: true });
    await rm(initiativeFolder, { recursive: true, force: true });
  });

  it('a table from before reads players not rolling and the formula 1d20', async () => {
    const { rows } = await scratch.db.execute<MigratedRule>(sql`
      SELECT players_roll_initiative, initiative_formula FROM campaigns WHERE join_code = 'OLD00001'`);
    expect(rows).toEqual([{ players_roll_initiative: false, initiative_formula: '1d20' }]);
  });
});
