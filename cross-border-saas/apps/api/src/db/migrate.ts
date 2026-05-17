/**
 * Simple forward-only migration runner.
 * Reads ../../db/migrations/V{n}__*.sql, applies any not yet recorded
 * in `schema_migrations`, and records each in a transaction.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RowDataPacket } from 'mysql2';
import { closePool, getPool } from './pool.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = resolve(__dirname, '../../../../db/migrations');

interface MigrationFile {
  version: string;
  name: string;
  filename: string;
}

function parseFilename(filename: string): MigrationFile | null {
  const match = filename.match(/^V(\d+)__([\w-]+)\.sql$/);
  if (!match) return null;
  return { version: match[1]!, name: match[2]!, filename };
}

async function ensureMigrationTable(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    VARCHAR(32) NOT NULL PRIMARY KEY,
      name       VARCHAR(255) NOT NULL,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
  `);
}

async function appliedVersions(): Promise<Set<string>> {
  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>('SELECT version FROM schema_migrations');
  return new Set((rows as Array<{ version: string }>).map((r) => r.version));
}

async function applyOne(file: MigrationFile, sql: string): Promise<void> {
  const pool = getPool();
  const statements = sql
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const stmt of statements) {
      await conn.query(stmt);
    }
    await conn.query(
      'INSERT INTO schema_migrations (version, name) VALUES (?, ?)',
      [file.version, file.name],
    );
    await conn.commit();
    logger.info({ version: file.version, name: file.name }, 'migration applied');
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

export async function runMigrations(): Promise<void> {
  await ensureMigrationTable();
  const files = (await readdir(MIGRATIONS_DIR))
    .map(parseFilename)
    .filter((f): f is MigrationFile => f !== null)
    .sort((a, b) => Number(a.version) - Number(b.version));

  if (files.length === 0) {
    logger.warn({ dir: MIGRATIONS_DIR }, 'no migration files found');
    return;
  }

  const applied = await appliedVersions();
  const pending = files.filter((f) => !applied.has(f.version));
  if (pending.length === 0) {
    logger.info('database is up to date');
    return;
  }

  logger.info({ count: pending.length }, 'applying pending migrations');
  for (const file of pending) {
    const sql = await readFile(join(MIGRATIONS_DIR, file.filename), 'utf8');
    await applyOne(file, sql);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => closePool())
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, 'migration failed');
      void closePool();
      process.exit(1);
    });
}
