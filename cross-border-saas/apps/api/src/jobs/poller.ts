/**
 * Job poller.
 *
 * Strategy:
 *   1. SELECT a small batch of due jobs FOR UPDATE SKIP LOCKED in a tx.
 *   2. UPDATE them to status='running', set locked_at/locked_by.
 *   3. Commit (releases row locks).
 *   4. Run each handler outside the tx so a slow integration call
 *      doesn't hold MySQL locks.
 *   5. On success: status='done'. On failure: bump attempt, schedule retry,
 *      or mark 'dead' when exhausted.
 */
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { hostname } from 'node:os';
import { getPool } from '../db/pool.js';
import { logger } from '../utils/logger.js';
import { getHandler } from './registry.js';
import type { JobContext, JobType } from './types.js';

interface JobRow extends RowDataPacket {
  id: number;
  workspace_id: number | null;
  job_type: JobType;
  ref_id: number | null;
  attempt: number;
  max_attempt: number;
  payload_json: string | null;
}

const WORKER_ID = `${hostname()}#${process.pid}`;
const POLL_INTERVAL_MS = 1000;
const BATCH_SIZE = 10;
const VISIBILITY_TIMEOUT_MS = 5 * 60 * 1000;

async function reclaimStuckJobs(pool: Pool): Promise<void> {
  const cutoff = new Date(Date.now() - VISIBILITY_TIMEOUT_MS);
  await pool.query(
    `UPDATE task_jobs
     SET status = 'queued', locked_at = NULL, locked_by = NULL
     WHERE status = 'running' AND locked_at < ?`,
    [cutoff],
  );
}

async function claimBatch(pool: Pool): Promise<JobRow[]> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<JobRow[]>(
      `SELECT id, workspace_id, job_type, ref_id, attempt, max_attempt, payload_json
       FROM task_jobs
       WHERE status = 'queued' AND (next_run_at IS NULL OR next_run_at <= NOW())
       ORDER BY id
       LIMIT ?
       FOR UPDATE SKIP LOCKED`,
      [BATCH_SIZE],
    );
    if (rows.length === 0) {
      await conn.commit();
      return [];
    }
    const ids = rows.map((r) => r.id);
    await conn.query(
      `UPDATE task_jobs
       SET status = 'running', locked_at = NOW(), locked_by = ?, attempt = attempt + 1
       WHERE id IN (?)`,
      [WORKER_ID, ids],
    );
    await conn.commit();
    return rows;
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

function backoffSeconds(attempt: number): number {
  // Exponential: 30s, 2m, 8m, 32m, ...
  return 30 * Math.pow(4, attempt - 1);
}

async function markDone(pool: Pool, id: number): Promise<void> {
  await pool.query(
    `UPDATE task_jobs SET status = 'done', locked_at = NULL, locked_by = NULL WHERE id = ?`,
    [id],
  );
}

async function markFailed(pool: Pool, job: JobRow, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  const truncated = message.slice(0, 2000);
  if (job.attempt + 1 > job.max_attempt) {
    await pool.query(
      `UPDATE task_jobs SET status = 'dead', last_error = ?, locked_at = NULL, locked_by = NULL
       WHERE id = ?`,
      [truncated, job.id],
    );
    logger.error({ jobId: job.id, type: job.job_type }, 'job moved to dead letter');
    return;
  }
  const nextRun = new Date(Date.now() + backoffSeconds(job.attempt + 1) * 1000);
  await pool.query(
    `UPDATE task_jobs SET status = 'queued', last_error = ?, next_run_at = ?,
                          locked_at = NULL, locked_by = NULL
     WHERE id = ?`,
    [truncated, nextRun, job.id],
  );
}

async function processOne(pool: Pool, row: JobRow): Promise<void> {
  const handler = getHandler(row.job_type);
  if (!handler) {
    await pool.query(
      `UPDATE task_jobs SET status = 'dead', last_error = 'no handler registered',
                            locked_at = NULL, locked_by = NULL WHERE id = ?`,
      [row.id],
    );
    logger.error({ jobId: row.id, type: row.job_type }, 'no handler registered');
    return;
  }

  const ctx: JobContext = {
    jobId: row.id,
    workspaceId: row.workspace_id,
    jobType: row.job_type,
    refId: row.ref_id,
    payload: row.payload_json ? JSON.parse(row.payload_json) : null,
    attempt: row.attempt + 1,
  };

  try {
    await handler(ctx);
    await markDone(pool, row.id);
  } catch (err) {
    logger.warn({ err, jobId: row.id, type: row.job_type, attempt: ctx.attempt }, 'job failed');
    await markFailed(pool, row, err);
  }
}

export async function startPoller(signal: AbortSignal): Promise<void> {
  const pool = getPool();
  logger.info({ worker: WORKER_ID }, 'job poller started');

  while (!signal.aborted) {
    try {
      await reclaimStuckJobs(pool);
      const batch = await claimBatch(pool);
      if (batch.length === 0) {
        await sleep(POLL_INTERVAL_MS, signal);
        continue;
      }
      for (const row of batch) {
        if (signal.aborted) break;
        await processOne(pool, row);
      }
    } catch (err) {
      logger.error({ err }, 'poller loop error');
      await sleep(POLL_INTERVAL_MS, signal);
    }
  }
  logger.info('job poller stopped');
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(id);
      resolve();
    });
  });
}
