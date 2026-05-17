/**
 * Tiny fetch wrapper that:
 *   - prefixes /api/v1
 *   - injects Authorization + X-Workspace-Id from local storage
 *   - throws structured errors mirroring the API shape
 */

export interface ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
}

const TOKEN_KEY = 'cbs:token';
const WORKSPACE_KEY = 'cbs:workspaceUid';

export const auth = {
  getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(TOKEN_KEY);
  },
  setToken(token: string | null): void {
    if (typeof window === 'undefined') return;
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  },
  getWorkspace(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(WORKSPACE_KEY);
  },
  setWorkspace(uid: string | null): void {
    if (typeof window === 'undefined') return;
    if (uid) window.localStorage.setItem(WORKSPACE_KEY, uid);
    else window.localStorage.removeItem(WORKSPACE_KEY);
  },
  clear(): void {
    this.setToken(null);
    this.setWorkspace(null);
  },
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  basePath?: string;
}

export async function apiFetch<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const base = opts.basePath ?? '/api/v1';
  const url = new URL(`${base}${path}`, window.location.origin);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const token = auth.getToken();
  if (token) headers['authorization'] = `Bearer ${token}`;
  const ws = auth.getWorkspace();
  if (ws) headers['x-workspace-id'] = ws;

  const res = await fetch(url.toString(), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const ct = res.headers.get('content-type') ?? '';
  const data: unknown = ct.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const body = (data ?? {}) as { code?: string; message?: string; details?: unknown };
    const err = new Error(body.message ?? `HTTP ${res.status}`) as ApiError;
    err.code = body.code ?? 'HTTP_ERROR';
    err.status = res.status;
    err.details = body.details;
    throw err;
  }
  return data as T;
}

export const swrFetcher = <T>(path: string): Promise<T> => apiFetch<T>(path);
