# TrillionAI Tech website

Production source for **trillionaitech.com**.

The site is now a static digital-commerce storefront for TrillionAI Tech. It sells practical digital products while larger software products remain in development.

## Current revenue products

| Product | Price | Stripe payment link |
| --- | ---: | --- |
| AI Business Starter Kit | NZ$29 | https://buy.stripe.com/fZu6oIa1Xd6WbKPaClao80k |
| 30-Day AI Content & Marketing Planner | NZ$19 | https://buy.stripe.com/3cIbJ23Dz5Eu8yDeSBao80l |
| TrillionAI Digital Business Bundle | NZ$69 | https://buy.stripe.com/14AbJ22zvd6WeX139Tao80m |

Stripe products and Payment Links are live-mode objects in the Trillionaitech Stripe account. Payment delivery currently uses Stripe's post-checkout redirect to the matching `/downloads/` page.

## Important launch note

The `/downloads/` pages are excluded from search indexing, but this first-release static delivery mechanism is not access-controlled. A buyer can share a download URL. Before higher sales volume, replace this with webhook-backed entitlement delivery or signed download links.

## Local preview

```bash
python3 -m http.server 8080
```

Then open http://127.0.0.1:8080.

## Deployment

### Cloudflare Workers — preferred

Worker: `trillion-ai-tech-website`

```bash
npx wrangler deploy
```

The Worker in `src/index.ts` serves the static assets.

### Fly.io — fallback

App: `trillionaitech-web`

```bash
fly deploy
```

## Main files

- `index.html` — revenue storefront
- `styles.css` — responsive brand styling
- `app.js` / `boot.js` — navigation and theme behavior
- `privacy.html`, `terms.html`, `refunds.html`, `affiliate-disclosure.html` — legal/support pages
- `free/` — free acquisition resources
- `downloads/` — paid digital deliverables
- `sitemap.xml` / `robots.txt` — search discovery controls
- `src/index.ts` / `wrangler.jsonc` — Cloudflare Worker
- `Dockerfile` / `nginx.conf` / `fly.toml` — Fly fallback

Never commit Stripe secret keys, Cloudflare tokens, Fly tokens, or other credentials.
