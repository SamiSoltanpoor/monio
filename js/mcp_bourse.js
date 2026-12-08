/* -*- coding: utf-8 -*-
 * mcp_bourse.js — پل مونیو به سرور MCP بورس ایران
 *
 * سرور متن‌باز iran-bourse-mcp (github.com/msmahdinejad/iran-bourse-mcp) دادهٔ
 * رسمی بورس تهران (TSETMC)، فرابورس و کدال را به‌صورت ابزارهای MCP می‌دهد:
 * قیمت لحظه‌ای، عمق بازار، ریز معاملات، حقیقی/حقوقی، سهام‌داران عمده،
 * صورت‌های مالی، اطلاعیه‌های کدال، شاخص‌ها، صندوق‌ها و اوراق.
 *
 * این فایل یک «کلاینت MCP» کوچک روی Streamable HTTP است و از مرورگر با
 * fetch کار می‌کند. همهٔ ابزارهای آن سرور فقط خواندنی‌اند (هیچ سفارش خریدی
 * ثبت نمی‌شود) و نیازی به کلید API ندارند.
 *
 * ترتیب کار:
 *   ۱) initialize  → گرفتن Mcp-Session-Id
 *   ۲) notifications/initialized
 *   ۳) tools/call  → گرفتن دادهٔ JSON
 *
 * تنظیم در js/env.js:
 *   MCP_BOURSE_URL   آدرس کلاینت (پیش‌فرض http://127.0.0.1:8001/mcp)
 *   MCP_BOURSE       false یعنی این پل خاموش باشد
 *
 * چرا ۸۰۰۱ و نه ۸۰۰۰؟ سرور MCP هدر CORS نمی‌فرستد و مرورگر نمی‌تواند مستقیم
 * به آن وصل شود؛ ابزار tools/mcp-proxy.py همان درخواست‌ها را به سرور محلی
 * ۸۰۰۰ می‌رساند و هدرهای CORS را اضافه می‌کند.
 */
"use strict";

