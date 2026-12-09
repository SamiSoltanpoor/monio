/* -*- coding: utf-8 -*-
 * auth.js — رمزنگاری رمز عبور و مدیریت نشست
 * رمزها با scrypt و نمک تصادفی هش می‌شوند؛ خود رمز هرگز ذخیره نمی‌شود.
 * توکن نشست فقط هش‌شده در دیتابیس می‌ماند و در کوکی HttpOnly می‌رود.
 */
"use strict";

const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { db, nowIso } = require("./db");
const config = require("./env");

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

const COOKIE_NAME = "monio_sid";
const SESSION_TTL_MS = Math.max(1, config.sessionDays) * 86400000;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(String(password), salt, SCRYPT.keylen, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${key.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, N, r, p, salt, hex] = parts;
    const key = await scrypt(String(password), salt, hex.length / 2, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    });
    const a = Buffer.from(hex, "hex");
    return a.length === key.length && crypto.timingSafeEqual(a, key);
  } catch (e) {
    return false;
  }
}

function sha256(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex");
}

/** نشست تازه؛ توکن خام فقط به مرورگر برمی‌گردد */
function createSession(userId, ip, userAgent) {
  const token = crypto.randomBytes(32).toString("hex");
  const at = nowIso();
  const exp = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(sha256(token), userId, at, exp, String(ip || ""), String(userAgent || "").slice(0, 300));
  return { token, expiresAt: exp };
}

function findSession(token) {
  if (!token || token.length < 32) return null;
  const row = db.prepare(
    "SELECT s.token_hash, s.user_id, s.expires_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?"
  ).get(sha256(token));
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(row.token_hash);
    return null;
  }
  return row;
}

function deleteSession(token) {
  if (!token) return;
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function deleteUserSessions(userId, keepToken) {
  const keep = keepToken ? sha256(keepToken) : "";
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(userId, keep);
}

function cleanupSessions() {
  try {
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
    db.prepare("DELETE FROM login_attempts WHERE at <= ?").run(
      new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    );
  } catch (e) { /* ignore */ }
}

function parseCookies(header) {
  const out = {};
  String(header || "").split(";").forEach((part) => {
    const i = part.indexOf("=");
    if (i < 1) return;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function cookieHeader(token, secure, maxAgeSeconds) {
  const bits = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_MS,
  hashPassword,
  verifyPassword,
  createSession,
  findSession,
  deleteSession,
  deleteUserSessions,
  cleanupSessions,
  parseCookies,
  cookieHeader,
};
