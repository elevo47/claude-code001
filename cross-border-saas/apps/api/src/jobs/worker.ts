/**
 * Standalone worker entrypoint. Run with: `npm run worker`.
 * Can run multiple replicas; SKIP LOCKED in the poller keeps them safe.
 */
import { closePool } from '../db/pool.js';
import { closeRedis } from '../db/redis.js';
import { logger } from '../utils/logger.js';
import { registerAllHandlers } from './handlers.js';
import { startPoller } from './poller.js';

async function main(): Promise<void> {
  registerAllHandlers();

  const controller = new AbortController();
  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'worker shutdown initiated');
    controller.abort();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  try {
    await startPoller(controller.signal);
  } finally {
    await closePool();
    await closeRedis();
  }
}

void main();
