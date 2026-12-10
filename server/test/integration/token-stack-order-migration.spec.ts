import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env';
import {
  createDatabase,
  type Database,
  type DatabaseConnection,
} from '../../src/database/database';
import { runMigrations, runMigrationsThrough } from '../../src/database/migrate';
import { databaseUrlNamed, insertUserAtOldMigration } from '../support/migrations-up-to';

const SCRATCH = 'lorkarium_token_stack_order';
const LAST_MIGRATION_WITHOUT_STACK_ORDER = '0137_combat_rolling_initiative';
const VHARN = '10000000-0000-4000-8000-000000000001';
const SALAO = '20000000-0000-4000-8000-000000000001';
const TIE_FIRST = '30000000-0000-4000-8000-000000000001';
const TIE_SECOND = '30000000-0000-4000-8000-000000000002';
// DROP DATABASE forces a checkpoint that syncs every file the other specs' TRUNCATEs left behind:
// 28s measured on a disk-backed Postgres, past the 30s of the config on a loaded machine.
const DROP_DATABASE_TIMEOUT_MS = 120_000;

// Inserted newest first, so the physical order is the opposite of the creation order.
async function seedVharn(db: Database): Promise<void> {
  const ana = await insertUserAtOldMigration(db, { name: 'Ana', email: 'ana@mesa.com' });
  await db.execute(sql`
    INSERT INTO campaigns (id, owner_id, name, join_code) VALUES (${VHARN}, ${ana}, 'Vharn', 'VHRN7K2Q')`);
  await db.execute(sql`INSERT INTO scenes (id, campaign_id) VALUES (${SALAO}, ${VHARN})`);
  await seedToken(db, { name: 'Sombra', createdAt: '2026-11-03T10:00:00Z' });
  await seedToken(db, { name: 'Lobo', createdAt: '2026-11-02T10:00:00Z', id: TIE_SECOND });
  await seedToken(db, { name: 'Bram', createdAt: '2026-11-02T10:00:00Z', id: TIE_FIRST });
  await seedToken(db, { name: 'Lyra', createdAt: '2026-11-01T10:00:00Z' });
}

type SeededToken = Readonly<{ name: string; createdAt: string; id?: string }>;

async function seedToken(db: Database, { name, createdAt, id }: SeededToken): Promise<void> {
  await db.execute(sql`
    INSERT INTO tokens (id, scene_id, name, initials, side, width, height, col, row, created_at)
    VALUES (coalesce(${id ?? null}::uuid, gen_random_uuid()), ${SALAO}, ${name}, 'XX', 'ally', 1, 1, 2, 4, ${createdAt})`);
}

async function bottomToTop(db: Database): Promise<unknown[]> {
  const { rows } = await db.execute(sql`SELECT name FROM tokens ORDER BY stack_order`);
  return rows.map((row) => row.name);
}

describe('migration token_stack_order: the tokens that existed', () => {
  let admin: DatabaseConnection;
  let scratch: DatabaseConnection;

  beforeAll(async () => {
    admin = createDatabase(readEnv(process.env).databaseUrl);
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH}`));
    await admin.db.execute(sql.raw(`CREATE DATABASE ${SCRATCH}`));
    scratch = createDatabase(databaseUrlNamed(SCRATCH));
    await runMigrationsThrough(scratch.db, LAST_MIGRATION_WITHOUT_STACK_ORDER);
    await seedVharn(scratch.db);
    await runMigrations(scratch.db);
  }, DROP_DATABASE_TIMEOUT_MS);

  afterAll(async () => {
    await scratch.close();
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${SCRATCH}`));
    await admin.close();
  }, DROP_DATABASE_TIMEOUT_MS);

  it('are stacked by creation, a tie by id', async () => {
    expect(await bottomToTop(scratch.db)).toEqual(['Lyra', 'Bram', 'Lobo', 'Sombra']);
  });

  it('stay below a token created after the migration', async () => {
    await seedToken(scratch.db, { name: 'Statue', createdAt: '2026-10-01T10:00:00Z' });

    expect((await bottomToTop(scratch.db)).at(-1)).toBe('Statue');
  });
});
