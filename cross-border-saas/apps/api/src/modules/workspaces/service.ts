import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';
import type { WorkspaceRole } from '@cbs/shared';

interface WorkspaceRow extends RowDataPacket {
  id: number;
  workspace_uid: string;
  role: WorkspaceRole;
}

export interface ResolvedWorkspace {
  id: number;
  uid: string;
  role: WorkspaceRole;
}

export async function resolveWorkspaceForUser(
  userId: number,
  workspaceUid: string,
): Promise<ResolvedWorkspace | null> {
  const [rows] = await getPool().query<WorkspaceRow[]>(
    `SELECT w.id, w.workspace_uid, m.role
     FROM workspaces w
     JOIN workspace_members m ON m.workspace_id = w.id
     WHERE w.workspace_uid = ?
       AND m.user_id = ?
       AND w.deleted_at IS NULL
     LIMIT 1`,
    [workspaceUid, userId],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, uid: row.workspace_uid, role: row.role };
}

/**
 * Bootstrap a workspace for a freshly-registered user.
 * Caller is responsible for transaction handling.
 */
export async function createWorkspaceForUser(
  conn: PoolConnection,
  userId: number,
  name: string,
): Promise<{ id: number; uid: string }> {
  const wsUid = newUid();
  const [result] = await conn.query<ResultSetHeader>(
    `INSERT INTO workspaces (workspace_uid, name, owner_user_id, plan, default_currency)
     VALUES (?, ?, ?, 'free', 'USD')`,
    [wsUid, name, userId],
  );
  const wsId = result.insertId;
  await conn.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role, accepted_at)
     VALUES (?, ?, 'owner', NOW())`,
    [wsId, userId],
  );
  return { id: wsId, uid: wsUid };
}

export async function listWorkspacesForUser(userId: number): Promise<
  Array<{ uid: string; name: string; role: WorkspaceRole; plan: string }>
> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT w.workspace_uid AS uid, w.name, m.role, w.plan
     FROM workspaces w
     JOIN workspace_members m ON m.workspace_id = w.id
     WHERE m.user_id = ? AND w.deleted_at IS NULL
     ORDER BY w.created_at ASC`,
    [userId],
  );
  return rows as Array<{ uid: string; name: string; role: WorkspaceRole; plan: string }>;
}
