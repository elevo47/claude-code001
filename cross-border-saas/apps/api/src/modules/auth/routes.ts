import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { login, register } from './service.js';
import { listWorkspacesForUser } from '../workspaces/service.js';

const RegisterBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(128).optional(),
});

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/auth/register',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = RegisterBody.parse(req.body);
      const user = await register(body);
      const token = await reply.jwtSign({ sub: user.userUid, uid: user.userId });
      return {
        token,
        user: {
          uid: user.userUid,
          email: user.email,
          displayName: user.displayName,
        },
        workspace: user.workspace,
      };
    },
  );

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = LoginBody.parse(req.body);
      const user = await login(body);
      const token = await reply.jwtSign({ sub: user.userUid, uid: user.userId });
      const workspaces = await listWorkspacesForUser(user.userId);
      return {
        token,
        user: {
          uid: user.userUid,
          email: user.email,
          displayName: user.displayName,
        },
        workspaces,
      };
    },
  );

  app.get(
    '/auth/me',
    { preHandler: [app.authenticate] },
    async (req) => ({ uid: req.auth!.userUid, userId: req.auth!.userId }),
  );
}
