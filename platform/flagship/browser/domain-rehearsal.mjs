// Test-only. Exercise the owner decision on the real incoming request before
// either handler sees it. Neither the socket nor the client uses public DNS.
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { domain, planRoutes, prepareApexHomepage } from './domain-plan.mjs';

export async function startDomainRehearsal(t, { html, pages, files, app, existing }) {
  const owner = planRoutes({ pages, files });
  const homepage = prepareApexHomepage(html);
  const modules = new Map();
  for (const name of ['domain-plan.mjs', 'storefront-entry.mjs']) {
    modules.set('/' + name, await readFile(new URL(name, import.meta.url)));
  }

  // Selection is scoped to this server, never a request header, URL or env var.
  let candidate = false;
  const server = createServer(async (req, res) => {
    const choice = owner({ host: req.headers.host, method: req.method, target: req.url, candidate });
    if (choice === 'existing') return existing(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (choice === 'reject') return res.writeHead(404).end();

    const path = req.url.split('?', 1)[0];
    if (path === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(homepage);
    }
    if (modules.has(path)) {
      res.setHeader('Content-Type', 'text/javascript');
      return res.end(modules.get(path));
    }
    app.emit('request', req, res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });

  // Host is a header only. Do not follow redirects or interpret response URLs.
  function check(path, { method = 'GET', host = domain, headers, body } = {}) {
    return new Promise((resolve, reject) => {
      const req = request({
        hostname: '127.0.0.1', port: server.address().port, path, method,
        headers: { ...headers, host },
      }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => resolve({
          status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks),
        }));
      });
      req.on('error', reject);
      req.end(body);
    });
  }

  return {
    check,
    selectCandidate() { candidate = true; },
    rollback() { candidate = false; },
  };
}
