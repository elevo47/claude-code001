import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pushPurchase, listPurchases } from './service.js';

const ListQuery = z.object({
  status: z.enum(['pending', 'submitted', 'confirmed', 'failed', 'canceled']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const PushBody = z.object({ orderUid: z.string().length(26) });

export async function purchaseRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/purchases',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => listPurchases(req.workspace!.id, ListQuery.parse(req.query)),
  );

  app.post(
    '/purchases/push',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const body = PushBody.parse(req.body);
      return pushPurchase(req.workspace!.id, body.orderUid, `user:${req.auth!.userId}`);
    },
  );
}
