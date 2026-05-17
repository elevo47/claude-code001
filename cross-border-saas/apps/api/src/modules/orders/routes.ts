import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ORDER_STATUSES } from '@cbs/shared';
import { listOrders, getOrder, transitionOrder } from './service.js';

const ListQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  shopUid: z.string().length(26).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const TransitionBody = z.object({
  to: z.enum(ORDER_STATUSES),
  reason: z.string().max(255).optional(),
});

export async function orderRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/orders',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => listOrders(req.workspace!.id, ListQuery.parse(req.query)),
  );

  app.get(
    '/orders/:orderUid',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const { orderUid } = z.object({ orderUid: z.string().length(26) }).parse(req.params);
      return getOrder(req.workspace!.id, orderUid);
    },
  );

  app.post(
    '/orders/:orderUid/transition',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const { orderUid } = z.object({ orderUid: z.string().length(26) }).parse(req.params);
      const body = TransitionBody.parse(req.body);
      return transitionOrder(req.workspace!.id, orderUid, body.to, {
        actor: `user:${req.auth!.userId}`,
        reason: body.reason,
      });
    },
  );
}
