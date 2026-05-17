import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { logger } from '../../utils/logger.js';
import { getPool } from '../../db/pool.js';
import type { JobHandler } from '../../jobs/types.js';
import { transition } from '../orders/state-machine.js';

interface PoRow extends RowDataPacket {
  id: number;
  workspace_id: number;
  order_id: number;
  status: string;
}

/**
 * Submits a purchase order to 1688.
 * Stub: marks the PO 'submitted' immediately and advances the order to
 * PURCHASED. Real impl will:
 *   - look up SKU mapping + shipping address
 *   - call 1688 createOrder API
 *   - on success: status='submitted', external_po_id=<resp>
 *   - on supplier ACK webhook: status='confirmed' (handled elsewhere)
 */
export const handlePurchaseOrder: JobHandler = async (ctx) => {
  if (!ctx.refId) throw new Error('refId required');
  const pool = getPool();

  const [rows] = await pool.query<PoRow[]>(
    `SELECT id, workspace_id, order_id, status FROM purchase_orders WHERE id = ? LIMIT 1`,
    [ctx.refId],
  );
  const po = rows[0];
  if (!po) throw new Error(`purchase_order ${ctx.refId} not found`);

  if (po.status !== 'pending') {
    logger.info({ poId: po.id, status: po.status }, 'PO not pending, skipping');
    return;
  }

  const fakeExternalPoId = `1688_${po.id}_${Date.now()}`;

  await pool.query<ResultSetHeader>(
    `UPDATE purchase_orders
     SET status = 'submitted', external_po_id = ?, submitted_at = NOW(), last_error = NULL
     WHERE id = ?`,
    [fakeExternalPoId, po.id],
  );

  // Stub: also confirm immediately so downstream flow can run.
  await pool.query<ResultSetHeader>(
    `UPDATE purchase_orders
     SET status = 'confirmed', confirmed_at = NOW()
     WHERE id = ?`,
    [po.id],
  );

  await transition({
    orderId: po.order_id,
    workspaceId: po.workspace_id,
    to: 'PURCHASED',
    actor: 'system:purchase-job',
    eventType: 'purchase.confirmed',
    payload: { externalPoId: fakeExternalPoId },
  }).catch((err: unknown) => logger.warn({ err }, 'order transition skipped'));
};
