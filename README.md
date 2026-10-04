# TrillionAI Tech — live apps showcase archive

This branch is a preservation snapshot of the **existing public trillionaitech.com apps/product-library website** captured from the live Fly.io deployment on 4 October 2026.

It exists so the original apps-focused website can be restored later when AppForge, the marketing platform, and future TrillionAI products are customer-ready.

## What is preserved

- Public home page
- Products/library page
- Privacy and Terms pages
- Public Admin page front-end
- Live CSS and JavaScript bundles
- TrillionAI branding assets and favicons
- Language system and locale files captured into this branch
- A snapshot of the current public product catalog response
- Fly.io + Nginx redeployment configuration

## Important boundary

This archive captures the **publicly delivered website source**. Browser-visible source cannot reveal private server code, database contents, credentials, or private admin API implementation.

The public JavaScript references backend endpoints such as contact/newsletter/admin/product APIs. Those server-side implementations must be restored from their original backend repository/history or rebuilt before using the Admin page as a working management console.

The included Nginx configuration makes the public product library work from `data/products.json` so the marketing site can still be restored independently.

## Restore later

```bash
git checkout archive/live-apps-showcase-2026-10-04
docker build -t trillionaitech-archive .
docker run --rm -p 8080:80 trillionaitech-archive
```

Open http://localhost:8080.

For the original Fly app:

```bash
fly deploy
```

Do not deploy this archive over the current money-making storefront unless you intentionally want to switch the business back to the apps/product-library site.

## Production identity captured

- Domain: trillionaitech.com
- Origin: Fly.io
- Fly app: trillionaitech-web
- Cloudflare zone remains the DNS provider
- Snapshot date: 2026-10-04
