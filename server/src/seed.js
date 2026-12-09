/* -*- coding: utf-8 -*-
 * seed.js — ساخت ادمین اولیه و حساب تستی در اولین اجرا
 */
"use strict";

const config = require("./env");
const { db, nowIso } = require("./db");
const A = require("./accounts");
const { hashPassword } = require("./auth");

async function seed() {
  /* ادمین پیش‌فرض همیشه وجود دارد؛ اگر پاک شده باشد، دوباره ساخته می‌شود.
     رمز فقط هنگام ساخت گذاشته می‌شود تا رمز عوض‌شده بازنویسی نشود. */
  const admin = A.userByUsername(config.adminUser);
  if (!admin) {
    const now = nowIso();
    db.prepare(
      `INSERT INTO users (id, username, display, type, password_hash, active, note, plan,
        started_at, expires_at, owner, class_id, created_at, created_by, last_login)
       VALUES (?, ?, 'مدیر', 'admin', ?, 1, 'حساب ادمین پیش‌فرض', 'forever', ?, NULL, '', '', ?, 'system', NULL)`
    ).run(A.newId(), config.adminUser, await hashPassword(config.adminPassword), now, now);
    console.log(`[seed] admin "${config.adminUser}" created`);
  } else if (admin.type !== 'admin' || !admin.active) {
    db.prepare("UPDATE users SET type = 'admin', active = 1, plan = 'forever', expires_at = NULL WHERE id = ?")
      .run(admin.id);
    console.log(`[seed] admin "${config.adminUser}" restored`);
  }

  if (config.testAccount && !A.userByUsername(config.testUser)) {
    const now = nowIso();
    db.prepare(
      `INSERT INTO users (id, username, display, type, password_hash, active, note, plan,
        started_at, expires_at, owner, class_id, created_at, created_by, last_login)
       VALUES (?, ?, 'کاربر تستی', 'full', ?, 1, 'حساب تستی نامحدود برای آزمایش سایت', 'forever', ?, NULL, '', '', ?, 'system', NULL)`
    ).run(A.newId(), config.testUser, await hashPassword(config.testPassword), now, now);
    console.log(`[seed] test account "${config.testUser}" created`);
  }
}

module.exports = { seed };
