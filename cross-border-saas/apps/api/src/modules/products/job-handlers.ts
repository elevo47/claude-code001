import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { logger } from '../../utils/logger.js';
import { getPool } from '../../db/pool.js';
import type { JobHandler } from '../../jobs/types.js';

interface PublicationRow extends RowDataPacket {
  id: number;
  workspace_id: number;
  platform: string;
  shop_id: number;
  product_id: number;
}

/**
 * Publishes a product to a shop. Refed by `task_jobs.ref_id` =
 * product_publications.id.
 *
 * Stub: marks the publication 'published' with a fake external_product_id.
 * Real impl will dispatch on `platform`:
 *   - shopify: POST /admin/api/2024-04/products.json
 *   - tiktok_shop: POST /product/202309/products
 */
export const handlePublishProduct: JobHandler = async (ctx) => {
  if (!ctx.refId) throw new Error('refId required');
  const pool = getPool();

  const [rows] = await pool.query<PublicationRow[]>(
    `SELECT id, workspace_id, platform, shop_id, product_id
     FROM product_publications WHERE id = ? LIMIT 1`,
    [ctx.refId],
  );
  const pub = rows[0];
  if (!pub) throw new Error(`publication ${ctx.refId} not found`);

  logger.info(
    { publicationId: pub.id, platform: pub.platform, productId: pub.product_id },
    'product.publish stub',
  );

  const fakeExternalId = `ext_${ctx.refId}_${Date.now()}`;
  await pool.query<ResultSetHeader>(
    `UPDATE product_publications
     SET status = 'published',
         external_product_id = ?,
         published_at = NOW(),
         last_error = NULL
     WHERE id = ?`,
    [fakeExternalId, pub.id],
  );
};
