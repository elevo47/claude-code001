-- Seed: demo user + workspace for local dev only.
-- Password: 'demo1234' (bcrypt hashed - replace with actual hash on first run via admin script)
-- This is intentionally inert; the API does not auto-load seeds in production.

INSERT INTO users (user_uid, email, password_hash, display_name, status)
VALUES ('01HXXXXXXXXXXXXXXXXXXDEMO1', 'demo@example.com', '$2b$10$placeholder.hash.for.demo1234.replace.in.dev', 'Demo User', 1)
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

INSERT INTO workspaces (workspace_uid, name, owner_user_id, plan, default_currency)
SELECT '01HXXXXXXXXXXXXXXXXXXDEMO2', 'Demo Workspace', id, 'pro', 'USD'
FROM users WHERE email = 'demo@example.com'
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO workspace_members (workspace_id, user_id, role, accepted_at)
SELECT w.id, u.id, 'owner', NOW()
FROM users u JOIN workspaces w ON w.owner_user_id = u.id
WHERE u.email = 'demo@example.com'
ON DUPLICATE KEY UPDATE role = VALUES(role);
