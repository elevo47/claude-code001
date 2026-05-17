'use client';

import useSWR from 'swr';
import { swrFetcher } from '@/lib/api-client';

interface OrderPage {
  items: Array<{
    uid: string;
    platform: string;
    platformOrderNo: string | null;
    status: string;
    buyerName: string | null;
    currency: string;
    total: string;
    placedAt: string;
  }>;
  total: number;
}

const STATUS_TONE: Record<string, 'success' | 'warn' | 'danger' | undefined> = {
  DELIVERED: 'success',
  CLOSED: 'success',
  PURCHASE_FAILED: 'danger',
  CANCELED: 'danger',
  PENDING: 'warn',
  PURCHASING: 'warn',
};

export default function OrdersPage() {
  const { data, isLoading, error } = useSWR<OrderPage>(
    '/orders?page=1&pageSize=50',
    swrFetcher,
  );

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>Orders</h1>

      {isLoading && <div className="card">Loading…</div>}
      {error && (
        <div className="card badge danger">Failed: {(error as Error).message}</div>
      )}

      {data && (
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Platform</th>
                <th>Buyer</th>
                <th>Total</th>
                <th>Status</th>
                <th>Placed</th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 32 }}>
                    No orders yet. Connect a shop to start syncing.
                  </td>
                </tr>
              )}
              {data.items.map((o) => (
                <tr key={o.uid}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>
                    {o.platformOrderNo ?? o.uid.slice(-8)}
                  </td>
                  <td>{o.platform}</td>
                  <td>{o.buyerName ?? '—'}</td>
                  <td>{o.currency} {o.total}</td>
                  <td>
                    <span className={`badge ${STATUS_TONE[o.status] ?? ''}`}>{o.status}</span>
                  </td>
                  <td className="muted">{new Date(o.placedAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
