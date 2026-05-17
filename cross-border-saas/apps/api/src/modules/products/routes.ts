import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SALES_PLATFORMS } from '@cbs/shared';
import { importFromSource, listProducts, publishToShops } from './service.js';

const ImportBody = z.object({
  sourcePlatform: z.literal('1688'),
  sourceUrlOrId: z.string().min(1).max(1024),
});

const PublishBody = z.object({
  productUid: z.string().length(26),
  shopUids: z.array(z.string().length(26)).min(1).max(20),
  platforms: z.array(z.enum(SALES_PLATFORMS)).optional(),
});

const ListQuery = z.object({
  status: z.enum(['draft', 'ready', 'archived']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function productRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/products',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => listProducts(req.workspace!.id, ListQuery.parse(req.query)),
  );

  app.post(
    '/products/import',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => importFromSource(req.workspace!.id, ImportBody.parse(req.body)),
  );

  app.post(
    '/products/publish',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => publishToShops(req.workspace!.id, PublishBody.parse(req.body)),
  );
}
