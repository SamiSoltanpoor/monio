/* -*- coding: utf-8 -*-
 * brsapi.js — دادهٔ رسمی بورس تهران از BrsApi (TSETMC)
 *
 * این فایل تنها راه «دادهٔ بازار» برای دستیار هوش مصنوعی است و از
 * https://Api.BrsApi.ir می‌خواند. برخلاف سرور MCP، به نصب چیزی نیاز ندارد؛
 * فقط کلید API در js/env.js (کلید BRSAPI_KEY) لازم است.
 *
 * پاسخ‌ها با یک درخواست کامل (AllSymbols) گرفته و ۶۰ ثانیه نگه داشته
 * می‌شوند. از همان داده:
 *   • فهرست صف فروش و صف خرید (بر اساس دفتر سفارش، نه حدس)
 *   • بیشترین رشد/افت، حجم، ارزش و ورود/خروج پول حقیقی
 *   • دادهٔ یک نماد (قیمت، دامنه، حجم، حقیقی/حقوقی، ارزش بازار، P/E)
 *   • شاخص کل و وضعیت بازار (Index.php)
 *
 * «صف فروش» یعنی بهترین سفارش فروش روی کف مجاز است و هیچ سفارش خریدی
 * مقابل آن نیست (qd1 = 0 و po1 = tmin). «صف خرید» برعکس. نمادهای حق تقدم
 * (پایان‌یافته با رقم یا «ح») و ابزارهای بدون دامنهٔ نوسان از فهرست‌ها
 * کنار گذاشته می‌شوند تا جوابِ «کدام سهم» گمراه‌کننده نباشد.
 *
 * خاموش‌کردن: BRSAPI: false در js/env.js
 */
"use strict";

