# TrillionAI Tech website

Static brand site for [trillionaitech.com](https://trillionaitech.com). Pure HTML, CSS, and a little JavaScript. Open `index.html` in a browser — no build step.

Trading name: **TrillionAI Tech** (not a limited company). Founder & CEO: Anselm Perkins. Platforms: [AppForge](https://appforge-unfurling-moon-9058.fly.dev) — a hosted generate-to-live web product: sign up, describe an idea, Generate, get a real live working app/game/agent/tool/software/website at a public Fly URL — and [TrillionAI Marketing](https://trillionai-marketing.fly.dev). The homepage also lists a Library of generated products you can open and subscribe to (not AppForge itself).

## Preview locally

```bash
# Fastest: open the file
open index.html

# Or a tiny local server (correct MIME types, nicer for some browsers)
python3 -m http.server 8080
# then visit http://127.0.0.1:8080
```

## Deploy — Cloudflare Workers (preferred)

Worker name: `trillion-ai-tech-website`.

Requires the Cloudflare Wrangler CLI and a logged-in account (`npx wrangler login`). No secrets live in this repo.

```bash
npx wrangler deploy
```

The worker in `src/index.ts` serves the static files via the `ASSETS` binding and blocks deploy config paths (`Dockerfile`, `wrangler.jsonc`, `src/`, and so on) from public requests.

Custom domain: in the Cloudflare dashboard, attach `trillionaitech.com` (and `www` if you use it) to this worker.

## Deploy — Fly.io (fallback)

App name: `trillionaitech-web`. Nginx serves the same files from `/usr/share/nginx/html`.

```bash
fly launch --copy-config --no-deploy   # first time only, if the app does not exist
fly deploy
```

Or, if the app already exists:

```bash
fly deploy
```

Do not put API tokens, Cloudflare credentials, or Fly tokens in this repository. Use `wrangler login` / `fly auth login` on the machine that deploys.

## Files

| Path | Role |
| --- | --- |
| `index.html` | Homepage |
| `styles.css` | Brand styles |
| `app.js` | Nav + header behaviour |
| `assets/logo.svg` | Full SVG wordmark |
| `assets/mark.svg` / `favicon.svg` | Forge-plate mark |
| `src/index.ts` | Cloudflare Worker |
| `wrangler.jsonc` | Workers config |
| `Dockerfile` + `nginx.conf` | Fly / container image |
| `fly.toml` | Fly app config |
