// Revalidation contract for the static file server.
//
// Offline: fixture assets in a temp directory behind a loopback-only server, so
// nothing leaves the host and no real build output is needed.
// Run: node --test platform/flagship/server/static.test.ts
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createServer, request, type Server } from "node:http";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

import { serve } from "./static.ts";

const state = { root: "", base: "", port: 0 };
let server: Server;

const get = (path: string, headers: Record<string, string> = {}): Promise<Response> =>
  fetch(state.base + path, { headers, redirect: "manual" });

/** Sends a path verbatim, bypassing the normalisation `fetch` applies to `..`. */
const raw = (path: string): Promise<{ status: number; body: string }> =>
  new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: state.port, path, method: "GET" },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => { body += chunk; });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });

before(async () => {
  state.root = await mkdtemp(join(tmpdir(), "flagship-static-"));
  await mkdir(join(state.root, "assets"), { recursive: true });
  await writeFile(join(state.root, "index.html"), "<!doctype html><title>shell</title>");
  await writeFile(join(state.root, "flutter_bootstrap.js"), "/* bootstrap */");
  await writeFile(join(state.root, "main.dart.js"), "/* bundle */");
  await writeFile(join(state.root, "assets", "hero.png"), Buffer.alloc(2048, 7));
  await writeFile(join(state.root, "assets", "mutable.png"), Buffer.alloc(128, 1));
  await writeFile(join(state.root, "assets", "app.wasm"), Buffer.alloc(64, 2));
  await writeFile(join(state.root, "assets", "font.woff2"), Buffer.alloc(32, 3));
  await writeFile(join(state.root, "assets", "unknown.xyz"), "x");
  server = createServer((req, res) => {
    void serve(state.root, req.url ?? "/", res, req.headers);
  });
  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", () => resolve()); });
  state.port = (server.address() as AddressInfo).port;
  state.base = `http://127.0.0.1:${state.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => { server.close(() => resolve()); });
  await rm(state.root, { recursive: true, force: true });
});

describe("static asset revalidation", () => {
  it("serves an asset with a weak validator and forbids reuse without asking", async () => {
    const res = await get("/assets/hero.png");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(res.headers.get("cache-control"), "private, no-cache");
    assert.match(
      res.headers.get("etag") ?? "",
      /^W\/"[0-9a-f]+-[0-9a-f]+"$/,
      "the validator must be weak and derived from size and mtime",
    );
    assert.equal((await res.arrayBuffer()).byteLength, 2048);
  });

  it("never marks an unversioned path immutable or time-fresh", async () => {
    const res = await get("/assets/hero.png");
    const cacheControl = res.headers.get("cache-control") ?? "";
    assert.doesNotMatch(cacheControl, /immutable/i);
    assert.doesNotMatch(cacheControl, /max-age/i);
    assert.doesNotMatch(cacheControl, /public/i);
    await res.arrayBuffer();
  });

  it("answers a matching If-None-Match with a bodyless 304", async () => {
    const first = await get("/assets/hero.png");
    const etag = first.headers.get("etag") ?? "";
    await first.arrayBuffer();

    const second = await get("/assets/hero.png", { "if-none-match": etag });
    assert.equal(second.status, 304);
    assert.equal(second.headers.get("etag"), etag);
    assert.equal(second.headers.get("cache-control"), "private, no-cache");
    assert.equal((await second.arrayBuffer()).byteLength, 0, "a 304 must carry no body");
  });

  it("accepts the strong form, a list and a wildcard", async () => {
    const first = await get("/assets/hero.png");
    const etag = first.headers.get("etag") ?? "";
    await first.arrayBuffer();

    const strong = etag.replace(/^W\//, "");
    assert.equal((await get("/assets/hero.png", { "if-none-match": strong })).status, 304);
    assert.equal(
      (await get("/assets/hero.png", { "if-none-match": `W/"other", ${etag}` })).status,
      304,
    );
    assert.equal((await get("/assets/hero.png", { "if-none-match": "*" })).status, 304);
  });

  it("serves a fresh body when the file changed", async () => {
    const before = await get("/assets/mutable.png");
    const oldTag = before.headers.get("etag") ?? "";
    await before.arrayBuffer();

    // Same length, different bytes: only the modification time can tell them apart.
    await writeFile(join(state.root, "assets", "mutable.png"), Buffer.alloc(128, 9));
    const later = new Date(Date.now() + 5000);
    await utimes(join(state.root, "assets", "mutable.png"), later, later);

    const after = await get("/assets/mutable.png", { "if-none-match": oldTag });
    assert.equal(after.status, 200, "a stale validator must not win");
    assert.notEqual(after.headers.get("etag"), oldTag);
    assert.equal((await after.arrayBuffer()).byteLength, 128);
  });

  it("keeps the shell, bootstrap and bundle out of every cache", async () => {
    for (const path of ["/", "/index.html", "/flutter_bootstrap.js", "/main.dart.js"]) {
      const res = await get(path);
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("cache-control"), "no-store", path);
      assert.equal(res.headers.get("etag"), null, `${path} must not invite revalidation`);
      await res.arrayBuffer();
    }
  });

  it("does not answer the shell with a 304 even when asked", async () => {
    const res = await get("/index.html", { "if-none-match": "*" });
    assert.equal(res.status, 200);
    assert.ok((await res.arrayBuffer()).byteLength > 0);
  });

  it("ignores the query string when choosing the file", async () => {
    const plain = await get("/assets/hero.png");
    const tagged = await get("/assets/hero.png?v=2");
    assert.equal(tagged.status, 200);
    assert.equal(tagged.headers.get("etag"), plain.headers.get("etag"));
    await plain.arrayBuffer();
    await tagged.arrayBuffer();
  });

  it("keeps the declared MIME types and falls back safely", async () => {
    const cases: [string, string][] = [
      ["/assets/app.wasm", "application/wasm"],
      ["/assets/font.woff2", "font/woff2"],
      ["/assets/unknown.xyz", "application/octet-stream"],
      ["/index.html", "text/html; charset=utf-8"],
    ];
    for (const [path, type] of cases) {
      const res = await get(path);
      assert.equal(res.headers.get("content-type"), type, path);
      await res.arrayBuffer();
    }
  });

  it("refuses traversal, dotfiles and directories", async () => {
    const paths = [
      "/../package.json",
      "/%2e%2e/package.json",
      "/.env",
      "/assets/../index.html",
      "/assets/",
      "/assets",
      "/missing.png",
    ];
    for (const path of paths) {
      const res = await raw(path);
      assert.equal(res.status, 404, path);
      assert.equal(res.body, "", path);
    }
  });
});
