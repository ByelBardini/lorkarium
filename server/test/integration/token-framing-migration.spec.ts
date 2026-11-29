import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env';
import {
  createDatabase,
  type Database,
  type DatabaseConnection,
} from '../../src/database/database';
import { runMigrations, runMigrationsThrough } from '../../src/database/migrate';
import { databaseUrlNamed, insertUserAtOldMigration } from '../support/migrations-up-to';

const CHECK_VIOLATION = '23514';
const SCRATCH = 'lorkarium_token_framing';
const LAST_MIGRATION_WITHOUT_FRAMING = '0131_token_bar_phases';
const VHARN = '10000000-0000-4000-8000-000000000002';
const SALAO = '20000000-0000-4000-8000-000000000002';
const LYRA = '30000000-0000-4000-8000-000000000002';
const LYRA_CHARACTER = '40000000-0000-4000-8000-000000000002';
const WOLF_FORM = '50000000-0000-4000-8000-000000000002';
const SAVED_ZOMBIE = '60000000-0000-4000-8000-000000000002';

// One row of each table that keeps a framing, as it stood before the migration.
async function seedVharn(db: Database): Promise<void> {
  const ana = await insertUserAtOldMigration(db, { name: 'Ana', email: 'ana@mesa.com' });
  const bia = await insertUserAtOldMigration(db, { name: 'Bia', email: 'bia@mesa.com' });
  await db.execute(sql`
    INSERT INTO campaigns (id, owner_id, name, join_code) VALUES (${VHARN}, ${ana}, 'Vharn', 'VHRN7K2Q')`);
  await db.execute(sql`
    INSERT INTO campaign_members (campaign_id, user_id, role) VALUES (${VHARN}, ${bia}, 'player')`);
  await db.execute(sql`INSERT INTO scenes (id, campaign_id) VALUES (${SALAO}, ${VHARN})`);
  await db.execute(sql`
    INSERT INTO characters (id, campaign_id, name, initials, side, frame)
    VALUES (${LYRA_CHARACTER}, ${VHARN}, 'Lyra', 'LY', 'ally', 'round')`);
  await db.execute(sql`
    INSERT INTO tokens (id, scene_id, name, initials, side, width, height, col, row, frame)
    VALUES (${LYRA}, ${SALAO}, 'Lyra', 'LY', 'ally', 1, 1, 2, 4, 'round')`);
  await db.execute(sql`
    INSERT INTO token_forms (id, token_id, position, name, width, height, frame)
    VALUES (${WOLF_FORM}, ${LYRA}, 0, 'Lobo', 2, 2, 'round')`);
  await db.execute(sql`
    INSERT INTO saved_tokens (id, campaign_id, user_id, name, body)
    VALUES (${SAVED_ZOMBIE}, ${VHARN}, ${bia}, 'Zumbi', '{}'::jsonb)`);
  await db.execute(sql`
    INSERT INTO saved_token_forms (saved_token_id, position, name, width, height, frame)
    VALUES (${SAVED_ZOMBIE}, 0, 'Podre', 2, 2, 'round')`);
}

const TABLES = [
  { table: 'tokens', key: sql`id = ${LYRA}` },
  { table: 'token_forms', key: sql`id = ${WOLF_FORM}` },
  { table: 'characters', key: sql`id = ${LYRA_CHARACTER}` },
  { table: 'saved_token_forms', key: sql`saved_token_id = ${SAVED_ZOMBIE}` },
] as const;

function frame(table: string, key: SQL, assignment: SQL): SQL {
  return sql`UPDATE ${sql.identifier(table)} SET ${assignment} WHERE ${key}`;
}

describe('migration token_framing: the rows that existed and the CHECK of each table', () => {
  let admin: DatabaseConnection;
  let scratch: DatabaseConnection;

  beforeAll(async () => {
    admin = createDatabase(readEnv(process.env).databaseUrl);
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH}`));
    await admin.db.execute(sql.raw(`CREATE DATABASE ${SCRATCH}`));
    scratch = createDatabase(databaseUrlNamed(SCRATCH));
    await runMigrationsThrough(scratch.db, LAST_MIGRATION_WITHOUT_FRAMING);
    await seedVharn(scratch.db);
    await runMigrations(scratch.db);
  });

  afterAll(async () => {
    await scratch.close();
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH}`));
    await admin.close();
  });

  it.each(TABLES)('the row of $table that existed reads with no framing', async ({ table }) => {
    const { rows } = await scratch.db.execute(
      sql`SELECT framing_x, framing_y, framing_zoom FROM ${sql.identifier(table)}`,
    );

    expect(rows).toEqual([{ framing_x: null, framing_y: null, framing_zoom: null }]);
  });

  it.each(TABLES)('$table saves the three columns together', async ({ table, key }) => {
    const face = sql`framing_x = 0.5, framing_y = 0.23, framing_zoom = 2.2`;
    await scratch.db.execute(frame(table, key, face));

    const { rows } = await scratch.db.execute(
      sql`SELECT framing_x, framing_y, framing_zoom FROM ${sql.identifier(table)}`,
    );
    expect(rows).toEqual([{ framing_x: '0.5000', framing_y: '0.2300', framing_zoom: '2.20' }]);
  });

  it.each(TABLES)(
    '$table takes the smallest zoom, the disc on the short side',
    async ({ table, key }) => {
      await scratch.db.execute(
        frame(table, key, sql`framing_x = 0.5, framing_y = 0.5, framing_zoom = 0.84`),
      );

      const { rows } = await scratch.db.execute(
        sql`SELECT framing_zoom FROM ${sql.identifier(table)}`,
      );
      expect(rows).toEqual([{ framing_zoom: '0.84' }]);
    },
  );

  const broken = [
    ['only x', sql`framing_x = 0.5, framing_y = NULL, framing_zoom = NULL`],
    ['x and y without zoom', sql`framing_x = 0.5, framing_y = 0.5, framing_zoom = NULL`],
    ['x past the image', sql`framing_x = 1.5, framing_y = 0.5, framing_zoom = 2`],
    ['y below the image', sql`framing_x = 0.5, framing_y = -0.1, framing_zoom = 2`],
    ['zoom below 0.84', sql`framing_x = 0.5, framing_y = 0.5, framing_zoom = 0.83`],
    ['zoom past 3', sql`framing_x = 0.5, framing_y = 0.5, framing_zoom = 3.5`],
  ] as const;

  describe.each(TABLES)('$table', ({ table, key }) => {
    it.each(broken)('%s violates the CHECK, citing its name', async (_case, assignment) => {
      await expect(scratch.db.execute(frame(table, key, assignment))).rejects.toMatchObject({
        cause: { code: CHECK_VIOLATION, constraint: `${table}_framing` },
      });
    });
  });
});
