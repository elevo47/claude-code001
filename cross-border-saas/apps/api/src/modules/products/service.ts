import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { AppError, ERROR_CODES, type Page } from '@cbs/shared';
import { getPool, withTransaction } from '../../db/pool.js';
import { newUid } from '../../utils/ulid.js';
import { enqueueJob } from '../../jobs/enqueue.js';

export interface ProductSummary {
  uid: string;
  title: string;
  status: 'draft' | 'ready' | 'archived';
  variantCount: number;
  publicationCount: number;
  createdAt: string;
}

interface ProductRow extends RowDataPacket {
  product_uid: string;
  title: string;
  status: 'draft' | 'ready' | 'archived';
  variant_count: number;
  pub_count: number;
  created_at: Date;
}

interface ImportResult {
  productUid: string;
  variantCount: number;
}

/**
 * Stub for 1688 product import.
 * Real impl will call 1688 open platform; here we synthesize a placeholder
 * product so the rest of the flow can be exercised end-to-end.
 */
export async function importFromSource(
  workspaceId: number,
  input: { sourcePlatform: '1688'; sourceUrlOrId: string },
): Promise<ImportResult> {
  const sourceProductId = extract1688Id(input.sourceUrlOrId);
  if (!sourceProductId) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 'Could not parse 1688 product id', 400);
  }

  return withTransaction(async (conn) => {
    const [srcResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO source_products
         (workspace_id, source_platform, source_product_id, source_url,
          title_cn, main_images_json, raw_skus_json, weight_g, base_price_cny, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE fetched_at = NOW()`,
      [
        workspaceId,
        input.sourcePlatform,
        sourceProductId,
        input.sourceUrlOrId,
        '示例商品 (stub)',
        JSON.stringify([]),
        JSON.stringify([{ sku_id: 'default', cost_cny: '10.00' }]),
        300,
        '10.00',
      ],
    );
    const sourceId =
      srcResult.insertId || (await getExistingSourceId(conn, workspaceId, sourceProductId));

    const productUid = newUid();
    const [prodResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO products
         (product_uid, workspace_id, source_product_id, title, weight_g, status)
       VALUES (?, ?, ?, ?, ?, 'draft')`,
      [productUid, workspaceId, sourceId, 'Sample Product (stub)', 300],
    );
    const productId = prodResult.insertId;

    const variantUid = newUid();
    await conn.query(
      `INSERT INTO product_variants
         (variant_uid, workspace_id, product_id, sku_code, source_sku_id,
          options_json, cost_cny, currency, weight_g, inventory_qty)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, 0)`,
      [
        variantUid,
        workspaceId,
        productId,
        `SKU-${sourceProductId}-DEFAULT`,
        'default',
        JSON.stringify({}),
        '10.00',
        300,
      ],
    );

    return { productUid, variantCount: 1 };
  });
}

async function getExistingSourceId(
  conn: PoolConnection,
  workspaceId: number,
  sourceProductId: string,
): Promise<number> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT id FROM source_products
     WHERE workspace_id = ? AND source_platform = '1688' AND source_product_id = ?`,
    [workspaceId, sourceProductId],
  );
  const row = rows[0];
  if (!row) throw new AppError(ERROR_CODES.INTERNAL, 'Source product missing after upsert', 500);
  return Number((row as { id: number }).id);
}

function extract1688Id(input: string): string | null {
  if (/^\d+$/.test(input)) return input;
  const m = input.match(/(\d{6,})/);
  return m ? m[1]! : null;
}

export async function listProducts(
  workspaceId: number,
  q: { status?: 'draft' | 'ready' | 'archived'; page: number; pageSize: number },
): Promise<Page<ProductSummary>> {
  const offset = (q.page - 1) * q.pageSize;
  const params: unknown[] = [workspaceId];
  let where = 'p.workspace_id = ? AND p.deleted_at IS NULL';
  if (q.status) {
    where += ' AND p.status = ?';
    params.push(q.status);
  }

  const pool = getPool();
  const [rows] = await pool.query<ProductRow[]>(
    `SELECT p.product_uid, p.title, p.status, p.created_at,
            (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count,
            (SELECT COUNT(*) FROM product_publications pp WHERE pp.product_id = p.id) AS pub_count
     FROM products p
     WHERE ${where}
     ORDER BY p.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, q.pageSize, offset],
  );

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM products p WHERE ${where}`,
    params,
  );
  const total = Number((countRows[0] as { total: number } | undefined)?.total ?? 0);

  return {
    items: rows.map((r) => ({
      uid: r.product_uid,
      title: r.title,
      status: r.status,
      variantCount: Number(r.variant_count),
      publicationCount: Number(r.pub_count),
      createdAt: r.created_at.toISOString(),
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function publishToShops(
  workspaceId: number,
  input: { productUid: string; shopUids: string[] },
): Promise<{ enqueued: number }> {
  const pool = getPool();
  const [prodRows] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM products WHERE workspace_id = ? AND product_uid = ? AND deleted_at IS NULL`,
    [workspaceId, input.productUid],
  );
  const productId = (prodRows[0] as { id: number } | undefined)?.id;
  if (!productId) throw new AppError(ERROR_CODES.NOT_FOUND, 'Product not found', 404);

  const [shopRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, shop_uid, platform FROM shop_authorizations
     WHERE workspace_id = ? AND shop_uid IN (?) AND deleted_at IS NULL`,
    [workspaceId, input.shopUids],
  );
  if (shopRows.length === 0) throw new AppError(ERROR_CODES.NOT_FOUND, 'No matching shops', 404);

  let enqueued = 0;
  for (const r of shopRows as Array<{ id: number; platform: string }>) {
    const [pubResult] = await pool.query<ResultSetHeader>(
      `INSERT INTO product_publications
         (workspace_id, product_id, shop_id, platform, status, retry_count)
       VALUES (?, ?, ?, ?, 'pending', 0)
       ON DUPLICATE KEY UPDATE status = 'pending', retry_count = 0, last_error = NULL`,
      [workspaceId, productId, r.id, r.platform],
    );
    const pubId = pubResult.insertId || (await findPublicationId(productId, r.id));
    await enqueueJob('product.publish', {
      workspaceId,
      refId: pubId,
      payload: { platform: r.platform },
    });
    enqueued += 1;
  }
  return { enqueued };
}

async function findPublicationId(productId: number, shopId: number): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id FROM product_publications WHERE product_id = ? AND shop_id = ? LIMIT 1`,
    [productId, shopId],
  );
  return Number((rows[0] as { id: number } | undefined)?.id ?? 0);
}
