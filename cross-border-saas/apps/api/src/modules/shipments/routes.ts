import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { listShipments } from './service.js';

const ListQuery = z.object({
  orderUid: z.string().length(26).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function shipmentRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/shipments',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => listShipments(req.workspace!.id, ListQuery.parse(req.query)),
  );
}
