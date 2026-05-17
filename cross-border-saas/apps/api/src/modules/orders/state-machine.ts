import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { AppError, ERROR_CODES, canTransition, type OrderStatus } from '@cbs/shared';
import { getPool } from '../../db/pool.js';

/**
 * Atomic order status transition.
 *   - Loads current status FOR UPDATE to prevent races.
 *   - Validates against the transition table.
 *   - Updates the row + writes an order_events entry in the same tx.
 */
export async function transition(input: {
  orderId: number;
  workspaceId: number;
  to: OrderStatus;
  actor: string;
  eventType: string;
  payload?: unknown;
  conn?: PoolConnection;
}): Promise<{ from: OrderStatus; to: OrderStatus }> {
  const runWith = async (conn: PoolConnection) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT status FROM orders WHERE id = ? AND workspace_id = ? FOR UPDATE`,
      [input.orderId, input.workspaceId],
    );
    const current = (rows[0] as { status: OrderStatus } | undefined)?.status;
    if (!current) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Order not found', 404);
    }
    if (current === input.to) return { from: current, to: current };
    if (!canTransition(current, input.to)) {
      throw new AppError(
        ERROR_CODES.ILLEGAL_TRANSITION,
        `Cannot transition order from ${current} to ${input.to}`,
        409,
      );
    }

    const setStamps = stampsFor(input.to);
    await conn.query(
      `UPDATE orders SET status = ?${setStamps.fragment} WHERE id = ?`,
      [input.to, ...setStamps.params, input.orderId],
    );

    await conn.query(
      `INSERT INTO order_events
         (workspace_id, order_id, event_type, from_status, to_status, actor, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.workspaceId,
        input.orderId,
        input.eventType,
        current,
        input.to,
        input.actor,
        input.payload === undefined ? null : JSON.stringify(input.payload),
      ],
    );

    return { from: current, to: input.to };
  };

  if (input.conn) return runWith(input.conn);

  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await runWith(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

function stampsFor(status: OrderStatus): { fragment: string; params: unknown[] } {
  switch (status) {
    case 'PURCHASED':
    case 'SHIPPED':
      return { fragment: ', shipped_at = COALESCE(shipped_at, NOW())', params: [] };
    case 'DELIVERED':
      return { fragment: ', delivered_at = NOW()', params: [] };
    case 'CLOSED':
      return { fragment: ', closed_at = NOW()', params: [] };
    default:
      return { fragment: '', params: [] };
  }
}
