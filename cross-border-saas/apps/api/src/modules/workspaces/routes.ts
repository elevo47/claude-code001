import type { FastifyInstance } from 'fastify';
import { listWorkspacesForUser } from './service.js';

export async function workspaceRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/workspaces',
    { preHandler: [app.authenticate] },
    async (req) => {
      const items = await listWorkspacesForUser(req.auth!.userId);
      return { items };
    },
  );

  app.get(
    '/workspaces/current',
    { preHandler: [app.authenticate, app.requireWorkspace] },
    async (req) => {
      const ws = req.workspace!;
      return { uid: ws.uid, role: ws.role };
    },
  );
}
