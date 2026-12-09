/* -*- coding: utf-8 -*-
 * reset-password.js — تعیین رمز تازه از خط فرمان (وقتی ادمین رمزش را گم کرده)
 *
 *   node server/src/reset-password.js <username> <new-password>
 */
"use strict";

const A = require("./accounts");
const { db, nowIso } = require("./db");
const { hashPassword } = require("./auth");

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password) {
    console.log("usage: node src/reset-password.js <username> <new-password>");
    process.exit(1);
  }
  if (String(password).length < 6) {
    console.log("رمز باید دست‌کم ۶ نویسه باشد.");
    process.exit(1);
  }
  const acc = A.userByUsername(username);
  if (!acc) {
    console.log("حساب پیدا نشد: " + username);
    process.exit(1);
  }
  const hash = await hashPassword(password);
  db.prepare("UPDATE users SET password_hash = ?, active = 1 WHERE id = ?").run(hash, acc.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(acc.id);
  console.log("رمز تازه ثبت شد برای " + acc.username + " در " + nowIso());
}

main().catch((e) => { console.error(e); process.exit(1); });
