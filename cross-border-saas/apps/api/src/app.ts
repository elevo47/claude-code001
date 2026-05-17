import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import jwtPlugin from '@fastify/jwt';

import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { registerErrorHandler } from './middlewares/error-handler.js';
import { registerWorkspaceContext } from './middlewares/workspace-context.js';
import { healthRoutes } from './routes/health.js';
import { registerRoutes } from './routes/index.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger,
    trustProxy: true,
    disableRequestLogging: false,
    bodyLimit: 5 * 1024 * 1024,
    ajv: { customOptions: { allErrors: true, removeAdditional: 'all' } },
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(sensible);
  await app.register(rateLimit, {
    global: false,
    max: 100,
    timeWindow: '1 minute',
  });
  await app.register(jwtPlugin, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: env.JWT_EXPIRES_IN },
  });

  registerErrorHandler(app);
  registerWorkspaceContext(app);

  await app.register(healthRoutes);
  await app.register(registerRoutes, { prefix: '/api/v1' });

  return app;
}
