'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, auth } from '@/lib/api-client';

interface AuthResponse {
  token: string;
  user: { uid: string; email: string; displayName: string | null };
  workspace?: { uid: string; name: string };
  workspaces?: Array<{ uid: string; name: string }>;
}

export default function LoginPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialMode = sp.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const path = mode === 'register' ? '/auth/register' : '/auth/login';
      const body = mode === 'register' ? { email, password, displayName } : { email, password };
      const data = await apiFetch<AuthResponse>(path, { method: 'POST', body });
      auth.setToken(data.token);
      const wsUid = data.workspace?.uid ?? data.workspaces?.[0]?.uid ?? null;
      if (wsUid) auth.setWorkspace(wsUid);
      router.push('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 420, margin: '80px auto', padding: '0 24px' }}>
      <h1 style={{ fontSize: 24, marginBottom: 24 }}>
        {mode === 'register' ? 'Create your account' : 'Sign in'}
      </h1>

      <form onSubmit={submit} className="card" style={{ display: 'grid', gap: 12 }}>
        {mode === 'register' && (
          <label>
            <div className="muted" style={{ marginBottom: 4 }}>Display name</div>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              autoComplete="name"
            />
          </label>
        )}
        <label>
          <div className="muted" style={{ marginBottom: 4 }}>Email</div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label>
          <div className="muted" style={{ marginBottom: 4 }}>Password</div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === 'register' ? 8 : 1}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
        </label>
        {error && <div className="badge danger" style={{ padding: 8 }}>{error}</div>}
        <button type="submit" disabled={loading}>
          {loading ? '…' : mode === 'register' ? 'Create account' : 'Sign in'}
        </button>
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setMode(mode === 'register' ? 'login' : 'register');
              setError(null);
            }}
          >
            {mode === 'register' ? 'Have an account? Sign in' : 'New here? Create account'}
          </a>
        </div>
      </form>
    </main>
  );
}
