export interface Env {
  ASSETS: Fetcher;
}

const BLOCKED: RegExp[] = [
  /^\/src(\/|$)/i,
  /^\/Dockerfile$/i,
  /^\/fly\.toml$/i,
  /^\/wrangler\.jsonc$/i,
  /^\/README\.md$/i,
  /^\/nginx\.conf$/i,
  /^\/\.dockerignore$/i,
  /^\/\.gitignore$/i,
];

const SECURITY: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (BLOCKED.some((re) => re.test(url.pathname))) {
      return new Response("Not found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8", ...SECURITY },
      });
    }

    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);

    for (const [key, value] of Object.entries(SECURITY)) {
      headers.set(key, value);
    }

    if (url.pathname.startsWith("/downloads/")) {
      headers.set("cache-control", "private, no-store, max-age=0");
      headers.set("x-robots-tag", "noindex, nofollow, noarchive");
    }

    return new Response(asset.body, {
      status: asset.status,
      statusText: asset.statusText,
      headers,
    });
  },
};