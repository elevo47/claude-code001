import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),

  REDIS_URL: z.string().min(1),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  TOKEN_ENC_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'TOKEN_ENC_KEY must be 64 hex chars (32 bytes)'),

  SHOPIFY_CLIENT_ID: z.string().optional().default(''),
  SHOPIFY_CLIENT_SECRET: z.string().optional().default(''),
  SHOPIFY_APP_URL: z.string().optional().default(''),

  TIKTOK_SHOP_APP_KEY: z.string().optional().default(''),
  TIKTOK_SHOP_APP_SECRET: z.string().optional().default(''),

  ALIBABA_1688_APP_KEY: z.string().optional().default(''),
  ALIBABA_1688_APP_SECRET: z.string().optional().default(''),

  FOURPX_API_KEY: z.string().optional().default(''),
  YUNEXPRESS_API_KEY: z.string().optional().default(''),

  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function loadEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  cached = parsed.data;
  return cached;
}

export const env = loadEnv();
