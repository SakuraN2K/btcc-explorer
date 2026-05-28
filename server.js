#!/usr/bin/env node
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 8787);
const UPSTREAM = process.env.BTCC_API || "https://api.btc-classic.org";
const LEGACY_UPSTREAM = process.env.BTCC_LEGACY_EXPLORER || "https://btcc-explorer.fly.dev";
const CACHE_TTL_MS = Number(process.env.BTCC_PROXY_CACHE_TTL_MS || 15000);
const ROOT = __dirname;
const responseCache = new Map();

const send = (res, status, headers, body) => {
  res.writeHead(status, headers);
  res.end(body);
};

const contentType = (filePath) => {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".ico")) return "image/x-icon";
  return "application/octet-stream";
};

const serveStatic = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const cleanPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.resolve(ROOT, `.${cleanPath}`);

  if (!filePath.startsWith(ROOT)) {
    send(res, 403, { "content-type": "text/plain; charset=utf-8" }, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, body) => {
    if (error) {
      send(res, 404, { "content-type": "text/plain; charset=utf-8" }, "Not found");
      return;
    }
    send(res, 200, { "content-type": contentType(filePath), "cache-control": "no-store" }, body);
  });
};

const proxy = async (req, res, prefix, upstream) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const upstreamPath = url.pathname.replace(prefix, "") || "/";
  const target = `${upstream}${upstreamPath}${url.search}`;
  const cacheKey = `${req.method} ${target}`;

  if (req.method === "GET") {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      send(res, cached.status, cached.headers, cached.body);
      return;
    }
    if (cached) responseCache.delete(cacheKey);
  }

  try {
    const response = await fetch(target, {
      method: req.method,
      headers: { "accept": "application/json,text/plain,*/*" }
    });
    const body = Buffer.from(await response.arrayBuffer());
    const headers = {
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
      "content-type": response.headers.get("content-type") || "application/json; charset=utf-8"
    };
    if (req.method === "GET" && response.ok) {
      responseCache.set(cacheKey, {
        status: response.status,
        headers,
        body,
        expiresAt: Date.now() + CACHE_TTL_MS
      });
    }
    send(res, response.status, headers, body);
  } catch (error) {
    send(res, 502, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }, JSON.stringify({ error: error.message }));
  }
};

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/proxy/")) {
    proxy(req, res, /^\/proxy/, UPSTREAM);
    return;
  }
  if (req.url.startsWith("/legacy-proxy/")) {
    proxy(req, res, /^\/legacy-proxy/, LEGACY_UPSTREAM);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`BTCC explorer: http://${HOST}:${PORT}/`);
  console.log(`Proxying API: ${UPSTREAM}`);
  console.log(`Proxying legacy explorer: ${LEGACY_UPSTREAM}`);
});
