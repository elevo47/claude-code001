import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { AppError, ERROR_CODES, type SalesPlatform } from '@cbs/shared';
import { getPool } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';
import { encryptToken } from '../../utils/crypto.js';

interface ShopRow extends RowDataPacket {
  shop_uid: string;
  platform: string;
  shop_name: string | null;
  shop_domain: string | null;
  status: string;
  last_synced_at: Date | null;
}

export async function listShops(workspaceId: number): Promise<
  Array<{
    uid: string;
    platform: string;
    name: string | null;
    domain: string | null;
    status: string;
    lastSyncedAt: string | null;
  }>
> {
  const [rows] = await getPool().query<ShopRow[]>(
    `SELECT shop_uid, platform, shop_name, shop_domain, status, last_synced_at
     FROM shop_authorizations
     WHERE workspace_id = ? AND deleted_at IS NULL
     ORDER BY created_at DESC`,
    [workspaceId],
  );
  return rows.map((r) => ({
    uid: r.shop_uid,
    platform: r.platform,
    name: r.shop_name,
    domain: r.shop_domain,
    status: r.status,
    lastSyncedAt: r.last_synced_at ? r.last_synced_at.toISOString() : null,
  }));
}

/**
 * Begin OAuth flow.
 * Stub: returns a mock authorize URL. Real impl will sign a `state`
 * JWT (workspace_id + nonce) and build the platform's authorize URL.
 */
export function beginAuthorization(
  workspaceId: number,
  platform: SalesPlatform,
): { authorizeUrl: string; state: string } {
  const state = `${workspaceId}.${newUid()}`;
  const authorizeUrl = `https://example.com/oauth/${platform}?state=${state}`;
  return { authorizeUrl, state };
}

/**
 * OAuth callback completion.
 * Stub: trusts caller; real impl will verify `state`, exchange code for token,
 * fetch shop metadata, then upsert.
 */
export async function completeAuthorization(
  platform: SalesPlatform,
  query: Record<string, string>,
): Promise<{ shopUid: string }> {
  const code = query['code'];
  const state = query['state'];
  if (!code || !state) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 'Missing code or state', 400);
  }
  const workspaceId = Number(state.split('.')[0]);
  if (!Number.isFinite(workspaceId)) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 'Invalid state', 400);
  }

  const fakeAccessToken = `placeholder.${code.slice(0, 8)}`;
  const externalShopId = query['shop'] ?? `pending-${Date.now()}`;
  const shopUid = newUid();

  await getPool().query<ResultSetHeader>(
    `INSERT INTO shop_authorizations
       (shop_uid, workspace_id, platform, external_shop_id, shop_domain,
        access_token_enc, scope, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'connected')
     ON DUPLICATE KEY UPDATE
       access_token_enc = VALUES(access_token_enc),
       status = 'connected',
       updated_at = NOW()`,
    [
      shopUid,
      workspaceId,
      platform,
      externalShopId,
      externalShopId,
      encryptToken(fakeAccessToken),
      'read_products,write_products,read_orders,write_fulfillments',
    ],
  );

  return { shopUid };
}

export async function disconnectShop(workspaceId: number, shopUid: string): Promise<void> {
  const [result] = await getPool().query<ResultSetHeader>(
    `UPDATE shop_authorizations
     SET status = 'revoked', deleted_at = NOW()
     WHERE workspace_id = ? AND shop_uid = ? AND deleted_at IS NULL`,
    [workspaceId, shopUid],
  );
  if (result.affectedRows === 0) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'Shop not found', 404);
  }
}
