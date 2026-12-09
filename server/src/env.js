/* -*- coding: utf-8 -*-
 * env.js — خواندن فایل .env بدون هیچ پکیج بیرونی
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

function loadEnv() {
  const file = path.join(__dirname, "..", ".env");
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith("#")) continue;
      const i = s.indexOf("=");
      if (i < 1) continue;
      const key = s.slice(0, i).trim();
      let val = s.slice(i + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  }
}

loadEnv();

/* بعضی محیط‌ها متغیر PORT را صفر می‌گذارند؛ در این حالت پورت پیش‌فرض می‌ماند */
function cleanPort(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 8080;
}

const config = {
  port: cleanPort(process.env.PORT),
  host: process.env.HOST || "127.0.0.1",
  dbPath: process.env.DB_PATH || path.join(__dirname, "..", "data", "monio.db"),
  adminUser: process.env.ADMIN_USER || "soltani",
  adminPassword: process.env.ADMIN_PASSWORD || "samimine2022",
  testAccount: String(process.env.TEST_ACCOUNT || "on").toLowerCase() !== "off",
  testUser: process.env.TEST_USER || "test",
  testPassword: process.env.TEST_PASSWORD || "1234",
  sessionDays: Number(process.env.SESSION_DAYS || 30),
  trustProxy: String(process.env.TRUST_PROXY || "0") === "1",
  rootDir: path.join(__dirname, "..", ".."),
};

module.exports = config;
