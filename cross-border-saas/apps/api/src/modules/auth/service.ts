import bcrypt from 'bcryptjs';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AppError, ERROR_CODES } from '@cbs/shared';
import { getPool, withTransaction } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';
import { createWorkspaceForUser } from '../workspaces/service.js';

interface UserRow extends RowDataPacket {
  id: number;
  user_uid: string;
  email: string;
  password_hash: string | null;
  display_name: string | null;
  status: number;
}

export interface RegisteredUser {
  userId: number;
  userUid: string;
  email: string;
  displayName: string | null;
  workspace: { uid: string; name: string };
}

export async function register(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<RegisteredUser> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  const userUid = newUid();
  const wsName = input.displayName ? `${input.displayName}'s Workspace` : 'My Workspace';

  return withTransaction(async (conn) => {
    let userId: number;
    try {
      const [result] = await conn.query<ResultSetHeader>(
        `INSERT INTO users (user_uid, email, password_hash, display_name, status)
         VALUES (?, ?, ?, ?, 1)`,
        [userUid, input.email, passwordHash, input.displayName ?? null],
      );
      userId = result.insertId;
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new AppError(ERROR_CODES.CONFLICT, 'Email already registered', 409);
      }
      throw err;
    }
    const ws = await createWorkspaceForUser(conn, userId, wsName);
    return {
      userId,
      userUid,
      email: input.email,
      displayName: input.displayName ?? null,
      workspace: { uid: ws.uid, name: wsName },
    };
  });
}

export interface AuthenticatedUser {
  userId: number;
  userUid: string;
  email: string;
  displayName: string | null;
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthenticatedUser> {
  const [rows] = await getPool().query<UserRow[]>(
    `SELECT id, user_uid, email, password_hash, display_name, status
     FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1`,
    [input.email],
  );
  const user = rows[0];
  if (!user || !user.password_hash || user.status !== 1) {
    throw new AppError(ERROR_CODES.AUTH_INVALID, 'Invalid email or password', 401);
  }
  const ok = await bcrypt.compare(input.password, user.password_hash);
  if (!ok) {
    throw new AppError(ERROR_CODES.AUTH_INVALID, 'Invalid email or password', 401);
  }
  await getPool().query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  return {
    userId: user.id,
    userUid: user.user_uid,
    email: user.email,
    displayName: user.display_name,
  };
}
