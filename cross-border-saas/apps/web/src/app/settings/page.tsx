'use client';

import useSWR from 'swr';
import { apiFetch, swrFetcher } from '@/lib/api-client';

interface ShopList {
  items: Array<{
    uid: string;
    platform: string;
    name: string | null;
    domain: string | null;
    status: string;
    lastSyncedAt: string | null;
  }>;
}

export default function SettingsPage() {
  const { data, mutate, isLoading } = useSWR<ShopList>('/shops', swrFetcher);

  async function connect(platform: 'shopify' | 'tiktok_shop'): Promise<void> {
    const res = await apiFetch<{ authorizeUrl: string }>(
      `/shops/${platform}/oauth/start`,
      { method: 'POST' },
    );
    window.location.href = res.authorizeUrl;
  }

  async function disconnect(uid: string): Promise<void> {
    if (!confirm('Disconnect this shop?')) return;
    await apiFetch(`/shops/${uid}`, { method: 'DELETE' });
    void mutate();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>Settings</h1>

      <h2 style={{ fontSize: 18, marginTop: 24 }}>Connected shops</h2>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button onClick={() => connect('shopify')}>Connect Shopify</button>
        <button onClick={() => connect('tiktok_shop')}>Connect TikTok Shop</button>
      </div>

      {isLoading && <div className="card">Loading…</div>}

      {data && (
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Platform</th>
                <th>Domain</th>
                <th>Status</th>
                <th>Last sync</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 32 }}>
                    No shops connected yet.
                  </td>
                </tr>
              )}
              {data.items.map((s) => (
                <tr key={s.uid}>
                  <td>{s.platform}</td>
                  <td>{s.domain ?? '—'}</td>
                  <td>
                    <span className={`badge ${s.status === 'connected' ? 'success' : 'warn'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="muted">
                    {s.lastSyncedAt ? new Date(s.lastSyncedAt).toLocaleString() : '—'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="secondary" onClick={() => disconnect(s.uid)}>
                      Disconnect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
