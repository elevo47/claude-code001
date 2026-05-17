import type { FastifyInstance } from 'fastify';
import { getPool } from '../db/pool.js';
import { getRedis } from '../db/redis.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', uptime: process.uptime() }));

  app.get('/ready', async () => {
    const checks: Record<string, 'ok' | 'fail'> = {};
    try {
      await getPool().query('SELECT 1');
      checks.mysql = 'ok';
    } catch {
      checks.mysql = 'fail';
    }
    try {
      const pong = await getRedis().ping();
      checks.redis = pong === 'PONG' ? 'ok' : 'fail';
    } catch {
      checks.redis = 'fail';
    }
    const ready = Object.values(checks).every((v) => v === 'ok');
    return { ready, checks };
  });
}
