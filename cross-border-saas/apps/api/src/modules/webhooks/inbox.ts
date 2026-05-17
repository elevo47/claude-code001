/**
 * Webhook idempotency inbox.
 *
 * Every inbound webhook (Shopify, TikTok Shop, 1688, carriers) lands here
 * first. The unique key (source, external_id) deduplicates retries from
 * the upstream platform, and the status field acts as a checkpoint so
 * we can resume processing after a crash.
 */
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../../db/pool.js';

export type WebhookSource = 'shopify' | 'tiktok_shop' | '1688' | '4px' | 'yunexpress' | 'stripe';

interface InboxRow extends RowDataPacket {
  id: number;
  status: 'received' | 'processed' | 'failed';
}

export async function recordWebhook(input: {
  source: WebhookSource;
  externalId: string;
  topic?: string;
  payload: unknown;
  signature?: string;
}): Promise<{ id: number; duplicate: boolean }> {
  const pool = getPool();
  try {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO webhook_inbox
         (source, external_id, topic, payload_json, signature, status)
       VALUES (?, ?, ?, ?, ?, 'received')`,
      [
        input.source,
        input.externalId,
        input.topic ?? null,
        JSON.stringify(input.payload),
        input.signature ?? null,
      ],
    );
    return { id: result.insertId, duplicate: false };
  } catch (err) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      const [rows] = await pool.query<InboxRow[]>(
        `SELECT id, status FROM webhook_inbox WHERE source = ? AND external_id = ? LIMIT 1`,
        [input.source, input.externalId],
      );
      const existing = rows[0];
      return { id: existing?.id ?? 0, duplicate: true };
    }
    throw err;
  }
}

export async function markProcessed(id: number): Promise<void> {
  await getPool().query(
    `UPDATE webhook_inbox SET status = 'processed', processed_at = NOW() WHERE id = ?`,
    [id],
  );
}

export async function markFailed(id: number, error: string): Promise<void> {
  await getPool().query(
    `UPDATE webhook_inbox
     SET status = 'failed', retry_count = retry_count + 1, last_error = ?
     WHERE id = ?`,
    [error.slice(0, 1000), id],
  );
}
