/**
 * Seed runner. Applies every file in ../../db/seeds in lexicographic order.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, getPool } from './pool.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEEDS_DIR = resolve(__dirname, '../../../../db/seeds');

async function runSeeds(): Promise<void> {
  const files = (await readdir(SEEDS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  if (files.length === 0) {
    logger.warn({ dir: SEEDS_DIR }, 'no seed files');
    return;
  }
  const pool = getPool();
  for (const filename of files) {
    const sql = await readFile(join(SEEDS_DIR, filename), 'utf8');
    const statements = sql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));
    for (const stmt of statements) {
      await pool.query(stmt);
    }
    logger.info({ filename }, 'seed applied');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeeds()
    .then(() => closePool())
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, 'seed failed');
      void closePool();
      process.exit(1);
    });
}
