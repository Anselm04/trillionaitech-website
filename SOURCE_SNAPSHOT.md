# Original TrillionAI Tech Product-Library Site Snapshot

This branch preserves the public TrillionAI Tech product-library website that was live on trillionaitech.com immediately before the October 2026 digital-commerce repurpose.

Captured directly from the live origin / Cloudflare URL Scanner on 4 October 2026:
- index.html
- i18n.js
- site.js
- home.js
- locales/en.json

The branch keeps the recovered deployment shell (Dockerfile, nginx.conf, fly.toml, Worker files and CSS fallback) so the archived site can be restored or used as the starting point when AppForge, the marketing platform, or future apps are customer-ready.

Important preservation note:
The exact old binary PNG assets and the exact final CSS response were not retained by the URL Scanner as downloadable raw bodies. Do not delete this branch. The captured HTML records the exact original asset names and versioned URLs:
- /assets/hero-brand.png?v=20260911fullbleed
- /assets/logo-full.png?v=20260911tiers
- /assets/logo-mark.png?v=20260911tiers
- /assets/favicon.svg?v=20260911tiers
- /assets/apple-touch-icon.png?v=20260911tiers
- /favicon.ico?v=20260911tiers

Original live host evidence at capture time:
- Fly.io origin
- public title: "TrillionAI Tech — One Library. Every Digital Product We Create."
- source scripts: i18n.js, site.js, home.js
- live product endpoint: /api/products

This is an archive branch. The current revenue storefront belongs on main.
