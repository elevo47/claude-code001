import { logger } from '../../utils/logger.js';
import type { JobHandler } from '../../jobs/types.js';

/**
 * Pushes a tracking number back to the sales platform's fulfillment API.
 * Stub: real impl routes by `platform`:
 *   - shopify: POST /admin/api/2024-04/orders/{order_id}/fulfillments.json
 *   - tiktok_shop: POST /fulfillment/202309/orders/ship
 */
export const handleSyncFulfillmentToPlatform: JobHandler = async (ctx) => {
  logger.info({ shipmentId: ctx.refId }, 'fulfillment.sync_to_platform stub');
};
