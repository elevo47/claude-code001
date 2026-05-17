import { logger } from '../../utils/logger.js';
import type { JobHandler } from '../../jobs/types.js';

/**
 * Refreshes an access token before it expires.
 * Stub: real impl will call platform-specific refresh endpoints.
 */
export const handleRefreshShopToken: JobHandler = async (ctx) => {
  logger.info({ shopId: ctx.refId }, 'shop.token_refresh stub');
};
