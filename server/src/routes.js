/* -*- coding: utf-8 -*-
 * routes.js — مسیرهای API
 * همهٔ داده‌ها با شناسهٔ حساب واردشده جدا می‌شوند.
 */
"use strict";

const { db, nowIso, tx, audit } = require("./db");
const config = require("./env");
const A = require("./accounts");
const Auth = require("./auth");

const HttpError = A.HttpError;

const COLLECTIONS = new Set([
  "profiles", "progress", "transactions", "goals", "quizHistory",
  "xpLog", "notifications", "certificates", "gameSaves", "contentOverrides",
]);

/* کلیدهایی که بین همهٔ حساب‌ها مشترک‌اند (محتوا، پیام همگانی، پشتیبانی، آمار) */
const SHARED_PREFIXES = [
  "monio.accounts", "monio.content.", "monio.broadcasts", "monio.school.",
  "monio.support.", "monio.users", "monio.analytics", "monio.admin.seenAt",
  "monio.demo.seeded", "monio.inbox.read",
];

function isSharedKey(key) {
  return SHARED_PREFIXES.some((p) => key === p || key.startsWith(p));
}

function docOwner(user, key) {
  return isSharedKey(key) ? "" : user ? user.id : "";
}

function accountScope(user) {
  if (!user) return [];
  if (user.type === "admin") return A.listAccounts();
  if (user.type === "school" || user.type === "teacher") {
    return A.listAccounts(user.username).concat([A.toPublic(user)]);
  }
  return [A.toPublic(user)];
}

function requireUser(ctx) {
  if (!ctx.user) throw new HttpError(401, "برای ادامه دوباره وارد شوید.", "unauthorized");
  return ctx.user;
}

function managerOnly(ctx) {
  const u = requireUser(ctx);
  if (u.type !== "admin" && u.type !== "school") {
    throw new HttpError(403, "اجازهٔ این کار را ندارید.", "forbidden");
  }
  return u;
}

function clientIp(ctx) {
  return ctx.ip;
}

function readTime(user, ip) {
  db.prepare("UPDATE users SET last_login = last_login WHERE id = ?").run(user.id);
  audit(user.username, "login", user.username, ip, null);
}

function loginFailCount(ip, username) {
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const row = db.prepare(
    "SELECT COUNT(*) AS n FROM login_attempts WHERE at >= ? AND (ip = ? OR username = ?)"
  ).get(since, ip, A.norm(username));
  return row.n;
}

function recordFail(ip, username) {
  db.prepare("INSERT INTO login_attempts (at, ip, username) VALUES (?, ?, ?)")
    .run(nowIso(), ip, A.norm(username));
}

