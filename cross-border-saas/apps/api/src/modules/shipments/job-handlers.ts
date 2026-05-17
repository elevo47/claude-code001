import { logger } from '../../utils/logger.js';
import type { JobHandler } from '../../jobs/types.js';

/**
 * Creates a logistics order with the carrier for a confirmed purchase.
 * Stub: real impl picks the carrier from preferences, calls 4PX/YunExpress
 * label API, persists tracking_no in shipments, then enqueues a sync.
 */
export const handleCreateShipment: JobHandler = async (ctx) => {
  logger.info({ purchaseOrderId: ctx.refId }, 'shipment.create stub');
};

/**
 * Polls the carrier for the latest tracking event.
 * Stub: real impl uses GraphQL or REST per carrier; on DELIVERED it
 * advances the parent order via the state-machine.
 */
export const handleSyncShipment: JobHandler = async (ctx) => {
  logger.info({ shipmentId: ctx.refId }, 'shipment.sync stub');
};
