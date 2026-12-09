/* -*- coding: utf-8 -*-
 * db.js — اتصال به SQLite با ماژول داخلی Node.js (node:sqlite)
 * نیاز به Node.js ۲۲٫۵ یا بالاتر دارد. هیچ پکیج بیرونی لازم نیست.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const config = require("./env");

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new DatabaseSync(config.dbPath);

/* WAL: خواندن و نوشتن هم‌زمان؛ foreign_keys: پاک شدن آبشاری نشست‌ها */
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA synchronous = NORMAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA busy_timeout = 5000;");
db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

function nowIso() {
  return new Date().toISOString();
}

/** اجرای گروهی در یک تراکنش؛ در خطا همه‌چیز برمی‌گردد */
function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch (_) { /* ignore */ }
    throw e;
  }
}

function audit(actor, action, target, ip, meta) {
  try {
    db.prepare(
      "INSERT INTO audit_log (at, actor, action, target, ip, meta) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(nowIso(), String(actor || ""), String(action || ""), String(target || ""),
      String(ip || ""), meta ? JSON.stringify(meta) : "");
  } catch (e) {
    console.error("audit error", e.message);
  }
}

module.exports = { db, nowIso, tx, audit };