const handlers = {
  async "GET /api/health"() {
    return { ok: true, app: "monio", time: nowIso() };
  },

  async "POST /api/auth/login"(ctx) {
    const username = String(ctx.body.username || "").trim();
    const password = String(ctx.body.password || "");
    if (!username || !password) throw new HttpError(400, "نام کاربری و رمز را بنویسید.", "invalid");

    if (loginFailCount(ctx.ip, username) >= 10) {
      throw new HttpError(429, "تلاش زیاد؛ ۱۵ دقیقه بعد دوباره امتحان کنید.", "rate_limited");
    }

    const acc = A.userByUsername(username);
    if (!acc) {
      recordFail(ctx.ip, username);
      throw new HttpError(401, "نام کاربری یا رمز عبور درست نیست.", "invalid");
    }
    if (!acc.active) throw new HttpError(403, "این حساب غیرفعال شده است.", "disabled");
    if (A.isExpired(acc) || A.ownerBlocked(acc)) {
      throw new HttpError(403, "مدت این حساب تمام شده است.", "expired");
    }
    const ok = await Auth.verifyPassword(password, acc.password_hash);
    if (!ok) {
      recordFail(ctx.ip, username);
      throw new HttpError(401, "نام کاربری یا رمز عبور درست نیست.", "invalid");
    }

    db.prepare("DELETE FROM login_attempts WHERE ip = ? OR username = ?").run(ctx.ip, A.norm(username));
    db.prepare("UPDATE users SET last_login = ? WHERE id = ?").run(nowIso(), acc.id);
    const sess = Auth.createSession(acc.id, ctx.ip, ctx.userAgent);
    ctx.setCookie(Auth.cookieHeader(sess.token, ctx.secure, Math.floor(Auth.SESSION_TTL_MS / 1000)));
    readTime(acc, ctx.ip);
    return { user: A.toPublic(acc) };
  },

  async "POST /api/auth/logout"(ctx) {
    Auth.deleteSession(ctx.token);
    ctx.setCookie(Auth.cookieHeader("", ctx.secure, 0));
    return { ok: true };
  },

  async "GET /api/auth/me"(ctx) {
    if (!ctx.user) throw new HttpError(401, "وارد نشده‌اید.", "unauthorized");
    return { user: A.toPublic(ctx.user) };
  },

  async "GET /api/state"(ctx) {
    const user = requireUser(ctx);
    const docs = {};
    const shared = db.prepare("SELECT doc_key, value FROM kv_docs WHERE owner = ''").all();
    const mine = db.prepare("SELECT doc_key, value FROM kv_docs WHERE owner = ?").all(user.id);
    for (const row of shared) {
      try { docs[row.doc_key] = JSON.parse(row.value); } catch (e) { /* skip */ }
    }
    for (const row of mine) {
      try { docs[row.doc_key] = JSON.parse(row.value); } catch (e) { /* skip */ }
    }

    const records = {};
    const rows = db.prepare("SELECT collection, id, data FROM records WHERE owner = ?").all(user.id);
    for (const row of rows) {
      if (!records[row.collection]) records[row.collection] = [];
      try { records[row.collection].push(JSON.parse(row.data)); } catch (e) { /* skip */ }
    }

    return {
      user: A.toPublic(user),
      accounts: accountScope(user),
      docs,
      records,
      limits: { collections: Array.from(COLLECTIONS) },
    };
  },

  /* ------------------------------------------------------------- KV ---- */
  async "PUT /api/kv/:key"(ctx) {
    const user = requireUser(ctx);
    const key = String(ctx.params.key || "");
    if (!key || key.length > 120) throw new HttpError(400, "کلید معتبر نیست.");
    const value = JSON.stringify(ctx.body.value === undefined ? null : ctx.body.value);
    if (value.length > 1024 * 1024) throw new HttpError(413, "حجم داده زیاد است.");
    db.prepare(
      `INSERT INTO kv_docs (owner, doc_key, value, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(owner, doc_key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).run(docOwner(user, key), key, value, nowIso());
    return { ok: true };
  },

  async "DELETE /api/kv/:key"(ctx) {
    const user = requireUser(ctx);
    const key = String(ctx.params.key || "");
    db.prepare("DELETE FROM kv_docs WHERE owner = ? AND doc_key = ?").run(docOwner(user, key), key);
    return { ok: true };
  },

  /* --------------------------------------------------------- records ---- */
  async "GET /api/data/:collection"(ctx) {
    const user = requireUser(ctx);
    const c = String(ctx.params.collection || "");
    if (!COLLECTIONS.has(c)) throw new HttpError(400, "مجموعهٔ داده معتبر نیست.");
    const rows = db.prepare("SELECT data FROM records WHERE owner = ? AND collection = ?").all(user.id, c);
    return { items: rows.map((r) => JSON.parse(r.data)) };
  },

  async "PUT /api/data/:collection/:id"(ctx) {
    const user = requireUser(ctx);
    const c = String(ctx.params.collection || "");
    const id = String(ctx.params.id || "");
    if (!COLLECTIONS.has(c)) throw new HttpError(400, "مجموعهٔ داده معتبر نیست.");
    if (!id || id.length > 120) throw new HttpError(400, "شناسه معتبر نیست.");
    const data = ctx.body.data;
    if (!data || typeof data !== "object") throw new HttpError(400, "داده معتبر نیست.");
    const json = JSON.stringify(data);
    if (json.length > 2 * 1024 * 1024) throw new HttpError(413, "حجم داده زیاد است.");
    db.prepare(
      `INSERT INTO records (owner, collection, id, data, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(owner, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
    ).run(user.id, c, id, json, nowIso());
    return { ok: true };
  },

  async "DELETE /api/data/:collection/:id"(ctx) {
    const user = requireUser(ctx);
    const c = String(ctx.params.collection || "");
    if (!COLLECTIONS.has(c)) throw new HttpError(400, "مجموعهٔ داده معتبر نیست.");
    db.prepare("DELETE FROM records WHERE owner = ? AND collection = ? AND id = ?")
      .run(user.id, c, String(ctx.params.id || ""));
    return { ok: true };
  },

  async "DELETE /api/data/:collection"(ctx) {
    const user = requireUser(ctx);
    const c = String(ctx.params.collection || "");
    if (!COLLECTIONS.has(c)) throw new HttpError(400, "مجموعهٔ داده معتبر نیست.");
    db.prepare("DELETE FROM records WHERE owner = ? AND collection = ?").run(user.id, c);
    return { ok: true };
  },

  /* -------------------------------------------------------- accounts ---- */
  async "GET /api/accounts"(ctx) {
    const user = requireUser(ctx);
    return { accounts: accountScope(user) };
  },

  async "POST /api/accounts"(ctx) {
    const actor = managerOnly(ctx);
    const acc = await A.createAccount(actor, ctx.body, Auth.hashPassword);
    audit(actor.username, "account.create", acc.username, ctx.ip, { type: acc.type });
    return { account: acc };
  },

  async "PATCH /api/accounts/:username"(ctx) {
    const actor = managerOnly(ctx);
    const acc = A.updateAccount(actor, ctx.params.username, ctx.body || {});
    audit(actor.username, "account.update", acc.username, ctx.ip, ctx.body);
    return { account: acc };
  },

  async "POST /api/accounts/:username/password"(ctx) {
    const actor = managerOnly(ctx);
    A.setPassword(actor, ctx.params.username, ctx.body.password);
    const hash = await Auth.hashPassword(String(ctx.body.password || ""));
    const row = A.userByUsername(ctx.params.username);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, row.id);
    Auth.deleteUserSessions(row.id, ctx.user && row.id === ctx.user.id ? ctx.token : "");
    audit(actor.username, "account.password", row.username, ctx.ip, null);
    return { ok: true };
  },

  async "POST /api/accounts/:username/renew"(ctx) {
    const actor = requireUser(ctx);
    const acc = A.renew(actor, ctx.params.username, ctx.body.plan);
    audit(actor.username, "account.renew", acc.username, ctx.ip, { plan: acc.plan });
    return { account: acc };
  },

  async "DELETE /api/accounts/:username"(ctx) {
    const actor = managerOnly(ctx);
    A.remove(actor, ctx.params.username, ctx.user.username);
    audit(actor.username, "account.delete", ctx.params.username, ctx.ip, null);
    return { ok: true };
  },

  async "POST /api/accounts/import"(ctx) {
    const actor = requireUser(ctx);
    if (actor.type !== "admin") throw new HttpError(403, "ورود حساب‌ها فقط با ادمین است.");
    const list = Array.isArray(ctx.body.accounts) ? ctx.body.accounts : [];
    let added = 0, skipped = 0;
    for (const item of list) {
      try {
        await A.createAccount(actor, item, Auth.hashPassword);
        added++;
      } catch (e) { skipped++; }
    }
    audit(actor.username, "account.import", "", ctx.ip, { added, skipped });
    return { added, updated: 0, skipped };
  },

  async "GET /api/accounts/export"(ctx) {
    const actor = requireUser(ctx);
    if (actor.type !== "admin") throw new HttpError(403, "خروجی حساب‌ها فقط با ادمین است.");
    return {
      app: "monio", kind: "accounts", version: 1, exportedAt: nowIso(),
      accounts: A.listAccounts(),
    };
  },
};

/** الگوی مسیر با پارامتر مثل /api/data/:collection/:id */
function matchRoute(method, pathname) {
  const key = method + " " + pathname;
  if (handlers[key]) return { handler: handlers[key], params: {} };
  for (const route of Object.keys(handlers)) {
    const [m, pattern] = route.split(" ");
    if (m !== method) continue;
    const pp = pattern.split("/");
    const actual = pathname.split("/");
    if (pp.length !== actual.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(":")) params[pp[i].slice(1)] = decodeURIComponent(actual[i]);
      else if (pp[i] !== actual[i]) { ok = false; break; }
    }
    if (ok) return { handler: handlers[route], params };
  }
  return null;
}

module.exports = { matchRoute, HttpError, isSharedKey };
