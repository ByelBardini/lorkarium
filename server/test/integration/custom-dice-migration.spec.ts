import { rm } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readEnv } from '../../src/config/env';
import { createDatabase, type DatabaseConnection } from '../../src/database/database';
import { MIGRATIONS_FOLDER } from '../../src/database/migrate';
import {
  databaseUrlNamed,
  insertUserAtOldMigration,
  migrationsUpTo,
} from '../support/migrations-up-to';

const OLD_DATABASE = 'lorkarium_custom_dice_migration_old';
const EMPTY_DATABASE = 'lorkarium_custom_dice_migration_empty';
const LAST_MIGRATION_BEFORE_CUSTOM_DICE = '0134_saved_roll_subfolders';
const CUSTOM_DICE_MIGRATION = '0135_custom_dice';

const VHARN = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';
const MAP = '6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c';
const PHASE = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';
const COVER = '8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e';

type PurposeRow = Readonly<{ id: string; purpose: string }>;

// Vharn kept a map, a round cycle phase and a cover before the purpose list was recreated.
async function seedAssetsAt0134(old: DatabaseConnection): Promise<void> {
  const owner = await insertUserAtOldMigration(old.db, { name: 'Ana', email: 'ana@mesa.com' });
  await old.db.execute(sql`
    INSERT INTO campaigns (id, owner_id, name, join_code) VALUES (${VHARN}, ${owner}, 'Vharn', 'VHRN7K2Q')`);
  await old.db.execute(sql`
    INSERT INTO assets (id, campaign_id, purpose, mime_type, size_bytes, width, height, storage_key)
    VALUES (${MAP}, ${VHARN}, 'library_map', 'image/webp', 900, 8000, 6000, ${`assets/${MAP}`}),
           (${PHASE}, ${VHARN}, 'round_cycle_phase', 'image/png', 300, 512, 512, ${`assets/${PHASE}`}),
           (${COVER}, ${VHARN}, 'cover', 'image/jpeg', 500, 1600, 800, ${`assets/${COVER}`})`);
}

async function purposesOf(connection: DatabaseConnection): Promise<string[]> {
  const { rows } = await connection.db.execute<{ purpose: string }>(
    sql`select unnest(enum_range(null::asset_purpose))::text as purpose`,
  );
  return rows.map((row) => row.purpose);
}

async function tablesOf(connection: DatabaseConnection): Promise<string[]> {
  const { rows } = await connection.db.execute<{ name: string }>(sql`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'custom_di%' ORDER BY table_name`);
  return rows.map((row) => row.name);
}

describe('migration 0135_custom_dice', () => {
  let admin: DatabaseConnection;
  let old: DatabaseConnection;
  let empty: DatabaseConnection;
  let beforeFolder: string;
  let customDiceFolder: string;

  beforeAll(async () => {
    admin = createDatabase(readEnv(process.env).databaseUrl);
    for (const name of [OLD_DATABASE, EMPTY_DATABASE]) {
      await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${name}`));
      await admin.db.execute(sql.raw(`CREATE DATABASE ${name}`));
    }
    old = createDatabase(databaseUrlNamed(OLD_DATABASE));
    empty = createDatabase(databaseUrlNamed(EMPTY_DATABASE));
    beforeFolder = await migrationsUpTo(LAST_MIGRATION_BEFORE_CUSTOM_DICE);
    customDiceFolder = await migrationsUpTo(CUSTOM_DICE_MIGRATION);
    await migrate(old.db, { migrationsFolder: beforeFolder });
    await seedAssetsAt0134(old);
    await migrate(old.db, { migrationsFolder: customDiceFolder });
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
    await rm(customDiceFolder, { recursive: true, force: true });
  });

  it('the recreated purpose list keeps every old asset with the purpose it had', async () => {
    const { rows } = await old.db.execute<PurposeRow>(
      sql`SELECT id, purpose::text AS purpose FROM assets ORDER BY purpose`,
    );

    expect(rows).toEqual([
      { id: COVER, purpose: 'cover' },
      { id: MAP, purpose: 'library_map' },
      { id: PHASE, purpose: 'round_cycle_phase' },
    ]);
  });

  it('an old database gains die_face at the end of the purpose list', async () => {
    const purposes = await purposesOf(old);

    expect(purposes.at(-1)).toBe('die_face');
    expect(purposes).toContain('round_cycle_phase');
  });

  it('a die face asset can be written right after the migration', async () => {
    const id = '9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f';
    await old.db.execute(sql`
      INSERT INTO assets (id, campaign_id, purpose, mime_type, size_bytes, width, height, storage_key)
      VALUES (${id}, ${VHARN}, 'die_face', 'image/png', 90, 128, 128, ${`assets/${id}`})`);

    const { rows } = await old.db.execute<PurposeRow>(
      sql`SELECT id, purpose::text AS purpose FROM assets WHERE id = ${id}`,
    );
    expect(rows).toEqual([{ id, purpose: 'die_face' }]);
  });

  it('an empty database migrated in one go has die_face and the three tables', async () => {
    expect(await purposesOf(empty)).toContain('die_face');
    expect(await tablesOf(empty)).toEqual([
      'custom_dice',
      'custom_die_face_assets',
      'custom_die_symbols',
    ]);
  });
});
