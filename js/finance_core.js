/* -*- coding: utf-8 -*-
 * finance_core.js — هستهٔ دادهٔ بخش «خرج و درآمد» مونیو (نسخهٔ حرفه‌ای)
 *
 * همهٔ مبالغ به «ریال» و به‌صورت عدد صحیح ذخیره می‌شوند.
 * داده‌های نسخهٔ قبل در porta.finance.moves / goals / seq دست‌نخورده می‌مانند و
 * یک‌بار به ساختار جدید مهاجرت می‌شوند (بدون حذف دادهٔ قبلی).
 */
(function (global) {
  "use strict";

  var P = "porta.fin.v2.";
  var K = {
    accounts: P + "accounts",
    categories: P + "categories",
    tx: P + "tx",
    budgets: P + "budgets",
    goals: P + "goals",
    goalTx: P + "goaltx",
    debts: P + "debts",
    recurring: P + "recurring",
    pending: P + "pending",
    assets: P + "assets",
    fx: P + "fx",
    settings: P + "settings",
    audit: P + "audit",
    seq: P + "seq",
    ready: P + "ready",
  };

  var LEGACY = {
    moves: "porta.finance.moves",
    goals: "porta.finance.goals",
    seq: "porta.finance.seq",
  };

  var TYPE_FA = { income: "درآمد", expense: "هزینه", investment: "سرمایه‌گذاری", transfer: "انتقال" };
  var ACCOUNT_FA = { bank: "بانکی", cash: "نقدی", digital: "کیف پول دیجیتال", savings: "پس‌انداز", fx: "ارزی" };
  var FREQ_FA = { daily: "روزانه", weekly: "هفتگی", monthly: "ماهانه", yearly: "سالانه" };
  var DEBT_FA = { debt: "بدهی", receivable: "طلب" };
  var ASSET_FA = { cash: "نقدی", property: "ملک", vehicle: "خودرو", gold: "طلا و ارز", stock: "سهام و اوراق", other: "سایر" };

  /* فهرست نرخ‌هایی که به‌صورت خودکار از tgju گرفته می‌شوند (قیمت هر واحد، به ریال) */
  var FX_CATALOG = [
    { code: "USD", slug: "price_dollar_rl", label: "دلار آمریکا", icon: "💵", unit: "دلار", group: "currency" },
    { code: "EUR", slug: "price_eur", label: "یورو", icon: "💶", unit: "یورو", group: "currency" },
    { code: "GBP", slug: "price_gbp", label: "پوند انگلیس", icon: "💷", unit: "پوند", group: "currency" },
    { code: "AED", slug: "price_aed", label: "درهم امارات", icon: "🏦", unit: "درهم", group: "currency" },
    { code: "TRY", slug: "price_try", label: "لیر ترکیه", icon: "🇹🇷", unit: "لیر", group: "currency" },
    { code: "GOLD18", slug: "geram18", label: "طلای ۱۸ عیار", icon: "🥇", unit: "گرم", group: "gold" },
    { code: "GOLD24", slug: "geram24", label: "طلای ۲۴ عیار", icon: "🥇", unit: "گرم", group: "gold" },
    { code: "MESGHAL", slug: "mesghal", label: "مثقال طلا", icon: "⚖️", unit: "مثقال", group: "gold" },
    { code: "COIN", slug: "sekee", label: "سکه امامی", icon: "🪙", unit: "عدد", group: "coin" },
    { code: "HALFCOIN", slug: "nim", label: "نیم سکه", icon: "🪙", unit: "عدد", group: "coin" },
  ];
  function fxItem(code) {
    code = String(code || "").toUpperCase();
    for (var i = 0; i < FX_CATALOG.length; i++) if (FX_CATALOG[i].code === code) return FX_CATALOG[i];
    return null;
  }

  /* ------------------------------------------------------------ ابزارها ---- */

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function load(key, def) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return def;
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? def : v;
    } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* سهمیه پر */ }
  }

  function readSeq() {
    var s = load(K.seq, null);
    if (!s) s = {};
    ["accounts", "tx", "categories", "budgets", "goals", "goalTx", "debts", "recurring", "pending", "assets", "audit"].forEach(function (k) {
      if (typeof s[k] !== "number") s[k] = 0;
    });
    return s;
  }
  function bump(kind) {
    var s = readSeq();
    s[kind] = (s[kind] || 0) + 1;
    save(K.seq, s);
    return s[kind];
  }

  function nowIso() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }
  function isoOfDate(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }
  function dayOf(iso) { return String(iso || "").slice(0, 10); }
  function parseIso(iso) {
    if (!iso) return new Date();
    var d = new Date(iso);
    if (isNaN(d.getTime())) d = new Date(String(iso).replace(" ", "T"));
    return d;
  }
  function round(n) { return Math.round(Number(n) || 0); }

  function daysBetween(aIso, bIso) {
    var a = parseIso(aIso), b = parseIso(bIso);
    return Math.floor((b - a) / 86400000);
  }

  /* --------------------------------------------------- محدودهٔ شمسی/هفته ---- */

  function jalaliMonthRange(jy, jm) {
    var n = Jalali.daysInJalaliMonth(jy, jm);
    return {
      start: Jalali.toGregorianIso(jy, jm, 1, 0, 0).slice(0, 10),
      end: Jalali.toGregorianIso(jy, jm, n, 23, 59).slice(0, 10),
    };
  }
  function addJMonth(jy, jm, delta) {
    var idx = (jy * 12 + (jm - 1)) + delta;
    return { jy: Math.floor(idx / 12), jm: (idx % 12) + 1 };
  }
  function saturdayWeekRange(d) {
    var day = d.getDay();            // 0=یکشنبه … 6=شنبه
    var back = (day + 1) % 7;        // فاصله تا شنبه
    var s = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
    var e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
    return { start: dayOf(isoOfDate(s)), end: dayOf(isoOfDate(e)) };
  }

  function rangePreset(key, ref) {
    ref = ref || new Date();
    var j = Jalali.toJalaali(ref.getFullYear(), ref.getMonth() + 1, ref.getDate());
    var r;
    if (key === "today") {
      r = { start: dayOf(isoOfDate(ref)), end: dayOf(isoOfDate(ref)), label: "امروز" };
    } else if (key === "week") {
      r = saturdayWeekRange(ref); r.label = "این هفته";
    } else if (key === "last_week") {
      var lw = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 7);
      r = saturdayWeekRange(lw); r.label = "هفتهٔ گذشته";
    } else if (key === "month") {
      r = jalaliMonthRange(j.jy, j.jm); r.label = "این ماه";
    } else if (key === "last_month") {
      var p = addJMonth(j.jy, j.jm, -1);
      r = jalaliMonthRange(p.jy, p.jm); r.label = "ماه گذشته";
    } else if (key === "quarter") {
      var p3 = addJMonth(j.jy, j.jm, -2);
      r = { start: jalaliMonthRange(p3.jy, p3.jm).start, end: jalaliMonthRange(j.jy, j.jm).end, label: "سه ماه اخیر" };
    } else if (key === "year") {
      var n = Jalali.isLeapJalaaliYear(j.jy) ? 30 : 29;
      r = {
        start: Jalali.toGregorianIso(j.jy, 1, 1, 0, 0).slice(0, 10),
        end: Jalali.toGregorianIso(j.jy, 12, n, 23, 59).slice(0, 10),
        label: "امسال",
      };
    } else if (key === "last_year") {
      var n2 = Jalali.isLeapJalaaliYear(j.jy - 1) ? 30 : 29;
      r = {
        start: Jalali.toGregorianIso(j.jy - 1, 1, 1, 0, 0).slice(0, 10),
        end: Jalali.toGregorianIso(j.jy - 1, 12, n2, 23, 59).slice(0, 10),
        label: "سال گذشته",
      };
    } else {
      r = { start: "0000-01-01", end: "9999-12-31", label: "همهٔ زمان‌ها" };
    }
    r.key = key;
    return r;
  }

  function inRange(iso, r) {
    var d = dayOf(iso);
    return d >= r.start && d <= r.end;
  }

  function previousRange(r) {
    if (r.key === "month") return rangePreset("last_month");
    if (r.key === "last_month") {
      var p = addJMonth(Jalali.jalaliNow().jy, Jalali.jalaliNow().jm, -2);
      var rr = jalaliMonthRange(p.jy, p.jm); rr.label = "دو ماه قبل";
      return rr;
    }
    if (r.key === "week") return rangePreset("last_week");
    if (r.key === "quarter") {
      var j = Jalali.jalaliNow();
      var p3 = addJMonth(j.jy, j.jm, -5);
      return { start: jalaliMonthRange(p3.jy, p3.jm).start, end: jalaliMonthRange(addJMonth(j.jy, j.jm, -3).jy, addJMonth(j.jy, j.jm, -3).jm).end, label: "سه ماه قبل" };
    }
    if (r.key === "year") return rangePreset("last_year");
    var s = parseIso(r.start + "T00:00:00"), e = parseIso(r.end + "T00:00:00");
    var len = Math.max(1, Math.floor((e - s) / 86400000) + 1);
    var ne = new Date(s.getTime() - 86400000);
    var ns = new Date(ne.getTime() - (len - 1) * 86400000);
    return { start: dayOf(isoOfDate(ns)), end: dayOf(isoOfDate(ne)), label: "دورهٔ قبل" };
  }

  /* ------------------------------------------------------- مقدار پیش‌فرض ---- */

  function defaultCategories() {
    var inc = [
      { name: "پول تو جیبی", color: "#2E7D32", icon: "🪙" },
      { name: "حقوق و دستمزد", color: "#1976D2", icon: "💼" },
      { name: "هدیه", color: "#F08A24", icon: "🎁" },
      { name: "سود و سرمایه‌گذاری", color: "#6A1B9A", icon: "📈" },
      { name: "درآمد متفرقه", color: "#00897B", icon: "➕" },
    ];
    var exp = [
      { name: "خوراک و خرید روزانه", color: "#D32F2F", icon: "🛒" },
      { name: "حمل و نقل", color: "#EF6C00", icon: "🚌" },
      { name: "پوشاک", color: "#AD1457", icon: "👕" },
      { name: "آموزش", color: "#4527A0", icon: "📚" },
      { name: "سلامت", color: "#00695C", icon: "💊" },
      { name: "تفریح و سرگرمی", color: "#C62828", icon: "🎮" },
      { name: "قبض و شارژ", color: "#37474F", icon: "🧾" },
      { name: "هدیه و خیریه", color: "#00838F", icon: "🎀" },
      { name: "هزینهٔ متفرقه", color: "#8D6E63", icon: "❓" },
    ];
    var out = { income: [], expense: [] };
    var id = 0;
    inc.forEach(function (c) {
      id += 1;
      out.income.push({ id: id, name: c.name, color: c.color, icon: c.icon, parent_id: null, budget_rial: 0, kind: "income" });
    });
    exp.forEach(function (c) {
      id += 1;
      out.expense.push({ id: id, name: c.name, color: c.color, icon: c.icon, parent_id: null, budget_rial: 0, kind: "expense" });
    });
    return out;
  }

  function defaultSettings() {
    return {
      unit: "toman",           // toman | rial (واحد نمایش)
      alertWarning: 80,
      alertDanger: 100,
      remindDebt: true,
      remindRecurring: true,
      remindLog: true,
      autoBackup: true,
      range: "month",
      view: "dashboard",
      baseCurrency: "IRR",     // ارز اصلی برای نمایش مجموع‌ها
      dashboardWidgets: { kpis: true, alerts: true, charts: true, recent: true, top: true, budgets: true },
      created_at: nowIso(),
    };
  }

  /* ------------------------------------------------------------- init ---- */

  function init() {
    var fresh = false;
    if (!localStorage.getItem(K.accounts)) {
      save(K.accounts, [{
        id: 1, name: "کیف پول نقد", type: "cash", currency: "IRR",
        initial_rial: 0, note: "", created_at: nowIso(), closed_at: null,
      }]);
      var s = readSeq(); s.accounts = Math.max(s.accounts, 1); save(K.seq, s);
      fresh = true;
    }
    if (!localStorage.getItem(K.categories)) {
      var cats = defaultCategories();
      var maxId = 0;
      cats.income.concat(cats.expense).forEach(function (c) { maxId = Math.max(maxId, c.id); });
      save(K.categories, cats);
      var s2 = readSeq(); s2.categories = Math.max(s2.categories, maxId); save(K.seq, s2);
      fresh = true;
    }
    [K.tx, K.budgets, K.goals, K.goalTx, K.debts, K.recurring, K.pending, K.assets, K.audit].forEach(function (k) {
      if (!localStorage.getItem(k)) { save(k, []); fresh = true; }
    });
    if (!localStorage.getItem(K.fx)) {
      save(K.fx, { rates: { IRR: 1, USD: 0, EUR: 0, GOLD18: 0 }, history: [] });
      fresh = true;
    }
    if (!localStorage.getItem(K.settings)) { save(K.settings, defaultSettings()); fresh = true; }
    if (!localStorage.getItem(K.seq)) { save(K.seq, readSeq()); }

    migrateLegacy();
    ensureSeq();
    try { runRecurring(); } catch (e) { /* قواعد معیوب نباید برنامه را بشکنند */ }
    if (fresh) audit("init", "ساخت ساختار اولیهٔ بخش مالی");
    save(K.ready, true);
    return true;
  }

  /** شمارنده‌ها را با داده‌های موجود هم‌تراز می‌کند (جلوگیری از تکرار id) */
  function ensureSeq() {
    var s = readSeq();
    function maxId(arr) { return (arr || []).reduce(function (a, x) { return Math.max(a, Number(x.id) || 0); }, 0); }
    var map = {
      accounts: K.accounts, tx: K.tx, budgets: K.budgets, goals: K.goals, goalTx: K.goalTx,
      debts: K.debts, recurring: K.recurring, pending: K.pending, assets: K.assets, audit: K.audit,
    };
    Object.keys(map).forEach(function (key) {
      s[key] = Math.max(s[key] || 0, maxId(load(map[key], [])));
    });
    var cats = load(K.categories, { income: [], expense: [] });
    s.categories = Math.max(s.categories || 0, maxId(cats.income || []), maxId(cats.expense || []));
    save(K.seq, s);
  }

  /** مهاجرت یک‌بارهٔ دادهٔ قدیمی (فقط اگر ساختار جدید هنوز خالی است) */
  function migrateLegacy() {
    if (localStorage.getItem(P + "migrated")) return;
    var oldMoves = load(LEGACY.moves, []);
    var oldGoals = load(LEGACY.goals, []);
    var tx = load(K.tx, []);
    if (tx.length === 0 && Array.isArray(oldMoves) && oldMoves.length) {
      var acc = load(K.accounts, [])[0];
      var accId = acc ? acc.id : null;
      var cats = load(K.categories, { income: [], expense: [] });
      var firstCat = function (kind) { var l = cats[kind] || []; return l.length ? l[0].id : null; };
      oldMoves.forEach(function (m) {
        var type = (m.move_type === "income" || m.move_type === "expense" || m.move_type === "investment") ? m.move_type : "expense";
        tx.push({
          id: bump("tx"),
          type: type,
          title: m.note ? String(m.note).slice(0, 80) : TYPE_FA[type],
          amount_rial: round(m.amount_rial),
          account_id: accId,
          to_account_id: null,
          category_id: firstCat(type),
          tags: [],
          note: m.note || "",
          datetime: m.move_datetime || nowIso(),
          receipt: null,
          recurring_id: null,
          adjustment: false,
          legacy: true,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
      });
      save(K.tx, tx);
      audit("migrate", "مهاجرت " + tx.length + " تراکنش از نسخهٔ قبلی");
    }
    var goals = load(K.goals, []);
    if (goals.length === 0 && Array.isArray(oldGoals) && oldGoals.length) {
      oldGoals.forEach(function (g) {
        goals.push({
          id: bump("goals"),
          title: g.title || "هدف",
          target_rial: round(g.target_rial),
          deadline: null,
          account_id: null,
          color: "#1E88E5",
          icon: "🎯",
          created_at: g.created_at ? String(g.created_at).replace(" ", "T") : nowIso(),
          completed_at: g.completed_at ? String(g.completed_at).replace(" ", "T") : null,
          legacy_saved: round(g.saved_rial || 0),
        });
      });
      save(K.goals, goals);
      audit("migrate", "مهاجرت " + goals.length + " هدف پس‌انداز");
    }
    save(P + "migrated", nowIso());
  }

  /* ------------------------------------------------------------ حساب‌ها ---- */

  function listAccounts(includeClosed) {
    var rows = load(K.accounts, []).slice();
    if (!includeClosed) rows = rows.filter(function (a) { return !a.closed_at; });
    return rows.sort(function (a, b) { return a.id - b.id; });
  }
  function getAccount(id) {
    var rows = load(K.accounts, []);
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) return rows[i];
    return null;
  }
  function addAccount(o) {
    o = o || {};
    var name = String(o.name || "").trim();
    if (!name) throw new Error("نام حساب را وارد کنید.");
    if (!ACCOUNT_FA[o.type]) throw new Error("نوع حساب نامعتبر است.");
    var rows = load(K.accounts, []);
    var acc = {
      id: bump("accounts"), name: name, type: o.type,
      currency: o.currency || "IRR",
      initial_rial: round(o.initial_rial),
      note: o.note || "",
      created_at: nowIso(), closed_at: null,
    };
    rows.push(acc); save(K.accounts, rows);
    audit("account.add", name);
    return acc.id;
  }
  function updateAccount(id, o) {
    var rows = load(K.accounts, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("حساب یافت نشد.");
    if (o.name !== undefined) { if (!String(o.name).trim()) throw new Error("نام حساب خالی است."); row.name = String(o.name).trim(); }
    if (o.type !== undefined) { if (!ACCOUNT_FA[o.type]) throw new Error("نوع حساب نامعتبر است."); row.type = o.type; }
    if (o.currency !== undefined) row.currency = o.currency;
    if (o.initial_rial !== undefined) row.initial_rial = round(o.initial_rial);
    if (o.note !== undefined) row.note = o.note;
    save(K.accounts, rows);
    audit("account.edit", row.name);
    return true;
  }
  function closeAccount(id, close) {
    var rows = load(K.accounts, []);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === Number(id)) {
        rows[i].closed_at = close === false ? null : nowIso();
        save(K.accounts, rows);
        audit("account.close", rows[i].name + (close === false ? " (بازگشایی)" : ""));
        return true;
      }
    }
    return false;
  }
  function deleteAccount(id) {
    id = Number(id);
    var used = load(K.tx, []).some(function (t) { return t.account_id === id || t.to_account_id === id; });
    if (used) throw new Error("این حساب تراکنش دارد؛ ابتدا آن‌ها را منتقل یا حذف کنید.");
    save(K.accounts, load(K.accounts, []).filter(function (a) { return a.id !== id; }));
    audit("account.delete", String(id));
    return true;
  }

  function accountBalance(id) {
    id = Number(id);
    var acc = getAccount(id);
    if (!acc) return 0;
    var bal = round(acc.initial_rial);
    load(K.tx, []).forEach(function (t) {
      var a = round(t.amount_rial);
      if (t.type === "transfer") {
        if (t.account_id === id) bal -= a;
        if (t.to_account_id === id) bal += a;
        return;
      }
      if (t.account_id !== id) return;
      if (t.type === "income") bal += a;
      else if (t.type === "expense" || t.type === "investment") bal -= a;
    });
    load(K.goalTx, []).forEach(function (g) {
      if (g.account_id !== id) return;
      if (g.kind === "deposit") bal -= round(g.amount_rial);
      else bal += round(g.amount_rial);
    });
    load(K.debts, []).forEach(function (d) {
      (d.payments || []).forEach(function (p) {
        if (p.account_id !== id) return;
        if (d.kind === "debt") bal -= round(p.amount_rial);
        else bal += round(p.amount_rial);
      });
    });
    return Math.round(bal);
  }

  function totalCash() {
    return listAccounts().reduce(function (a, acc) { return a + accountBalance(acc.id); }, 0);
  }

  function addTransfer(fromId, toId, amountRial, datetime, note, title) {
    fromId = Number(fromId); toId = Number(toId);
    amountRial = round(amountRial);
    if (!fromId || !toId) throw new Error("حساب مبدأ و مقصد را انتخاب کنید.");
    if (fromId === toId) throw new Error("حساب مبدأ و مقصد نباید یکی باشند.");
    if (!getAccount(fromId) || !getAccount(toId)) throw new Error("حساب یافت نشد.");
    if (amountRial <= 0) throw new Error("مبلغ انتقال باید بزرگ‌تر از صفر باشد.");
    return addTransaction({
      type: "transfer", amount_rial: amountRial, account_id: fromId, to_account_id: toId,
      title: title || "انتقال بین حساب‌ها", note: note || "", datetime: datetime,
    });
  }

  /* --------------------------------------------------------- دسته‌بندی ---- */

  function listCategories(kind) {
    var cats = load(K.categories, { income: [], expense: [] });
    if (kind) return (cats[kind] || []).slice();
    return { income: (cats.income || []).slice(), expense: (cats.expense || []).slice() };
  }
  function getCategory(kind, id) {
    var l = listCategories(kind);
    for (var i = 0; i < l.length; i++) if (l[i].id === Number(id)) return l[i];
    return null;
  }
  function findCategoryAny(id) {
    var all = listCategories();
    var k = ["income", "expense"];
    for (var i = 0; i < k.length; i++) {
      var l = all[k[i]];
      for (var j = 0; j < l.length; j++) if (l[j].id === Number(id)) return { kind: k[i], cat: l[j] };
    }
    return null;
  }
  function addCategory(kind, o) {
    if (kind !== "income" && kind !== "expense") throw new Error("نوع دسته نامعتبر است.");
    var name = String(o.name || "").trim();
    if (!name) throw new Error("نام دسته را وارد کنید.");
    var cats = load(K.categories, { income: [], expense: [] });
    var cat = {
      id: bump("categories"), name: name, kind: kind,
      color: o.color || "#8D6E63", icon: o.icon || "🏷️",
      parent_id: o.parent_id ? Number(o.parent_id) : null,
      budget_rial: round(o.budget_rial), sub: [],
    };
    (cats[kind] = cats[kind] || []).push(cat);
    save(K.categories, cats);
    audit("category.add", kind + ":" + name);
    return cat.id;
  }
  function updateCategory(kind, id, o) {
    var cats = load(K.categories, { income: [], expense: [] });
    var l = cats[kind] || [];
    var row = null;
    for (var i = 0; i < l.length; i++) if (l[i].id === Number(id)) row = l[i];
    if (!row) throw new Error("دسته یافت نشد.");
    if (o.name !== undefined) { if (!String(o.name).trim()) throw new Error("نام دسته خالی است."); row.name = String(o.name).trim(); }
    if (o.color !== undefined) row.color = o.color;
    if (o.icon !== undefined) row.icon = o.icon;
    if (o.parent_id !== undefined) row.parent_id = o.parent_id ? Number(o.parent_id) : null;
    if (o.budget_rial !== undefined) row.budget_rial = round(o.budget_rial);
    save(K.categories, cats);
    audit("category.edit", row.name);
    return true;
  }
  function deleteCategory(kind, id) {
    id = Number(id);
    var cats = load(K.categories, { income: [], expense: [] });
    cats[kind] = (cats[kind] || []).filter(function (c) { return c.id !== id && c.parent_id !== id; });
    save(K.categories, cats);
    var tx = load(K.tx, []);
    var changed = false;
    tx.forEach(function (t) { if (t.category_id === id) { t.category_id = null; changed = true; } });
    if (changed) save(K.tx, tx);
    var budgets = load(K.budgets, []);
    var b2 = budgets.filter(function (b) { return !(b.scope === "category" && b.category_id === id); });
    if (b2.length !== budgets.length) save(K.budgets, b2);
    audit("category.delete", String(id));
    return true;
  }
  /** شناسهٔ دسته و همهٔ زیرمجموعه‌هایش */
  function categoryTreeIds(kind, id) {
    var l = listCategories(kind);
    var ids = [Number(id)];
    var guard = 0;
    var changed = true;
    while (changed && guard < 20) {
      changed = false; guard += 1;
      l.forEach(function (c) {
        if (c.parent_id && ids.indexOf(c.parent_id) >= 0 && ids.indexOf(c.id) < 0) { ids.push(c.id); changed = true; }
      });
    }
    return ids;
  }

  /* ---------------------------------------------------------- تراکنش‌ها ---- */

  function normalizeTx(o, base) {
    var t = base || {};
    if (o.type !== undefined) {
      if (!TYPE_FA[o.type]) throw new Error("نوع تراکنش نامعتبر است.");
      t.type = o.type;
    }
    if (o.amount_rial !== undefined) {
      var a = round(o.amount_rial);
      if (a <= 0) throw new Error("مبلغ باید بزرگ‌تر از صفر باشد.");
      t.amount_rial = a;
    }
    if (o.account_id !== undefined) t.account_id = o.account_id ? Number(o.account_id) : null;
    if (o.to_account_id !== undefined) t.to_account_id = o.to_account_id ? Number(o.to_account_id) : null;
    if (o.category_id !== undefined) t.category_id = o.category_id ? Number(o.category_id) : null;
    if (o.title !== undefined) t.title = String(o.title || "").trim() || (TYPE_FA[t.type] || "تراکنش");
    if (o.note !== undefined) t.note = String(o.note || "");
    if (o.tags !== undefined) {
      t.tags = Array.isArray(o.tags) ? o.tags.map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 12) : [];
    }
    if (o.datetime !== undefined) t.datetime = o.datetime || nowIso();
    if (o.receipt !== undefined) t.receipt = o.receipt || null;
    if (o.recurring_id !== undefined) t.recurring_id = o.recurring_id || null;
    if (o.currency !== undefined) t.currency = o.currency || "IRR";
    if (o.amount_fx !== undefined) t.amount_fx = (o.amount_fx === null || o.amount_fx === undefined) ? null : round(o.amount_fx);
    if (t.type === "transfer") {
      if (!t.account_id || !t.to_account_id) throw new Error("برای انتقال، حساب مبدأ و مقصد لازم است.");
      if (t.account_id === t.to_account_id) throw new Error("حساب مبدأ و مقصد یکی است.");
    } else if (!t.account_id) {
      var first = listAccounts()[0];
      if (first) t.account_id = first.id;
    }
    return t;
  }

  function addTransaction(o) {
    var t = normalizeTx(o, {});
    if (!t.amount_rial) throw new Error("مبلغ را وارد کنید.");
    if (!t.type) throw new Error("نوع تراکنش را انتخاب کنید.");
    t.id = bump("tx");
    t.adjustment = !!o.adjustment;
    t.created_at = nowIso();
    t.updated_at = nowIso();
    var rows = load(K.tx, []);
    rows.push(t);
    save(K.tx, rows);
    audit("tx.add", (t.title || TYPE_FA[t.type]) + " — " + t.amount_rial);
    return t.id;
  }

  function updateTransaction(id, o) {
    id = Number(id);
    var rows = load(K.tx, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === id) row = rows[i];
    if (!row) throw new Error("تراکنش یافت نشد.");
    var merged = normalizeTx(o, Object.assign({}, row));
    merged.id = id;
    merged.adjustment = row.adjustment;
    merged.created_at = row.created_at;
    merged.updated_at = nowIso();
    for (var k in merged) if (Object.prototype.hasOwnProperty.call(merged, k)) row[k] = merged[k];
    save(K.tx, rows);
    audit("tx.edit", (row.title || "") + " #" + id);
    return true;
  }

  function deleteTransaction(id) {
    id = Number(id);
    var rows = load(K.tx, []);
    var before = rows.length;
    rows = rows.filter(function (t) { return t.id !== id; });
    if (rows.length === before) return false;
    save(K.tx, rows);
    audit("tx.delete", "#" + id);
    return true;
  }

  function getTransaction(id) {
    var rows = load(K.tx, []);
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) return rows[i];
    return null;
  }

  /**
   * فیلتر تراکنش‌ها
   * f = {type, account_id, category_id, from, to, q, tags, min, max, sort, dir, limit}
   */
  function listTransactions(f) {
    f = f || {};
    var rows = load(K.tx, []).slice();
    var accounts = {};
    listAccounts(true).forEach(function (a) { accounts[a.id] = a.name; });
    var catMap = {};
    var all = listCategories();
    all.income.concat(all.expense).forEach(function (c) { catMap[c.id] = c; });

    rows = rows.filter(function (t) {
      if (f.type && f.type !== "all" && t.type !== f.type) return false;
      if (f.account_id && Number(f.account_id) !== Number(t.account_id) && Number(f.account_id) !== Number(t.to_account_id)) return false;
      if (f.category_id) {
        if (!t.category_id) return false;
        var ids = categoryTreeIds("expense", f.category_id).concat(categoryTreeIds("income", f.category_id));
        if (ids.indexOf(t.category_id) < 0) return false;
      }
      if (f.from && dayOf(t.datetime) < f.from) return false;
      if (f.to && dayOf(t.datetime) > f.to) return false;
      if (f.min !== undefined && f.min !== null && round(t.amount_rial) < Number(f.min)) return false;
      if (f.max !== undefined && f.max !== null && round(t.amount_rial) > Number(f.max)) return false;
      if (f.tags && f.tags.length) {
        var has = (t.tags || []).some(function (x) { return f.tags.indexOf(x) >= 0; });
        if (!has) return false;
      }
      if (f.q) {
        var q = String(f.q).toLowerCase();
        var cat = t.category_id ? (catMap[t.category_id] || {}) : {};
        var hay = [t.title, t.note, (t.tags || []).join(" "), cat.name || "", accounts[t.account_id] || ""].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    var sort = f.sort || "datetime";
    var dir = f.dir === "asc" ? 1 : -1;
    rows.sort(function (a, b) {
      var av, bv;
      if (sort === "amount") { av = round(a.amount_rial); bv = round(b.amount_rial); }
      else if (sort === "category") {
        av = (catMap[a.category_id] || {}).name || "";
        bv = (catMap[b.category_id] || {}).name || "";
        return av.localeCompare(bv, "fa") * dir;
      } else { av = a.datetime || ""; bv = b.datetime || ""; }
      if (av === bv) return (b.id - a.id) * dir;
      return av < bv ? -dir : dir;
    });

    var out = rows.map(function (t) {
      var d = Object.assign({}, t);
      d.type_fa = TYPE_FA[t.type] || t.type;
      d.account_name = accounts[t.account_id] || "—";
      d.to_account_name = accounts[t.to_account_id] || "";
      d.category = t.category_id ? (catMap[t.category_id] || null) : null;
      return d;
    });
    if (f.limit) out = out.slice(0, f.limit);
    return out;
  }

  /* ------------------------------------------------------------ بودجه‌ها ---- */

  function listBudgets() { return load(K.budgets, []).slice(); }
  function addBudget(o) {
    o = o || {};
    var amount = round(o.amount_rial);
    if (amount <= 0) throw new Error("مبلغ بودجه باید بزرگ‌تر از صفر باشد.");
    var period = o.period || "monthly";
    if (["weekly", "monthly", "yearly"].indexOf(period) < 0) throw new Error("دورهٔ بودجه نامعتبر است.");
    var scope = o.scope === "category" ? "category" : "overall";
    if (scope === "category" && !o.category_id) throw new Error("دسته را انتخاب کنید.");
    var b = {
      id: bump("budgets"),
      title: String(o.title || "").trim() || (scope === "overall" ? "بودجهٔ کل" : "بودجهٔ دسته"),
      scope: scope,
      category_id: scope === "category" ? Number(o.category_id) : null,
      period: period,
      amount_rial: amount,
      start_date: o.start_date || dayOf(nowIso()),
      rollover: !!o.rollover,
      created_at: nowIso(),
    };
    var rows = load(K.budgets, []);
    rows.push(b); save(K.budgets, rows);
    audit("budget.add", b.title);
    return b.id;
  }
  function updateBudget(id, o) {
    var rows = load(K.budgets, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("بودجه یافت نشد.");
    if (o.title !== undefined) row.title = String(o.title).trim() || row.title;
    if (o.amount_rial !== undefined) { var a = round(o.amount_rial); if (a <= 0) throw new Error("مبلغ بودجه نامعتبر است."); row.amount_rial = a; }
    if (o.period !== undefined) row.period = o.period;
    if (o.scope !== undefined) row.scope = o.scope === "category" ? "category" : "overall";
    if (o.category_id !== undefined) row.category_id = o.category_id ? Number(o.category_id) : null;
    if (o.start_date !== undefined) row.start_date = o.start_date;
    if (o.rollover !== undefined) row.rollover = !!o.rollover;
    save(K.budgets, rows);
    audit("budget.edit", row.title);
    return true;
  }
  function deleteBudget(id) {
    save(K.budgets, load(K.budgets, []).filter(function (b) { return b.id !== Number(id); }));
    audit("budget.delete", "#" + id);
    return true;
  }

  function periodRangeAt(period, anchorDay, refDate) {
    refDate = refDate || new Date();
    if (!anchorDay) {
      if (period === "weekly") return saturdayWeekRange(refDate);
      var j = Jalali.toJalaali(refDate.getFullYear(), refDate.getMonth() + 1, refDate.getDate());
      if (period === "yearly") {
        var n = Jalali.isLeapJalaaliYear(j.jy) ? 30 : 29;
        return {
          start: Jalali.toGregorianIso(j.jy, 1, 1, 0, 0).slice(0, 10),
          end: Jalali.toGregorianIso(j.jy, 12, n, 23, 59).slice(0, 10),
        };
      }
      return jalaliMonthRange(j.jy, j.jm);
    }
    // دوره‌های هم‌تراز با تاریخ شروع بودجه
    var a = parseIso(anchorDay + "T00:00:00");
    var step;
    if (period === "weekly") step = 7;
    else if (period === "yearly") step = 365;
    else step = 30;
    var diff = Math.floor((refDate - a) / 86400000);
    var idx = diff >= 0 ? Math.floor(diff / step) : Math.ceil(diff / step);
    var s = new Date(a.getTime() + idx * step * 86400000);
    var e = new Date(s.getTime() + (step - 1) * 86400000);
    return { start: dayOf(isoOfDate(s)), end: dayOf(isoOfDate(e)) };
  }

  function budgetSpent(b, r) {
    var ids = null;
    if (b.scope === "category" && b.category_id) {
      var found = findCategoryAny(b.category_id);
      ids = found ? categoryTreeIds(found.kind, b.category_id) : [Number(b.category_id)];
    }
    var total = 0;
    load(K.tx, []).forEach(function (t) {
      if (t.type !== "expense") return;
      if (!inRange(t.datetime, r)) return;
      if (ids && ids.indexOf(t.category_id) < 0) return;
      total += round(t.amount_rial);
    });
    return total;
  }

  function budgetCarry(b) {
    if (!b.rollover) return 0;
    var cur = periodRangeAt(b.period, b.start_date, new Date());
    var start = parseIso((b.start_date || dayOf(nowIso())) + "T00:00:00");
    var curStart = parseIso(cur.start + "T00:00:00");
    if (start >= curStart) return 0;
    var carry = 0, guard = 0;
    var ref = start;
    while (ref < curStart && guard < 240) {
      var r = periodRangeAt(b.period, b.start_date, ref);
      var spent = budgetSpent(b, r);
      carry = Math.max(0, round(b.amount_rial) + carry - spent);
      ref = new Date(parseIso(r.end + "T00:00:00").getTime() + 86400000);
      guard += 1;
    }
    return carry;
  }

  function budgetStatus(b, refDate) {
    var r = periodRangeAt(b.period, b.start_date, refDate || new Date());
    var spent = budgetSpent(b, r);
    var carry = budgetCarry(b);
    var limit = round(b.amount_rial) + carry;
    var pct = limit > 0 ? (spent / limit) * 100 : 0;
    var cat = b.category_id ? findCategoryAny(b.category_id) : null;
    return {
      budget: b, range: r, spent: spent, carry: carry, limit: limit,
      remaining: limit - spent, pct: pct,
      category: cat ? cat.cat : null,
      over: spent > limit,
    };
  }

  /* -------------------------------------------------------------- اهداف ---- */

  function listGoals(includeDeleted) {
    var rows = load(K.goals, []);
    if (!includeDeleted) rows = rows.filter(function (g) { return !g.deleted_at; });
    var gtx = load(K.goalTx, []);
    return rows.map(function (g) {
      var saved = round(g.legacy_saved || 0);
      gtx.forEach(function (t) {
        if (t.goal_id !== g.id) return;
        if (t.kind === "deposit") saved += round(t.amount_rial);
        else saved -= round(t.amount_rial);
      });
      saved = Math.max(0, saved);
      var d = Object.assign({}, g);
      d.saved_rial = saved;
      d.pct = d.target_rial > 0 ? Math.min(100, (saved / d.target_rial) * 100) : 0;
      d.completed = !!d.completed_at || (d.target_rial > 0 && saved >= d.target_rial);
      d.remaining_rial = Math.max(0, round(d.target_rial) - saved);
      if (d.deadline) {
        var days = daysBetween(dayOf(nowIso()), d.deadline);
        d.days_left = days;
        d.daily_need = days > 0 ? Math.ceil(d.remaining_rial / days) : d.remaining_rial;
        d.monthly_need = days > 0 ? Math.ceil(d.remaining_rial / Math.max(1, days / 30)) : d.remaining_rial;
      } else { d.days_left = null; d.daily_need = null; d.monthly_need = null; }
      return d;
    }).sort(function (a, b) {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return b.id - a.id;
    });
  }
  function addGoal(o) {
    o = o || {};
    var title = String(o.title || "").trim();
    if (!title) throw new Error("عنوان هدف را وارد کنید.");
    var target = round(o.target_rial);
    if (target <= 0) throw new Error("مبلغ هدف باید بزرگ‌تر از صفر باشد.");
    var g = {
      id: bump("goals"), title: title, target_rial: target,
      deadline: o.deadline || null,
      account_id: o.account_id ? Number(o.account_id) : null,
      color: o.color || "#1E88E5", icon: o.icon || "🎯",
      note: o.note || "",
      created_at: nowIso(), completed_at: null, deleted_at: null,
    };
    var rows = load(K.goals, []);
    rows.push(g); save(K.goals, rows);
    audit("goal.add", title);
    return g.id;
  }
  function updateGoal(id, o) {
    var rows = load(K.goals, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("هدف یافت نشد.");
    if (o.title !== undefined) row.title = String(o.title).trim() || row.title;
    if (o.target_rial !== undefined) { var t = round(o.target_rial); if (t <= 0) throw new Error("مبلغ هدف نامعتبر است."); row.target_rial = t; }
    if (o.deadline !== undefined) row.deadline = o.deadline || null;
    if (o.account_id !== undefined) row.account_id = o.account_id ? Number(o.account_id) : null;
    if (o.color !== undefined) row.color = o.color;
    if (o.icon !== undefined) row.icon = o.icon;
    if (o.note !== undefined) row.note = o.note;
    save(K.goals, rows);
    audit("goal.edit", row.title);
    return true;
  }
  function deleteGoal(id) {
    save(K.goals, load(K.goals, []).filter(function (g) { return g.id !== Number(id); }));
    save(K.goalTx, load(K.goalTx, []).filter(function (t) { return t.goal_id !== Number(id); }));
    audit("goal.delete", "#" + id);
    return true;
  }
  function goalDeposit(id, amountRial, accountId, datetime, note) {
    return goalMove(id, "deposit", amountRial, accountId, datetime, note);
  }
  function goalWithdraw(id, amountRial, accountId, datetime, note) {
    return goalMove(id, "withdraw", amountRial, accountId, datetime, note);
  }
  function goalMove(id, kind, amountRial, accountId, datetime, note) {
    id = Number(id);
    var amount = round(amountRial);
    if (amount <= 0) throw new Error("مبلغ باید بزرگ‌تر از صفر باشد.");
    var goals = load(K.goals, []);
    var goal = null;
    for (var i = 0; i < goals.length; i++) if (goals[i].id === id) goal = goals[i];
    if (!goal) throw new Error("هدف یافت نشد.");
    var accId = accountId ? Number(accountId) : (goal.account_id || null);
    if (kind === "withdraw") {
      var saved = listGoals().filter(function (g) { return g.id === id; })[0];
      if (saved && amount > saved.saved_rial) throw new Error("مبلغ برداشت از موجودی هدف بیشتر است.");
    }
    var rows = load(K.goalTx, []);
    rows.push({
      id: bump("goalTx"), goal_id: id, kind: kind, amount_rial: amount,
      account_id: accId, datetime: datetime || nowIso(), note: note || "", created_at: nowIso(),
    });
    save(K.goalTx, rows);
    var after = listGoals().filter(function (g) { return g.id === id; })[0];
    if (after && after.completed && !goal.completed_at) {
      goal.completed_at = nowIso();
      save(K.goals, goals);
    } else if (after && !after.completed && goal.completed_at) {
      goal.completed_at = null;
      save(K.goals, goals);
    }
    audit("goal." + kind, goal.title + " — " + amount);
    return after;
  }
  function goalHistory(id) {
    return load(K.goalTx, [])
      .filter(function (t) { return t.goal_id === Number(id); })
      .sort(function (a, b) { return a.datetime < b.datetime ? 1 : -1; });
  }

  /* ------------------------------------------------------- بدهی و طلب ---- */

  function listDebts(filter) {
    var rows = load(K.debts, []).slice();
    if (filter && filter.kind) rows = rows.filter(function (d) { return d.kind === filter.kind; });
    if (filter && filter.openOnly) rows = rows.filter(function (d) { return !d.settled_at; });
    return rows.map(function (d) {
      var paid = (d.payments || []).reduce(function (a, p) { return a + round(p.amount_rial); }, 0);
      var r = Object.assign({}, d);
      r.paid_rial = paid;
      r.balance_rial = Math.max(0, round(d.amount_rial) - paid);
      if (d.due_date) {
        var days = daysBetween(dayOf(nowIso()), d.due_date);
        r.days_left = days;
        r.overdue = days < 0 && !d.settled_at && r.balance_rial > 0;
        r.due_soon = days >= 0 && days <= 7 && !d.settled_at && r.balance_rial > 0;
      } else { r.days_left = null; r.overdue = false; r.due_soon = false; }
      return r;
    }).sort(function (a, b) {
      if (a.settled_at !== b.settled_at) return a.settled_at ? 1 : -1;
      return (a.due_date || "9999") < (b.due_date || "9999") ? -1 : 1;
    });
  }
  function addDebt(o) {
    o = o || {};
    var person = String(o.person || "").trim();
    if (!person) throw new Error("نام شخص یا مجموعه را وارد کنید.");
    var amount = round(o.amount_rial);
    if (amount <= 0) throw new Error("مبلغ باید بزرگ‌تر از صفر باشد.");
    var kind = o.kind === "receivable" ? "receivable" : "debt";
    var d = {
      id: bump("debts"), kind: kind, person: person, amount_rial: amount,
      account_id: o.account_id ? Number(o.account_id) : null,
      created_date: o.created_date || dayOf(nowIso()),
      due_date: o.due_date || null,
      note: o.note || "",
      payments: [], settled_at: null, created_at: nowIso(),
    };
    var rows = load(K.debts, []);
    rows.push(d); save(K.debts, rows);
    audit("debt.add", DEBT_FA[kind] + " — " + person);
    return d.id;
  }
  function updateDebt(id, o) {
    var rows = load(K.debts, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("مورد یافت نشد.");
    if (o.person !== undefined) row.person = String(o.person).trim() || row.person;
    if (o.amount_rial !== undefined) { var a = round(o.amount_rial); if (a <= 0) throw new Error("مبلغ نامعتبر است."); row.amount_rial = a; }
    if (o.account_id !== undefined) row.account_id = o.account_id ? Number(o.account_id) : null;
    if (o.due_date !== undefined) row.due_date = o.due_date || null;
    if (o.created_date !== undefined) row.created_date = o.created_date;
    if (o.note !== undefined) row.note = o.note;
    save(K.debts, rows);
    audit("debt.edit", row.person);
    return true;
  }
  function deleteDebt(id) {
    save(K.debts, load(K.debts, []).filter(function (d) { return d.id !== Number(id); }));
    audit("debt.delete", "#" + id);
    return true;
  }
  function addDebtPayment(id, o) {
    o = o || {};
    var rows = load(K.debts, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("مورد یافت نشد.");
    var amount = round(o.amount_rial);
    if (amount <= 0) throw new Error("مبلغ پرداخت باید بزرگ‌تر از صفر باشد.");
    row.payments = row.payments || [];
    row.payments.push({
      id: bump("debts"), amount_rial: amount,
      account_id: o.account_id ? Number(o.account_id) : (row.account_id || null),
      datetime: o.datetime || nowIso(), note: o.note || "",
    });
    var paid = row.payments.reduce(function (a, p) { return a + round(p.amount_rial); }, 0);
    if (paid >= round(row.amount_rial)) row.settled_at = nowIso();
    save(K.debts, rows);
    audit("debt.pay", row.person + " — " + amount);
    return true;
  }
  function settleDebt(id) {
    var rows = load(K.debts, []);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === Number(id)) { rows[i].settled_at = nowIso(); save(K.debts, rows); audit("debt.settle", rows[i].person); return true; }
    }
    return false;
  }

  /* ------------------------------------------------ تراکنش‌های تکرارشونده ---- */

  function listRecurring() {
    return load(K.recurring, []).slice().sort(function (a, b) { return a.id - b.id; });
  }
  function addRecurring(o) {
    o = o || {};
    var amount = round(o.amount_rial);
    if (amount <= 0) throw new Error("مبلغ باید بزرگ‌تر از صفر باشد.");
    if (!TYPE_FA[o.type] || o.type === "transfer") throw new Error("نوع تکرار نامعتبر است.");
    if (!FREQ_FA[o.freq]) throw new Error("دورهٔ تکرار نامعتبر است.");
    var r = {
      id: bump("recurring"), type: o.type,
      title: String(o.title || "").trim() || TYPE_FA[o.type],
      amount_rial: amount,
      account_id: o.account_id ? Number(o.account_id) : null,
      category_id: o.category_id ? Number(o.category_id) : null,
      note: o.note || "",
      freq: o.freq,
      start_date: o.start_date || dayOf(nowIso()),
      end_date: o.end_date || null,
      mode: o.mode === "manual" ? "manual" : "auto",
      active: true,
      last_generated: null,
      created_at: nowIso(),
    };
    var rows = load(K.recurring, []);
    rows.push(r); save(K.recurring, rows);
    audit("recurring.add", r.title);
    try { runRecurring(); } catch (e) {}
    return r.id;
  }
  function updateRecurring(id, o) {
    var rows = load(K.recurring, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("برنامه یافت نشد.");
    if (o.title !== undefined) row.title = String(o.title).trim() || row.title;
    if (o.amount_rial !== undefined) { var a = round(o.amount_rial); if (a <= 0) throw new Error("مبلغ نامعتبر است."); row.amount_rial = a; }
    if (o.freq !== undefined) { if (!FREQ_FA[o.freq]) throw new Error("دوره نامعتبر است."); row.freq = o.freq; }
    if (o.start_date !== undefined) row.start_date = o.start_date;
    if (o.end_date !== undefined) row.end_date = o.end_date || null;
    if (o.mode !== undefined) row.mode = o.mode === "manual" ? "manual" : "auto";
    if (o.category_id !== undefined) row.category_id = o.category_id ? Number(o.category_id) : null;
    if (o.account_id !== undefined) row.account_id = o.account_id ? Number(o.account_id) : null;
    if (o.note !== undefined) row.note = o.note;
    if (o.active !== undefined) row.active = !!o.active;
    save(K.recurring, rows);
    audit("recurring.edit", row.title);
    return true;
  }
  function deleteRecurring(id) {
    save(K.recurring, load(K.recurring, []).filter(function (r) { return r.id !== Number(id); }));
    save(K.pending, load(K.pending, []).filter(function (p) { return p.recurring_id !== Number(id); }));
    audit("recurring.delete", "#" + id);
    return true;
  }

  function addFrequency(iso, freq, n) {
    var d = parseIso(iso);
    if (freq === "daily") d.setDate(d.getDate() + n);
    else if (freq === "weekly") d.setDate(d.getDate() + 7 * n);
    else if (freq === "monthly") {
      var day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      var dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, dim));
    } else if (freq === "yearly") {
      var day2 = d.getDate();
      d.setDate(1);
      d.setFullYear(d.getFullYear() + n);
      var dim2 = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day2, dim2));
    }
    return d;
  }

  /** تولید تراکنش‌های سررسیدشده؛ خودکار ثبت یا در صف تأیید */
  function runRecurring() {
    var rows = load(K.recurring, []);
    var pending = load(K.pending, []);
    var today = dayOf(nowIso());
    var created = 0, queued = 0, changed = false;

    rows.forEach(function (r) {
      if (!r.active) return;
      var cursor = r.last_generated
        ? addFrequency(r.last_generated, r.freq, 1)
        : parseIso(r.start_date + "T09:00:00");
      var guard = 0;
      while (guard < 400) {
        guard += 1;
        var dueDay = dayOf(isoOfDate(cursor));
        if (r.end_date && dueDay > r.end_date) break;
        if (dueDay > today) break;
        var key = r.id + "|" + dueDay;
        var existsTx = load(K.tx, []).some(function (t) { return t.recurring_id === r.id && dayOf(t.datetime) === dueDay; });
        var existsPending = pending.some(function (p) { return p.key === key; });
        if (!existsTx && !existsPending) {
          if (r.mode === "auto") {
            addTransaction({
              type: r.type, amount_rial: r.amount_rial, account_id: r.account_id,
              category_id: r.category_id, title: r.title, note: r.note,
              datetime: dueDay + "T09:00:00", recurring_id: r.id,
            });
            created += 1;
          } else {
            pending.push({
              id: bump("pending"), key: key, recurring_id: r.id, type: r.type,
              title: r.title, amount_rial: r.amount_rial, account_id: r.account_id,
              category_id: r.category_id, note: r.note, due_date: dueDay,
            });
            queued += 1;
          }
        }
        r.last_generated = dueDay;
        changed = true;
        cursor = addFrequency(cursor, r.freq, 1);
      }
    });

    if (changed) save(K.recurring, rows);
    if (queued) save(K.pending, pending);
    return { created: created, queued: queued };
  }

  function listPending() { return load(K.pending, []).slice().sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; }); }
  function confirmPending(id) {
    var rows = load(K.pending, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) return false;
    addTransaction({
      type: row.type, amount_rial: row.amount_rial, account_id: row.account_id,
      category_id: row.category_id, title: row.title, note: row.note,
      datetime: row.due_date + "T09:00:00", recurring_id: row.recurring_id,
    });
    save(K.pending, rows.filter(function (p) { return p.id !== Number(id); }));
    return true;
  }
  function skipPending(id) {
    save(K.pending, load(K.pending, []).filter(function (p) { return p.id !== Number(id); }));
    return true;
  }

  function upcomingRecurring(days) {
    days = days || 30;
    var out = [];
    var limit = new Date(); limit.setDate(limit.getDate() + days);
    listRecurring().forEach(function (r) {
      if (!r.active) return;
      var cursor = r.last_generated ? addFrequency(r.last_generated, r.freq, 1) : parseIso(r.start_date + "T09:00:00");
      var guard = 0;
      while (guard < 40) {
        guard += 1;
        var dueDay = dayOf(isoOfDate(cursor));
        if (r.end_date && dueDay > r.end_date) break;
        if (cursor > limit) break;
        out.push({ rule: r, due_date: dueDay });
        cursor = addFrequency(cursor, r.freq, 1);
      }
    });
    out.sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; });
    return out;
  }

  /* ------------------------------------------------------------- دارایی ---- */

  function listAssets() {
    return load(K.assets, []).slice().sort(function (a, b) { return b.id - a.id; }).map(function (a) {
      var d = Object.assign({}, a);
      d.pl_rial = round(d.current_value_rial) - round(d.purchase_price_rial);
      d.pl_pct = round(d.purchase_price_rial) > 0 ? (d.pl_rial / round(d.purchase_price_rial)) * 100 : 0;
      d.live_rate = d.link ? liveRate(d.link.code) : 0;
      return d;
    });
  }
  function addAsset(o) {
    o = o || {};
    var name = String(o.name || "").trim();
    if (!name) throw new Error("نام دارایی را وارد کنید.");
    var a = {
      id: bump("assets"), name: name,
      kind: ASSET_FA[o.kind] ? o.kind : "other",
      purchase_price_rial: round(o.purchase_price_rial),
      current_value_rial: round(o.current_value_rial || o.purchase_price_rial),
      purchase_date: o.purchase_date || dayOf(nowIso()),
      note: o.note || "", created_at: nowIso(),
      link: cleanLink(o.link),
      history: [{ date: dayOf(nowIso()), value_rial: round(o.current_value_rial || o.purchase_price_rial) }],
    };
    if (a.link) {
      var lr = liveRate(a.link.code);
      if (lr) {
        a.current_value_rial = round(a.link.qty * lr);
        a.history = [{ date: dayOf(nowIso()), value_rial: a.current_value_rial }];
      }
    }
    var rows = load(K.assets, []);
    rows.push(a); save(K.assets, rows);
    audit("asset.add", name);
    return a.id;
  }
  function updateAsset(id, o) {
    var rows = load(K.assets, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("دارایی یافت نشد.");
    if (o.name !== undefined) row.name = String(o.name).trim() || row.name;
    if (o.kind !== undefined && ASSET_FA[o.kind]) row.kind = o.kind;
    if (o.purchase_price_rial !== undefined) row.purchase_price_rial = round(o.purchase_price_rial);
    if (o.purchase_date !== undefined) row.purchase_date = o.purchase_date;
    if (o.note !== undefined) row.note = o.note;
    if (o.link !== undefined) row.link = cleanLink(o.link);
    if (row.link) {
      // دارایی وابسته به نرخ بازار: ارزش همیشه از نرخ زنده می‌آید
      var rt = liveRate(row.link.code);
      if (rt) setAssetValue(row, row.link.qty * rt);
      else if (o.current_value_rial !== undefined) setAssetValue(row, o.current_value_rial);
    } else if (o.current_value_rial !== undefined) setAssetValue(row, o.current_value_rial);
    save(K.assets, rows);
    audit("asset.edit", row.name);
    return true;
  }
  function setAssetValue(row, value) {
    var v = round(value);
    if (v < 0) throw new Error("ارزش دارایی نامعتبر است.");
    row.current_value_rial = v;
    row.history = row.history || [];
    var today = dayOf(nowIso());
    var last = row.history[row.history.length - 1];
    if (last && last.date === today) last.value_rial = v;
    else row.history.push({ date: today, value_rial: v });
    if (row.history.length > 200) row.history = row.history.slice(-200);
  }
  function updateAssetValue(id, value) {
    var rows = load(K.assets, []);
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].id === Number(id)) row = rows[i];
    if (!row) throw new Error("دارایی یافت نشد.");
    if (row.link) throw new Error("ارزش این دارایی به‌صورت خودکار از نرخ tgju محاسبه می‌شود.");
    setAssetValue(row, value);
    save(K.assets, rows);
    audit("asset.value", row.name + " → " + round(value));
    return true;
  }
  function deleteAsset(id) {
    save(K.assets, load(K.assets, []).filter(function (a) { return a.id !== Number(id); }));
    audit("asset.delete", "#" + id);
    return true;
  }

  function totalAssets() {
    return listAssets().reduce(function (a, x) { return a + round(x.current_value_rial); }, 0);
  }
  function debtTotals() {
    var t = { debt: 0, receivable: 0 };
    listDebts({ openOnly: true }).forEach(function (d) { t[d.kind] += d.balance_rial; });
    return t;
  }
  function goalSavedTotal() {
    return listGoals().reduce(function (a, g) { return a + g.saved_rial; }, 0);
  }
  function netWorth() {
    var debts = debtTotals();
    return totalCash() + totalAssets() + goalSavedTotal() + debts.receivable - debts.debt;
  }

  /* ---------------------------------------------------------------- ارز ---- */

  /** نرخ فعلی یک ارز/طلا (ریال برای هر واحد) یا صفر اگر هنوز دریافت نشده */
  function liveRate(code) {
    code = String(code || "").toUpperCase();
    if (!code || code === "IRR") return 1;
    return Number((getFx().rates || {})[code]) || 0;
  }
  /** اعتبارسنجی پیوند دارایی به نرخ بازار: { code, qty } یا null */
  function cleanLink(l) {
    if (!l || !l.code) return null;
    var code = String(l.code).toUpperCase().trim();
    var qty = Number(l.qty);
    if (!fxItem(code)) throw new Error("نوع ارز یا طلا برای پیوند به نرخ بازار معتبر نیست.");
    if (!(qty > 0)) throw new Error("مقدار (تعداد یا گرم) را وارد کنید.");
    return { code: code, qty: Math.round(qty * 10000) / 10000 };
  }
  /** ارزش همهٔ دارایی‌های وابسته به نرخ بازار را با نرخ فعلی دوباره حساب می‌کند */
  function revalueLinkedAssets() {
    var rows = load(K.assets, []);
    var changed = 0;
    rows.forEach(function (row) {
      if (!row.link) return;
      var rt = liveRate(row.link.code);
      if (!rt) return;
      var v = round(row.link.qty * rt);
      if (v !== round(row.current_value_rial)) { setAssetValue(row, v); changed++; }
    });
    if (changed) save(K.assets, rows);
    return changed;
  }
  /**
   * نرخ‌های دریافت‌شده از tgju را ثبت می‌کند.
   * @param {Object} rows نگاشت slug → { price, pct, change }
   */
  function applyLiveRates(rows) {
    var fx = getFx();
    var today = dayOf(nowIso());
    var n = 0;
    fx.info = fx.info || {};
    FX_CATALOG.forEach(function (it) {
      var r = rows && rows[it.slug];
      if (!r || !(Number(r.price) > 0)) return;
      var rate = Math.round(Number(r.price));
      var old = Number(fx.rates[it.code]) || 0;
      fx.rates[it.code] = rate;
      fx.info[it.code] = { pct: (r.pct === null || r.pct === undefined) ? null : Number(r.pct), change: (r.change === null || r.change === undefined) ? null : Number(r.change) };
      if (old !== rate) {
        var last = fx.history[fx.history.length - 1];
        if (last && last.code === it.code && last.date === today) last.rate = rate;
        else fx.history.push({ date: today, code: it.code, rate: rate });
      }
      n++;
    });
    if (fx.history.length > 500) fx.history = fx.history.slice(-500);
    fx.live = { at: nowIso(), ok: n > 0, source: "tgju", count: n };
    save(K.fx, fx);
    return { count: n, revalued: n ? revalueLinkedAssets() : 0 };
  }

  function getFx() {
    var fx = load(K.fx, null);
    if (!fx) { fx = { rates: { IRR: 1, USD: 0, EUR: 0, GOLD18: 0 }, history: [] }; save(K.fx, fx); }
    if (!fx.rates) fx.rates = { IRR: 1, USD: 0, EUR: 0, GOLD18: 0 };
    if (!fx.history) fx.history = [];
    return fx;
  }
  function setRate(code, rialPerUnit) {
    code = String(code || "").toUpperCase().trim();
    if (!code) throw new Error("کد ارز را وارد کنید.");
    var rate = Math.round(Number(rialPerUnit) || 0);
    if (rate < 0) throw new Error("نرخ نامعتبر است.");
    var fx = getFx();
    fx.rates[code] = rate;
    fx.history.push({ date: dayOf(nowIso()), code: code, rate: rate });
    if (fx.history.length > 500) fx.history = fx.history.slice(-500);
    save(K.fx, fx);
    audit("fx.rate", code + " = " + rate);
    return true;
  }
  function convert(amount, fromCode, toCode) {
    var fx = getFx();
    var from = fx.rates[String(fromCode || "IRR").toUpperCase()] || 0;
    var to = fx.rates[String(toCode || "IRR").toUpperCase()] || 0;
    if (!from || !to) throw new Error("نرخ یکی از ارزها هنوز دریافت نشده است.");
    return (Number(amount) || 0) * from / to;
  }
  function rateHistory(code) {
    var fx = getFx();
    return fx.history.filter(function (h) { return !code || h.code === code; }).slice(-120);
  }
  /** تبدیل مبلغ به ریال بر اساس نرخ ثبت‌شدهٔ هر واحد ارز */
  function fxToRial(amountFx, currency) {
    var code = String(currency || "IRR").toUpperCase().trim();
    if (code === "IRR") return round(amountFx);
    var fx = getFx();
    var rate = fx.rates[code] || 0;
    if (!rate) throw new Error("نرخ ارز «" + code + "» هنوز از tgju دریافت نشده است. اتصال اینترنت را بررسی کنید و چند لحظه بعد دوباره تلاش کنید.");
    return round(Number(amountFx) * rate);
  }
  /** ارز اصلی برای نمایش مجموع‌ها (به‌صورت پیش‌فرض ریال ایران) */
  function baseCurrency() {
    return getSettings().baseCurrency || "IRR";
  }
  /** تبدیل مبلغ ریالی به ارز اصلی (در صورت نبود نرخ، همان ریال برمی‌گردد) */
  function toBaseCurrency(rial) {
    var c = baseCurrency();
    var v = Number(rial) || 0;
    if (c === "IRR") return Math.round(v);
    var fx = getFx();
    var rate = fx.rates[c] || 0;
    if (!rate) return Math.round(v);
    return v / rate;
  }

  /* ------------------------------------------------------------- آمار ---- */

  function summarize(r) {
    var s = { income: 0, expense: 0, investment: 0, transfer: 0, count: 0 };
    load(K.tx, []).forEach(function (t) {
      if (!inRange(t.datetime, r)) return;
      s.count += 1;
      var a = round(t.amount_rial);
      if (t.type === "income") s.income += a;
      else if (t.type === "expense") s.expense += a;
      else if (t.type === "investment") s.investment += a;
      else if (t.type === "transfer") s.transfer += a;
    });
    s.net = s.income - s.expense - s.investment;
    s.savings = Math.max(0, s.income - s.expense);
    s.cashflow = s.income - s.expense;
    return s;
  }

  function changePct(current, previous) {
    if (!previous) return current ? 100 : 0;
    return ((current - previous) / Math.abs(previous)) * 100;
  }

  function compareWithPrevious(r) {
    var cur = summarize(r);
    var prev = summarize(previousRange(r));
    return {
      current: cur, previous: prev,
      incomePct: changePct(cur.income, prev.income),
      expensePct: changePct(cur.expense, prev.expense),
      netPct: changePct(cur.net, prev.net),
    };
  }

  function monthSeries(months) {
    months = months || 6;
    var j = Jalali.jalaliNow();
    var out = [];
    for (var i = months - 1; i >= 0; i--) {
      var m = addJMonth(j.jy, j.jm, -i);
      var r = jalaliMonthRange(m.jy, m.jm);
      var s = summarize({ start: r.start, end: r.end });
      out.push({
        jy: m.jy, jm: m.jm,
        label: Jalali.MONTH_FA[m.jm - 1],
        income: s.income, expense: s.expense, net: s.net,
      });
    }
    return out;
  }

  /**
   * سری زمانی درآمد/هزینه بر اساس دورهٔ انتخابی
   * period = daily | weekly | monthly | yearly
   * خروجی: [{label, start, end, income, expense, net}]
   */
  function periodSeries(period, count) {
    period = period || "monthly";
    count = count || (period === "daily" ? 30 : period === "weekly" ? 12 : period === "yearly" ? 5 : 12);
    var j = Jalali.jalaliNow();
    var out = [];
    var i, d, day, jj, rr, jw, yy, n, ry, mm, rm, s;

    if (period === "daily") {
      for (i = count - 1; i >= 0; i--) {
        d = new Date();
        d.setDate(d.getDate() - i);
        day = dayOf(isoOfDate(d));
        s = summarize({ start: day, end: day });
        jj = Jalali.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
        out.push({ label: TextFmt.faDigits(jj.jd) + "/" + TextFmt.faDigits(jj.jm), start: day, end: day, income: s.income, expense: s.expense, net: s.net });
      }
    } else if (period === "weekly") {
      for (i = count - 1; i >= 0; i--) {
        d = new Date();
        d.setDate(d.getDate() - i * 7);
        rr = saturdayWeekRange(d);
        s = summarize(rr);
        jw = Jalali.isoToJalali(rr.start + "T00:00:00");
        out.push({ label: TextFmt.faDigits(jw.jd) + "/" + TextFmt.faDigits(jw.jm), start: rr.start, end: rr.end, income: s.income, expense: s.expense, net: s.net });
      }
    } else if (period === "yearly") {
      for (i = count - 1; i >= 0; i--) {
        yy = j.jy - i;
        n = Jalali.isLeapJalaaliYear(yy) ? 30 : 29;
        ry = {
          start: Jalali.toGregorianIso(yy, 1, 1, 0, 0).slice(0, 10),
          end: Jalali.toGregorianIso(yy, 12, n, 23, 59).slice(0, 10),
        };
        s = summarize(ry);
        out.push({ label: TextFmt.faDigits(yy), start: ry.start, end: ry.end, income: s.income, expense: s.expense, net: s.net });
      }
    } else {
      for (i = count - 1; i >= 0; i--) {
        mm = addJMonth(j.jy, j.jm, -i);
        rm = jalaliMonthRange(mm.jy, mm.jm);
        s = summarize(rm);
        out.push({ label: Jalali.MONTH_FA[mm.jm - 1] + " " + TextFmt.faDigits(mm.jy), start: rm.start, end: rm.end, income: s.income, expense: s.expense, net: s.net });
      }
    }
    return out;
  }

  /** موجودی نقدی تجمعی در طول بازه */
  function balanceSeries(r) {
    var startBal = listAccounts().reduce(function (a, acc) { return a + round(acc.initial_rial); }, 0);
    var rows = load(K.tx, []).slice().sort(function (a, b) { return a.datetime < b.datetime ? -1 : 1; });
    rows.forEach(function (t) {
      if (dayOf(t.datetime) >= r.start) return;
      startBal += cashEffect(t);
    });
    var days = [];
    var s = parseIso(r.start + "T00:00:00");
    var e = parseIso(r.end + "T00:00:00");
    var total = Math.floor((e - s) / 86400000);
    var monthly = total > 120;
    var bal = startBal;
    if (!monthly) {
      var cur = new Date(s);
      var idx = 0;
      while (cur <= e) {
        var d = dayOf(isoOfDate(cur));
        while (idx < rows.length && dayOf(rows[idx].datetime) === d) { bal += cashEffect(rows[idx]); idx += 1; }
        var jj = Jalali.toJalaali(cur.getFullYear(), cur.getMonth() + 1, cur.getDate());
        days.push({ label: TextFmt.faDigits(jj.jd) + " " + Jalali.MONTH_FA[jj.jm - 1].slice(0, 4), value: bal, date: d });
        cur.setDate(cur.getDate() + 1);
      }
    } else {
      var j = Jalali.jalaliNow();
      var months = 12;
      for (var i = months - 1; i >= 0; i--) {
        var m = addJMonth(j.jy, j.jm, -i);
        var rr = jalaliMonthRange(m.jy, m.jm);
        var endBal = startBal;
        rows.forEach(function (t) {
          if (dayOf(t.datetime) >= rr.start && dayOf(t.datetime) <= rr.end) endBal += cashEffect(t);
        });
        startBal = endBal;
        days.push({ label: Jalali.MONTH_FA[m.jm - 1], value: endBal });
      }
    }
    return days;
  }

  /** اثر یک تراکنش روی کل نقدینگی (انتقال اثری ندارد) */
  function cashEffect(t) {
    var a = round(t.amount_rial);
    if (t.type === "income") return a;
    if (t.type === "expense" || t.type === "investment") return -a;
    return 0;
  }

  function categoryBreakdown(r, kind) {
    kind = kind || "expense";
    var cats = listCategories(kind);
    var map = {};
    cats.forEach(function (c) { map[c.id] = { id: c.id, name: c.name, color: c.color, icon: c.icon, total: 0 }; });
    map[0] = { id: 0, name: "بدون دسته", color: "#9E9E9E", icon: "❓", total: 0 };
    load(K.tx, []).forEach(function (t) {
      if (t.type !== kind) return;
      if (!inRange(t.datetime, r)) return;
      var key = t.category_id && map[t.category_id] ? t.category_id : 0;
      map[key].total += round(t.amount_rial);
    });
    var rows = Object.keys(map).map(function (k) { return map[k]; }).filter(function (x) { return x.total > 0; });
    var sum = rows.reduce(function (a, x) { return a + x.total; }, 0);
    rows.forEach(function (x) { x.pct = sum > 0 ? (x.total / sum) * 100 : 0; });
    rows.sort(function (a, b) { return b.total - a.total; });
    return { rows: rows, total: sum };
  }

  function topExpenses(r, n) {
    n = n || 5;
    return listTransactions({ type: "expense", from: r.start, to: r.end, sort: "amount", dir: "desc", limit: n });
  }

  function accountPerformance(r) {
    return listAccounts(true).map(function (acc) {
      var income = 0, expense = 0, transfersIn = 0, transfersOut = 0;
      load(K.tx, []).forEach(function (t) {
        if (!inRange(t.datetime, r)) return;
        var a = round(t.amount_rial);
        if (t.type === "transfer") {
          if (t.account_id === acc.id) transfersOut += a;
          if (t.to_account_id === acc.id) transfersIn += a;
          return;
        }
        if (t.account_id !== acc.id) return;
        if (t.type === "income") income += a;
        else if (t.type === "expense" || t.type === "investment") expense += a;
      });
      return {
        account: acc, balance: accountBalance(acc.id),
        income: income, expense: expense, transfers_in: transfersIn, transfers_out: transfersOut,
        net: income - expense + transfersIn - transfersOut,
      };
    });
  }

  function cashflowSeries(r) {
    var byDay = {};
    load(K.tx, []).forEach(function (t) {
      if (!inRange(t.datetime, r)) return;
      if (t.type === "transfer") return;
      var d = dayOf(t.datetime);
      byDay[d] = byDay[d] || { income: 0, expense: 0, net: 0 };
      if (t.type === "income") { byDay[d].income += round(t.amount_rial); byDay[d].net += round(t.amount_rial); }
      else if (t.type === "expense" || t.type === "investment") { byDay[d].expense += round(t.amount_rial); byDay[d].net -= round(t.amount_rial); }
    });
    return Object.keys(byDay).sort().map(function (d) {
      var j = Jalali.isoToJalali(d + "T00:00:00");
      return { date: d, label: TextFmt.faDigits(j.jd) + "/" + TextFmt.faDigits(j.jm), income: byDay[d].income, expense: byDay[d].expense, net: byDay[d].net };
    });
  }

  /* --------------------------------------------------------- اعلان‌ها ---- */

  function notifications() {
    var out = [];
    var settings = getSettings();
    var now = new Date();

    listBudgets().forEach(function (b) {
      var st = budgetStatus(b, now);
      if (st.pct >= Number(settings.alertDanger || 100)) {
        out.push({
          id: "budget-over-" + b.id, kind: "budget", level: "danger",
          title: "عبور از بودجه", text: "بودجهٔ «" + b.title + "» از سقف گذشته است (" + Math.round(st.pct) + "٪).",
          view: "budgets",
        });
      } else if (st.pct >= Number(settings.alertWarning || 80)) {
        out.push({
          id: "budget-warn-" + b.id, kind: "budget", level: "warn",
          title: "نزدیک شدن به سقف بودجه", text: "بودجهٔ «" + b.title + "» به " + Math.round(st.pct) + "٪ رسیده است.",
          view: "budgets",
        });
      }
    });

    if (settings.remindDebt) {
      listDebts({ openOnly: true }).forEach(function (d) {
        if (!d.due_date) return;
        if (d.overdue) {
          out.push({
            id: "debt-over-" + d.id, kind: "debt", level: "danger",
            title: "سررسید گذشته", text: DEBT_FA[d.kind] + " «" + d.person + "» با ماندهٔ " + TextFmt.fmtMoney(d.balance_rial) + " ریال سررسید شده است.",
            view: "debts",
          });
        } else if (d.days_left !== null && d.days_left <= 7) {
          out.push({
            id: "debt-soon-" + d.id, kind: "debt", level: "warn",
            title: "نزدیک سررسید", text: DEBT_FA[d.kind] + " «" + d.person + "» تا " + TextFmt.faDigits(d.days_left) + " روز دیگر سررسید می‌شود.",
            view: "debts",
          });
        }
      });
    }

    if (settings.remindRecurring) {
      var pend = listPending();
      if (pend.length) {
        out.push({
          id: "recurring-pending", kind: "recurring", level: "warn",
          title: "تراکنش تکرارشوندهٔ در انتظار تأیید",
          text: TextFmt.faDigits(pend.length) + " مورد برای ثبت آماده است.",
          view: "recurring",
        });
      }
      upcomingRecurring(3).forEach(function (u) {
        out.push({
          id: "recurring-soon-" + u.rule.id + "-" + u.due_date, kind: "recurring", level: "info",
          title: "پرداخت تکرارشونده",
          text: "«" + u.rule.title + "» در تاریخ " + Jalali.formatJalali(u.due_date + "T00:00:00", false) + " سررسید می‌شود.",
          view: "recurring",
        });
      });
    }

    listGoals().forEach(function (g) {
      if (g.completed) {
        out.push({
          id: "goal-done-" + g.id, kind: "goal", level: "success",
          title: "هدف تکمیل شد", text: "هدف «" + g.title + "» کامل شد. آفرین!",
          view: "goals",
        });
      }
    });

    // افزایش غیرعادی هزینه: ماه جاری بیش از ۳۰٪ بالاتر از ماه گذشته
    var j = Jalali.jalaliNow();
    var cur = summarize(jalaliMonthRange(j.jy, j.jm));
    var pm = addJMonth(j.jy, j.jm, -1);
    var prev = summarize(jalaliMonthRange(pm.jy, pm.jm));
    if (prev.expense > 0 && cur.expense > prev.expense * 1.3) {
      out.push({
        id: "expense-spike", kind: "analysis", level: "warn",
        title: "افزایش غیرعادی هزینه",
        text: "هزینهٔ این ماه " + TextFmt.fmtPercent(((cur.expense - prev.expense) / prev.expense) * 100, 0) + " بیشتر از ماه گذشته است.",
        view: "reports",
      });
    }

    if (settings.remindLog) {
      var lastTx = listTransactions({ limit: 1 })[0];
      if (lastTx) {
        var diff = daysBetween(dayOf(lastTx.datetime), dayOf(nowIso()));
        if (diff >= 3) {
          out.push({
            id: "log-reminder", kind: "log", level: "info",
            title: "یادآوری ثبت تراکنش",
            text: "از آخرین ثبت شما " + TextFmt.faDigits(diff) + " روز گذشته است.",
            view: "transactions",
          });
        }
      }
    }

    var order = { danger: 0, warn: 1, info: 2, success: 3 };
    return out.sort(function (a, b) { return (order[a.level] || 9) - (order[b.level] || 9); });
  }

  /* --------------------------------------------------------- تنظیمات ---- */

  function getSettings() {
    var s = load(K.settings, null);
    if (!s) s = defaultSettings();
    var d = defaultSettings();
    Object.keys(d).forEach(function (k) { if (s[k] === undefined) s[k] = d[k]; });
    return s;
  }
  function setSettings(o) {
    var s = getSettings();
    Object.keys(o || {}).forEach(function (k) { s[k] = o[k]; });
    save(K.settings, s);
    return s;
  }

  /* ------------------------------------------------------ تاریخچه/بکاپ ---- */

  function audit(action, detail) {
    var rows = load(K.audit, []);
    rows.push({ id: bump("audit"), action: action, detail: String(detail || ""), at: nowIso() });
    if (rows.length > 500) rows = rows.slice(-500);
    save(K.audit, rows);
  }
  function auditLog(limit) {
    var rows = load(K.audit, []).slice().reverse();
    return limit ? rows.slice(0, limit) : rows;
  }

  function exportData() {
    return {
      version: 2,
      exported_at: nowIso(),
      accounts: load(K.accounts, []),
      categories: load(K.categories, {}),
      transactions: load(K.tx, []),
      budgets: load(K.budgets, []),
      goals: load(K.goals, []),
      goalTx: load(K.goalTx, []),
      debts: load(K.debts, []),
      recurring: load(K.recurring, []),
      pending: load(K.pending, []),
      assets: load(K.assets, []),
      fx: load(K.fx, {}),
      settings: load(K.settings, {}),
      audit: load(K.audit, []),
      seq: load(K.seq, {}),
    };
  }

  function importData(data) {
    if (!data || typeof data !== "object") throw new Error("فایل پشتیبان نامعتبر است.");
    if (Array.isArray(data.moves)) {
      // بکاپ نسخهٔ قبلی
      save(K.tx, []);
      save(K.goals, []);
      localStorage.removeItem(P + "migrated");
      save(LEGACY.moves, data.moves || []);
      save(LEGACY.goals, data.goals || []);
      save(LEGACY.seq, data.seq || { moves: 0, goals: 0 });
      init();
      return true;
    }
    if (!Array.isArray(data.transactions)) throw new Error("ساختار فایل پشتیبان شناسایی نشد.");
    save(K.accounts, data.accounts || [{
      id: 1, name: "کیف پول نقد", type: "cash", currency: "IRR",
      initial_rial: 0, note: "", created_at: nowIso(), closed_at: null,
    }]);
    save(K.categories, data.categories && data.categories.income ? data.categories : defaultCategories());
    save(K.tx, data.transactions || []);
    save(K.budgets, data.budgets || []);
    save(K.goals, data.goals || []);
    save(K.goalTx, data.goalTx || []);
    save(K.debts, data.debts || []);
    save(K.recurring, data.recurring || []);
    save(K.pending, data.pending || []);
    save(K.assets, data.assets || []);
    save(K.fx, data.fx && data.fx.rates ? data.fx : { rates: { IRR: 1, USD: 0, EUR: 0, GOLD18: 0 }, history: [] });
    save(K.settings, data.settings || defaultSettings());
    save(K.audit, data.audit || []);
    save(K.seq, data.seq || {});
    save(P + "migrated", nowIso());
    ensureSeq();
    audit("import", "بازیابی نسخهٔ پشتیبان");
    return true;
  }

  function clearData() {
    [K.accounts, K.categories, K.tx, K.budgets, K.goals, K.goalTx, K.debts,
      K.recurring, K.pending, K.assets, K.fx, K.settings, K.audit, K.seq, K.ready].forEach(function (k) {
      localStorage.removeItem(k);
    });
    localStorage.removeItem(P + "migrated");
    // دادهٔ قدیمی هم پاک می‌شود چون کاربر «پاک‌سازی کامل» خواسته است
    localStorage.removeItem(LEGACY.moves);
    localStorage.removeItem(LEGACY.goals);
    localStorage.removeItem(LEGACY.seq);
    init();
    return true;
  }

  /* ----------------------------------------------------------- خروجی ---- */

  global.FinanceCore = {
    TYPE_FA: TYPE_FA, ACCOUNT_FA: ACCOUNT_FA, FREQ_FA: FREQ_FA, DEBT_FA: DEBT_FA, ASSET_FA: ASSET_FA,
    init: init, nowIso: nowIso, dayOf: dayOf, round: round,
    rangePreset: rangePreset, previousRange: previousRange, inRange: inRange,
    jalaliMonthRange: jalaliMonthRange, addJMonth: addJMonth, daysBetween: daysBetween,
    // accounts
    listAccounts: listAccounts, getAccount: getAccount, addAccount: addAccount,
    updateAccount: updateAccount, closeAccount: closeAccount, deleteAccount: deleteAccount,
    accountBalance: accountBalance, totalCash: totalCash, addTransfer: addTransfer,
    // categories
    listCategories: listCategories, getCategory: getCategory, findCategoryAny: findCategoryAny,
    addCategory: addCategory, updateCategory: updateCategory, deleteCategory: deleteCategory,
    categoryTreeIds: categoryTreeIds,
    // transactions
    addTransaction: addTransaction, updateTransaction: updateTransaction,
    deleteTransaction: deleteTransaction, getTransaction: getTransaction, listTransactions: listTransactions,
    // budgets
    listBudgets: listBudgets, addBudget: addBudget, updateBudget: updateBudget,
    deleteBudget: deleteBudget, budgetStatus: budgetStatus, periodRangeAt: periodRangeAt,
    // goals
    listGoals: listGoals, addGoal: addGoal, updateGoal: updateGoal, deleteGoal: deleteGoal,
    goalDeposit: goalDeposit, goalWithdraw: goalWithdraw, goalHistory: goalHistory,
    // debts
    listDebts: listDebts, addDebt: addDebt, updateDebt: updateDebt, deleteDebt: deleteDebt,
    addDebtPayment: addDebtPayment, settleDebt: settleDebt, debtTotals: debtTotals,
    // recurring
    listRecurring: listRecurring, addRecurring: addRecurring, updateRecurring: updateRecurring,
    deleteRecurring: deleteRecurring, runRecurring: runRecurring, listPending: listPending,
    confirmPending: confirmPending, skipPending: skipPending, upcomingRecurring: upcomingRecurring,
    // assets
    listAssets: listAssets, addAsset: addAsset, updateAsset: updateAsset,
    deleteAsset: deleteAsset, updateAssetValue: updateAssetValue, totalAssets: totalAssets,
    goalSavedTotal: goalSavedTotal, netWorth: netWorth,
    // fx
    getFx: getFx, setRate: setRate, convert: convert, rateHistory: rateHistory,
    FX_CATALOG: FX_CATALOG, fxItem: fxItem, liveRate: liveRate,
    applyLiveRates: applyLiveRates, revalueLinkedAssets: revalueLinkedAssets,
    fxToRial: fxToRial, baseCurrency: baseCurrency, toBaseCurrency: toBaseCurrency,
    // stats
    summarize: summarize, compareWithPrevious: compareWithPrevious, monthSeries: monthSeries,
    periodSeries: periodSeries,
    balanceSeries: balanceSeries, categoryBreakdown: categoryBreakdown, topExpenses: topExpenses,
    accountPerformance: accountPerformance, cashflowSeries: cashflowSeries,
    // meta
    notifications: notifications, getSettings: getSettings, setSettings: setSettings,
    audit: audit, auditLog: auditLog, exportData: exportData, importData: importData, clearData: clearData,
  };
})(window);
