'use client';

import useSWR from 'swr';
import { swrFetcher } from '@/lib/api-client';

interface Summary {
  windowDays: number;
  orderCount: number;
  revenue: string;
  grossProfit: string;
  marginRate: string | null;
  losingOrders: number;
}

export default function DashboardPage() {
  const { data, error, isLoading } = useSWR<Summary>(
    '/finance/summary?windowDays=30',
    swrFetcher,
  );

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>Dashboard</h1>
      <p className="muted" style={{ marginBottom: 24 }}>Last 30 days</p>

      {isLoading && <div className="card">Loading…</div>}
      {error && (
        <div className="card badge danger">Failed to load: {(error as Error).message}</div>
      )}

      {data && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 16,
          }}
        >
          <Stat label="Orders" value={data.orderCount.toString()} />
          <Stat label="Revenue" value={`$${data.revenue}`} />
          <Stat label="Gross profit" value={`$${data.grossProfit}`} />
          <Stat
            label="Margin rate"
            value={data.marginRate ? `${(Number(data.marginRate) * 100).toFixed(1)}%` : '—'}
          />
          <Stat
            label="Losing orders"
            value={data.losingOrders.toString()}
            tone={data.losingOrders > 0 ? 'danger' : undefined}
          />
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'danger';
}) {
  return (
    <div className="card">
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase' }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 28,
          fontWeight: 600,
          marginTop: 8,
          color: tone === 'danger' ? 'var(--danger)' : 'var(--fg)',
        }}
      >
        {value}
      </div>
    </div>
  );
}