const McpBourse = (() => {
  const env = (typeof window !== "undefined" && window.ENV) || {};
  const DEFAULT_URL = "http://127.0.0.1:8001/mcp";
  const PROTOCOL = "2025-06-18";
  const TIMEOUT_MS = 9000;
  const COOLDOWN_MS = 180000;   // پس از خطای ابزار، ۳ دقیقه دوباره تلاش نکنیم

  let url = String(env.MCP_BOURSE_URL || DEFAULT_URL).trim();
  let sessionId = null;
  let nextId = 1;
  let initPromise = null;
  let downUntil = 0;          // پس از خطای شبکه، چند ثانیه دوباره تلاش نکنیم
  let lastError = "";
  const DOWN_KEY = "monio.mcp.down";

  /* خاموش‌بودن سرور را بین بارگذاری‌های صفحه هم به یاد می‌سپاریم تا هر بازدید
   * دوباره چند ثانیه منتظر مهلت شبکه نماند. */
  (function restoreCooldown() {
    try {
      const at = Number(sessionStorage.getItem(DOWN_KEY) || 0);
      if (at && at > Date.now()) downUntil = at;
    } catch (e) { /* بدون حافظه هم کار می‌کند */ }
  })();

  function cooldown() {
    downUntil = Date.now() + COOLDOWN_MS;
    try { sessionStorage.setItem(DOWN_KEY, String(downUntil)); } catch (e) { /* ignore */ }
  }

  function enabled() {
    if (env.MCP_BOURSE === false) return false;
    return !!url;
  }

  function setUrl(u) { url = String(u || "").trim(); sessionId = null; initPromise = null; downUntil = 0; }

  /* ------------------------------------------------------ درخواست HTTP ---- */

  /** بدنهٔ SSE را به آخرین پیام JSON با شناسهٔ خواسته‌شده تبدیل می‌کند */
  function parseSse(text, id) {
    const chunks = String(text || "").split(/\r?\n\r?\n/);
    let fallback = null;
    for (const chunk of chunks) {
      const data = chunk
        .split(/\r?\n/)
        .filter((l) => l.indexOf("data:") === 0)
        .map((l) => l.slice(5).trim())
        .join("");
      if (!data) continue;
      let msg;
      try { msg = JSON.parse(data); } catch (e) { continue; }
      if (msg && msg.id === id) return msg;
      if (msg && (msg.result || msg.error)) fallback = msg;
    }
    return fallback;
  }

  async function post(payload, opts) {
    opts = opts || {};
    const headers = {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    if (opts.protocol) headers["MCP-Protocol-Version"] = PROTOCOL;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || TIMEOUT_MS);
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload),
        signal: ctrl.signal,
        cache: "no-store",
      });
    } catch (e) {
      cooldown();
      lastError = e && e.name === "AbortError" ? "مهلت اتصال به سرور MCP تمام شد." : "اتصال به سرور MCP برقرار نشد.";
      throw new Error(lastError);
    } finally {
      clearTimeout(timer);
    }

    const sid = res.headers.get("mcp-session-id");
    if (sid) sessionId = sid;

    if (res.status === 202 || res.status === 204) return null;
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 404 || res.status === 400) sessionId = null;   // نشست منقضی شده
      throw new Error("MCP HTTP " + res.status + (body ? " — " + body.slice(0, 160) : ""));
    }

    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    if (ctype.indexOf("text/event-stream") >= 0) {
      return parseSse(await res.text(), payload && payload.id);
    }
    const raw = await res.text();
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return parseSse(raw, payload && payload.id); }
  }

  /* --------------------------------------------------------- دست‌دهی ---- */

  function initialize(force) {
    if (!enabled()) return Promise.reject(new Error("پل MCP خاموش است."));
    if (initPromise && !force) return initPromise;
    initPromise = (async () => {
      sessionId = null;
      const res = await post({
        jsonrpc: "2.0",
        id: nextId++,
        method: "initialize",
        params: {
          protocolVersion: PROTOCOL,
          capabilities: {},
          clientInfo: { name: "monio-web", version: "1.0.0" },
        },
      }, { protocol: false });
      if (res && res.error) throw new Error("MCP: " + (res.error.message || "خطای دست‌دهی"));
      // اعلان آماده‌بودن (پاسخی ندارد)
      await post({ jsonrpc: "2.0", method: "notifications/initialized" }).catch(() => null);
      return true;
    })().catch((e) => {
      initPromise = null;
      sessionId = null;
      throw e;
    });
    return initPromise;
  }

  /* ------------------------------------------------------ فراخوان ابزار ---- */

  /** محتوای متنی نتیجهٔ ابزار را برمی‌گرداند (متن خام، معمولاً JSON) */
  function resultText(result) {
    if (!result) return "";
    if (typeof result === "string") return result;
    if (Array.isArray(result.content)) {
      return result.content.map((c) => (c && (c.text || c.data || "")) || "").join("\n").trim();
    }
    if (result.structuredContent) return JSON.stringify(result.structuredContent);
    return JSON.stringify(result);
  }

  /**
   * یک ابزار سرور را صدا می‌زند و JSON برگشتی را می‌دهد.
   * @param {string} name نام ابزار، مثل quote یا symbol_overview
   * @param {object} args آرگومان‌ها، مثل { symbol: "فولاد" }
   */
  async function tool(name, args) {
    if (!enabled()) throw new Error("پل MCP خاموش است.");
    if (Date.now() < downUntil) throw new Error(lastError || "سرور MCP در دسترس نیست.");
    await initialize();
    let res = await post({
      jsonrpc: "2.0",
      id: nextId++,
      method: "tools/call",
      params: { name: name, arguments: args || {} },
    }, { protocol: true });

    if (res && res.error && /session|initiali[sz]e/i.test(String(res.error.message || ""))) {
      await initialize(true);
      res = await post({
        jsonrpc: "2.0",
        id: nextId++,
        method: "tools/call",
        params: { name: name, arguments: args || {} },
      }, { protocol: true });
    }
    if (!res) throw new Error("پاسخ خالی از سرور MCP.");
    if (res.error) {
      cooldown();
      throw new Error(res.error.message || "خطای ابزار MCP");
    }
    const text = resultText(res.result);
    /* ابزارهای این سرور خطای منبع را به‌صورت متن برمی‌گردانند (isError)؛
     * این متن نباید به مدل برود، وگرنه جایش داده حساب می‌شود. */
    if ((res.result && res.result.isError) || /^Error executing tool/i.test(String(text))) {
      cooldown();
      lastError = "منبع دادهٔ بورس در دسترس نیست.";
      throw new Error(lastError);
    }
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return text; }
  }

  /* ------------------------------------------- قالب‌بندی برای مدل و کاربر ---- */

  const FA_NUM = (n) => {
    const v = Number(n);
    if (!isFinite(v)) return String(n);
    try { return v.toLocaleString("fa-IR", { maximumFractionDigits: 2 }); }
    catch (e) { return String(v); }
  };

  /** جست‌وجوی کلید در ساختار تودرتو (نام فیلدهای TSETMC کوتاه و متفاوت است) */
  function deepFind(obj, names, depth) {
    if (!obj || typeof obj !== "object" || (depth || 0) > 3) return undefined;
    for (const n of names) {
      if (obj[n] !== undefined && obj[n] !== null && obj[n] !== "") return obj[n];
    }
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (v && typeof v === "object") {
        const hit = deepFind(v, names, (depth || 0) + 1);
        if (hit !== undefined) return hit;
      }
    }
    return undefined;
  }

  function clip(text, max) {
    const s = String(text == null ? "" : text);
    return s.length > (max || 1800) ? s.slice(0, max || 1800) + "…" : s;
  }

  /**
   * متن «دادهٔ تأییدشده» برای تزریق به دستور سیستمی مدل.
   * فقط وقتی چیزی برگرداند که سرور MCP واقعاً پاسخ داده باشد.
   */
  async function factsFor(question) {
    if (!enabled() || Date.now() < downUntil) return "";
    const q = String(question || "");
    if (!q.trim()) return "";

    const wantsMarket = ["شاخص", "بازار", "بورس", "فرابورس", "حجم معاملات", "ارزش معاملات",
      "نمای کلی", "وضعیت بازار"].some((k) => q.includes(k));
    const wantsSymbol = ["نماد", "سهام", "سهم", "قیمت", "ارزش بازار", "صورت مالی", "کدال",
      "سهامدار", "سود هر سهم", "p/e", "پی بر ای", "صف", "عمق بازار", "حقیقی", "حقوقی",
      "تحلیل", "چند", "چقدر"].some((k) => q.toLowerCase().includes(k));

    const parts = [];
    let used = false;

    /* رتبه‌بندی‌های کل بازار (صف خرید/فروش، بیشترین رشد و افت، حجم و ورود پول)
     * با ابزار top_movers خوانده می‌شوند؛ این‌ها فقط برای «یک نماد» نیستند. */
    const ranking = rankingKind(q);
    if (ranking) {
      try {
        const top = await tool("top_movers", { kind: ranking, limit: 10 });
        if (top) {
          parts.push("ابزار top_movers با kind=" + ranking + " (کل بازار، رتبه‌بندی رسمی):\n" +
            clip(JSON.stringify(top), 3000));
          used = true;
        }
      } catch (e) { /* سرور در دسترس نیست؛ ادامه بده */ }
    }

    if (wantsSymbol) {
      const sym = await guessSymbol(q);
      if (sym) {
        try {
          const dossier = await tool("symbol_overview", { symbol: sym });
          if (dossier) {
            parts.push("ابزار symbol_overview (نماد " + sym + "):\n" + clip(JSON.stringify(dossier), 2600));
            used = true;
          }
        } catch (e) {
          try {
            const quote = await tool("quote", { symbol: sym });
            if (quote) {
              parts.push("ابزار quote (نماد " + sym + "):\n" + clip(JSON.stringify(quote), 1600));
              used = true;
            }
          } catch (e2) { /* نماد پیدا نشد؛ ادامه بده */ }
        }
      }
    }

    if (wantsMarket && !parts.length && !ranking) {
      try {
        const ov = await tool("market_overview", { market: "bourse" });
        if (ov) {
          parts.push("ابزار market_overview (بورس):\n" + clip(JSON.stringify(ov), 1600));
          used = true;
        }
      } catch (e) { /* ignore */ }
    }

    if (!used) return "";
    const stamp = new Date().toLocaleString("fa-IR");
    const head = ranking
      ? "دادهٔ زندهٔ رتبه‌بندی بازار از iran-bourse-mcp (منبع رسمی TSETMC، واحدها ریال). زمان دریافت: " + stamp +
        ".\nپاسخ را کوتاه و فارسی بنویس: نام شرکت و نماد، قیمت/مقدار صف و درصد تغییر را از همین داده بخوان " +
        "و چند شرکت اول را فهرست کن.\n"
      : "دادهٔ زندهٔ تأییدشده از iran-bourse-mcp (منبع رسمی TSETMC و کدال، واحدها ریال). زمان دریافت: " + stamp + ".\n";
    return head + parts.join("\n\n") + "\n" +
      "قاعده: قیمت، عدد و نام شرکت را فقط از همین داده نقل کن؛ هر عددی که اینجا نیست از خودت نساز.";
  }

  /**
   * نوع رتبه‌بندی بازار را از متن پرسش تشخیص می‌دهد.
   * فقط وقتی رتبه‌بندی است که نشانهٔ «بیشترین/کدام/فهرست» یا بازهٔ زمانی داشته باشد؛
   * پرسش تعریفی مثل «صف خرید چیست؟» نباید رتبه‌بندی حساب شود.
   */
  function rankingKind(q) {
    const s = String(q || "");
    const rank = /(بیشترین|بیش\s*ترین|کدام|چه\s+(شرکت|نماد|سهم)|فهرست|لیست|رتبه|برترین|پرسودترین|پرزیان‌ترین)/.test(s);
    const now = /(امروز|الان|همین حالا|این لحظه|بازار)/.test(s);

    if (/صف\s*خرید/.test(s) && (rank || now)) return "buy_queue";
    if (/صف\s*فروش/.test(s) && (rank || now)) return "sell_queue";
    if (/(پرسودترین|بیشترین\s+(رشد|سود|بازده))/.test(s)) return "gainers";
    if (/(پرزیان‌ترین|بیشترین\s+(افت|ضرر|زیان))/.test(s)) return "losers";
    if (/بیشترین\s+حجم/.test(s)) return "volume";
    if (/بیشترین\s+ارزش/.test(s)) return "value";
    if (/ورود\s+پول\s+حقیقی/.test(s)) return "real_inflow";
    if (/خروج\s+پول\s+حقیقی/.test(s)) return "real_outflow";
    return null;
  }

  /** حدس نام نماد از متن پرسش (بدون فهرست کامل نمادها، با search_symbol سرور) */
  async function guessSymbol(question) {
    const clean = String(question || "")
      .replace(/[؟?!،,.:;\-ـ«»"'()]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return null;
    const stop = new Set(["قیمت", "سهام", "سهم", "نماد", "بورس", "فرابورس", "امروز", "الان",
      "چقدر", "چند", "چیه", "چیست", "چی", "است", "هست", "ارزش", "بازار", "شرکت", "در",
      "به", "از", "برای", "را", "و", "یا", "تحلیل", "کن", "بده", "وضعیت", "نوسان", "سود",
      "کدال", "صورت", "مالی", "سهامدار", "عمده", "حقیقی", "حقوقی", "صف", "خرید", "فروش"]);
    const words = clean.split(" ").filter((w) => w.length >= 2 && !stop.has(w));
    if (!words.length) return null;
    const candidates = [words.join(" ")].concat(words.slice(0, 3));
    for (const c of candidates) {
      try {
        const found = await tool("search_symbol", { query: c, limit: 5 });
        const rows = Array.isArray(found) ? found : (found && (found.results || found.symbols || found.items));
        if (Array.isArray(rows) && rows.length) {
          const first = rows[0];
          const sym = first && (first.symbol || first.name || first.insCode);
          if (sym) return sym;
        }
      } catch (e) { /* بعدی */ }
    }
    return words[0] || null;
  }

  /** وضعیت اتصال برای نمایش در رابط کاربری */
  async function status() {
    if (!enabled()) return { ok: false, message: "پل MCP خاموش است." };
    try {
      await initialize();
      return { ok: true, message: "اتصال به iran-bourse-mcp برقرار است." };
    } catch (e) {
      return { ok: false, message: (e && e.message) || "اتصال برقرار نشد." };
    }
  }

  return {
    DEFAULT_URL: DEFAULT_URL,
    enabled: enabled,
    setUrl: setUrl,
    tool: tool,
    factsFor: factsFor,
    rankingKind: rankingKind,
    status: status,
    formatNumber: FA_NUM,
    deepFind: deepFind,
  };
})();
