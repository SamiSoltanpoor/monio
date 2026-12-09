/* -*- coding: utf-8 -*-
 * accounts.js — منطق حساب‌ها روی سرور
 * همان قواعد برنامه: ادمین همه‌کاره است، مدیر مدرسه فقط دانش‌آموز و معلم
 * می‌سازد، معلم فقط می‌بیند، و آخرین ادمین فعال حذف نمی‌شود.
 */
"use strict";

const crypto = require("node:crypto");
const { db, nowIso, tx } = require("./db");

const TYPES = ["admin", "school", "teacher", "student", "full", "edu"];
const CHILD_TYPES = { student: true, teacher: true };
const PLANS = {
  m1: { label: "۱ ماهه", months: 1 },
  m3: { label: "۳ ماهه", months: 3 },
  m6: { label: "۶ ماهه", months: 6 },
  y1: { label: "سالانه", months: 12 },
  forever: { label: "دائمی", months: 0 },
};
const USERNAME_RE = /^[A-Za-z0-9_.\-\u0600-\u06FF]{3,24}$/;

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || "error";
  }
}

function norm(name) {
  return String(name || "").trim().toLowerCase();
}

function expiryFor(plan, fromIso) {
  const months = (PLANS[plan] || PLANS.forever).months;
  if (!months) return null;
  const d = new Date(fromIso || nowIso());
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) d.setDate(0);
  return d.toISOString();
}

function isExpired(acc) {
  return !!(acc && acc.expires_at && Date.parse(acc.expires_at) <= Date.now());
}

function userByUsername(username) {
  return db.prepare("SELECT * FROM users WHERE username = ?").get(String(username || "").trim()) || null;
}

function ownerBlocked(acc) {
  if (!acc || !acc.owner) return false;
  const owner = userByUsername(acc.owner);
  return !owner || !owner.active || isExpired(owner);
}

/** شکل عمومی حساب برای مرورگر؛ هش رمز هرگز بیرون نمی‌رود */
function toPublic(acc) {
  if (!acc) return null;
  const owner = acc.owner ? userByUsername(acc.owner) : null;
  const expiresAt = owner ? owner.expires_at : acc.expires_at;
  const plan = owner ? owner.plan : acc.plan;
  const blocked = ownerBlocked(acc);
  const daysLeft = expiresAt
    ? Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 86400000))
    : null;
  return {
    id: acc.id,
    key: norm(acc.username),
    username: acc.username,
    display: acc.display || acc.username,
    type: acc.type,
    active: !!acc.active,
    note: acc.note || "",
    createdAt: acc.created_at,
    createdBy: acc.created_by || "",
    lastLogin: acc.last_login || null,
    owner: acc.owner ? norm(acc.owner) : "",
    ownerName: owner ? owner.display || owner.username : "",
    classId: acc.class_id || "",
    inherited: !!acc.owner,
    blockedByOwner: blocked,
    plan,
    startedAt: acc.started_at || acc.created_at,
    expiresAt: expiresAt || null,
    expired: isExpired(acc) || blocked,
    daysLeft,
  };
}

