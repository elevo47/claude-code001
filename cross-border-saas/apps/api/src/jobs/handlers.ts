/**
 * Wires job handlers into the registry.
 */
import { registerHandler } from './registry.js';
import { handlePublishProduct } from '../modules/products/job-handlers.js';
import { handlePurchaseOrder } from '../modules/purchases/job-handlers.js';
import { handleCreateShipment, handleSyncShipment } from '../modules/shipments/job-handlers.js';
import { handleSyncFulfillmentToPlatform } from '../modules/orders/job-handlers.js';
import { handleRefreshShopToken } from '../modules/shops/job-handlers.js';

export function registerAllHandlers(): void {
  registerHandler('product.publish', handlePublishProduct);
  registerHandler('order.purchase', handlePurchaseOrder);
  registerHandler('shipment.create', handleCreateShipment);
  registerHandler('shipment.sync', handleSyncShipment);
  registerHandler('fulfillment.sync_to_platform', handleSyncFulfillmentToPlatform);
  registerHandler('shop.token_refresh', handleRefreshShopToken);
}
