/* -*- coding: utf-8 -*-
 * server.js — سرور مونیو (Node.js، بدون وابستگی بیرونی)
 *
 *   node server/src/server.js
 *
 * کارها:
 *   • سرو کردن فایل‌های استاتیک سایت
 *   • API حساب‌ها، نشست، داده‌ها و تنظیمات
 *   • هدرهای امنیتی، محدودیت نرخ درخواست و لاگ
 */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const config = require("./env");
const { db, audit } = require("./db");
const Auth = require("./auth");
const A = require("./accounts");
const { matchRoute, HttpError } = require("./routes");
const { seed } = require("./seed");

const ROOT = config.rootDir;
const MAX_BODY = 3 * 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".m4v": "video/x-m4v",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".webmanifest": "application/manifest+json",
};

/* ------------------------------- محدودیت نرخ ------------------------------- */
const buckets = new Map();
const LIMIT_WINDOW_MS = 60 * 1000;
const LIMIT_MAX = 900;

function rateLimited(ip) {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b || now > b.reset) { b = { count: 0, reset: now + LIMIT_WINDOW_MS }; buckets.set(ip, b); }
  b.count++;
  return b.count > LIMIT_MAX;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, b] of buckets) if (now > b.reset) buckets.delete(ip);
}, 60 * 1000).unref();

/* ---------------------------------- کمکی ---------------------------------- */
function clientIp(req) {
  if (config.trustProxy) {
    const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || "";
}

function isSecure(req) {
  if (config.trustProxy) {
    return String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  }
  return !!req.socket.encrypted;
}

function sendJson(res, status, body, headers) {
  const text = JSON.stringify(body);
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store",
  }, headers || {}));
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new HttpError(413, "حجم درخواست زیاد است.")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) { resolve(null); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (e) { reject(new HttpError(400, "بدنهٔ JSON معتبر نیست.")); }
    });
    req.on("error", reject);
  });
}

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
}

/* ------------------------------ فایل استاتیک ------------------------------ */
const BLOCKED = [/^\/server(\/|$)/i, /^\/data(\/|$)/i, /^\/\.git(\/|$)/i, /(^|\/)\.env$/i, /(^|\/)\./];

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/" || rel === "") rel = "/index.html";
  if (rel.includes("\0")) return notFound(res);
  if (BLOCKED.some((re) => re.test(rel))) return notFound(res);

  const file = path.resolve(ROOT, "." + rel);
  if (!file.startsWith(ROOT)) return notFound(res);

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const ext = path.extname(file).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
      "Last-Modified": st.mtime.toUTCString(),
    };
    securityHeaders(res);
    Object.keys(headers).forEach((k) => res.setHeader(k, headers[k]));
    res.writeHead(200);
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

function notFound(res) {
  securityHeaders(res);
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end("پیدا نشد");
}

/* --------------------------------- سرور --------------------------------- */
const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  const ip = clientIp(req);
  if (rateLimited(ip)) return sendJson(res, 429, { error: "درخواست زیاد است. کمی بعد دوباره امتحان کنید.", code: "rate_limited" });

  let url;
  try { url = new URL(req.url, "http://localhost"); }
  catch (e) { return sendJson(res, 400, { error: "آدرس معتبر نیست" }); }

  const pathname = url.pathname;

  if (!pathname.startsWith("/api/")) {
    if (req.method !== "GET" && req.method !== "HEAD") return notFound(res);
    return serveStatic(req, res, pathname);
  }

  const route = matchRoute(req.method, pathname);
  if (!route) return sendJson(res, 404, { error: "مسیر پیدا نشد", code: "not_found" });

  /* محافظت CSRF: درخواست تغییردهنده باید از همین دامنه باشد */
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) {
          return sendJson(res, 403, { error: "منبع درخواست معتبر نیست.", code: "bad_origin" });
        }
      } catch (e) {
        return sendJson(res, 403, { error: "منبع درخواست معتبر نیست.", code: "bad_origin" });
      }
    }
    const hasBody = Number(req.headers["content-length"] || 0) > 0 || !!req.headers["transfer-encoding"];
    if (hasBody && !String(req.headers["content-type"] || "").includes("application/json")) {
      return sendJson(res, 415, { error: "نوع درخواست باید JSON باشد.", code: "bad_type" });
    }
  }

  let body = null;
  if (req.method !== "GET" && req.method !== "HEAD") {
    try { body = await readBody(req); }
    catch (e) {
      return sendJson(res, e.status || 400, { error: e.message, code: e.code || "bad_body" });
    }
  }

  const cookies = Auth.parseCookies(req.headers.cookie);
  const token = cookies[Auth.COOKIE_NAME] || "";
  const session = Auth.findSession(token);

  const ctx = {
    req,
    res,
    ip,
    secure: isSecure(req),
    userAgent: req.headers["user-agent"] || "",
    params: route.params,
    body: body || {},
    token,
    user: session || null,
    cookies,
    setCookie(value) { res.setHeader("Set-Cookie", value); },
  };

  try {
    const out = await route.handler(ctx);
    sendJson(res, 200, out);
  } catch (e) {
    if (e instanceof HttpError) {
      sendJson(res, e.status, { error: e.message, code: e.code });
    } else {
      console.error("[error]", req.method, pathname, e);
      audit(ctx.user ? ctx.user.username : "", "error", pathname, ip, { message: e.message });
      sendJson(res, 500, { error: "خطای سرور. کمی بعد دوباره امتحان کنید.", code: "server_error" });
    }
  }
});

seed().then(() => {
  server.listen(config.port, config.host, () => {
    Auth.cleanupSessions();
    setInterval(Auth.cleanupSessions, 60 * 60 * 1000).unref();
    console.log(`monio server ready: http://${config.host}:${config.port}`);
    console.log(`database: ${config.dbPath}`);
  });
}).catch((e) => {
  console.error("startup failed", e);
  process.exit(1);
});

process.on("SIGINT", () => { server.close(() => process.exit(0)); });
process.on("SIGTERM", () => { server.close(() => process.exit(0)); });