const BrsApi = (() => {
  const env = (typeof window !== "undefined" && window.ENV) || {};
  const BASE = String(env.BRSAPI_URL || "https://Api.BrsApi.ir").replace(/\/+$/, "");
  const PROXY = String(env.BRSAPI_PROXY_URL || "http://127.0.0.1:8010").replace(/\/+$/, "");
  const KEY = String(env.BRSAPI_KEY || "").trim();
  const TTL_MS = 60 * 1000;
  const TIMEOUT_MS = 15000;
  const DIRECT_TIMEOUT_MS = 10000;
  /* بعضی مرورگرها را فایروال BrsApi می‌بندد؛ پل محلی (tools/brsapi-proxy.py)
   * جایگزین می‌شود. بعد از یک بار موفقیت، همان مسیر نگه داشته می‌شود. */
  let mode = "auto";   // auto | direct | proxy

  let allCache = { at: 0, rows: null, promise: null };
  let indexCache = { at: 0, data: null, promise: null };

  function enabled() {
    return env.BRSAPI !== false && !!KEY;
  }

  /* ------------------------------------------------------------ شبکه ---- */

  async function getJson(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) throw new Error("BrsApi HTTP " + res.status);
      const data = await res.json();
      if (!data) throw new Error("BrsApi: پاسخ خالی");
      return data;
    } catch (e) {
      if (e && e.name === "AbortError") throw new Error("مهلت اتصال به BrsApi تمام شد.");
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** یک مسیر API را اول مستقیم و در صورت خطا از پل محلی می‌خواند. */
  async function requestData(path, type) {
    const qs = "?key=" + encodeURIComponent(KEY) + "&type=" + (type || 1);
    const errors = [];
    if (mode !== "proxy") {
      try {
        const data = await getJson(BASE + "/Tsetmc/" + path + ".php" + qs, DIRECT_TIMEOUT_MS);
        mode = "direct";
        return data;
      } catch (e) { errors.push(e); }
    }
    if (PROXY) {
      try {
        const data = await getJson(PROXY + "/Tsetmc/" + path + ".php" + qs, TIMEOUT_MS + 10000);
        mode = "proxy";
        return data;
      } catch (e) { errors.push(e); }
    }
    throw new Error("BrsApi در دسترس نیست" + (errors.length ? " (" + errors.map((e) => e.message).join(" / ") + ")" : ""));
  }

  /** تابلو کامل همهٔ نمادهای سهام/صندوق/فرابورس (حدود ۱.۵ مگابایت) */
  async function allSymbols(force) {
    if (!enabled()) throw new Error("کلید BrsApi در js/env.js تنظیم نشده است.");
    const now = Date.now();
    if (!force && allCache.rows && (now - allCache.at) < TTL_MS) return allCache.rows;
    if (!force && allCache.promise) return allCache.promise;
    allCache.promise = (async () => {
      const data = await requestData("AllSymbols", 1);
      if (!Array.isArray(data) || !data.length) throw new Error("BrsApi: ساختار تابلو نامعتبر است.");
      allCache = { at: Date.now(), rows: data, promise: null };
      return data;
    })();
    try {
      return await allCache.promise;
    } catch (e) {
      allCache.promise = null;
      throw e;
    }
  }

  /** شاخص کل بورس + تاریخ/ساعت و وضعیت بازار */
  async function marketSnapshot(force) {
    if (!enabled()) throw new Error("کلید BrsApi در js/env.js تنظیم نشده است.");
    const now = Date.now();
    if (!force && indexCache.data && (now - indexCache.at) < TTL_MS) return indexCache.data;
    if (!force && indexCache.promise) return indexCache.promise;
    indexCache.promise = (async () => {
      const data = await requestData("Index", 1);
      if (!data || data.index === undefined) throw new Error("BrsApi: دادهٔ شاخص نامعتبر است.");
      indexCache = { at: Date.now(), data: data, promise: null };
      return data;
    })();
    try {
      return await indexCache.promise;
    } catch (e) {
      indexCache.promise = null;
      throw e;
    }
  }

  /* ------------------------------------------------------ ابزار عددی ---- */

  function num(v) {
    const x = Number(v);
    return isFinite(x) ? x : 0;
  }

  function fa(s) {
    try { return window.TextFmt ? TextFmt.faDigits(String(s)) : String(s); }
    catch (e) { return String(s); }
  }

  function fmtNum(v) {
    return fa(num(v).toLocaleString("en-US"));
  }

  function pct(v) {
    const x = Number(v);
    if (!isFinite(x)) return "—";
    return fa((x >= 0 ? "+" : "") + x.toFixed(2) + "٪");
  }

  function faDate(s) {
    const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? fa(m[1] + "/" + m[2] + "/" + m[3]) : fa(String(s || ""));
  }

  function stamp(snap) {
    if (!snap) return "آخرین دادهٔ دریافتی بازار";
    const parts = [];
    if (snap.date) parts.push("تاریخ " + faDate(snap.date));
    if (snap.time) parts.push("ساعت " + fa(snap.time));
    if (snap.state) parts.push("وضعیت بازار: " + snap.state);
    return parts.length ? parts.join("، ") : "آخرین دادهٔ دریافتی بازار";
  }

  /* -------------------------------------------------- نرمال‌سازی متن ---- */

  function norm(s) {
    return String(s == null ? "" : s)
      .replace(/[\u064A\u0649]/g, "ی")
      .replace(/\u0643/g, "ک")
      .replace(/[\u200c\u200e\u200f]/g, " ")
      .replace(/[()\[\]{}«»"'’\-–—،,.:;؟?!%٪]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const STOP = new Set([
    "قیمت", "سهام", "سهم", "نماد", "بورس", "فرابورس", "بازار", "شاخص", "شرکت",
    "امروز", "دیروز", "الان", "وضعیت", "چقدر", "چند", "چیه", "چیست", "چی",
    "تحلیل", "صف", "خرید", "فروش", "حجم", "ارزش", "معاملات", "حقیقی", "حقوقی",
    "رشد", "افت", "سود", "زیان", "کدام", "کدوم", "بیشترین", "کمترین", "بوده",
    "است", "هست", "را", "در", "به", "از", "برای", "و", "یا", "با", "که", "این",
    "آن", "چه", "یک", "هم", "تا", "روی", "چطور", "چگونه", "بده", "بگو",
    "سلام", "درود", "حالت", "چطوری", "خوبی", "ممنون", "مرسی", "لطفا",
    "ببخشید", "کمک", "خوب", "بد", "بیشتر", "کمتر",
  ]);

  function isRightIssue(row) {
    const s = String((row && row.l18) || "");
    return /[0-9۰-۹]$/.test(s) || /ح$/.test(s);
  }

  /** نمادهای قابل استناد در رتبه‌بندی: سهم/صندوق با دامنهٔ نوسان عادی */
  function tradable(row) {
    if (!row || isRightIssue(row)) return false;
    const tmin = num(row.tmin), tmax = num(row.tmax), pl = num(row.pl), py = num(row.py);
    if (!(tmin > 0 && tmax > tmin && pl > 1 && py > 0)) return false;
    if (tmax >= 10000000) return false;                         // ابزار بدون دامنه
    if (/بار\s*پایه/.test(String(row.l30 || ""))) return false;  // بار پایه (برق)
    return true;
  }

  /* ------------------------------------------------ صف خرید و فروش ---- */

  /**
   * صف را از دفتر سفارش تشخیص می‌دهد.
   * @returns {"buy"|"sell"|null}
   */
  function queueSide(row) {
    if (!tradable(row)) return null;
    const tmin = num(row.tmin), tmax = num(row.tmax);
    const qd1 = num(row.qd1), qo1 = num(row.qo1);
    if (qo1 > 0 && qd1 === 0 && num(row.po1) === tmin) return "sell";
    if (qd1 > 0 && qo1 === 0 && num(row.pd1) === tmax) return "buy";
    return null;
  }

  function queueVolume(row, side) {
    let sum = 0;
    const p = side === "sell" ? "qo" : "qd";
    for (let i = 1; i <= 5; i++) sum += num(row[p + i]);
    return sum;
  }

  /* --------------------------------------------------- تشخیص پرسش ---- */

  /**
   * نوع رتبه‌بندی بازار از متن پرسش. فقط وقتی رتبه‌بندی است که نشانهٔ
   * «کدام/بیشترین/فهرست» یا بازهٔ زمانی داشته باشد؛ «صف خرید چیست؟»
   * تعریف است و نباید رتبه‌بندی حساب شود.
   */
  function rankingKind(q) {
    const s = norm(q);
    const list = /(بیشترین|بیش ترین|کدام|کدوم|کدوما|چه (شرکت|نماد|سهم|سهمی)|فهرست|لیست|رتبه|برترین|پرسودترین|پرزیان)/.test(s);
    const now = /(امروز|الان|همین حالا|این لحظه|بازار|آخرین)/.test(s);

    if (/صف خرید/.test(s) && (list || now)) return "buy_queue";
    if (/صف فروش/.test(s) && (list || now)) return "sell_queue";
    if (/(پرسودترین|بیشترین (رشد|سود|بازده|افزایش))/.test(s)) return "gainers";
    if (/(پرزیان ترین|پرزیانترین|بیشترین (افت|ضرر|زیان|کاهش))/.test(s)) return "losers";
    if (/بیشترین حجم/.test(s)) return "volume";
    if (/بیشترین ارزش/.test(s)) return "value";
    if (/ورود پول حقیقی/.test(s)) return "real_inflow";
    if (/خروج پول حقیقی/.test(s)) return "real_outflow";
    return null;
  }

  const MARKET_HINT = /(بورس|سهام|سهم|نماد|شرکت|شاخص|فرابورس|بازار|صف|معامل|قیمت|ارزش|حقیقی|حقوقی|کدال|پی به ای|eps|سود|زیان|رشد|افت|حجم|طلا|دلار|ارز|سکه|تحلیل|بخرم|بفروشم|بخریم|بفروشیم|نگه دارم|چطوره|خوبه|ارزنده|حباب|پرتفوی|پورتفوی)/i;

  /* ----------------------------------------------------- جست‌وجوی نماد ---- */

  /** نماد مرتبط با پرسش را از تابلو پیدا می‌کند (نام نماد یا نام شرکت). */
  async function findSymbol(question) {
    const rows = await allSymbols();
    const qn = " " + norm(question) + " ";
    const tokens = norm(question).split(" ").filter((t) => t.length >= 2 && !STOP.has(t));
    if (!tokens.length) return null;

    let best = null, bestScore = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.l18) continue;
      const sym = norm(r.l18);
      const name = norm(r.l30);
      let score = 0;
      /* نام کامل شرکت بر تک‌واژهٔ مشترک مقدم است: «بانک ملت» باید وبملت را
       * بدهد، نه نماد «ملت» (بیمه ملت) را. */
      if (name.length >= 3 && qn.indexOf(" " + name + " ") >= 0) score = 200;
      else if (tokens.indexOf(sym) >= 0) score = 180;
      else {
        let hits = 0;
        for (let t = 0; t < tokens.length; t++) {
          if (tokens[t].length >= 3 && name.indexOf(tokens[t]) >= 0) hits++;
        }
        if (hits) score = 40 + hits * 10;
      }
      if (isRightIssue(r)) score -= 30;
      if (score > bestScore) { bestScore = score; best = r; }
    }
    return bestScore >= 20 ? best : null;
  }

  /**
   * نمادی که پرسش دقیقاً به آن اشاره دارد؛ برای پرسش‌های ترکیبی مثل
   * «ثغرب صف فروشه؟» تا جای فهرست کل بازار، همان نماد جواب بگیرد.
   * فقط تطبیق کامل نماد یا نام کامل شرکت پذیرفته می‌شود (نه تشابه جزیی).
   */
  async function namedSymbol(question) {
    const rows = await allSymbols();
    const qn = " " + norm(question) + " ";
    const tokens = norm(question).split(" ").filter((t) => t.length >= 2);
    let byName = null, byNameLen = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.l18) continue;
      if (tokens.indexOf(norm(r.l18)) >= 0) return r;
      const name = norm(r.l30);
      /* اگر چند نام در متن باشد، کامل‌ترین (طولانی‌ترین) نام برنده است:
       * «سرمایه گذاری مسکن شمالغرب» باید ثغرب را بدهد، نه ثمسکن را. */
      if (name.length >= 5 && name.length > byNameLen && qn.indexOf(" " + name + " ") >= 0) {
        byName = r; byNameLen = name.length;
      }
    }
    return byName;
  }

  /** پاسخ یک‌نمادی: قیمت و وضعیت صف همین نماد، نه فهرست کل بازار. */
  function symbolQueueText(row, snap) {
    const lines = ["🔎 " + row.l18 + " (" + row.l30 + ") — " + stamp(snap)];
    lines.push("آخرین قیمت " + fmtNum(row.pl) + " ریال، تغییر " + pct(row.plp) +
      "، حجم معاملات " + fmtNum(row.tvol) + " سهم" +
      (num(row.tval) ? "، ارزش " + fmtNum(row.tval) + " ریال" : ""));
    lines.push(queueStatusText(row) + ".");
    return lines.join("\n");
  }

  /* -------------------------------------------------------- رتبه‌بندی ---- */

  async function ranked(kind, limit) {
    const rows = await allSymbols();
    const N = limit || 10;

    if (kind === "sell_queue" || kind === "buy_queue") {
      const side = kind === "buy_queue" ? "buy" : "sell";
      const hits = [];
      for (let i = 0; i < rows.length; i++) {
        if (queueSide(rows[i]) === side) hits.push({ row: rows[i], q: queueVolume(rows[i], side) });
      }
      hits.sort((a, b) => b.q - a.q);
      return { kind: kind, side: side, total: hits.length, items: hits.slice(0, N) };
    }

    let pool = rows.filter(tradable);
    if (kind === "gainers") {
      pool = pool.filter((r) => num(r.plp) > 0).sort((a, b) => num(b.plp) - num(a.plp));
    } else if (kind === "losers") {
      pool = pool.filter((r) => num(r.plp) < 0).sort((a, b) => num(a.plp) - num(b.plp));
    } else if (kind === "volume") {
      pool = pool.sort((a, b) => num(b.tvol) - num(a.tvol));
    } else if (kind === "value") {
      pool = pool.sort((a, b) => num(b.tval) - num(a.tval));
    } else if (kind === "real_inflow" || kind === "real_outflow") {
      const net = (r) => num(r.Buy_I_Volume) - num(r.Sell_I_Volume);
      pool = kind === "real_inflow"
        ? pool.filter((r) => net(r) > 0).sort((a, b) => net(b) - net(a))
        : pool.filter((r) => net(r) < 0).sort((a, b) => net(a) - net(b));
    }
    return { kind: kind, total: pool.length, items: pool.slice(0, N).map((r) => ({ row: r, q: 0 })) };
  }

  async function queueBlock(side, snap, limit) {
    const data = await ranked(side === "buy" ? "buy_queue" : "sell_queue", limit || 10);
    const label = side === "buy" ? "صف خرید" : "صف فروش";
    const lines = [(side === "buy" ? "🔺 نمادهای " : "🔻 نمادهای ") + label + " — " + stamp(snap)];
    if (!data.total) {
      lines.push("در آخرین دادهٔ بازار هیچ نمادی در " + label + " نیست.");
      return lines.join("\n");
    }
    lines.push("در آخرین دادهٔ بازار " + fa(data.total) + " نماد در " + label + " هستند" +
      (data.total > data.items.length ? "؛ بزرگ‌ترین صف‌ها:" : ":"));
    data.items.forEach(function (it, i) {
      const r = it.row;
      const queuePrice = side === "buy" ? r.pd1 : r.po1;
      lines.push(
        fa(i + 1) + ". " + r.l18 + " (" + r.l30 + ") — " +
        "حجم صف " + fmtNum(it.q) + " سهم روی " + fmtNum(queuePrice) + " ریال، " +
        "آخرین قیمت " + fmtNum(r.pl) + " ریال، تغییر " + pct(r.plp)
      );
    });
    return lines.join("\n");
  }

  /**
   * پاسخ آمادهٔ فارسی برای پرسش‌های رتبه‌بندی بازار (بدون دخالت مدل،
   * تا هیچ عددی جابه‌جا یا ساختگی نشود). برای پرسش بی‌ربط null می‌دهد.
   */
  async function answerText(question) {
    if (!enabled()) return null;
    const kind = rankingKind(question);
    const sQ = norm(question);
    const asksQueue = /صف (خرید|فروش)/.test(sQ);
    /* پرسش تعریفی («صف فروش چیست؟») جواب آمادهٔ بازار نمی‌گیرد. */
    const definition = /(چیست|یعنی|چه معنی|تعریف|چطور کار می‌کند)/.test(sQ);
    if (!kind && !(asksQueue && !definition)) return null;

    let snap = null;
    try { snap = await marketSnapshot(); } catch (e) { snap = null; }

    /* پرسش نامدار: «ثغرب صف فروشه؟» جواب همان نماد را می‌گیرد، نه فهرست بازار. */
    if (asksQueue && !definition) {
      const hit = await namedSymbol(question);
      if (hit) return symbolQueueText(hit, snap);
      if (!kind) return null;
    }

    if (kind === "sell_queue" || kind === "buy_queue") {
      const s = sQ;
      const blocks = [];
      if (/صف خرید/.test(s)) blocks.push(await queueBlock("buy", snap, 10));
      if (/صف فروش/.test(s)) blocks.push(await queueBlock("sell", snap, 10));
      return blocks.join("\n\n");
    }

    const data = await ranked(kind, 10);
    const lines = [];

    if (kind === "gainers" || kind === "losers") {
      const up = kind === "gainers";
      lines.push((up ? "📈 بیشترین رشد" : "📉 بیشترین افت") + " — " + stamp(snap));
      if (!data.total) return lines[0] + "\nدر آخرین دادهٔ بازار نمادی با این وضعیت پیدا نشد.";
      data.items.forEach(function (it, i) {
        const r = it.row;
        lines.push(fa(i + 1) + ". " + r.l18 + " (" + r.l30 + ") — قیمت " + fmtNum(r.pl) +
          " ریال، تغییر " + pct(r.plp) + "، حجم " + fmtNum(r.tvol) + " سهم");
      });
      return lines.join("\n");
    }

    if (kind === "volume" || kind === "value") {
      const byValue = kind === "value";
      lines.push((byValue ? "💰 بیشترین ارزش معاملات" : "📊 بیشترین حجم معاملات") + " — " + stamp(snap));
      if (!data.total) return lines[0] + "\nداده‌ای برای این فهرست پیدا نشد.";
      data.items.forEach(function (it, i) {
        const r = it.row;
        lines.push(fa(i + 1) + ". " + r.l18 + " (" + r.l30 + ") — " +
          (byValue ? "ارزش " + fmtNum(r.tval) + " ریال" : "حجم " + fmtNum(r.tvol) + " سهم") +
          "، قیمت " + fmtNum(r.pl) + " ریال، تغییر " + pct(r.plp));
      });
      return lines.join("\n");
    }

    if (kind === "real_inflow" || kind === "real_outflow") {
      const inflow = kind === "real_inflow";
      lines.push((inflow ? "🟢 بیشترین ورود پول حقیقی" : "🔴 بیشترین خروج پول حقیقی") + " — " + stamp(snap));
      if (!data.total) return lines[0] + "\nداده‌ای برای این فهرست پیدا نشد.";
      data.items.forEach(function (it, i) {
        const r = it.row;
        const net = num(r.Buy_I_Volume) - num(r.Sell_I_Volume);
        lines.push(fa(i + 1) + ". " + r.l18 + " (" + r.l30 + ") — خالص " +
          (inflow ? "خرید" : "فروش") + " حقیقی " + fmtNum(Math.abs(net)) + " سهم، قیمت " +
          fmtNum(r.pl) + " ریال، تغییر " + pct(r.plp));
      });
      return lines.join("\n");
    }
    return null;
  }

  /* ------------------------------------------------------- یک نماد ---- */

  function queueStatusText(row) {
    if (isRightIssue(row)) return "حق تقدم است و در فهرست صف خرید/فروش سهام نیامده";
    if (num(row.tmax) >= 10000000 || /بار\s*پایه/.test(String(row.l30 || ""))) {
      return "ابزار بدون دامنهٔ نوسان است و در فهرست صف‌ها نیامده";
    }
    const side = queueSide(row);
    if (side === "sell") return "در صف فروش روی کف مجاز با " + fmtNum(queueVolume(row, "sell")) + " سهم";
    if (side === "buy") return "در صف خرید روی سقف مجاز با " + fmtNum(queueVolume(row, "buy")) + " سهم";
    return "در این لحظه صف خرید یا فروش کامل ندارد";
  }

  function symbolFacts(row) {
    const lines = [
      "نماد " + row.l18 + " — " + (row.l30 || "") + (row.cs ? "، صنعت: " + row.cs : ""),
      "آخرین قیمت: " + fmtNum(row.pl) + " ریال؛ قیمت پایانی: " + fmtNum(row.pc) +
        " ریال؛ تغییر آخرین قیمت: " + pct(row.plp),
      "کف/سقف مجاز: " + fmtNum(row.tmin) + " / " + fmtNum(row.tmax) +
        " ریال؛ کمترین/بیشترین امروز: " + fmtNum(row.pmin) + " / " + fmtNum(row.pmax),
      "حجم معاملات: " + fmtNum(row.tvol) + " سهم؛ ارزش معاملات: " + fmtNum(row.tval) +
        " ریال؛ تعداد معاملات: " + fmtNum(row.tno),
      "ارزش بازار: " + fmtNum(row.mv) + " ریال؛ P/E: " +
        (row.pe == null ? "—" : fmtNum(row.pe)) + "؛ EPS: " +
        (row.eps == null ? "—" : fmtNum(row.eps) + " ریال"),
      "حقیقی: خرید " + fmtNum(row.Buy_I_Volume) + " / فروش " + fmtNum(row.Sell_I_Volume) +
        " سهم؛ حقوقی: خرید " + fmtNum(row.Buy_N_Volume) + " / فروش " + fmtNum(row.Sell_N_Volume) + " سهم",
      "بهترین تقاضا: " + fmtNum(row.qd1) + " سهم در " + fmtNum(row.pd1) +
        " ریال؛ بهترین عرضه: " + fmtNum(row.qo1) + " سهم در " + fmtNum(row.po1) + " ریال",
      "وضعیت: " + queueStatusText(row),
    ];
    return lines.join("\n");
  }

  /** قیمت یک نماد برای مسیر پاسخ سریع (هم‌ساخت با خروجی Net.stockQuote) */
  async function quote(phrase) {
    const row = await findSymbol(phrase);
    if (!row || num(row.pl) <= 0) return null;
    return {
      name: row.l30 || "",
      symbol: row.l18 || "",
      price_toman: Math.round(num(row.pl) / 10),
      change_pct: num(row.plp),
      market_cap_th: num(row.mv) ? Math.round(num(row.mv) / 10 / 1e12) : null,
    };
  }

  /* -------------------------------------------------- داده برای مدل ---- */

  function marketFacts(snap) {
    if (!snap) return "";
    const idx = num(snap.index);
    const chg = num(snap.index_change);
    const p = (idx - chg) !== 0 ? (chg / (idx - chg)) * 100 : 0;
    return [
      "شاخص کل بورس تهران: " + fmtNum(idx) + " واحد (تغییر " + fmtNum(chg) + " واحد، " + pct(p) + ")",
      snap.index_equalWeight !== undefined
        ? "شاخص هم‌وزن: " + fmtNum(snap.index_equalWeight) + " واحد (تغییر " + fmtNum(snap.index_equalWeight_change) + ")"
        : "",
      "ارزش معاملات بازار: " + fmtNum(snap.tval) + " ریال؛ حجم: " + fmtNum(snap.tvol) + " سهم",
    ].filter(Boolean).join("\n");
  }

  /**
   * متن «دادهٔ تأییدشده» برای تزریق به دستور سیستمی مدل. فقط چیزی
   * برمی‌گرداند که واقعاً از BrsApi آمده باشد.
   */
  async function factsFor(question) {
    if (!enabled()) return "";
    const q = String(question || "").trim();
    if (!q || !MARKET_HINT.test(q)) return "";

    let snap = null;
    try { snap = await marketSnapshot(); } catch (e) { snap = null; }

    const parts = [];
    let row = null;
    // پرسش‌های ارز/طلا به مسیر خودشان می‌روند؛ نماد بورسی حدس نزنیم.
    const rates = typeof Net !== "undefined" && Net.TGJU_KEYWORDS &&
      Net.TGJU_KEYWORDS.some(([words]) => words.some((w) => q.indexOf(w) >= 0));
    if (!rates) {
      try { row = await findSymbol(q); } catch (e) { row = null; }
    }
    if (row) parts.push(symbolFacts(row));

    const kind = rankingKind(q);
    if (kind) {
      try {
        const t = await answerText(q);
        if (t) parts.push(t);
      } catch (e) { /* اگر نشد، بقیهٔ داده‌ها می‌مانند */ }
    } else if (!row && /(شاخص|بازار|بورس|فرابورس|حجم معاملات|ارزش معاملات)/.test(q) && snap) {
      parts.push(marketFacts(snap));
    }

    if (!parts.length) return "";
    return "دادهٔ زندهٔ رسمی بورس تهران از BrsApi (منبع TSETMC؛ همهٔ قیمت‌ها و مبالغ به ریال). " +
      stamp(snap) + ".\n" + parts.join("\n\n") +
      "\n\nقاعده: نام نماد، قیمت، حجم صف و درصد تغییر را فقط از همین داده نقل کن؛ " +
      "هیچ عددی که اینجا نیست نساز.";
  }

  async function status() {
    if (!enabled()) return { ok: false, message: "کلید BrsApi در js/env.js تنظیم نشده است." };
    try {
      const rows = await allSymbols(true);
      return { ok: true, message: "اتصال به BrsApi برقرار است (" + rows.length + " نماد)." };
    } catch (e) {
      return { ok: false, message: (e && e.message) || "اتصال برقرار نشد." };
    }
  }

  return {
    enabled: enabled,
    rankingKind: rankingKind,
    answerText: answerText,
    factsFor: factsFor,
    quote: quote,
    findSymbol: findSymbol,
    allSymbols: allSymbols,
    marketSnapshot: marketSnapshot,
    queueSide: queueSide,
    queueVolume: queueVolume,
    status: status,
  };
})();
