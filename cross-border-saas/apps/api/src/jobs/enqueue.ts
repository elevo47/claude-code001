import type { ResultSetHeader } from 'mysql2';
import { getPool } from '../db/pool.js';
import type { JobType } from './types.js';

export interface EnqueueOptions {
  workspaceId?: number | null;
  refId?: number | null;
  payload?: unknown;
  delaySec?: number;
  maxAttempt?: number;
}

/**
 * Inserts a queued job. Returns the jobs.id.
 *
 * The poller picks up rows where status='queued' AND next_run_at <= NOW().
 */
export async function enqueueJob(type: JobType, opts: EnqueueOptions = {}): Promise<number> {
  const nextRun = new Date(Date.now() + (opts.delaySec ?? 0) * 1000);
  const [result] = await getPool().query<ResultSetHeader>(
    `INSERT INTO task_jobs
       (workspace_id, job_type, ref_id, status, attempt, max_attempt, next_run_at, payload_json)
     VALUES (?, ?, ?, 'queued', 0, ?, ?, ?)`,
    [
      opts.workspaceId ?? null,
      type,
      opts.refId ?? null,
      opts.maxAttempt ?? 3,
      nextRun,
      opts.payload === undefined ? null : JSON.stringify(opts.payload),
    ],
  );
  return result.insertId;
}
