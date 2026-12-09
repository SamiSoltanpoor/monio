/* -*- coding: utf-8 -*-
 * comm.js — لایهٔ دادهٔ مشترک مونیو
 * ---------------------------------------------------------------
 * بین صفحهٔ برنامه (app.html) و پنل مدیریت (admin.html) مشترک است.
 * همه‌چیز روی localStorage همین دستگاه ذخیره می‌شود؛ کلیدها با «monio.»
 * شروع می‌شوند تا از دادهٔ پرتفوی و خرج و درآمد جدا بمانند.
 *
 *   • سشن و حساب‌ها
 *   • گفت‌وگوی پشتیبانی (برای هر حساب دقیقاً یک گفت‌وگو)
 *   • پیام‌های همگانی و وضعیت خوانده‌شدن آن‌ها برای هر حساب
 *   • رویدادهای آماری برای داشبورد پنل مدیریت
 *   • بازنویسی محتوای درس‌ها، ویدیوها و بانک سؤال
 */
(function (global) {
  "use strict";

  var P = "monio.";
  var K = {
    session: P + "session",
    accounts: P + "accounts",
    accountsMeta: P + "accounts.meta",
    users: P + "users",
    events: P + "analytics",
    threads: P + "support.threads",
    broadcasts: P + "broadcasts",
    inboxRead: P + "inbox.read",
    lessons: P + "content.lessons",
    quizzes: P + "content.quizzes",
    chapters: P + "content.chapters",
    customChapters: P + "content.customChapters",
    extraLessons: P + "content.extraLessons",
    classes: P + "school.classes",
    adminSeen: P + "admin.seenAt",
    demoSentinel: P + "demo.seeded"
  };

  // ------------------------------------------------------- ذخیره‌سازی ---- //

  /* داده‌ها روی سرور هستند. ServerApi یک نسخهٔ حافظه‌ای می‌دهد و هر
     تغییر را به سرور می‌فرستد؛ هیچ چیز روی دستگاه ذخیره نمی‌شود. */
  function read(key, def) {
    try {
      if (global.ServerApi) {
        var raw = global.ServerApi.kvGetRaw(key);
        if (raw === undefined || raw === null) return def;
        return JSON.parse(raw);
      }
      return def;
    } catch (e) {
      return def;
    }
  }

  function write(key, value) {
    try {
      if (global.ServerApi) global.ServerApi.kvSet(key, JSON.stringify(value));
    } catch (e) {
      console.warn("Comm: storage error", e);
    }
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function nowIso() { return new Date().toISOString(); }
  function uid(prefix) {
    return (prefix || "x") + "_" + Date.now().toString(36) + "_" +
      Math.random().toString(36).slice(2, 7);
  }
  function norm(name) { return String(name || "").trim().toLowerCase(); }

  // شنونده‌ها: پنل/برنامه بعد از تغییر داده به‌روز می‌شوند
  var listeners = [];
  function onChange(cb) {
    listeners.push(cb);
    return function () {
      var i = listeners.indexOf(cb);
      if (i >= 0) listeners.splice(i, 1);
    };
  }
  function emit(kind, detail) {
    listeners.slice().forEach(function (cb) {
      try { cb(kind, detail); } catch (e) { /* نباید بقیه را بشکند */ }
    });
  }

  // --------------------------------------------------------- سشن ---- //

  var ADMIN_USER = "soltani";
  var ADMIN_PASS = "samimine2022";

  /* نشست روی سرور است (کوکی HttpOnly). این‌جا فقط نسخهٔ حافظه‌ای
     برای رابط کاربری نگه داشته می‌شود. */
  function getSession() {
    return global.ServerApi ? global.ServerApi.session() : null;
  }

  function setSession(user, role) {
    if (global.ServerApi) global.ServerApi.setSession(user, role);
    emit("session", getSession());
    return getSession();
  }

  function clearSession() {
    if (global.ServerApi) global.ServerApi.logout();
    clearGatePassed();
    emit("session", null);
  }

  /* ---- دروازهٔ پنل مدیریت ----
   * ورود به پنل فقط با رمز انجام می‌شود. برای اینکه بعد از ورود در برنامه
   * لازم نباشد دوباره رمز بزنید، عبور از دروازه برای همین تب و ۳۰ دقیقه در
   * sessionStorage نگه داشته می‌شود؛ نه در localStorage. پس دست‌کاری
   * localStorage و ساختن یک سشن جعلی، پنل را باز نمی‌کند. */
  var GATE_KEY = "monio.adminGate";
  var GATE_TTL_MS = 30 * 60 * 1000;
  function markGatePassed(user) {
    try {
      sessionStorage.setItem(GATE_KEY, JSON.stringify({ user: norm(user), at: Date.now() }));
    } catch (e) {}
  }
  function gatePassed(user) {
    if (!user) return false;
    try {
      var g = JSON.parse(sessionStorage.getItem(GATE_KEY) || "null");
      if (!g || g.user !== norm(user)) return false;
      return (Date.now() - Number(g.at || 0)) < GATE_TTL_MS;
    } catch (e) { return false; }
  }
  function clearGatePassed() {
    try { sessionStorage.removeItem(GATE_KEY); } catch (e) {}
  }

  function currentUser() {
    var s = getSession();
    return s ? s.user : null;
  }

  function isAdminSession() {
    /* نقش از خودِ حساب خوانده می‌شود، نه از مقدار قابل‌دست‌کاریِ سشن */
    return sessionType() === "admin";
  }

  /* ---- هش رمز (SHA-256 همگام) تا رمزها هرگز به‌صورت متن ساده نگه‌داری نشوند ---- */
  var K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function sha256hex(msg) {
    var str = unescape(encodeURIComponent(String(msg)));
    var bytes = [], i, j;
    for (i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    [hi, lo].forEach(function (w) { bytes.push((w >>> 24) & 255, (w >>> 16) & 255, (w >>> 8) & 255, w & 255); });
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var W = new Array(64);
    function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < bytes.length; i += 64) {
      for (j = 0; j < 16; j++) W[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
      for (j = 16; j < 64; j++) {
        var s0 = rr(W[j - 15], 7) ^ rr(W[j - 15], 18) ^ (W[j - 15] >>> 3);
        var s1 = rr(W[j - 2], 17) ^ rr(W[j - 2], 19) ^ (W[j - 2] >>> 10);
        W[j] = (W[j - 16] + s0 + W[j - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K256[j] + W[j]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }
  function hashPass(salt, pass) {
    var h = sha256hex(salt + ":" + pass);
    for (var i = 0; i < 1200; i++) h = sha256hex(h + salt);
    return h;
  }
  function newSalt() {
    var out = "";
    try {
      var a = new Uint32Array(4);
      (global.crypto || global.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) out += a[i].toString(16);
    } catch (e) { out = String(Math.random()).slice(2) + String(Date.now()); }
    return out;
  }

  /* ---- حساب‌ها: ادمین (فقط پنل مدیریت) / جامع (همهٔ بخش‌ها) / آموزشی (فقط آموزش مالی) ---- */
  var ACCOUNT_TYPES = {
    admin: { label: "ادمین", desc: "پنل مدیریت + همهٔ بخش‌ها (درس‌ها کاملاً باز)" },
    school: { label: "مدیر مدرسه", desc: "پنل محدود: فقط کلاس‌ها، دانش‌آموزان و معلم‌های خودش" },
    teacher: { label: "معلم", desc: "پنل مشاهدهٔ کلاس خودش؛ نمی‌تواند کاربر بسازد" },
    student: { label: "دانش‌آموز", desc: "فقط بخش آموزش مالی" },
    full: { label: "جامع", desc: "همهٔ بخش‌ها به‌جز مدیریت" },
    edu: { label: "آموزشی", desc: "فقط آموزش مالی" }
  };
  /* حساب‌هایی که زیرمجموعهٔ یک مدیر مدرسه‌اند و مدت/سطحشان از او می‌آید */
  var CHILD_TYPES = { student: 1, teacher: 1 };
  function isChildType(t) { return !!CHILD_TYPES[t]; }
  var USERNAME_RE = /^[A-Za-z0-9_.\-\u0600-\u06FF]{3,24}$/;

  /* پلن‌های مدت: از لحظهٔ ثبت (یا تمدید) حساب حساب می‌شود؛ بعد از پایان، حساب خاموش می‌شود */
  var PLANS = {
    m1: { label: "۱ ماهه", months: 1 },
    m3: { label: "۳ ماهه", months: 3 },
    m6: { label: "۶ ماهه", months: 6 },
    y1: { label: "سالانه", months: 12 },
    forever: { label: "دائمی", months: 0 }
  };
  function cleanPlan(p) {
    if (!PLANS[p]) throw new Error("مدت حساب معتبر نیست.");
    return p;
  }
  function expiryFor(plan, fromIso) {
    var m = PLANS[plan].months;
    if (!m) return null;
    var d = new Date(fromIso || nowIso());
    var day = d.getDate();
    d.setMonth(d.getMonth() + m);
    if (d.getDate() !== day) d.setDate(0);   // مثلاً ۳۱ ام → آخرین روز ماه مقصد
    return d.toISOString();
  }
  function isExpired(a) {
    return !!(a && a.expiresAt && new Date(a.expiresAt).getTime() <= Date.now());
  }
  function daysLeft(a) {
    if (!a || !a.expiresAt) return null;
    return Math.max(0, Math.ceil((new Date(a.expiresAt).getTime() - Date.now()) / 86400000));
  }

  function readAccounts() { return read(K.accounts, []); }
  function writeAccounts(list) {
    write(K.accounts, list);
    write(K.accountsMeta, { localAt: nowIso() });
    emit("accounts", null);
  }
  /** حساب خام (با هش) را با نام کاربری پیدا می‌کند */
  function rawByKey(key) {
    var k = norm(key), list = readAccounts();
    for (var i = 0; i < list.length; i++) if (list[i].key === k) return list[i];
    return null;
  }

  /** آیا حساب والد (مدیر مدرسه) تعلیق یا حذف شده است؟ */
  function ownerBlocked(a) {
    if (!a || !a.owner) return false;
    /* سرور وضعیت والد را حساب می‌کند؛ لیست محدود هر حساب ممکن است
       حساب والد را نداشته باشد. */
    if (a.blockedByOwner !== undefined) return !!a.blockedByOwner;
    var o = rawByKey(a.owner);
    return !o || o.active === false || isExpired(o);
  }

  /**
   * صورت عمومی حساب.
   * برای دانش‌آموز و معلم، پلن و تاریخ انقضا از مدیر مدرسه می‌آید؛ پس وقتی
   * اشتراک مدیر تمام شود، این حساب‌ها هم خودکار تعلیق می‌شوند.
   */
  function publicAccount(a) {
    if (!a) return null;
    var owner = a.owner ? rawByKey(a.owner) : null;
    var expiresAt = owner ? (owner.expiresAt || null) : (a.expiresAt || null);
    var plan = owner ? (owner.plan || "forever") : (a.plan || "forever");
    var blocked = ownerBlocked(a);
    var days = null;
    if (expiresAt) {
      days = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000));
    }
    return {
      id: a.id, username: a.username, display: a.display || a.username, type: a.type,
      active: a.active !== false, note: a.note || "", createdAt: a.createdAt, createdBy: a.createdBy || "",
      lastLogin: a.lastLogin || null, owner: a.owner || "",
      ownerName: owner ? (owner.display || owner.username) : "", classId: a.classId || "",
      inherited: !!a.owner, blockedByOwner: blocked,
      plan: plan, startedAt: a.startedAt || a.createdAt, expiresAt: expiresAt,
      expired: isExpired(a) || blocked, daysLeft: days
    };
  }
  function listAccounts() {
    return readAccounts().map(publicAccount).sort(function (x, y) {
      return String(y.createdAt || "").localeCompare(String(x.createdAt || ""));
    });
  }
  /** فقط حساب‌هایی که زیرمجموعهٔ یک مدیر مدرسه‌اند */
  function listOwnedAccounts(owner) {
    var k = norm(owner);
    if (!k) return [];
    return listAccounts().filter(function (a) { return a.owner === k; });
  }
  function getAccount(username) {
    var k = norm(username);
    var found = null;
    readAccounts().forEach(function (a) { if (a.key === k) found = a; });
    return found;
  }
  function adminCount(list) {
    return (list || readAccounts()).filter(function (a) { return a.type === "admin" && a.active !== false && !isExpired(a); }).length;
  }
  function cleanType(t) {
    if (!ACCOUNT_TYPES[t]) throw new Error("نوع حساب معتبر نیست.");
    return t;
  }

  /* ---- نقش خود کاربر واردشده و اختیار ساخت حساب ---- */
  function sessionRaw() {
    var s = getSession();
    return s ? rawByKey(s.user) : null;
  }
  function actorType() {
    var a = sessionRaw();
    /* بدون حساب معتبر هیچ اختیاری وجود ندارد (قبلاً به‌اشتباه «admin» بود) */
    return a ? a.type : null;
  }
  /** ادمین هر نوعی می‌سازد؛ مدیر مدرسه فقط دانش‌آموز و معلم؛ معلم هیچ. */
  function canCreateType(t) {
    var at = actorType();
    if (at === "admin") return true;
    if (at === "school") return t === "student" || t === "teacher";
    return false;
  }

  function createAccount(o) {
    o = o || {};
    var username = String(o.username || "").trim();
    var pass = String(o.password || "");
    if (!USERNAME_RE.test(username)) throw new Error("نام کاربری باید ۳ تا ۲۴ نویسه و فقط شامل حروف، عدد، نقطه، خط تیره یا زیرخط باشد.");
    if (pass.length < 6) throw new Error("رمز عبور باید دست‌کم ۶ نویسه باشد.");
    var type = cleanType(o.type);
    var actor = sessionRaw();
    var at = actor ? actor.type : null;
    if (!canCreateType(type)) throw new Error("شما اجازهٔ ساخت این نوع حساب را ندارید.");

    /* حساب دانش‌آموز/معلم زیرمجموعهٔ یک مدیر مدرسه است و پلنش از او می‌آید */
    var ownerKey = "";
    var ownerAcc = null;
    if (isChildType(type)) {
      ownerKey = norm(o.owner || (at === "school" ? actor.username : ""));
      ownerAcc = ownerKey ? rawByKey(ownerKey) : null;
      if (at === "school" && (!ownerAcc || !actor || ownerKey !== actor.key)) {
        throw new Error("فقط می‌توانید دانش‌آموز و معلم خودتان را بسازید.");
      }
      if (ownerAcc && ownerAcc.type !== "school" && ownerAcc.type !== "admin") {
        throw new Error("حساب والد باید مدیر مدرسه باشد.");
      }
    }

    var plan = type === "admin" ? "forever" : cleanPlan(o.plan || "forever");
    if (ownerAcc) plan = ownerAcc.plan || "forever";
    var list = readAccounts();
    if (list.some(function (a) { return a.key === norm(username); })) throw new Error("این نام کاربری قبلاً ساخته شده است.");
    var salt = newSalt();
    var acc = {
      id: uid("acc"), key: norm(username), username: username, display: String(o.display || "").trim() || username,
      type: type, salt: salt, hash: hashPass(salt, pass), active: true, note: String(o.note || "").trim(),
      createdAt: nowIso(), createdBy: String(o.createdBy || currentUser() || ""), lastLogin: null,
      owner: ownerKey, classId: ""
    };
    acc.plan = plan; acc.startedAt = acc.createdAt;
    acc.expiresAt = ownerAcc ? (ownerAcc.expiresAt || null) : expiryFor(plan, acc.createdAt);
    list.push(acc);
    writeAccounts(list);
    return publicAccount(acc);
  }
  function updateAccount(username, patch) {
    patch = patch || {};
    var list = readAccounts();
    var k = norm(username), acc = null;
    list.forEach(function (a) { if (a.key === k) acc = a; });
    if (!acc) throw new Error("حساب پیدا نشد.");

    var at = actorType();
    if (at !== "admin") {
      if (at !== "school") throw new Error("اجازهٔ ویرایش حساب را ندارید.");
      if (acc.owner !== norm(currentUser())) throw new Error("این حساب متعلق به مدرسهٔ شما نیست.");
      if (patch.owner !== undefined || patch.plan !== undefined) throw new Error("این تغییر در حیطهٔ اختیار شما نیست.");
    }

    var newType = patch.type !== undefined ? cleanType(patch.type) : acc.type;
    if (at === "school" && !isChildType(newType)) throw new Error("مدیر مدرسه فقط می‌تواند نقش دانش‌آموز یا معلم تعیین کند.");
    var newActive = patch.active !== undefined ? !!patch.active : acc.active !== false;
    var wasAdmin = acc.type === "admin" && acc.active !== false;
    var willAdmin = newType === "admin" && newActive;
    if (wasAdmin && !willAdmin && adminCount(list) <= 1) throw new Error("باید دست‌کم یک حساب ادمین فعال باقی بماند.");
    acc.type = newType;
    acc.active = newActive;
    if (newType === "admin") { acc.plan = "forever"; acc.expiresAt = null; }
    if (patch.display !== undefined) acc.display = String(patch.display).trim() || acc.username;
    if (patch.note !== undefined) acc.note = String(patch.note).trim();
    if (patch.classId !== undefined) {
      var cid = String(patch.classId || "");
      if (cid) {
        var cls = findClass(cid);
        if (!cls || cls.owner !== norm(acc.owner)) throw new Error("کلاس انتخاب‌شده معتبر نیست.");
      }
      acc.classId = cid;
    }
    writeAccounts(list);
    return publicAccount(acc);
  }
  function setAccountPassword(username, pass) {
    pass = String(pass || "");
    if (pass.length < 6) throw new Error("رمز عبور باید دست‌کم ۶ نویسه باشد.");
    var list = readAccounts();
    var k = norm(username), acc = null;
    list.forEach(function (a) { if (a.key === k) acc = a; });
    if (!acc) throw new Error("حساب پیدا نشد.");
    var at = actorType();
    if (at !== "admin" && (at !== "school" || acc.owner !== norm(currentUser()))) {
      throw new Error("اجازهٔ تغییر رمز این حساب را ندارید.");
    }
    acc.salt = newSalt();
    acc.hash = hashPass(acc.salt, pass);
    writeAccounts(list);
    return true;
  }
  /** تمدید: مدت تازه از همین لحظه حساب می‌شود و حساب دوباره روشن می‌شود */
  function renewAccount(username, plan) {
    if (actorType() !== "admin") throw new Error("تمدید حساب فقط توسط ادمین انجام می‌شود.");
    plan = cleanPlan(plan);
    var list = readAccounts();
    var k = norm(username), acc = null;
    list.forEach(function (a) { if (a.key === k) acc = a; });
    if (!acc) throw new Error("حساب پیدا نشد.");
    if (acc.type === "admin") plan = "forever";
    var now = nowIso();
    acc.plan = plan; acc.startedAt = now; acc.expiresAt = expiryFor(plan, now); acc.active = true;
    writeAccounts(list);
    return publicAccount(acc);
  }
  function deleteAccount(username) {
    var list = readAccounts();
    var k = norm(username);
    var acc = null;
    list.forEach(function (a) { if (a.key === k) acc = a; });
    if (!acc) throw new Error("حساب پیدا نشد.");
    var at = actorType();
    if (at !== "admin" && (at !== "school" || acc.owner !== norm(currentUser()))) {
      throw new Error("اجازهٔ حذف این حساب را ندارید.");
    }
    if (acc.type === "admin" && acc.active !== false && adminCount(list) <= 1) throw new Error("آخرین ادمین فعال را نمی‌شود حذف کرد.");
    if (norm(currentUser()) === k) throw new Error("حساب خودتان را نمی‌شود حذف کرد.");
    writeAccounts(list.filter(function (a) { return a.key !== k; }));
    return true;
  }
  /** بررسی نام کاربری و رمز؛ حساب (بدون هش) یا null برمی‌گرداند */
  function authenticate(username, pass) {
    var acc = getAccount(username);
    /* اگر اشتراک مدیر مدرسه تمام یا غیرفعال شده باشد، دانش‌آموزان و
     * معلم‌های زیرمجموعهٔ او هم تا شارژ شدن دوباره وارد نمی‌شوند. */
    if (!acc || acc.active === false || isExpired(acc) || ownerBlocked(acc)) return null;
    if (hashPass(acc.salt, String(pass || "")) !== acc.hash) return null;
    var list = readAccounts();
    list.forEach(function (a) { if (a.key === acc.key) a.lastLogin = nowIso(); });
    write(K.accounts, list);
    markGatePassed(acc.username);
    return publicAccount(acc);
  }
  function authFailureReason(username) {
    var acc = getAccount(username);
    if (acc && (isExpired(acc) || ownerBlocked(acc))) return "expired";
    return acc && acc.active === false ? "disabled" : "invalid";
  }
  /**
   * حساب تستی نامحدود (test / 1234) برای این‌که دیگران بتوانند سایت را امتحان کنند.
   * نوع «جامع» و پلن «دائمی» است تا هیچ‌وقت منقضی نشود. اگر حساب test از قبل
   * وجود داشته باشد دست نمی‌خورد (رمز عوض‌شده را بازنویسی نمی‌کنیم).
   */
  var TEST_USER = "test";
  var TEST_PASS = "1234";
  function ensureTestAccount() {
    var list = readAccounts();
    if (list.some(function (a) { return a.key === norm(TEST_USER); })) return;
    var salt = newSalt();
    list.push({
      id: uid("acc"), key: norm(TEST_USER), username: TEST_USER, display: "کاربر تستی",
      type: "full", salt: salt, hash: hashPass(salt, TEST_PASS), active: true,
      note: "حساب تستی نامحدود برای آزمایش سایت", createdAt: nowIso(), createdBy: "system",
      lastLogin: null, plan: "forever", startedAt: nowIso(), expiresAt: null
    });
    write(K.accounts, list);
  }

  /** ادمین پیش‌فرض در اولین اجرا ساخته می‌شود تا همیشه راهی برای ورود به پنل باشد */
  function ensureSeedAdmin() {
    var list = readAccounts();
    if (list.some(function (a) { return a.type === "admin"; })) return;
    var salt = newSalt();
    list.push({
      id: uid("acc"), key: ADMIN_USER, username: ADMIN_USER, display: "مدیر", type: "admin", salt: salt,
      hash: hashPass(salt, ADMIN_PASS), active: true, note: "حساب ادمین پیش‌فرض", createdAt: nowIso(), createdBy: "system", lastLogin: null
    });
    write(K.accounts, list);
  }
  /**
   * اگر کنار سایت فایل accounts.json (خروجی پنل ادمین) گذاشته شده باشد، حساب‌ها از آن خوانده می‌شوند
   * تا روی همهٔ دستگاه‌ها کار کنند. فقط وقتی اعمال می‌شود که از تغییرات محلی تازه‌تر باشد.
   */
  function loadSharedAccounts() {
    if (typeof fetch !== "function") return Promise.resolve(false);
    return fetch("accounts.json?ts=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (!res.ok) return false;
      return res.json().then(function (obj) {
        if (!obj || obj.kind !== "accounts" || !Array.isArray(obj.accounts)) return false;
        var meta = read(K.accountsMeta, {});
        if (meta.localAt && String(obj.exportedAt || "") <= String(meta.localAt)) return false;
        try { importAccounts(obj); return true; } catch (e) { return false; }
      });
    }).catch(function () { return false; });
  }

  function exportAccounts() {
    return { app: "monio", kind: "accounts", version: 1, exportedAt: nowIso(), accounts: readAccounts() };
  }
  /** ورود حساب‌ها از فایل خروجی (برای انتقال بین دستگاه‌ها)؛ حساب‌های هم‌نام بازنویسی می‌شوند */
  function importAccounts(obj) {
    if (!obj || obj.kind !== "accounts" || !Array.isArray(obj.accounts)) throw new Error("فایل حساب‌ها معتبر نیست.");
    var list = readAccounts();
    var added = 0, updated = 0;
    obj.accounts.forEach(function (a) {
      if (!a || !a.key || !a.hash || !a.salt || !ACCOUNT_TYPES[a.type]) return;
      var idx = -1;
      list.forEach(function (x, i) { if (x.key === a.key) idx = i; });
      if (idx >= 0) { list[idx] = a; updated++; } else { list.push(a); added++; }
    });
    if (!adminCount(list)) throw new Error("فایل باید دست‌کم یک ادمین فعال داشته باشد.");
    writeAccounts(list);
    return { added: added, updated: updated };
  }
  /** دسترسی هر نوع حساب به بخش‌های برنامه (نوع از خود حساب می‌آید) */
  function canOpen(app) {
    var t = sessionType();
    if (!t) return false;
    if (t === "admin") return true;          // ادمین به همهٔ بخش‌های برنامه (و پنل مدیریت) دسترسی دارد
    if (t === "edu" || t === "student") return app === "learn";
    if (t === "school" || t === "teacher") return app === "learn";
    return app === "learn" || app === "market" || app === "finance";
  }
  /**
   * نوع حساب کاربر واردشده.
   * مقدار role ذخیره‌شده در localStorage قابل دست‌کاری است؛ پس هرگز به آن
   * اعتماد نمی‌کنیم و نوع را از رکورد خود حساب می‌خوانیم. حساب حذف/غیرفعال/
   * منقضی‌شده هم هیچ نقشی ندارد.
   */
  function sessionType() {
    var s = getSession();
    if (!s) return null;
    var acc = getAccount(s.user);
    if (!acc || acc.active === false || isExpired(acc) || ownerBlocked(acc)) return null;
    return acc.type;
  }

  /** آیا این نقش حق دیدن پنل مدیریت (کامل یا محدود) را دارد؟ */
  function canAdminPanel() {
    var t = sessionType();
    return t === "admin" || t === "school" || t === "teacher";
  }
  /** حساب کامل کاربر واردشده (برای تعیین محدودهٔ دسترسی در پنل) */
  function sessionAccount() {
    var s = getSession();
    return s ? publicAccount(getAccount(s.user)) : null;
  }
  function isSchoolSession() { return sessionType() === "school"; }
  function isTeacherSession() { return sessionType() === "teacher"; }

  function isAdminCredentials(user, pass) {
    var acc = authenticate(user, pass);
    return !!acc && acc.type === "admin";
  }
  // ورود با رمز مشترک حذف شده است؛ فقط حساب‌هایی که ادمین می‌سازد وارد می‌شوند
  function isStudentCredentials() { return false; }

  /* ادمین و حساب تستی در اولین اجرای سرور ساخته می‌شوند (server/src/seed.js) */

  // -------------------------------------------------- حساب‌ها/کاربران ---- //

  function touchUser(name, role, opts) {
    var key = norm(name);
    if (!key) return null;
    var users = read(K.users, {});
    var u = users[key];
    if (!u) {
      u = {
        key: key,
        name: String(name).trim(),
        role: role || "student",
        firstSeen: nowIso(),
        lastSeen: nowIso(),
        logins: 0,
        lastSection: "",
        sessions: 0
      };
    }
    u.name = String(name).trim();
    if (role) u.role = role;
    u.lastSeen = nowIso();
    if (!opts || !opts.quiet) {
      u.logins = (u.logins || 0) + 1;
      u.sessions = (u.sessions || 0) + 1;
    }
    users[key] = u;
    write(K.users, users);
    emit("users", u);
    return u;
  }

  function touchSeen(section) {
    var name = currentUser();
    if (!name) return;
    var users = read(K.users, {});
    var u = users[norm(name)];
    if (!u) return;
    u.lastSeen = nowIso();
    if (section) u.lastSection = section;
    users[norm(name)] = u;
    write(K.users, users);
  }

  function listUsers() {
    var users = read(K.users, {});
    return Object.keys(users)
      .map(function (k) { return users[k]; })
      .sort(function (a, b) {
        return String(b.lastSeen || "").localeCompare(String(a.lastSeen || ""));
      });
  }

  function getUser(name) { return read(K.users, {})[norm(name)] || null; }

  // ------------------------------------------------------- آمار/رویداد ---- //

  function log(type, extra) {
    var s = getSession();
    var ev = { t: nowIso(), type: String(type), account: s ? s.user : null, role: sessionType() };
    if (extra) {
      Object.keys(extra).forEach(function (k) { ev[k] = extra[k]; });
    }
    var list = read(K.events, []);
    list.push(ev);
    if (list.length > 5000) list = list.slice(-5000);
    write(K.events, list);
    if (ev.app) touchSeen(ev.app);
    emit("log", ev);
    return ev;
  }

  function events() { return read(K.events, []); }

  function clearEvents() {
    write(K.events, []);
    emit("events", null);
  }

  // ----------------------------------------------------- پشتیبانی ---- //
  // هر حساب یک گفت‌وگو دارد؛ از هر بخشی که پیام بفرستد همان گفت‌وگو است.

  function findThread(account) {
    var key = norm(account);
    if (!key) return null;
    var threads = read(K.threads, []);
    for (var i = 0; i < threads.length; i++) {
      if (norm(threads[i].account) === key) return threads[i];
    }
    return null;
  }

  function createThread(account, name) {
    var t = {
      id: "t_" + norm(account),
      account: String(account || "").trim(),
      name: String(name || account || "").trim(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      userUnread: 0,
      adminUnread: 0,
      messages: [
        {
          id: uid("m"),
          from: "admin",
          text: "سلام! 👋 من از تیم پشتیبانی مونیو هستم. هر سؤالی دربارهٔ درس‌ها، بازی‌ها یا برنامه داشتی همین‌جا بنویس؛ زود جواب می‌دهم.",
          at: nowIso()
        }
      ]
    };
    var threads = read(K.threads, []);
    threads.push(t);
    write(K.threads, threads);
    emit("support", t);
    return t;
  }

  function getThread(account, create) {
    var t = findThread(account);
    if (!t && create) t = createThread(account, account);
    return t;
  }

  function saveThread(thread) {
    var threads = read(K.threads, []);
    var found = false;
    for (var i = 0; i < threads.length; i++) {
      if (threads[i].id === thread.id) { threads[i] = thread; found = true; break; }
    }
    if (!found) threads.push(thread);
    write(K.threads, threads);
    emit("support", thread);
    return thread;
  }

  /** from: 'user' | 'admin' */
  function sendSupport(account, from, text) {
    var msg = String(text || "").trim();
    if (!msg) return null;
    var t = getThread(account, true);
    if (!t) return null;
    t.messages.push({
      id: uid("m"),
      from: from === "admin" ? "admin" : "user",
      text: msg.slice(0, 2000),
      at: nowIso()
    });
    t.updatedAt = nowIso();
    if (from === "admin") t.userUnread = (t.userUnread || 0) + 1;
    else t.adminUnread = (t.adminUnread || 0) + 1;
    return saveThread(t);
  }

  function listThreads() {
    return read(K.threads, []).slice().sort(function (a, b) {
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
  }

  function markSupportRead(account, who) {
    var t = findThread(account);
    if (!t) return;
    if (who === "admin") t.adminUnread = 0;
    else t.userUnread = 0;
    saveThread(t);
  }

  function supportUnread(account) {
    var t = findThread(account);
    return t ? (t.userUnread || 0) : 0;
  }

  function adminUnread() {
    return listThreads().reduce(function (sum, t) {
      return sum + (t.adminUnread || 0);
    }, 0);
  }

  function deleteThread(account) {
    var key = norm(account);
    write(K.threads, read(K.threads, []).filter(function (t) { return norm(t.account) !== key; }));
    emit("support", null);
  }

  // ---------------------------------------------------- پیام همگانی ---- //

  function listBroadcasts() {
    return read(K.broadcasts, []).slice().sort(function (a, b) {
      return String(b.at || "").localeCompare(String(a.at || ""));
    });
  }

  function sendBroadcast(title, body) {
    var t = String(title || "").trim();
    var b = String(body || "").trim();
    if (!t && !b) return null;
    var list = read(K.broadcasts, []);
    var item = { id: uid("b"), title: t || "پیام از تیم مونیو", body: b, at: nowIso() };
    list.push(item);
    write(K.broadcasts, list);
    emit("broadcast", item);
    return item;
  }

  function deleteBroadcast(id) {
    write(K.broadcasts, read(K.broadcasts, []).filter(function (b) { return b.id !== id; }));
    emit("broadcast", null);
  }

  function readMap() { return read(K.inboxRead, {}); }

  function unreadInbox(account) {
    var key = norm(account);
    if (!key) return 0;
    var readIds = readMap()[key] || [];
    return listBroadcasts().filter(function (b) {
      return readIds.indexOf(b.id) < 0;
    }).length;
  }

  function markInboxRead(account, ids) {
    var key = norm(account);
    if (!key) return;
    var map = readMap();
    var cur = map[key] || [];
    (ids || listBroadcasts().map(function (b) { return b.id; })).forEach(function (id) {
      if (cur.indexOf(id) < 0) cur.push(id);
    });
    map[key] = cur.slice(-300);
    write(K.inboxRead, map);
    emit("inbox", key);
  }

  // ------------------------------------------- بازنویسی محتوا/درس ---- //

  var pristine = null;
  function ensurePristine() {
    if (pristine) return pristine;
    pristine = {
      curriculum: typeof CURRICULUM !== "undefined" ? clone(CURRICULUM) : null,
      quiz: typeof DEFAULT_QUIZ !== "undefined" ? clone(DEFAULT_QUIZ) : null
    };
    return pristine;
  }

  function lessonOverrides() { return read(K.lessons, {}); }
  function quizOverrides() { return read(K.quizzes, {}); }

  // -------------------------------------------------- فصل‌ها و درس‌های تازه ----
  // سه فهرست: مشخصاتِ فصل‌های اصلی که مدیر عوض کرده، فصل‌های ساخته‌شده در
  // پنل، و درس‌هایی که به هر فصلی (اصلی یا تازه) اضافه شده‌اند.

  function chapterOverrides() { return read(K.chapters, {}); }
  function customChapters() { return read(K.customChapters, []); }
  function extraLessons() { return read(K.extraLessons, []); }

  var CH_COLORS = ["primary", "warm", "success", "info", "achievement"];

  function cleanChapter(patch) {
    var out = {};
    if (patch && typeof patch.title === "string" && patch.title.trim()) {
      out.title = patch.title.trim().slice(0, 60);
    }
    if (patch && typeof patch.icon === "string" && patch.icon.trim()) {
      out.icon = patch.icon.trim().slice(0, 4);
    }
    if (patch && typeof patch.color === "string" && CH_COLORS.indexOf(patch.color) >= 0) {
      out.color = patch.color;
    }
    if (patch && patch.ageMin != null && !isNaN(Number(patch.ageMin))) {
      out.ageMin = Math.max(8, Math.min(18, Number(patch.ageMin)));
    }
    if (patch && patch.ageMax != null && !isNaN(Number(patch.ageMax))) {
      out.ageMax = Math.max(8, Math.min(18, Number(patch.ageMax)));
    }
    if (out.ageMin != null && out.ageMax != null && out.ageMax < out.ageMin) {
      out.ageMax = out.ageMin;
    }
    return out;
  }

  function setChapterOverride(id, patch) {
    var all = chapterOverrides();
    var cur = all[id] || {};
    var clean = cleanChapter(patch);
    Object.keys(clean).forEach(function (k) { cur[k] = clean[k]; });
    cur.updatedAt = nowIso();
    all[id] = cur;
    write(K.chapters, all);
    emit("content", id);
    return cur;
  }

  function resetChapterOverride(id) {
    var all = chapterOverrides();
    delete all[id];
    write(K.chapters, all);
    emit("content", id);
  }

  function isCustomChapter(id) {
    return customChapters().some(function (c) { return c.id === id; });
  }

  function addChapter(data) {
    var list = customChapters();
    var clean = cleanChapter(data);
    var ch = {
      id: "cx_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      title: clean.title || "فصل تازه",
      icon: clean.icon || "📘",
      color: clean.color || "primary",
      ageMin: clean.ageMin != null ? clean.ageMin : 8,
      ageMax: clean.ageMax != null ? clean.ageMax : 18,
      createdAt: nowIso()
    };
    list.push(ch);
    write(K.customChapters, list);
    emit("content", ch.id);
    return ch;
  }

  function updateCustomChapter(id, patch) {
    var list = customChapters();
    var clean = cleanChapter(patch);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id !== id) continue;
      Object.keys(clean).forEach(function (k) { list[i][k] = clean[k]; });
      list[i].updatedAt = nowIso();
      write(K.customChapters, list);
      emit("content", id);
      return list[i];
    }
    return null;
  }

  function deleteChapter(id) {
    write(K.customChapters, customChapters().filter(function (c) { return c.id !== id; }));
    var gone = extraLessons().filter(function (l) { return l.chapterId === id; });
    write(K.extraLessons, extraLessons().filter(function (l) { return l.chapterId !== id; }));
    var lo = lessonOverrides();
    var qo = quizOverrides();
    gone.forEach(function (l) { delete lo[l.id]; delete qo[l.id]; });
    write(K.lessons, lo);
    write(K.quizzes, qo);
    emit("content", id);
  }

  function addLesson(chapterId, data) {
    var list = extraLessons();
    var l = {
      id: "lx_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      chapterId: chapterId,
      title: String((data && data.title) || "").trim().slice(0, 70) || "درس تازه",
      content: String((data && data.content) || ""),
      video: String((data && data.video) || "").trim(),
      createdAt: nowIso()
    };
    list.push(l);
    write(K.extraLessons, list);
    emit("content", l.id);
    return l;
  }

  function isCustomLesson(id) {
    return extraLessons().some(function (l) { return l.id === id; });
  }

  function deleteLesson(lessonId) {
    write(K.extraLessons, extraLessons().filter(function (l) { return l.id !== lessonId; }));
    var lo = lessonOverrides();
    var qo = quizOverrides();
    delete lo[lessonId];
    delete qo[lessonId];
    write(K.lessons, lo);
    write(K.quizzes, qo);
    emit("content", lessonId);
  }

  function setLessonOverride(id, patch) {
    var all = lessonOverrides();
    var cur = all[id] || {};
    if (patch && typeof patch.title === "string") cur.title = patch.title;
    if (patch && typeof patch.content === "string") cur.content = patch.content;
    if (patch && typeof patch.video === "string") cur.video = patch.video;
    cur.updatedAt = nowIso();
    all[id] = cur;
    write(K.lessons, all);
    emit("content", id);
    return cur;
  }

  function resetLessonOverride(id) {
    var all = lessonOverrides();
    delete all[id];
    write(K.lessons, all);
    emit("content", id);
  }

  function setQuizOverride(lessonId, questions) {
    var all = quizOverrides();
    all[lessonId] = clone(questions || []);
    write(K.quizzes, all);
    emit("content", lessonId);
  }

  function resetQuizOverride(lessonId) {
    var all = quizOverrides();
    delete all[lessonId];
    write(K.quizzes, all);
    emit("content", lessonId);
  }

  /** متن/ویدیوی مؤثر یک درس، با احتساب ویرایش پنل مدیریت */
  function lessonContent(lessonId) {
    var base = ensurePristine().curriculum;
    if (!base) return null;
    for (var i = 0; i < base.length; i++) {
      for (var j = 0; j < base[i].lessons.length; j++) {
        if (base[i].lessons[j].id === lessonId) {
          var l = clone(base[i].lessons[j]);
          var o = lessonOverrides()[lessonId];
          if (o) {
            if (o.title) l.title = o.title;
            if (typeof o.content === "string" && o.content !== "") l.content = o.content;
            if (typeof o.video === "string") l.video = o.video;
          }
          return l;
        }
      }
    }
    return null;
  }

  /**
   * اعمال ویرایش‌های پنل روی دادهٔ درسی که در حافظه است؛
   * همیشه از نسخهٔ اصلی شروع می‌کند تا «بازگردانی» هم درست کار کند.
   */
  function applyContentOverrides() {
    var p = ensurePristine();
    if (!p.curriculum || typeof CURRICULUM === "undefined") return;
    CURRICULUM.length = 0;
    p.curriculum.forEach(function (ch) { CURRICULUM.push(clone(ch)); });

    // مشخصاتی که مدیر برای فصل‌های اصلی عوض کرده
    var cho = chapterOverrides();
    CURRICULUM.forEach(function (ch) {
      var o = cho[ch.id];
      if (!o) return;
      if (o.title) ch.title = o.title;
      if (o.icon) ch.icon = o.icon;
      if (o.color) ch.color = o.color;
      if (typeof o.ageMin === "number") ch.ageMin = o.ageMin;
      if (typeof o.ageMax === "number") ch.ageMax = o.ageMax;
    });

    // فصل‌های ساخته‌شده در پنل مدیریت
    customChapters().forEach(function (cc) {
      CURRICULUM.push({
        id: cc.id,
        title: cc.title,
        icon: cc.icon || "📘",
        color: cc.color || "primary",
        ageMin: typeof cc.ageMin === "number" ? cc.ageMin : 8,
        ageMax: typeof cc.ageMax === "number" ? cc.ageMax : 18,
        lessons: []
      });
    });

    // درس‌های اضافه‌شده به فصل‌ها
    extraLessons().forEach(function (l) {
      for (var i = 0; i < CURRICULUM.length; i++) {
        if (CURRICULUM[i].id !== l.chapterId) continue;
        CURRICULUM[i].lessons.push({
          id: l.id,
          title: l.title,
          content: l.content || "",
          video: l.video || ""
        });
        break;
      }
    });

    var lo = lessonOverrides();
    CURRICULUM.forEach(function (ch) {
      ch.lessons.forEach(function (l) {
        var o = lo[l.id];
        if (!o) return;
        if (o.title) l.title = o.title;
        if (typeof o.content === "string" && o.content !== "") l.content = o.content;
        if (typeof o.video === "string" && o.video) l.video = o.video;
      });
    });

    if (!p.quiz || typeof DEFAULT_QUIZ === "undefined") return;
    Object.keys(DEFAULT_QUIZ).forEach(function (k) { delete DEFAULT_QUIZ[k]; });
    Object.keys(p.quiz).forEach(function (k) { DEFAULT_QUIZ[k] = clone(p.quiz[k]); });
    var qo = quizOverrides();
    Object.keys(qo).forEach(function (lid) {
      if (Array.isArray(qo[lid])) DEFAULT_QUIZ[lid] = clone(qo[lid]);
    });
  }

  // ------------------------------------------------------ دادهٔ نمونه ---- //
  // فقط وقتی خود مدیر دکمه را بزند اجرا می‌شود (برای دیدن نمودارها با دادهٔ واقع‌نما).

  function seedDemo() {
    if (!isAdminSession()) return false;
    var names = [
      ["سارا", "student"], ["امیرعلی", "student"], ["نیلوفر", "student"],
      ["پارسا", "student"], ["آوا", "student"], ["کیان", "student"],
      ["هستی", "student"], ["محمد", "student"]
    ];
    var users = read(K.users, {});
    var t0 = Date.now();
    names.forEach(function (n, idx) {
      var key = n[0];
      users[key] = {
        key: key,
        name: n[0],
        role: "student",
        firstSeen: new Date(t0 - (38 - idx * 3) * 86400000).toISOString(),
        lastSeen: new Date(t0 - idx * 9 * 3600000).toISOString(),
        logins: 4 + ((idx * 5) % 18),
        sessions: 4 + ((idx * 5) % 18),
        lastSection: ["market", "finance", "monio"][idx % 3]
      };
    });
    write(K.users, users);

    var views = ["dashboard", "learn", "finance", "goals", "games", "analysis", "achievements", "profile"];
    var types = ["monio.view", "monio.view", "monio.lesson", "monio.quiz", "tab", "app.open"];
    var evs = [];
    for (var d = 44; d >= 0; d--) {
      var count = 6 + Math.round(Math.random() * 22) + (d < 10 ? 8 : 0);
      for (var i = 0; i < count; i++) {
        var who = names[Math.floor(Math.random() * names.length)][0];
        var type = types[Math.floor(Math.random() * types.length)];
        var at = new Date(t0 - d * 86400000 + Math.floor(Math.random() * 14) * 3600000);
        var ev = { t: at.toISOString(), type: type, account: who };
        if (type === "monio.view") ev.view = views[Math.floor(Math.random() * views.length)];
        if (type === "tab") {
          ev.app = Math.random() < 0.5 ? "market" : "finance";
          ev.tab = ev.app === "market" ? ["dashboard", "buy", "sell", "dividend", "charts", "ai"][Math.floor(Math.random() * 6)] : ["finance", "piggy", "fin_ai"][Math.floor(Math.random() * 3)];
        }
        if (type === "app.open") ev.app = ["market", "finance", "monio"][Math.floor(Math.random() * 3)];
        if (type === "monio.lesson") ev.lessonId = ["l1-1", "l1-2", "l1-3", "l2-1", "l2-2", "l3-1", "l3-2"][Math.floor(Math.random() * 7)];
        if (type === "monio.quiz") { ev.percent = 40 + Math.floor(Math.random() * 60); ev.passed = ev.percent >= 70; }
        evs.push(ev);
      }
    }
    write(K.events, evs.slice(-5000));

    var threads = read(K.threads, []);
    var convos = [
      { name: "سارا", msgs: [["user", "سلام، درس سوم فصل اول رو متوجه نشدم."], ["admin", "سلام سارا جان! سه قلک جادویی یعنی خرج، پس‌انداز و کمک. از هر ۱۰ تومان ۵ تا خرج، ۴ تا پس‌انداز و ۱ تا کمک. کجاش سخته؟"]] },
      { name: "امیرعلی", msgs: [["user", "بازی بودجه رو چطور باز کنم؟"], ["admin", "از بخش زمین بازی، «چالش بودجه» رو بزن. اگر باز نشد بگو تا بررسی کنم."], ["user", "ممنون، باز شد ✅"]] },
      { name: "آوا", msgs: [["user", "گواهی پایان فصل کجاست؟"]] }
    ];
    convos.forEach(function (c) {
      var at = new Date(t0 - Math.floor(Math.random() * 5) * 86400000).toISOString();
      var t = {
        id: "t_" + c.name, account: c.name, name: c.name,
        createdAt: at, updatedAt: at,
        userUnread: 0, adminUnread: 0, messages: []
      };
      c.msgs.forEach(function (m, i) {
        t.messages.push({ id: uid("m"), from: m[0], text: m[1], at: new Date(new Date(at).getTime() + i * 600000).toISOString() });
      });
      if (c.msgs[c.msgs.length - 1][0] === "user") t.adminUnread = 1;
      threads.push(t);
    });
    write(K.threads, threads);

    if (!read(K.broadcasts, []).length) {
      var bs = read(K.broadcasts, []);
      bs.push({ id: uid("b"), title: "به مونیو خوش آمدی! 🎉", body: "درس‌های تازهٔ فصل «سرمایه‌گذاری و آینده» به برنامه اضافه شد. حتماً سر بزن!", at: new Date(t0 - 2 * 86400000).toISOString() });
      bs.push({ id: uid("b"), title: "مسابقهٔ هفتگی 🏆", body: "تا پایان هفته بیشترین XP را جمع کن و نشان «قهرمان هفته» را بگیر.", at: nowIso() });
      write(K.broadcasts, bs);
    }

    write(K.demoSentinel, true);
    emit("demo", null);
    return true;
  }

  function hasDemo() { return !!read(K.demoSentinel, false); }

  // -------------------------------------------------- مدرسه: کلاس‌ها ---- //
  // هر کلاس یک نام دارد، متعلق به یک مدیر مدرسه است و می‌تواند یک معلم داشته باشد.
  // دانش‌آموزان با classId به کلاس وصل می‌شوند تا استفادهٔ هر کلاس جدا دیده شود.

  function readClasses() { return read(K.classes, []); }
  function writeClasses(list) { write(K.classes, list); emit("classes", null); }

  function listClasses(owner) {
    var all = readClasses();
    if (owner === undefined || owner === null || owner === "") return all.slice();
    var k = norm(owner);
    return all.filter(function (c) { return c.owner === k; });
  }
  function findClass(id) {
    var list = readClasses();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  /** دسترسی به یک کلاس: ادمین همه، مدیر مدرسه فقط کلاس‌های خودش */
  function assertClassAccess(cls) {
    var at = actorType();
    if (at === "admin") return;
    if (at !== "school") throw new Error("اجازهٔ مدیریت کلاس را ندارید.");
    if (!cls || cls.owner !== norm(currentUser())) throw new Error("این کلاس متعلق به مدرسهٔ شما نیست.");
  }

  function createClass(name, owner) {
    var at = actorType();
    if (at !== "school" && at !== "admin") throw new Error("اجازهٔ ساخت کلاس را ندارید.");
    var who = at === "admin" ? norm(owner || currentUser()) : norm(currentUser());
    var nm = String(name || "").trim();
    if (!nm) throw new Error("نام کلاس را بنویسید.");
    var list = readClasses();
    if (list.some(function (c) { return c.owner === who && c.name === nm; })) {
      throw new Error("این نام کلاس قبلاً استفاده شده است.");
    }
    /* chapters خالی یعنی «همهٔ فصل‌ها»؛ وگرنه فقط همان فصل‌ها برای کلاس باز است */
    var cls = { id: uid("cls"), owner: who, name: nm.slice(0, 60), teacher: "", chapters: [], createdAt: nowIso() };
    list.push(cls);
    writeClasses(list);
    return cls;
  }

  function renameClass(id, name) {
    var cls = findClass(id);
    assertClassAccess(cls);
    var nm = String(name || "").trim();
    if (!nm) throw new Error("نام کلاس را بنویسید.");
    var list = readClasses();
    list.forEach(function (c) { if (c.id === id) c.name = nm.slice(0, 60); });
    writeClasses(list);
    return true;
  }

  function deleteClass(id) {
    var cls = findClass(id);
    assertClassAccess(cls);
    writeClasses(readClasses().filter(function (c) { return c.id !== id; }));
    var accts = readAccounts();
    accts.forEach(function (a) { if (a.classId === id) a.classId = ""; });
    writeAccounts(accts);
    return true;
  }

  /**
   * فصل‌های مجاز یک کلاس. آرایهٔ خالی = همهٔ فصل‌ها باز است.
   * دانش‌آموزان همان کلاس فقط همین فصل‌ها را در آموزش مالی می‌بینند.
   */
  function setClassChapters(id, ids) {
    var cls = findClass(id);
    assertClassAccess(cls);
    var uniq = [];
    (Array.isArray(ids) ? ids : []).forEach(function (v) {
      var s = String(v || "").trim();
      if (s && uniq.indexOf(s) < 0) uniq.push(s);
    });
    var list = readClasses();
    list.forEach(function (c) { if (c.id === id) c.chapters = uniq.slice(0, 12); });
    writeClasses(list);
    return true;
  }

  /** تعیین معلم کلاس؛ هر معلم یک کلاس دارد و از کلاس قبلی جدا می‌شود */
  function setClassTeacher(id, teacherUsername) {
    var cls = findClass(id);
    assertClassAccess(cls);
    var key = norm(teacherUsername || "");
    var list = readClasses();
    if (!key) {
      list.forEach(function (c) { if (c.id === id) c.teacher = ""; });
      writeClasses(list);
      return true;
    }
    var t = rawByKey(key);
    if (!t || t.type !== "teacher" || t.owner !== cls.owner) throw new Error("این معلم متعلق به این مدرسه نیست.");
    list.forEach(function (c) {
      if (c.id === id) c.teacher = key;
      else if (c.teacher === key) c.teacher = "";
    });
    writeClasses(list);
    var accts = readAccounts();
    accts.forEach(function (a) { if (a.key === key) a.classId = id; });
    writeAccounts(accts);
    return true;
  }

  /** گذاشتن یک دانش‌آموز/معلم در یک کلاس (یا برداشتن از کلاس با classId خالی) */
  function assignStudentClass(username, classId) {
    var acc = getAccount(username);
    if (!acc) throw new Error("حساب پیدا نشد.");
    var at = actorType();
    if (at !== "admin" && (at !== "school" || acc.owner !== norm(currentUser()))) {
      throw new Error("اجازهٔ این تغییر را ندارید.");
    }
    if (!isChildType(acc.type)) throw new Error("فقط دانش‌آموز و معلم به کلاس وصل می‌شوند.");
    if (classId) {
      var cls = findClass(classId);
      if (!cls || cls.owner !== acc.owner) throw new Error("کلاس معتبر نیست.");
    }
    var list = readAccounts(), k = norm(username);
    list.forEach(function (a) { if (a.key === k) a.classId = String(classId || ""); });
    writeAccounts(list);
    return true;
  }

  function clearDemo() {
    clearEvents();
    write(K.threads, []);
    write(K.broadcasts, []);
    write(K.users, {});
    write(K.demoSentinel, false);
    emit("demo", null);
  }

  // ============================================ پل سرور (ServerApi) ==== //
  /* حساب‌ها، نشست و ذخیره‌سازی از سرور می‌آیند؛ توابع قدیمی با نسخهٔ
   * سروری جایگزین می‌شوند تا کدهای بالاتر دست نخورند. */

  var SERVER = global.ServerApi;

  writeAccounts = function (list) {
    if (SERVER) SERVER.setAccounts(list || []);
    write(K.accountsMeta, { serverAt: nowIso() });
    emit("accounts", null);
  };

  createAccount = async function (o) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    o = o || {};
    var acc = await SERVER.createAccount({
      username: o.username, display: o.display, password: o.password,
      type: o.type, plan: o.plan, note: o.note, owner: o.owner,
    });
    emit("accounts", acc);
    return publicAccount(getAccount(acc.username) || acc);
  };

  updateAccount = async function (username, patch) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    var acc = await SERVER.updateAccount(username, patch || {});
    emit("accounts", acc);
    return publicAccount(getAccount(acc.username) || acc);
  };

  setAccountPassword = async function (username, pass) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    await SERVER.setPassword(username, pass);
    return true;
  };

  renewAccount = async function (username, plan) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    var acc = await SERVER.renewAccount(username, plan);
    emit("accounts", acc);
    return publicAccount(getAccount(acc.username) || acc);
  };

  deleteAccount = async function (username) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    await SERVER.deleteAccount(username);
    emit("accounts", null);
    return true;
  };

  authenticate = async function (username, pass) {
    if (!SERVER) return null;
    try {
      var u = await SERVER.login(username, pass);
      await SERVER.refresh();
      var full = publicAccount(getAccount(u.username) || u);
      markGatePassed(u.username);
      return full;
    } catch (e) {
      return null;
    }
  };

  authFailureReason = function () {
    return (SERVER && SERVER.lastError && SERVER.lastError()) || "invalid";
  };

  loadSharedAccounts = function () { return Promise.resolve(false); };

  exportAccounts = function () {
    if (SERVER) return SERVER.exportAccounts();
    return { app: "monio", kind: "accounts", version: 1, exportedAt: nowIso(), accounts: [] };
  };

  importAccounts = async function (obj) {
    if (!SERVER) throw new Error("سرور در دسترس نیست.");
    return await SERVER.importAccounts(obj);
  };

  global.Comm = {
    ready: SERVER ? SERVER.ready : Promise.resolve(),
    KEYS: K,
    ADMIN_USER: ADMIN_USER,
    ACCOUNT_TYPES: ACCOUNT_TYPES, PLANS: PLANS,
    TEST_USER: TEST_USER,
    renewAccount: renewAccount,
    // حساب‌ها
    listAccounts: listAccounts, getAccount: function (u) { return publicAccount(getAccount(u)); },
    listOwnedAccounts: listOwnedAccounts, isChildType: isChildType,
    createAccount: createAccount, updateAccount: updateAccount, setAccountPassword: setAccountPassword,
    deleteAccount: deleteAccount, authenticate: authenticate, authFailureReason: authFailureReason,
    exportAccounts: exportAccounts, importAccounts: importAccounts, loadSharedAccounts: loadSharedAccounts,
    canOpen: canOpen, sessionType: sessionType,
    canAdminPanel: canAdminPanel, sessionAccount: sessionAccount,
    isSchoolSession: isSchoolSession, isTeacherSession: isTeacherSession,
    // مدرسه: کلاس‌ها
    listClasses: listClasses, findClass: findClass, createClass: createClass, renameClass: renameClass,
    deleteClass: deleteClass, setClassTeacher: setClassTeacher, assignStudentClass: assignStudentClass,
    setClassChapters: setClassChapters,
    // سشن
    getSession: getSession,
    setSession: setSession,
    clearSession: clearSession,
    currentUser: currentUser,
    isAdminSession: isAdminSession,
    isAdminCredentials: isAdminCredentials,
    isStudentCredentials: isStudentCredentials,
    // دروازهٔ پنل مدیریت (همین تب، ۳۰ دقیقه)
    gatePassed: gatePassed,
    markGatePassed: markGatePassed,
    clearGatePassed: clearGatePassed,
    // کاربران
    touchUser: touchUser,
    touchSeen: touchSeen,
    listUsers: listUsers,
    getUser: getUser,
    // آمار
    log: log,
    events: events,
    clearEvents: clearEvents,
    // پشتیبانی
    getThread: getThread,
    sendSupport: sendSupport,
    listThreads: listThreads,
    markSupportRead: markSupportRead,
    supportUnread: supportUnread,
    adminUnread: adminUnread,
    deleteThread: deleteThread,
    // پیام همگانی
    listBroadcasts: listBroadcasts,
    sendBroadcast: sendBroadcast,
    deleteBroadcast: deleteBroadcast,
    unreadInbox: unreadInbox,
    markInboxRead: markInboxRead,
    // محتوا
    lessonOverrides: lessonOverrides,
    quizOverrides: quizOverrides,
    // فصل‌ها و درس‌های تازه
    chapterOverrides: chapterOverrides,
    customChapters: customChapters,
    extraLessons: extraLessons,
    setChapterOverride: setChapterOverride,
    resetChapterOverride: resetChapterOverride,
    isCustomChapter: isCustomChapter,
    addChapter: addChapter,
    updateCustomChapter: updateCustomChapter,
    deleteChapter: deleteChapter,
    addLesson: addLesson,
    isCustomLesson: isCustomLesson,
    deleteLesson: deleteLesson,
    setLessonOverride: setLessonOverride,
    resetLessonOverride: resetLessonOverride,
    setQuizOverride: setQuizOverride,
    resetQuizOverride: resetQuizOverride,
    lessonContent: lessonContent,
    applyContentOverrides: applyContentOverrides,
    // نمونه
    seedDemo: seedDemo,
    hasDemo: hasDemo,
    clearDemo: clearDemo,
    // اشتراک تغییرات
    onChange: onChange
  };
})(window);
