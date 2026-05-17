'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { apiFetch, swrFetcher } from '@/lib/api-client';

interface ProductPage {
  items: Array<{
    uid: string;
    title: string;
    status: string;
    variantCount: number;
    publicationCount: number;
    createdAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
}

export default function ProductsPage() {
  const { data, mutate, isLoading } = useSWR<ProductPage>(
    '/products?page=1&pageSize=50',
    swrFetcher,
  );
  const [importInput, setImportInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function importProduct(): Promise<void> {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/products/import', {
        method: 'POST',
        body: { sourcePlatform: '1688', sourceUrlOrId: importInput },
      });
      setImportInput('');
      setMsg('Imported (stub). Refresh the list to see it.');
      void mutate();
    } catch (err) {
      setMsg(`Failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>Products</h1>

      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Import from 1688</h2>
        <p className="muted">Paste a 1688 product URL or numeric product id.</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            placeholder="https://detail.1688.com/offer/123456789.html"
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
          />
          <button onClick={importProduct} disabled={busy || !importInput}>
            {busy ? '…' : 'Import'}
          </button>
        </div>
        {msg && <div className="muted" style={{ marginTop: 8 }}>{msg}</div>}
      </div>

      {isLoading && <div className="card">Loading…</div>}

      {data && (
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Variants</th>
                <th>Publications</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 32 }}>
                    No products yet.
                  </td>
                </tr>
              )}
              {data.items.map((p) => (
                <tr key={p.uid}>
                  <td>{p.title}</td>
                  <td><span className="badge">{p.status}</span></td>
                  <td>{p.variantCount}</td>
                  <td>{p.publicationCount}</td>
                  <td className="muted">{new Date(p.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
