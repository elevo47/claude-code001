import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { dashboardSummary } from './service.js';

const SummaryQuery = z.object({
  windowDays: z.coerce.number().int().min(1).max(90).default(30),
});

export async function financeRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/finance/summary',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => dashboardSummary(req.workspace!.id, SummaryQuery.parse(req.query)),
  );
}
