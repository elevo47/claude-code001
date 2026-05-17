import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SALES_PLATFORMS } from '@cbs/shared';
import { listShops, beginAuthorization, completeAuthorization, disconnectShop } from './service.js';

const PlatformParam = z.object({ platform: z.enum(SALES_PLATFORMS) });

export async function shopRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/shops',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => ({ items: await listShops(req.workspace!.id) }),
  );

  app.post(
    '/shops/:platform/oauth/start',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const { platform } = PlatformParam.parse(req.params);
      return beginAuthorization(req.workspace!.id, platform);
    },
  );

  // OAuth callback. Public-ish: validated by `state` parameter.
  app.get('/shops/:platform/oauth/callback', async (req, reply) => {
    const { platform } = PlatformParam.parse(req.params);
    const result = await completeAuthorization(platform, req.query as Record<string, string>);
    return reply.redirect(`/dashboard?shop_connected=${platform}&shop=${result.shopUid}`);
  });

  app.delete(
    '/shops/:shopUid',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const params = z.object({ shopUid: z.string().length(26) }).parse(req.params);
      await disconnectShop(req.workspace!.id, params.shopUid);
      return { ok: true };
    },
  );
}
