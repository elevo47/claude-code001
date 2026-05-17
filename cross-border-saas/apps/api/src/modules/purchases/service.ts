import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AppError, ERROR_CODES, type Page } from '@cbs/shared';
import { getPool, withTransaction } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';
import { enqueueJob } from '../../jobs/enqueue.js';
import { transition } from '../orders/state-machine.js';

interface PoRow extends RowDataPacket {
  po_uid: string;
  status: string;
  total_cny: string | null;
  external_po_id: string | null;
  created_at: Date;
}

export async function listPurchases(
  workspaceId: number,
  q: { status?: string; page: number; pageSize: number },
): Promise<
  Page<{ uid: string; status: string; total: string | null; externalId: string | null }>
> {
  const offset = (q.page - 1) * q.pageSize;
  const params: unknown[] = [workspaceId];
  let where = 'workspace_id = ?';
  if (q.status) {
    where += ' AND status = ?';
    params.push(q.status);
  }

  const pool = getPool();
  const [rows] = await pool.query<PoRow[]>(
    `SELECT po_uid, status, total_cny, external_po_id, created_at
     FROM purchase_orders WHERE ${where}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, q.pageSize, offset],
  );
  const [count] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM purchase_orders WHERE ${where}`,
    params,
  );
  return {
    items: rows.map((r) => ({
      uid: r.po_uid,
      status: r.status,
      total: r.total_cny,
      externalId: r.external_po_id,
    })),
    total: Number((count[0] as { total: number } | undefined)?.total ?? 0),
    page: q.page,
    pageSize: q.pageSize,
  };
}

/**
 * Manually push (or re-push) a purchase order to 1688 for a given order.
 * Idempotency: if a non-failed PO already exists for the order, returns 409.
 */
export async function pushPurchase(
  workspaceId: number,
  orderUid: string,
  actor: string,
): Promise<{ poUid: string; jobId: number }> {
  return withTransaction(async (conn) => {
    const [orderRows] = await conn.query<RowDataPacket[]>(
      `SELECT id, status FROM orders
       WHERE workspace_id = ? AND order_uid = ? FOR UPDATE`,
      [workspaceId, orderUid],
    );
    const order = orderRows[0] as { id: number; status: string } | undefined;
    if (!order) throw new AppError(ERROR_CODES.NOT_FOUND, 'Order not found', 404);

    const [existing] = await conn.query<RowDataPacket[]>(
      `SELECT po_uid, status FROM purchase_orders
       WHERE order_id = ? AND status NOT IN ('failed','canceled')
       ORDER BY id DESC LIMIT 1`,
      [order.id],
    );
    const existingPo = existing[0] as { po_uid: string; status: string } | undefined;
    if (existingPo) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        `Active purchase order already exists (status=${existingPo.status})`,
        409,
      );
    }

    const poUid = newUid();
    const [result] = await conn.query<ResultSetHeader>(
      `INSERT INTO purchase_orders
         (po_uid, workspace_id, order_id, source_platform, status, retry_count)
       VALUES (?, ?, ?, '1688', 'pending', 0)`,
      [poUid, workspaceId, order.id],
    );
    const poId = result.insertId;

    try {
      await transition({
        orderId: order.id,
        workspaceId,
        to: 'PURCHASING',
        actor,
        eventType: 'purchase.requested',
        payload: { poUid },
        conn,
      });
    } catch {
      /* ignore — keep the PO row anyway */
    }

    const jobId = await enqueueJob('order.purchase', { workspaceId, refId: poId });

    return { poUid, jobId };
  });
}
