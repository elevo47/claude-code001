import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { listTickets, createTicket } from './service.js';

const ListQuery = z.object({
  status: z.enum(['open', 'processing', 'closed']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const CreateBody = z.object({
  type: z.enum(['refund', 'reship', 'dispute', 'other']),
  subject: z.string().max(255),
  orderUid: z.string().length(26).optional(),
  priority: z.number().int().min(1).max(3).default(2),
});

export async function ticketRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/tickets',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => listTickets(req.workspace!.id, ListQuery.parse(req.query)),
  );

  app.post(
    '/tickets',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => createTicket(req.workspace!.id, CreateBody.parse(req.body)),
  );
}
