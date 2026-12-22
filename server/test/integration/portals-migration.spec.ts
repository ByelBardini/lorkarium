import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env';
import { createDatabase, type DatabaseConnection } from '../../src/database/database';
import { MIGRATIONS_FOLDER } from '../../src/database/migrate';
import * as schema from '../../src/database/schema';
import {
  databaseUrlNamed,
  insertUserAtOldMigration,
  migrationsUpTo,
} from '../support/migrations-up-to';

const OLD_DATABASE = 'lorkarium_portals_migration_old';
const EMPTY_DATABASE = 'lorkarium_portals_migration_empty';
const LAST_MIGRATION_BEFORE_PORTALS = '0138_token_stack_order';
const PORTALS_MIGRATION = '0139_portals';

const VHARN = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const MAP = '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';
const FACE = '3e4f5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b';

type PurposeRow = Readonly<{ id: string; purpose: string }>;
type Snapshot = Parameters<typeof generateMigration>[0];

// Vharn kept a map and a die face before the purpose list was recreated.
async function seedAssetsAt0138(old: DatabaseConnection): Promise<void> {
  const owner = await insertUserAtOldMigration(old.db, { name: 'Ana', email: 'ana@mesa.com' });
  await old.db.execute(sql`
    INSERT INTO campaigns (id, owner_id, name, join_code) VALUES (${VHARN}, ${owner}, 'Vharn', 'VHRN7K2Q')`);
  await old.db.execute(sql`
    INSERT INTO assets (id, campaign_id, purpose, mime_type, size_bytes, width, height, storage_key)
    VALUES (${MAP}, ${VHARN}, 'library_map', 'image/webp', 900, 8000, 6000, ${`assets/${MAP}`}),
           (${FACE}, ${VHARN}, 'die_face', 'image/png', 90, 128, 128, ${`assets/${FACE}`})`);
}

async function purposesOf(connection: DatabaseConnection): Promise<string[]> {
  const { rows } = await connection.db.execute<{ purpose: string }>(
    sql`select unnest(enum_range(null::asset_purpose))::text as purpose`,
  );
  return rows.map((row) => row.purpose);
}

async function lastSnapshot(): Promise<Snapshot> {
  const meta = join(MIGRATIONS_FOLDER, 'meta');
  const journal = JSON.parse(await readFile(join(meta, '_journal.json'), 'utf8')) as {
    entries: readonly { idx: number }[];
  };
  const prefix = String(journal.entries.at(-1)?.idx).padStart(4, '0');
  return JSON.parse(await readFile(join(meta, `${prefix}_snapshot.json`), 'utf8')) as Snapshot;
}

describe('migration 0139_portals', () => {
  let admin: DatabaseConnection;
  let old: DatabaseConnection;
  let empty: DatabaseConnection;
  let beforeFolder: string;
  let portalsFolder: string;

  beforeAll(async () => {
    admin = createDatabase(readEnv(process.env).databaseUrl);
    for (const name of [OLD_DATABASE, EMPTY_DATABASE]) {
      await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${name}`));
      await admin.db.execute(sql.raw(`CREATE DATABASE ${name}`));
    }
    old = createDatabase(databaseUrlNamed(OLD_DATABASE));
    empty = createDatabase(databaseUrlNamed(EMPTY_DATABASE));
    beforeFolder = await migrationsUpTo(LAST_MIGRATION_BEFORE_PORTALS);
    portalsFolder = await migrationsUpTo(PORTALS_MIGRATION);
    await migrate(old.db, { migrationsFolder: beforeFolder });
    await seedAssetsAt0138(old);
    await migrate(old.db, { migrationsFolder: portalsFolder });
    await migrate(empty.db, { migrationsFolder: MIGRATIONS_FOLDER });
  });

  afterAll(async () => {
    await old.close();
    await empty.close();
    for (const name of [OLD_DATABASE, EMPTY_DATABASE]) {
      await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${name}`));
    }
    await admin.close();
    await rm(beforeFolder, { recursive: true, force: true });
    await rm(portalsFolder, { recursive: true, force: true });
  });

  it('the recreated purpose list keeps every old asset with the purpose it had', async () => {
    const { rows } = await old.db.execute<PurposeRow>(
      sql`SELECT id, purpose::text AS purpose FROM assets ORDER BY id`,
    );

    expect(rows).toEqual([
      { id: MAP, purpose: 'library_map' },
      { id: FACE, purpose: 'die_face' },
    ]);
  });

  it('an old database gains portal at the end of the purpose list and an empty table', async () => {
    const purposes = await purposesOf(old);

    expect(purposes.slice(-2)).toEqual(['die_face', 'portal']);
    const { rows } = await old.db.execute(sql`SELECT id FROM portals`);
    expect(rows).toEqual([]);
  });

  it('an empty database migrated in one go takes a portal image', async () => {
    expect(await purposesOf(empty)).toContain('portal');
    const { rows } = await empty.db.execute(sql`SELECT id FROM portals`);
    expect(rows).toEqual([]);
  });

  it('the schema asks for nothing the migrations do not have (db:generate is a no-op)', async () => {
    const previous = await lastSnapshot();
    const current = generateDrizzleJson(schema, previous.id, ['public']);

    expect(await generateMigration(previous, current)).toEqual([]);
  });
});
