# Database

## Migrations

Files under `migrations/` follow `V{version}__{description}.sql`. The runner (`apps/api/src/db/migrate.ts`) applies them in version order and records each in `schema_migrations`.

```bash
npm run db:migrate
```

## Seeds

Files under `seeds/` are idempotent (`ON DUPLICATE KEY UPDATE`) and only loaded explicitly:

```bash
npm run db:seed
```

Production never runs seeds automatically.

## Schema

See [`docs/02-database-schema.md`](../docs/02-database-schema.md) for the full reference.
