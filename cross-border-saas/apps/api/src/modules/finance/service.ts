import type { RowDataPacket } from 'mysql2';
import { getPool } from '../../db/pool.js';

/**
 * Lightweight dashboard summary for the merchant landing page.
 * Reads from `order_finance` snapshots; orders not yet finalized are
 * excluded to keep the numbers stable.
 */
export async function dashboardSummary(
  workspaceId: number,
  q: { windowDays: number },
): Promise<{
  windowDays: number;
  orderCount: number;
  revenue: string;
  grossProfit: string;
  marginRate: string | null;
  losingOrders: number;
}> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS order_count,
            COALESCE(SUM(revenue), 0) AS revenue,
            COALESCE(SUM(gross_profit), 0) AS gross_profit,
            SUM(CASE WHEN gross_profit < 0 THEN 1 ELSE 0 END) AS losing_orders
     FROM order_finance
     WHERE workspace_id = ?
       AND finalized_at IS NOT NULL
       AND finalized_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [workspaceId, q.windowDays],
  );
  const r = rows[0] as
    | { order_count: number; revenue: string; gross_profit: string; losing_orders: number }
    | undefined;
  const revenueNum = Number(r?.revenue ?? 0);
  const profitNum = Number(r?.gross_profit ?? 0);
  const margin = revenueNum > 0 ? (profitNum / revenueNum).toFixed(4) : null;

  return {
    windowDays: q.windowDays,
    orderCount: Number(r?.order_count ?? 0),
    revenue: r?.revenue ?? '0',
    grossProfit: r?.gross_profit ?? '0',
    marginRate: margin,
    losingOrders: Number(r?.losing_orders ?? 0),
  };
}
