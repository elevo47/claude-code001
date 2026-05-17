'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { auth } from '@/lib/api-client';

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/products', label: 'Products' },
  { href: '/orders', label: 'Orders' },
  { href: '/settings', label: 'Settings' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [workspaceUid, setWorkspaceUid] = useState<string | null>(null);

  useEffect(() => {
    const token = auth.getToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    setWorkspaceUid(auth.getWorkspace());
    setReady(true);
  }, [router]);

  function signOut(): void {
    auth.clear();
    router.replace('/login');
  }

  if (!ready) return null;

  return (
    <div style={{ minHeight: '100vh', display: 'flex' }}>
      <aside
        style={{
          width: 220,
          borderRight: '1px solid var(--border)',
          padding: '24px 16px',
          background: 'var(--card)',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 24 }}>CBS</div>
        <nav style={{ display: 'grid', gap: 4 }}>
          {NAV.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: active ? 'var(--bg)' : 'transparent',
                  color: 'var(--fg)',
                  fontWeight: active ? 600 : 400,
                  textDecoration: 'none',
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="muted" style={{ marginTop: 32, fontSize: 12, wordBreak: 'break-all' }}>
          Workspace: {workspaceUid ?? '(none)'}
        </div>
        <button className="secondary" onClick={signOut} style={{ marginTop: 16, width: '100%' }}>
          Sign out
        </button>
      </aside>
      <main style={{ flex: 1, padding: '32px 40px', maxWidth: 1200 }}>{children}</main>
    </div>
  );
}
