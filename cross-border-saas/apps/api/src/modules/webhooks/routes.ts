import type { FastifyInstance, FastifyRequest } from 'fastify';
import { recordWebhook, type WebhookSource } from './inbox.js';

/**
 * Webhook receivers are deliberately thin:
 *   - validate signature (TODO per-platform)
 *   - drop into the inbox (idempotent on source+external_id)
 *   - 200 OK immediately so the platform stops retrying
 *   - actual processing is enqueued as a job
 */
export async function webhookRoutes(app: FastifyInstance): Promise<void> {
  app.post('/shopify', async (req, reply) => {
    // TODO: verify X-Shopify-Hmac-Sha256 against SHOPIFY_CLIENT_SECRET
    const externalId = pickHeader(req, 'x-shopify-event-id') ?? localId();
    const topic = pickHeader(req, 'x-shopify-topic');
    const result = await recordWebhook({
      source: 'shopify',
      externalId,
      topic,
      payload: req.body ?? {},
      signature: pickHeader(req, 'x-shopify-hmac-sha256'),
    });
    reply.status(200);
    return { ok: true, ...result };
  });

  app.post('/tiktok', async (req, reply) => {
    // TODO: verify TikTok Shop signature
    const body = (req.body ?? {}) as { event_id?: string; type?: string };
    const externalId = body.event_id ?? localId();
    const result = await recordWebhook({
      source: 'tiktok_shop',
      externalId,
      topic: body.type,
      payload: body,
    });
    reply.status(200);
    return { ok: true, ...result };
  });

  app.post('/1688', async (req, reply) => {
    const body = (req.body ?? {}) as { msgId?: string; topic?: string };
    const externalId = body.msgId ?? localId();
    const result = await recordWebhook({
      source: '1688',
      externalId,
      topic: body.topic,
      payload: body,
    });
    reply.status(200);
    return { ok: true, ...result };
  });

  app.post('/carrier/:carrier', async (req, reply) => {
    const carrier = (req.params as { carrier: string }).carrier;
    const source: WebhookSource = carrier === '4px' ? '4px' : 'yunexpress';
    const body = (req.body ?? {}) as { id?: string; tracking_no?: string };
    const externalId = body.id ?? body.tracking_no ?? localId();
    const result = await recordWebhook({ source, externalId, payload: body });
    reply.status(200);
    return { ok: true, ...result };
  });

  app.post('/stripe', async (req, reply) => {
    // TODO: verify Stripe signature against STRIPE_WEBHOOK_SECRET
    const body = (req.body ?? {}) as { id?: string; type?: string };
    const externalId = body.id ?? localId();
    const result = await recordWebhook({
      source: 'stripe',
      externalId,
      topic: body.type,
      payload: body,
      signature: pickHeader(req, 'stripe-signature'),
    });
    reply.status(200);
    return { ok: true, ...result };
  });
}

function pickHeader(req: FastifyRequest, name: string): string | undefined {
  const v = req.headers[name];
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v[0];
  return undefined;
}

function localId(): string {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
