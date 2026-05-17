import Link from 'next/link';

export default function HomePage() {
  return (
    <main style={{ maxWidth: 800, margin: '80px auto', padding: '0 24px' }}>
      <h1 style={{ fontSize: 32, marginBottom: 16 }}>Cross-Border SaaS</h1>
      <p className="muted" style={{ fontSize: 16, marginBottom: 32 }}>
        One-click dropshipping from 1688 to Shopify and TikTok Shop.
      </p>
      <div style={{ display: 'flex', gap: 12 }}>
        <Link href="/login">
          <button>Sign in</button>
        </Link>
        <Link href="/login?mode=register">
          <button className="secondary">Create account</button>
        </Link>
      </div>
    </main>
  );
}
