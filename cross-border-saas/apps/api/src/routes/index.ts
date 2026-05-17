import type { FastifyInstance } from 'fastify';
import { authRoutes } from '../modules/auth/routes.js';
import { workspaceRoutes } from '../modules/workspaces/routes.js';
import { shopRoutes } from '../modules/shops/routes.js';
import { productRoutes } from '../modules/products/routes.js';
import { orderRoutes } from '../modules/orders/routes.js';
import { purchaseRoutes } from '../modules/purchases/routes.js';
import { shipmentRoutes } from '../modules/shipments/routes.js';
import { ticketRoutes } from '../modules/tickets/routes.js';
import { financeRoutes } from '../modules/finance/routes.js';
import { webhookRoutes } from '../modules/webhooks/routes.js';

/**
 * Mounted under /api/v1.
 *
 * Routes register their own auth/tenancy guards via preHandler hooks.
 * Webhook routes are intentionally unauthenticated; they validate
 * upstream signatures inside their handlers.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(authRoutes);
  await app.register(workspaceRoutes);
  await app.register(shopRoutes);
  await app.register(productRoutes);
  await app.register(orderRoutes);
  await app.register(purchaseRoutes);
  await app.register(shipmentRoutes);
  await app.register(ticketRoutes);
  await app.register(financeRoutes);
  await app.register(webhookRoutes, { prefix: '/webhooks' });
}
