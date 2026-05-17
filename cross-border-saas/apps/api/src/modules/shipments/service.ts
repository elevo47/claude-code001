import type { RowDataPacket } from 'mysql2';
import type { Page } from '@cbs/shared';
import { getPool } from '../../db/pool.js';

interface ShipmentRow extends RowDataPacket {
  shipment_uid: string;
  carrier_code: string | null;
  tracking_no: string | null;
  status: string;
  last_event_at: Date | null;
  last_event_desc: string | null;
  synced_to_platform: number;
}

export async function listShipments(
  workspaceId: number,
  q: { orderUid?: string; page: number; pageSize: number },
): Promise<
  Page<{
    uid: string;
    carrier: string | null;
    trackingNo: string | null;
    status: string;
    lastEventAt: string | null;
    lastEventDesc: string | null;
    syncedToPlatform: boolean;
  }>
> {
  const offset = (q.page - 1) * q.pageSize;
  const params: unknown[] = [workspaceId];
  let where = 's.workspace_id = ?';
  let join = '';
  if (q.orderUid) {
    join = 'JOIN orders o ON o.id = s.order_id';
    where += ' AND o.order_uid = ?';
    params.push(q.orderUid);
  }

  const pool = getPool();
  const [rows] = await pool.query<ShipmentRow[]>(
    `SELECT s.shipment_uid, s.carrier_code, s.tracking_no, s.status,
            s.last_event_at, s.last_event_desc, s.synced_to_platform
     FROM shipments s ${join}
     WHERE ${where}
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, q.pageSize, offset],
  );
  const [count] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM shipments s ${join} WHERE ${where}`,
    params,
  );

  return {
    items: rows.map((r) => ({
      uid: r.shipment_uid,
      carrier: r.carrier_code,
      trackingNo: r.tracking_no,
      status: r.status,
      lastEventAt: r.last_event_at ? r.last_event_at.toISOString() : null,
      lastEventDesc: r.last_event_desc,
      syncedToPlatform: r.synced_to_platform === 1,
    })),
    total: Number((count[0] as { total: number } | undefined)?.total ?? 0),
    page: q.page,
    pageSize: q.pageSize,
  };
}
