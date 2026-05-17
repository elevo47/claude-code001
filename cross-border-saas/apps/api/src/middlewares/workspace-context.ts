import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { AppError, ERROR_CODES, type WorkspaceRole } from '@cbs/shared';

export interface JwtPayload {
  sub: string; // user_uid
  uid: number; // users.id
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: { userId: number; userUid: string };
    workspace?: { id: number; uid: string; role: WorkspaceRole };
  }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireWorkspace: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload;
  }
}

/**
 * Decorates the app with two preHandler-friendly hooks:
 *   - authenticate:    verifies JWT, populates req.auth
 *   - requireWorkspace: also reads X-Workspace-Id header and verifies the
 *                       authenticated user is a member; populates req.workspace
 */
export function registerWorkspaceContext(app: FastifyInstance): void {
  app.decorate('authenticate', async (req: FastifyRequest, _reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      throw new AppError(ERROR_CODES.AUTH_REQUIRED, 'Authentication required', 401);
    }
    const payload = req.user;
    req.auth = { userId: payload.uid, userUid: payload.sub };
  });

  app.decorate('requireWorkspace', async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.auth) {
      throw new AppError(ERROR_CODES.AUTH_REQUIRED, 'Authentication required', 401);
    }
    const headerWsUid = req.headers['x-workspace-id'];
    if (typeof headerWsUid !== 'string' || headerWsUid.length === 0) {
      throw new AppError(ERROR_CODES.WORKSPACE_REQUIRED, 'Missing X-Workspace-Id header', 400);
    }
    const { resolveWorkspaceForUser } = await import('../modules/workspaces/service.js');
    const ws = await resolveWorkspaceForUser(req.auth.userId, headerWsUid);
    if (!ws) {
      throw new AppError(
        ERROR_CODES.WORKSPACE_FORBIDDEN,
        'Workspace not found or access denied',
        403,
      );
    }
    req.workspace = ws;
  });
}
