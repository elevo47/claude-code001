import { pino } from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.API_LOG_LEVEL,
  base: { service: 'cbs-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(env.NODE_ENV === 'development'
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l' },
        },
      }
    : {}),
});

export type Logger = typeof logger;
