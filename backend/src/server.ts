import 'dotenv/config';

import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import Stripe from 'stripe';
import { z } from 'zod';

import { catalog, type ProductId } from './catalog.js';

const app = Fastify({
  logger: true,
  trustProxy: true,
});

await app.register(helmet, {
  contentSecurityPolicy: false,
});

await app.register(cors, {
  origin: (origin, callback) => {
    const allowed = new Set([
      process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000',
      'https://trillionaitech.com',
      'https://www.trillionaitech.com',
    ]);

    if (!origin || allowed.has(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error('Origin not allowed'), false);
  },
});

await app.register(rateLimit, {
  max: 100,
  timeWindow: '1 minute',
});

app.get('/health', async () => ({
  ok: true,
  service: 'trillionaitech-backend',
}));

app.get('/api/products', async () => ({
  products: Object.values(catalog).map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    displayPriceNzd: product.displayPriceNzd,
  })),
}));

const checkoutSchema = z.object({
  productId: z.enum([
    'ai-business-starter',
    'content-marketing-planner',
    'digital-business-bundle',
  ]),
});

app.post('/api/checkout/session', async (request, reply) => {
  const parsed = checkoutSchema.safeParse(request.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: 'Invalid checkout request.' });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return reply.code(503).send({
      error: 'Checkout is not configured yet.',
    });
  }

  const product = catalog[parsed.data.productId as ProductId];
  const stripePriceId = process.env[product.stripePriceEnv];

  if (!stripePriceId) {
    return reply.code(503).send({
      error: `Stripe price is not configured for ${product.name}.`,
    });
  }

  const stripe = new Stripe(secretKey);
  const siteUrl =
    process.env.PUBLIC_SITE_URL ?? 'https://trillionaitech.com';

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price: stripePriceId, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${siteUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/?checkout=cancelled`,
    metadata: {
      productId: product.id,
    },
  });

  return reply.send({
    checkoutUrl: session.url,
  });
});

const port = Number(process.env.PORT ?? 8080);
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
