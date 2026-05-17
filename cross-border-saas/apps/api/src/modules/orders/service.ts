import type { RowDataPacket } from 'mysql2';
import { AppError, ERROR_CODES, type OrderStatus, type Page } from '@cbs/shared';
import { getPool } from '../../db/pool.js';
import { transition } from './state-machine.js';

interface OrderListRow extends RowDataPacket {
  order_uid: string;
  platform: string;
  platform_order_no: string | null;
  status: OrderStatus;
  buyer_name: string | null;
  currency: string;
  total: string;
  placed_at: Date;
}

export interface OrderSummary {
  uid: string;
  platform: string;
  platformOrderNo: string | null;
  status: OrderStatus;
  buyerName: string | null;
  currency: string;
  total: string;
  placedAt: string;
}

export async function listOrders(
  workspaceId: number,
  q: { status?: OrderStatus; shopUid?: string; page: number; pageSize: number },
): Promise<Page<OrderSummary>> {
  const offset = (q.page - 1) * q.pageSize;
  const params: unknown[] = [workspaceId];
  let where = 'o.workspace_id = ?';

  if (q.status) {
    where += ' AND o.status = ?';
    params.push(q.status);
  }
  let join = '';
  if (q.shopUid) {
    join = 'JOIN shop_authorizations s ON s.id = o.shop_id';
    where += ' AND s.shop_uid = ?';
    params.push(q.shopUid);
  }

  const pool = getPool();
  const [rows] = await pool.query<OrderListRow[]>(
    `SELECT o.order_uid, o.platform, o.platform_order_no, o.status,
            o.buyer_name, o.currency, o.total, o.placed_at
     FROM orders o ${join}
     WHERE ${where}
     ORDER BY o.placed_at DESC
     LIMIT ? OFFSET ?`,
    [...params, q.pageSize, offset],
  );

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM orders o ${join} WHERE ${where}`,
    params,
  );
  const total = Number((countRows[0] as { total: number } | undefined)?.total ?? 0);

  return {
    items: rows.map((r) => ({
      uid: r.order_uid,
      platform: r.platform,
      platformOrderNo: r.platform_order_no,
      status: r.status,
      buyerName: r.buyer_name,
      currency: r.currency,
      total: r.total,
      placedAt: r.placed_at.toISOString(),
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function getOrder(workspaceId: number, orderUid: string) {
  const pool = getPool();
  const [orderRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, order_uid, platform, platform_order_no, status, buyer_name, buyer_email,
            currency, subtotal, shipping_fee, tax, total,
            placed_at, paid_at, shipped_at, delivered_at, closed_at, shipping_address_json
     FROM orders
     WHERE workspace_id = ? AND order_uid = ?`,
    [workspaceId, orderUid],
  );
  const order = orderRows[0] as { id: number } | undefined;
  if (!order) throw new AppError(ERROR_CODES.NOT_FOUND, 'Order not found', 404);

  const [items] = await pool.query<RowDataPacket[]>(
    `SELECT external_sku, title_snapshot, qty, unit_price
     FROM order_items WHERE order_id = ? ORDER BY id`,
    [order.id],
  );
  const [events] = await pool.query<RowDataPacket[]>(
    `SELECT event_type, from_status, to_status, actor, occurred_at
     FROM order_events WHERE order_id = ? ORDER BY occurred_at DESC LIMIT 100`,
    [order.id],
  );

  return { order: orderRows[0], items, events };
}

export async function transitionOrder(
  workspaceId: number,
  orderUid: string,
  to: OrderStatus,
  meta: { actor: string; reason?: string },
) {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id FROM orders WHERE workspace_id = ? AND order_uid = ?`,
    [workspaceId, orderUid],
  );
  const orderId = (rows[0] as { id: number } | undefined)?.id;
  if (!orderId) throw new AppError(ERROR_CODES.NOT_FOUND, 'Order not found', 404);

  return transition({
    orderId,
    workspaceId,
    to,
    actor: meta.actor,
    eventType: 'order.manual_transition',
    payload: { reason: meta.reason ?? null },
  });
}
