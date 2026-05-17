# Cross-Border SaaS — MVP

One-click dropshipping SaaS for individual cross-border sellers.
**Sourcing** 1688 → **Channels** Shopify + TikTok Shop → **Logistics** 4PX + YunExpress.

See [`docs/`](./docs/) for PRD, database schema, and feature priority list.

## Repo layout

```
cross-border-saas/
├── apps/
│   ├── api/          # Fastify + TypeScript backend (Node 20+)
│   └── web/          # Next.js 14 (App Router) frontend
├── packages/
│   └── shared/       # Cross-package types, constants, utils
├── db/
│   ├── migrations/   # MySQL DDL migrations (Vn__name.sql)
│   └── seeds/        # Seed data (carriers, demo users)
├── docs/             # PRD, schema, feature priority
└── docker-compose.yml
```

## Quickstart

### 1. Prerequisites

- Node.js **20+**
- Docker & docker-compose (for MySQL + Redis)

### 2. Install

```bash
cp .env.example .env
npm install        # uses npm workspaces
```

### 3. Start infrastructure

```bash
docker-compose up -d mysql redis
```

### 4. Migrate database

```bash
npm run db:migrate
npm run db:seed     # optional: load logistics carriers + demo workspace
```

### 5. Run dev

In separate terminals:

```bash
npm run dev:api    # http://localhost:4000
npm run dev:web    # http://localhost:3000
```

In a third terminal, the async job worker:

```bash
npm run worker --workspace=@cbs/api
```

Health check:

```bash
curl http://localhost:4000/health
curl http://localhost:4000/ready
```

## Scripts

| Command | Action |
|---|---|
| `npm run build` | Build all workspaces |
| `npm run typecheck` | Type-check all workspaces |
| `npm run lint` | Lint all workspaces |
| `npm run test` | Run all tests |
| `npm run db:migrate` | Apply MySQL migrations |
| `npm run db:seed` | Load idempotent seed data |

## Architecture

### Multi-tenancy
Row-level isolation. Every business table carries `workspace_id`. The API resolves the workspace at request time from the `X-Workspace-Id` header, validates membership, then exposes it to handlers via `req.workspace`.

### Async pipeline
- Inbound webhooks land in `webhook_inbox` (idempotent on `(source, external_id)`)
- Long-running work (publish product, push purchase order, sync tracking) goes through `task_jobs` with retry + exponential backoff
- A single poller per worker pod claims due jobs via `SELECT ... FOR UPDATE SKIP LOCKED` — safe to scale horizontally

### Order state machine
```
PENDING → PURCHASING → PURCHASED → SHIPPED → IN_TRANSIT → DELIVERED → CLOSED
                ↓
         PURCHASE_FAILED → ticket
```
Every transition writes to `order_events` for full audit + replay. Illegal transitions are rejected by `apps/api/src/modules/orders/state-machine.ts`.

## Roadmap

See [docs/03-feature-priority.md](./docs/03-feature-priority.md). MVP target: 268 person-days, 12 weeks.
