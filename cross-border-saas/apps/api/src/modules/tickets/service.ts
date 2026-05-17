import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AppError, ERROR_CODES, type Page } from '@cbs/shared';
import { getPool } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';

interface TicketRow extends RowDataPacket {
  ticket_uid: string;
  type: string;
  status: string;
  priority: number;
  subject: string | null;
  created_at: Date;
}

export async function listTickets(
  workspaceId: number,
  q: { status?: string; page: number; pageSize: number },
): Promise<
  Page<{
    uid: string;
    type: string;
    status: string;
    priority: number;
    subject: string | null;
    createdAt: string;
  }>
> {
  const offset = (q.page - 1) * q.pageSize;
  const params: unknown[] = [workspaceId];
  let where = 'workspace_id = ?';
  if (q.status) {
    where += ' AND status = ?';
    params.push(q.status);
  }

  const pool = getPool();
  const [rows] = await pool.query<TicketRow[]>(
    `SELECT ticket_uid, type, status, priority, subject, created_at
     FROM tickets WHERE ${where}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, q.pageSize, offset],
  );
  const [count] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM tickets WHERE ${where}`,
    params,
  );

  return {
    items: rows.map((r) => ({
      uid: r.ticket_uid,
      type: r.type,
      status: r.status,
      priority: r.priority,
      subject: r.subject,
      createdAt: r.created_at.toISOString(),
    })),
    total: Number((count[0] as { total: number } | undefined)?.total ?? 0),
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function createTicket(
  workspaceId: number,
  input: {
    type: 'refund' | 'reship' | 'dispute' | 'other';
    subject: string;
    orderUid?: string;
    priority: number;
  },
): Promise<{ uid: string }> {
  const pool = getPool();
  let orderId: number | null = null;
  if (input.orderUid) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id FROM orders WHERE workspace_id = ? AND order_uid = ?`,
      [workspaceId, input.orderUid],
    );
    const found = rows[0] as { id: number } | undefined;
    if (!found) throw new AppError(ERROR_CODES.NOT_FOUND, 'Order not found', 404);
    orderId = found.id;
  }

  const ticketUid = newUid();
  await pool.query<ResultSetHeader>(
    `INSERT INTO tickets (ticket_uid, workspace_id, order_id, type, subject, priority)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [ticketUid, workspaceId, orderId, input.type, input.subject, input.priority],
  );
  return { uid: ticketUid };
}