function listAccounts(scopeOwner) {
  const rows = scopeOwner
    ? db.prepare("SELECT * FROM users WHERE owner = ?").all(scopeOwner)
    : db.prepare("SELECT * FROM users").all();
  return rows
    .map(toPublic)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

function canCreateType(actorType, type) {
  if (actorType === "admin") return true;
  if (actorType === "school") return type === "student" || type === "teacher";
  return false;
}

function adminCount() {
  return db.prepare(
    "SELECT COUNT(*) AS n FROM users WHERE type = 'admin' AND active = 1"
  ).get().n;
}

function cleanPlan(plan) {
  const p = String(plan || "forever");
  if (!PLANS[p]) throw new HttpError(400, "مدت حساب معتبر نیست.");
  return p;
}

function cleanType(type) {
  const t = String(type || "");
  if (!TYPES.includes(t)) throw new HttpError(400, "نوع حساب معتبر نیست.");
  return t;
}

function assertManager(actor) {
  const t = actor ? actor.type : null;
  if (t !== "admin" && t !== "school") {
    throw new HttpError(403, "اجازهٔ این کار را ندارید.");
  }
}

function assertCanTouch(actor, acc) {
  if (!actor) throw new HttpError(401, "دوباره وارد شوید.");
  if (actor.type === "admin") return;
  if (actor.type === "school") {
    if (!acc || norm(acc.owner) !== norm(actor.username)) {
      throw new HttpError(403, "این حساب متعلق به مدرسهٔ شما نیست.");
    }
    return;
  }
  throw new HttpError(403, "اجازهٔ این کار را ندارید.");
}

function assertUsername(username, password) {
  if (!USERNAME_RE.test(String(username || "").trim())) {
    throw new HttpError(400, "نام کاربری باید ۳ تا ۲۴ نویسه و فقط شامل حروف، عدد، نقطه، خط تیره یا زیرخط باشد.");
  }
  if (String(password || "").length < 6) {
    throw new HttpError(400, "رمز عبور باید دست‌کم ۶ نویسه باشد.");
  }
}

function newId() {
  return "acc_" + crypto.randomBytes(8).toString("hex");
}

function createAccount(actor, body, hashPassword) {
  assertManager(actor);
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  assertUsername(username, password);
  const type = cleanType(body.type);
  if (!canCreateType(actor.type, type)) {
    throw new HttpError(403, "شما اجازهٔ ساخت این نوع حساب را ندارید.");
  }
  if (userByUsername(username)) throw new HttpError(409, "این نام کاربری قبلاً ساخته شده است.");

  let owner = "";
  let ownerAcc = null;
  if (CHILD_TYPES[type]) {
    owner = norm(actor.type === "school" ? actor.username : body.owner || "");
    ownerAcc = owner ? userByUsername(owner) : null;
    if (actor.type === "school" && (!ownerAcc || owner !== norm(actor.username))) {
      throw new HttpError(403, "فقط می‌توانید دانش‌آموز و معلم خودتان را بسازید.");
    }
    if (ownerAcc && ownerAcc.type !== "school" && ownerAcc.type !== "admin") {
      throw new HttpError(400, "حساب والد باید مدیر مدرسه باشد.");
    }
  }

  const plan = type === "admin" ? "forever"
    : ownerAcc ? (ownerAcc.plan || "forever") : cleanPlan(body.plan || "forever");
  const createdAt = nowIso();
  const expiresAt = ownerAcc ? (ownerAcc.expires_at || null) : expiryFor(plan, createdAt);
  const id = newId();

  return hashPassword(password).then((hash) => {
    db.prepare(
      `INSERT INTO users (id, username, display, type, password_hash, active, note, plan,
        started_at, expires_at, owner, class_id, created_at, created_by, last_login)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, '', ?, ?, NULL)`
    ).run(
      id, username, String(body.display || "").trim() || username, type, hash,
      String(body.note || "").trim(), plan, createdAt, expiresAt, owner, createdAt,
      actor ? actor.username : ""
    );
    return toPublic(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
  });
}

function updateAccount(actor, username, patch) {
  const acc = userByUsername(username);
  if (!acc) throw new HttpError(404, "حساب پیدا نشد.");
  assertCanTouch(actor, acc);

  if (actor.type === "school" && (patch.owner !== undefined || patch.plan !== undefined)) {
    throw new HttpError(403, "این تغییر در حیطهٔ اختیار شما نیست.");
  }

  const type = patch.type !== undefined ? cleanType(patch.type) : acc.type;
  if (actor.type === "school" && !CHILD_TYPES[type]) {
    throw new HttpError(403, "مدیر مدرسه فقط می‌تواند نقش دانش‌آموز یا معلم تعیین کند.");
  }
  const active = patch.active !== undefined ? (patch.active ? 1 : 0) : acc.active;
  const wasAdmin = acc.type === "admin" && acc.active;
  const willAdmin = type === "admin" && active;
  if (wasAdmin && !willAdmin && adminCount() <= 1) {
    throw new HttpError(409, "باید دست‌کم یک حساب ادمین فعال باقی بماند.");
  }

  const display = patch.display !== undefined
    ? String(patch.display || "").trim() || acc.username : acc.display;
  const note = patch.note !== undefined ? String(patch.note || "").trim() : acc.note;
  let plan = acc.plan;
  let expiresAt = acc.expires_at;
  if (type === "admin") { plan = "forever"; expiresAt = null; }
  if (patch.classId !== undefined && actor.type === "admin") {
    db.prepare("UPDATE users SET class_id = ? WHERE id = ?").run(String(patch.classId || ""), acc.id);
  }

  db.prepare(
    "UPDATE users SET type = ?, active = ?, display = ?, note = ?, plan = ?, expires_at = ? WHERE id = ?"
  ).run(type, active, display, note, plan, expiresAt, acc.id);
  return toPublic(userByUsername(username));
}

function setPassword(actor, username, password) {
  const acc = userByUsername(username);
  if (!acc) throw new HttpError(404, "حساب پیدا نشد.");
  assertCanTouch(actor, acc);
  if (String(password || "").length < 6) {
    throw new HttpError(400, "رمز عبور باید دست‌کم ۶ نویسه باشد.");
  }
  return null; // هش کردن در مسیر انجام می‌شود
}

function renew(actor, username, plan) {
  if (!actor || actor.type !== "admin") throw new HttpError(403, "تمدید حساب فقط توسط ادمین انجام می‌شود.");
  const acc = userByUsername(username);
  if (!acc) throw new HttpError(404, "حساب پیدا نشد.");
  const p = acc.type === "admin" ? "forever" : cleanPlan(plan);
  const now = nowIso();
  db.prepare("UPDATE users SET plan = ?, started_at = ?, expires_at = ?, active = 1 WHERE id = ?")
    .run(p, now, expiryFor(p, now), acc.id);
  return toPublic(userByUsername(username));
}

function remove(actor, username, currentUsername) {
  const acc = userByUsername(username);
  if (!acc) throw new HttpError(404, "حساب پیدا نشد.");
  assertCanTouch(actor, acc);
  if (acc.type === "admin" && acc.active && adminCount() <= 1) {
    throw new HttpError(409, "آخرین ادمین فعال را نمی‌شود حذف کرد.");
  }
  if (norm(currentUsername) === norm(username)) {
    throw new HttpError(409, "حساب خودتان را نمی‌شود حذف کرد.");
  }
  /* داده‌های خود حساب هم پاک می‌شوند تا چیزی بی‌صاحب نماند */
  tx(() => {
    db.prepare("DELETE FROM kv_docs WHERE owner = ?").run(acc.id);
    db.prepare("DELETE FROM records WHERE owner = ?").run(acc.id);
    db.prepare("DELETE FROM users WHERE id = ?").run(acc.id);
  });
  return true;
}

module.exports = {
  HttpError,
  TYPES,
  PLANS,
  norm,
  expiryFor,
  isExpired,
  userByUsername,
  ownerBlocked,
  toPublic,
  listAccounts,
  canCreateType,
  adminCount,
  cleanPlan,
  cleanType,
  assertUsername,
  createAccount,
  updateAccount,
  setPassword,
  renew,
  remove,
  newId,
};
