/* -*- coding: utf-8 -*-
 * تب هوش مصنوعی — GapGPT (Responses API)
 *
 * دو نمونهٔ کاملاً جدا ساخته می‌شود (کلید، لحن و دادهٔ متفاوت):
 *   TabAi        → تب «🤖 هوش مصنوعی» در برنامهٔ مدیریت پرتفوی (بازار)
 *   TabAiFinance → تب «🤖 دستیار هوشمند» در برنامهٔ خرج و درآمد
 *
 * کلید API فقط در js/env.js است (نه در رابط کاربری، نه در localStorage).
 * پیش از فراخوانی مدل، پاسخ‌های «داده زنده» (tgju/shakhesban) بررسی می‌شوند.
 */
"use strict";

const AiTabs = (() => {
  const MAX_HISTORY = 16;

  /* --------------------- فیلتر محلی رد سوال --------------------- */
  const REFUSED_RULES = [
    ["سیاسی", ["سیاست", "سیاسی", "انتخابات", "تظاهرات", "جناح", "حزب", "شعار سیاسی"]],
    ["فحش", ["فحش", "توهین", "رکیک", "فحاشی", "بیشعور", "احمق"]],
  ];
  const REFUSAL_TPL =
    "این سوال در حوزه‌ای است که نمی‌توانم به آن پاسخ دهم (سیاست، توهین یا " +
    "محتوای مضر). اگر سوال دیگری دارید، در خدمتم.";

  const RANKING_UNAVAILABLE =
    "برای گفتن اینکه کدام شرکت بیشترین صف خرید یا فروش را دارد، به دادهٔ لحظه‌ای " +
    "تابلوی معاملات (TSETMC) نیاز دارم و همین حالا این داده در دسترس نیست.\n" +
    "اتصال اینترنت و کلید BRSAPI_KEY در فایل js/env.js را بررسی کن و بعد همین سؤال را " +
    "دوباره بپرس؛ آن وقت فهرست شرکت‌ها را با مقدار صف و درصد تغییر می‌گویم.";

  function localRefusal(q) {
    const lowered = (q || "").toLowerCase();
    for (const [, words] of REFUSED_RULES) {
      for (const w of words) if (lowered.includes(w)) return REFUSAL_TPL;
    }
    return null;
  }

  /** نوع رتبه‌بندی بازار: اول BrsApi، بعد سرور MCP. */
  function rankingKindQ(q) {
    try {
      if (typeof BrsApi !== "undefined" && BrsApi.rankingKind) {
        const k = BrsApi.rankingKind(q);
        if (k) return k;
      }
    } catch (e) { /* ignore */ }
    try {
      if (typeof McpBourse !== "undefined" && McpBourse.rankingKind) return McpBourse.rankingKind(q);
    } catch (e) { /* ignore */ }
    return null;
  }

  /* ==================== داده زنده بازار ==================== */

  const CLEAN_WORDS = [
    "ارزش بازار", "قیمت", "سهم", "چنده", "چقدره", "چقدر", "چند", "هست",
    "است", "امروز", "نماد", "بورس", "فرابورس", "اسم", "نام", "یا همان",
    "تومان", "ریال", "وضعیت", "نوسان", "بده", "برا", "چیه", "چیست",
    "چی", "کیه", "کیست", "چطوره", "چه",
  ];
  const GENERIC_WORDS = new Set([
    "بورس", "سهام", "سهم", "اوراق", "قرضه", "صندوق", "ارز", "طلا", "سکه",
    "دلار", "یورو", "بانک", "سپرده", "مسکن", "بازار", "نماد", "شاخص",
    "قیمت", "سرمایه", "پورتفوی", "پرتفوی", "تسهیلات", "وام", "سود", "فلز",
    "کامودیتی", "نفت",
  ]);
  /* نمادهایی که واحدشان دلار است (بقیه ریال/واحد) */
  const USD_SLUGS = new Set(["ons", "oil_brent", "crypto-bitcoin", "silver"]);

  const num = (v, d = 0) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
  const money = (n) => TextFmt.fmtMoney(Math.round(num(n)));

  function extractSymbol(question) {
    let t = question.replace(/[؟?!،,.:\-ـ]+/g, " ");
    for (const w of CLEAN_WORDS) t = t.split(w).join(" ");
    return t.split(/\s+/).filter(Boolean).join(" ");
  }

  async function getStockQuote(phrase) {
    /* اول دادهٔ رسمی BrsApi (TSETMC)؛ اگر نبود، شاخص‌بان. */
    if (typeof BrsApi !== "undefined" && BrsApi.quote) {
      try {
        const b = await BrsApi.quote(phrase);
        if (b && b.symbol) return b;
      } catch (e) { /* برو سراغ منبع بعدی */ }
    }
    const s = await Net.stockQuote(phrase);
    if (!s || !s.price) return null;
    return {
      name: s.name || "",
      symbol: s.symbol || "",
      price_toman: Math.round(s.price),
      change_pct: (s.pct === null || s.pct === undefined) ? 0.0 : s.pct,
      market_cap_th: s.marketCap ? Math.round(s.marketCap / 10 / 1e12) : null,
    };
  }

  function formatQuote(quote, question) {
    const name = quote.name, sym = quote.symbol;
    let label;
    if (name && sym && !question.includes(sym)) label = `${name} یا همان «${sym}»`;
    else if (name && sym) label = `${sym} (${name})`;
    else label = name || sym;
    const pct = quote.change_pct;
    const sign = pct >= 0 ? "+" : "";
    const lines = [
      `🔹 ${label}`,
      `💰 قیمت هر سهم: ${money(quote.price_toman)} تومان`,
      `📉 تغییر نسبت به دیروز: ${sign}${pct.toFixed(2)}٪`,
    ];
    if (quote.market_cap_th) lines.push(`🏢 ارزش بازار: ${money(quote.market_cap_th)} هزار میلیارد تومان`);
    return lines.join("\n");
  }

  /* ---------- پاسخ از داده زندهٔ tgju (ارز، طلا، سکه، شاخص) ---------- */

  function rowChangeSuffix(row) {
    if (row.pct !== null && row.pct !== undefined) {
      const sign = row.pct >= 0 ? "+" : "";
      return `  (${sign}${row.pct.toFixed(2)}٪)`;
    }
    if (row.change !== null && row.change !== undefined) {
      const sign = row.change >= 0 ? "+" : "";
      return `  (${sign}${money(row.change)})`;
    }
    return "";
  }

  function rowUnit(slug) {
    if (slug === "gc30" || slug === "boursex" || /^bourse_/.test(slug)) return "واحد";
    return USD_SLUGS.has(slug) ? "دلار" : "ریال";
  }

  function findRateHits(question) {
    const hits = [];
    for (const [words, target] of Net.TGJU_KEYWORDS) {
      if (words.some((w) => question.includes(w))) hits.push(target);
    }
    return hits;
  }

  async function ratesAnswerText(question) {
    const hits = findRateHits(question);
    if (!hits.length) return null;
    const rows = await Net.fetchTgjuRows();
    const lines = [];
    hits.forEach(([slug, label]) => {
      const r = rows[slug];
      if (!r || r.price === null) return;
      lines.push(`🔹 ${label}\n💰 ${money(r.price)} ${rowUnit(slug)}${rowChangeSuffix(r)}`);
    });
    if (!lines.length) return null;
    const now = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return lines.join("\n\n") + `\n\n⏱ ساعت داده: ${p(now.getHours())}:${p(now.getMinutes())}`;
  }

  async function marketAnswerText() {
    const rows = await Net.fetchTgjuRows();
    const lines = [];
    Net.MARKET_INDICES.forEach((def) => {
      const r = Net.marketIndexRow(rows, def);
      if (r && r.price !== null) {
        const label = def.key === "bourse" ? "شاخص کل بورس تهران" : "شاخص کل فرابورس";
        lines.push(`📈 ${label}: ${money(r.price)} واحد${rowChangeSuffix(r)}`);
      }
    });
    const keys = [["price_dollar_rl", "💵 دلار"], ["geram18", "🥇 طلای ۱۸ عیار"], ["sekee", "🪙 سکه امامی"]];
    const rateLines = keys.map(([slug, label]) => {
      const r = rows[slug];
      return (r && r.price !== null) ? `${label}: ${money(r.price)} ${rowUnit(slug)}${rowChangeSuffix(r)}` : null;
    }).filter(Boolean);
    if (rateLines.length) lines.push("💱 نرخ‌های کلیدی:\n• " + rateLines.join("\n• "));
    const world = Net.worldRows(rows).map(([label, r]) =>
      r ? `${label}: ${money(r.price)}${rowChangeSuffix(r)}` : null
    ).filter(Boolean);
    if (world.length) lines.push("🌍 شاخص‌های جهانی:\n• " + world.join("\n• "));
    if (!lines.length) return null;
    return "📊 وضعیت بازار امروز\n" + lines.join("\n");
  }

  /* ---------- پاسخ نماد بورسی (شاخص‌بان/shakhesban) ---------- */

  async function stockAnswerText(question, opts) {
    /* پرسش‌های رتبه‌بندی کل بازار (بیشترین صف خرید و مانند آن) مربوط به یک
     * نماد نیستند؛ نباید به مسیر «قیمت یک نماد» بیفتند. */
    if (rankingKindQ(question)) {
      return null;
    }
    const q = question.replace(/[؟?!،,.:\-ـ]+/g, " ");
    const explicitStock = ["قیمت", "ارزش بازار", "سهم", "نماد"].some((k) => q.includes(k));
    const isStockQ = ["قیمت", "ارزش بازار", "سهم", "نماد", "چیه", "چیست", "چی", "کیه",
      "کیست", "چطوره"].some((k) => q.includes(k));
    const candidate = extractSymbol(question);
    const probe = isStockQ && candidate.length >= 2 && !GENERIC_WORDS.has(candidate);
    if (!probe) return null;
    let quote = null;
    try { quote = await getStockQuote(candidate); } catch (e) { quote = null; }
    if (quote && quote.symbol) return formatQuote(quote, question);
    if (explicitStock && !(opts && opts.quietMissing)) {
      return "نتوانستم اطلاعات نماد مورد نظر را بگیرم (منبع قیمت نماد در دسترس نیست یا " +
        "نام نماد اشتباه است). نام دقیق «نماد معاملاتی» را بنویسید (مثل «فولاد» یا " +
        "«خودرو») و دوباره امتحان کنید.";
    }
    return null;
  }

  /* ---------- انتخاب مسیر «داده زنده» ---------- */

  async function liveAnswerText(question, live) {
    /* رتبه‌بندی‌های کل بازار (صف خرید/فروش، رشد، حجم و…) با دادهٔ رسمی
     * BrsApi ساخته می‌شوند تا نام و عدد از خود مدل نباشد. */
    if (typeof BrsApi !== "undefined" && BrsApi.answerText) {
      try {
        const t = await BrsApi.answerText(question);
        if (t) return t;
      } catch (e) { /* برو سراغ مسیرهای دیگر */ }
    }
    /* اگر رتبه‌بندی از BrsApi نیامد، مسیر قیمت یک نماد نباید جواب بدهد. */
    if (rankingKindQ(question)) {
      return null;
    }
    const q = (question || "").replace(/[؟?!،,.:\-ـ]+/g, " ");
    const wantsPrice = ["قیمت", "چنده", "چقدره", "چقدر", "نرخ", "چند", "ارزش"].some((k) => q.includes(k));
    const hasRateWord = findRateHits(q).length > 0;
    const shortQ = q.trim().split(/\s+/).filter(Boolean).length <= 5;
    if (hasRateWord && (wantsPrice || shortQ)) {
      try { const t = await ratesAnswerText(q); if (t) return t; } catch (e) { /* برو سراغ بقیه */ }
    }
    if (live.stocks) {
      try { const t = await stockAnswerText(question, { quietMissing: false }); if (t) return t; } catch (e) { /* ignore */ }
    }
    if (live.market) {
      const isMarketQ = ["شاخص", "بازار سرمایه", "بازار امروز", "حجم معاملات",
        "ارزش کل بازار", "بازار بورس", "وضعیت بازار", "بورس چطور", "بازار چطور"].some((k) => q.includes(k))
        || (shortQ && (q.trim() === "بازار" || q.trim() === "بورس"));
      if (isMarketQ) {
        try { const t = await marketAnswerText(); if (t) return t; } catch (e) {
          return "داده زندهٔ بازار هم‌اکنون در دسترس نیست؛ اینترنت را بررسی کنید.";
        }
      }
    }
    return null;
  }

  /* ==================== ساخت یک تب گفت‌وگو ==================== */

  /**
   * @param {object} opts
   * @param {string} opts.name       نام دستیار (در پیام خوش‌آمد)
   * @param {"porta"|"monio"} opts.which بخش صاحب کلید
   * @param {string} opts.instructions دستور سیستمی (لحن و قواعد)
   * @param {string} opts.welcome    پیام خوش‌آمد
   * @param {object} [opts.live]     { rates, market, stocks } فعال‌سازی پاسخ زنده
   * @param {Function} [opts.context] تابعی که «اطلاعات کاربر» را به متن تبدیل می‌کند
   */
  function create(opts) {
    const live = Object.assign({ rates: true, market: false, stocks: false }, opts.live || {});
    let pane = null, chat = null, input = null, sendBtn = null, spinner = null, status = null;
    let history = [], busy = false, booted = false, chipsRow = null;
    /* نسخهٔ کامل چت (کارت «مربی مونیو») دکمه‌های کمکی بیشتری دارد؛ بقیهٔ
     * تب‌های گفت‌وگو دست‌نخورده می‌مانند و فقط همین افزودنی‌ها غیرفعال‌اند. */
    let enhanced = false, jumpBtn = null, chatWrap = null, stickToBottom = true;

    function init(container) {
      pane = container;
      chat = pane.querySelector('[data-ai="chat"]');
      input = pane.querySelector('[data-ai="input"]');
      sendBtn = pane.querySelector('[data-ai="send"]');
      spinner = pane.querySelector('[data-ai="spinner"]');
      status = pane.querySelector('[data-ai="status"]');
      jumpBtn = pane.querySelector('[data-ai="jump"]');
      chatWrap = pane.querySelector('.coach-chat-wrap');
      enhanced = !!pane.querySelector('.coach-composer');
      if (sendBtn) sendBtn.addEventListener("click", onSend);
      if (input) {
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); }
        });
        input.addEventListener("input", () => { autoGrow(); syncSendState(); });
      }
      if (chat) {
        chat.addEventListener("scroll", () => {
          stickToBottom = nearBottom();
          updateJump();
        }, { passive: true });
      }
      wireClear();
      wireJump();
      autoGrow();
      syncSendState();
      /* گفت‌وگو بین رفت‌وبرگشت‌های صفحه (مونیو هر بار نما را از نو می‌سازد) حفظ می‌شود */
      if (booted) hydrate(); else { boot(); booted = true; }
    }

    /* -------------------- ابزارهای کوچک رابط گفت‌وگو -------------------- */

    /** کادر نوشتن با هر خط بزرگ‌تر می‌شود، تا سقفِ ۱۳۲ پیکسل. */
    function autoGrow() {
      if (!input || input.tagName !== "TEXTAREA") return;
      const MIN = 46, MAX = 132;
      input.style.height = "auto";
      /* کادر خالی در بعضی مرورگرها scrollHeight بزرگ‌تری می‌دهد؛ پس با
       * ارتفاع پایه شروع می‌کنیم و فقط وقتی متن جا نمی‌شود رشد می‌دهیم. */
      const need = input.value ? input.scrollHeight : MIN;
      input.style.height = Math.min(Math.max(need, MIN), MAX) + "px";
    }

    /** دکمهٔ ارسال تا وقتی پیام خالی است خوابیده می‌ماند. */
    function syncSendState() {
      if (!sendBtn) return;
      const ready = !busy && !!input && input.value.trim().length > 0;
      sendBtn.disabled = !ready;
      sendBtn.classList.toggle("is-ready", ready);
    }

    function nearBottom() {
      if (!chat) return true;
      return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 48;
    }

    function updateJump() {
      const away = !!chat && !nearBottom();
      if (jumpBtn) jumpBtn.classList.toggle("is-on", away);
      /* سایهٔ بالای چت فقط وقتی پیام‌های قدیمی‌تر بالاتر مانده‌اند دیده می‌شود */
      if (chatWrap && chat) chatWrap.classList.toggle("is-scrolled", chat.scrollTop > 8);
    }

    function scrollDown(force) {
      if (!chat) return;
      if (force || stickToBottom) chat.scrollTop = chat.scrollHeight;
      updateJump();
    }

    function wireJump() {
      if (!jumpBtn) return;
      jumpBtn.addEventListener("click", () => {
        stickToBottom = true;
        scrollDown(true);
        if (input) input.focus();
      });
    }

    /** «گفت‌وگوی تازه»: پاک‌کردن حافظه و برگشتن به پیام خوش‌آمد. */
    function wireClear() {
      const btn = pane && pane.querySelector('[data-ai="clear"]');
      if (!btn) return;
      btn.addEventListener("click", () => {
        if (busy) return;
        history = [];
        stickToBottom = true;
        boot();
        if (input) { input.value = ""; autoGrow(); syncSendState(); input.focus(); }
      });
    }

    function copyText(text, btn) {
      const done = () => {
        if (btn) {
          btn.textContent = "✓ کپی شد";
          setTimeout(() => { btn.textContent = "⧉ کپی"; }, 1600);
        }
        if (typeof toast === "function") toast("پاسخ کپی شد ✅", "success");
      };
      const fallback = () => {
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          done();
        } catch (e) {
          if (typeof toast === "function") toast("کپی نشد؛ متن را دستی انتخاب کن.", "warn");
        }
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fallback);
          return;
        }
      } catch (e) { /* برو به روش قدیمی */ }
      fallback();
    }

    function nowTime() {
      try {
        return new Intl.DateTimeFormat("fa-IR", {
          timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit",
        }).format(new Date());
      } catch (e) { return ""; }
    }

    /** پاک‌سازی نمادهای مارک‌داون: در این برنامه متن ساده نمایش داده می‌شود،
     *  پس «*» و «#» و «`» فقط متن را خراب می‌کنند. «+» یعنی «پاسخ کامل». */
    function cleanMarkdown(text) {
      let out = String(text == null ? "" : text);
      out = out.replace(/\r\n/g, "\n");
      // فهرست‌ها: «-» و «•» و شماره‌های ابتدای خط → «+»
      out = out.replace(/^[ \t]*(?:[-*+•]|\d{1,2}[.)])[ \t]+/gm, "+ ");
      // سرتیتر «#» و خط‌های جداکننده
      out = out.replace(/(^|\n)[ \t]*#{1,6}[ \t]*/g, "$1");
      out = out.replace(/[ \t]+#{1,6}[ \t]*/g, " ");
      out = out.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, "");
      // تأکید و کد
      out = out.replace(/`{1,3}/g, "");
      out = out.replace(/\*\*([^*\n]+)\*\*/g, "$1");
      out = out.replace(/\*([^*\n]+)\*/g, "$1");
      out = out.replace(/^[ \t]*\*([^*\n]+)\*[ \t]*$/gm, "$1");
      out = out.replace(/\*/g, "");
      out = out.replace(/\n{3,}/g, "\n\n");
      return out.trim();
    }

    function welcomeText() {
      try {
        return typeof opts.welcome === "function"
          ? String(opts.welcome() || "") : String(opts.welcome || "");
      } catch (e) { return String(opts.welcome || ""); }
    }

    /** بازسازی همان گفت‌وگو داخل DOM جدید */
    function hydrate() {
      if (!chat) return;
      chat.innerHTML = "";
      chipsRow = null;
      if (!history.length) { showIntro(); return; }
      history.forEach((m) =>
        addBubble(m.role === "user" ? "user" : "ai", String(m.content || ""), false, m.t));
      stickToBottom = true;
      scrollDown(true);
    }

    /** پیام خوش‌آمد + پیشنهادها؛ گفت‌وگو از بالای خودش شروع می‌شود تا
     *  جملهٔ اول بریده نشود (اولین پیام کاربر بعد از این، به پایین می‌چسبد). */
    function showIntro() {
      addBubble("ai", welcomeText());
      addChips();
      stickToBottom = false;
      if (chat) chat.scrollTop = 0;
      updateJump();
    }

    function boot() {
      if (!chat) return;
      chat.innerHTML = "";
      history = [];
      chipsRow = null;
      showIntro();
      if (!AiCore.hasKey(opts.which)) {
        addBubble("ai", "⚠️ کلید API در فایل js/env.js تنظیم نشده است.", true);
      }
    }

    function addBubble(role, text, isError, time) {
      const isUser = role === "user";
      const row = document.createElement("div");
      row.className = "ai-row " + (isUser ? "user" : "assistant");
      const ava = document.createElement("div");
      ava.className = "ai-ava";
      ava.setAttribute("aria-hidden", "true");
      ava.textContent = isUser ? (opts.userAvatar || "🧑") : (opts.aiAvatar || "🤖");
      const wrap = document.createElement("div");
      wrap.className = "ai-bubble";
      const b = document.createElement("div");
      b.className = isError ? "ai-msg-error" : (isUser ? "ai-msg-user" : "ai-msg-ai");
      b.textContent = cleanMarkdown(text);
      const tm = document.createElement("div");
      tm.className = "ai-time";
      tm.textContent = time || nowTime();
      wrap.appendChild(b);
      wrap.appendChild(tm);
      /* در کارت مربی مونیو، هر پاسخ دکمهٔ «کپی» دارد */
      if (enhanced && !isUser && !isError) {
        const tools = document.createElement("div");
        tools.className = "ai-tools";
        const cp = document.createElement("button");
        cp.type = "button";
        cp.className = "ai-copy";
        cp.textContent = "⧉ کپی";
        cp.title = "کپی متن پاسخ";
        cp.addEventListener("click", () => copyText(b.textContent, cp));
        tools.appendChild(cp);
        wrap.appendChild(tools);
      }
      row.appendChild(ava);
      row.appendChild(wrap);
      chat.appendChild(row);
      scrollDown();
      return row;
    }

    /** حباب «در حال نوشتن…» با سه نقطهٔ پرشان */
    function addTyping() {
      const row = document.createElement("div");
      row.className = "ai-row assistant";
      const ava = document.createElement("div");
      ava.className = "ai-ava";
      ava.setAttribute("aria-hidden", "true");
      ava.textContent = opts.aiAvatar || "🤖";
      const b = document.createElement("div");
      b.className = "ai-msg-ai ai-typing-bubble";
      if (enhanced) {
        const lbl = document.createElement("span");
        lbl.className = "ai-typing-label";
        lbl.textContent = "مربی مونیو دارد فکر می‌کند";
        b.appendChild(lbl);
      }
      const dots = document.createElement("span");
      dots.className = "ai-typing";
      dots.innerHTML = "<i></i><i></i><i></i>";
      b.appendChild(dots);
      row.appendChild(ava);
      row.appendChild(b);
      chat.appendChild(row);
      scrollDown();
      return row;
    }

    /** چیپ‌های پیشنهادی زیر خوش‌آمد (با اولین پیام کاربر کنار می‌روند) */
    function addChips() {
      if (!opts.suggestions || !opts.suggestions.length || !chat) return;
      const row = document.createElement("div");
      row.className = "ai-row assistant ai-chips-row";
      const box = document.createElement("div");
      box.className = "ai-chips";
      if (enhanced) {
        const lbl = document.createElement("div");
        lbl.className = "ai-chips-label";
        lbl.textContent = "می‌تونی از این‌ها شروع کنی:";
        box.appendChild(lbl);
      }
      opts.suggestions.forEach((s) => {
        const c = document.createElement("button");
        c.type = "button";
        c.className = "ai-chip";
        c.textContent = s;
        c.addEventListener("click", () => {
          if (busy || !input) return;
          input.value = s;
          autoGrow();
          syncSendState();
          onSend();
        });
        box.appendChild(c);
      });
      row.appendChild(box);
      chat.appendChild(row);
      scrollDown();
      chipsRow = row;
    }

    function setBusy(b) {
      busy = b;
      /* کادر نوشتن باز می‌ماند تا کاربر بتواند پیام بعدی را آماده کند؛
       * فقط دکمهٔ ارسال تا پایان پاسخ خاموش است. */
      if (spinner) spinner.classList.toggle("spinning", b);
      if (status) status.textContent = b ? "مربی مونیو دارد جوابت را می‌نویسد…" : "آماده";
      if (pane) pane.classList.toggle("is-busy", b);
      syncSendState();
    }

    async function onSend() {
      if (busy || !input) return;
      const text = input.value.trim();
      if (!text) return;
      if (chipsRow) { chipsRow.remove(); chipsRow = null; }
      stickToBottom = true;
      addBubble("user", text);
      input.value = "";
      autoGrow();
      setBusy(true);
      const typing = addTyping();
      try {
        const answer = await ask(text);
        typing.remove();
        history.push({ role: "user", content: text, t: nowTime() });
        history.push({ role: "assistant", content: answer, t: nowTime() });
        if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
        addBubble("ai", answer);
      } catch (e) {
        typing.remove();
        addBubble("ai",
          `⚠️ خطا در ارتباط با سرور هوش مصنوعی:\n${e.message || e}\n\n` +
          "اینترنت خود را بررسی کنید.", true);
      } finally {
        setBusy(false);
        /* روی صفحه‌کلیدهای لمسی کیبورد را باز نمی‌کنیم */
        try {
          if (input && window.matchMedia("(hover: hover)").matches) input.focus();
        } catch (e) { /* ignore */ }
      }
    }

    /** متن «اطلاعات کاربر» که به دستور سیستمی اضافه می‌شود */
    function contextText() {
      if (typeof opts.context !== "function") return "";
      try { return String(opts.context() || "").trim(); } catch (e) { return ""; }
    }

    async function ask(question) {
      const q = (question || "").trim();
      if (!q) return "لطفاً یک پرسش بنویسید.";
      const refusal = localRefusal(q);
      if (refusal) return refusal;

      let liveText = null;
      try { liveText = await liveAnswerText(q, live); } catch (e) { liveText = null; }
      if (liveText) return liveText;

      const messages = history
        .filter((m) => m.content)
        .map((m) => ({ role: String(m.role || "user"), content: String(m.content || "") }));
      messages.push({ role: "user", content: q });

      const ctx = contextText();

      /* ---- زمینهٔ علمی و دادهٔ بورسی: پایگاه دانش، BrsApi و سرور MCP ---- */
      const age = typeof opts.age === "function" ? opts.age() : opts.age;
      let grounded = "";
      let marketFacts = "";
      try {
        if (typeof FinKB !== "undefined") {
          grounded = FinKB.contextFor(q, { kid: !!opts.kid, age: age });
        }
      } catch (e) { grounded = ""; }
      try {
        if (typeof BrsApi !== "undefined") marketFacts = await BrsApi.factsFor(q);
      } catch (e) { marketFacts = ""; }
      if (!marketFacts) {
        try {
          if (typeof McpBourse !== "undefined") marketFacts = await McpBourse.factsFor(q);
        } catch (e) { marketFacts = ""; }
      }

      /* قاعدهٔ ثابت برای همهٔ دستیارها: بدون ساختن داده، همیشه با منبع،
       * و بدون هیچ علامت مارک‌داون (چون نمایش چت ساده است). */
      const baseRule = "\n\nقاعدهٔ ثابت که همیشه بر همهٔ موارد بالا مقدم است: " +
        "هیچ عدد، آمار، تاریخ، نام شرکت یا نشانی منبعی از خودت نساز و حدس نزن. " +
        "فقط از متن‌های تأییدشده، دادهٔ زندهٔ بالا و اطلاعاتی که کاربر داده استفاده کن. " +
        "اگر پاسخ در این منابع نبود، صریح بگو که اطلاعات معتبری برای آن نداری. " +
        "برای پاسخ‌های عادی و آموزشی هیچ خط «منبع» جداگانه‌ای ننویس و آخر هر جمله منبع نگذار؛ " +
        "فقط اگر کاربر خودش منبع خواست، یا پاسخ به یک عدد، آمار یا قانون مشخص تکیه داشت، " +
        "نام منبع را داخل همان جمله بیاور. " +
        "هرگز از ستاره، هشتگ، خط تیرهٔ تیتر یا بک‌تیک برای قالب‌بندی استفاده نکن؛ " +
        "فهرست را با شماره یا شکلک بنویس.";

      /* رتبه‌بندی کل بازار (بیشترین صف خرید و مانند آن) فقط از دادهٔ رسمی
       * TSETMC در می‌آید؛ اگر آن داده نباشد، به‌جای پاسخ بی‌ربط یا ادعای
       * بی‌منبع، صریح می‌گوییم که همین حالا دسترسی نداریم. */
      const ranking = rankingKindQ(q);
      if (ranking && !marketFacts) return RANKING_UNAVAILABLE;

      const instructions = opts.instructions + baseRule +
        (marketFacts ? "\n\n" + marketFacts : "") +
        (grounded ? "\n\n" + grounded : "") +
        (ctx ? "\n\n" + ctx : "");
      const answer = await AiCore.ask({ which: opts.which, instructions: instructions, messages: messages });
      return answer || "پاسخی دریافت نشد.";
    }

    return { init, refresh: function () {}, boot, ask };
  }

  return { create };
})();

/* ---------------- نمونه‌ها ---------------- */

/* ۱) دستیار مالی برنامهٔ مدیریت پرتفوی */
const TabAi = AiTabs.create({
  which: "porta",
  aiAvatar: "💼",
  userAvatar: "🧑",
  suggestions: [
    "شاخص کل بورس الان چند است؟",
    "قیمت دلار و طلا چقدر شد؟",
    "پرتفوی من را تحلیل کن.",
  ],
  instructions:
    "تو دستیار هوشمند فارسی برنامهٔ «مونیو» هستی (مدیریت پرتفوی بورس). " +
    "به سوالات عادی و روزمرهٔ کاربر به فارسی، کوتاه و مفید پاسخ بده؛ برای " +
    "سوالات ساده چند جمله کافی است. " +
    "به هیچ عنوان از نمادهای نشانه‌گذاری (مارک‌داون) استفاده نکن: نه «*» و «**»، " +
    "نه «#»، نه «-» یا «---»، نه «`» و نه براکت؛ چون این نمادها در نمایش " +
    "برنامه خراب می‌شوند و متن را ناخوانا می‌کنند. متن را ساده و روان بنویس " +
    "(برای فهرست از شماره یا شکلک کمک بگیر). " +
    "در حوزهٔ بورس، سهام، صندوق‌های " +
    "سرمایه‌گذاری، طلا، ارز و سایر بازارهای مالی راهنمایی کن. " +
    "دادهٔ زندهٔ بازار (شاخص کل، ارز، طلا و سکه) از tgju در دسترس است. " +
    "در ابتدای همین دستور، «اطلاعات فعلی کاربر» دربارهٔ پرتفوی او آمده است؛ " +
    "اگر مرتبط بود از همان اعداد واقعی استفاده کن و چیزی از خودت نساز. " +
    "به هیچ وجه به پرسش‌های سیاسی، حزبی، انتخاباتی، دولتی و بحث‌های جنجالی روز " +
    "پاسخ نده؛ همچنین از پاسخ به توهین و فحاشی یا درخواست‌های مضر و " +
    "غیرقانونی خودداری کن و فقط به فارسی بگو در این زمینه پاسخ " +
    "نمی‌دهی. اگر داده‌ای را نمی‌دانی، صادقانه بگو که مطمئن نیستی.",
  welcome:
    "سلام! من دستیار مالی مونیو هستم. 👋\n" +
    "می‌توانم دربارهٔ بورس، سهام، طلا، ارز و تحلیل پرتفوی خودت کمکت کنم.\n" +
    "پرسش مالی خود را بنویسید.",
  live: { rates: true, market: true, stocks: true },
  context: function () {
    const rows = PortfolioDB.portfolioSummary();
    if (!rows.length) return "اطلاعات فعلی کاربر: هنوز هیچ خریدی در پرتفوی ثبت نشده است.";
    let invested = 0, realized = 0, dividend = 0, open = 0;
    const names = [];
    rows.forEach((r) => {
      invested += r.total_invested; realized += r.realized_pl;
      dividend += r.dividend_income; open += r.open_qty;
      names.push(`${r.stock_name} (${r.open_qty} سهم، سود محقق‌شده ${Math.round(r.realized_pl)} ریال)`);
    });
    return "اطلاعات فعلی کاربر (پرتفوی): " +
      `${rows.length} سهم، مجموع سرمایه‌گذاری ${Math.round(invested)} ریال، ` +
      `سود/زیان محقق‌شده ${Math.round(realized)} ریال، سود نقدی دریافتی ${Math.round(dividend)} ریال، ` +
      `تعداد سهم باز ${open}.\nسهم‌ها: ${names.join("؛ ")}`;
  },
});

/* ۲) دستیار هوشمند برنامهٔ خرج و درآمد (همان کلید بخش سرمایه، لحن و دادهٔ متفاوت) */
const TabAiFinance = AiTabs.create({
  which: "porta",
  aiAvatar: "💚",
  userAvatar: "🧑",
  suggestions: [
    "چطور ۱۰٪ از درآمدم را پس‌انداز کنم؟",
    "خرج‌هایم را مرور کن.",
    "برای هدف قلکم برنامه بساز.",
  ],
  instructions:
    "تو دستیار مالی فارسی برنامهٔ «مونیو» در بخش «خرج و درآمد» هستی. " +
    "تخصص تو مدیریت پول روزمره است: بودجه‌بندی، کاهش هزینه، پس‌انداز، " +
    "قلک و هدف‌گذاری مالی. پاسخ‌ها را کوتاه، مهربان و کاملاً عملی بنویس " +
    "(ترجیحاً به‌صورت فهرست‌های کوتاه و عدد و درصد پیشنهادی). " +
    "در ابتدای همین دستور «اطلاعات فعلی کاربر» دربارهٔ درآمد، خرج، مانده و " +
    "اهداف قلک او آمده است؛ حتماً از همان اعداد واقعی و نام اهداف استفاده کن " +
    "و چیزی از خودت نساز. اگر کاربر دربارهٔ قیمت دلار، طلا، سکه یا شاخص " +
    "بورس پرسید، دادهٔ زنده از tgju در دسترس است. " +
    "به هیچ عنوان از نمادهای نشانه‌گذاری (مارک‌داون) استفاده نکن: نه «*» و «**»، " +
    "نه «#»، نه «-» یا «---»، نه «`» و نه براکت؛ چون این نمادها در نمایش " +
    "برنامه خراب می‌شوند و متن را ناخوانا می‌کنند. متن را ساده و روان بنویس " +
    "(برای فهرست از شماره یا شکلک کمک بگیر). " +
    "به هیچ وجه به پرسش‌های سیاسی، حزبی، انتخاباتی، دولتی و بحث‌های جنجالی روز " +
    "پاسخ نده؛ همچنین از پاسخ به توهین و فحاشی و درخواست‌های مضر خودداری کن " +
    "و فقط به فارسی بگو در این زمینه پاسخ نمی‌دهی.",
  welcome:
    "سلام! من دستیار مالی مونیو در بخش خرج و درآمد هستم. 💚\n" +
    "می‌توانم در بودجه‌بندی، کم‌کردن خرج‌ها، پس‌انداز و رسیدن به هدف‌های " +
    "قلکت کمکت کنم. پرسش خود را بنویسید.",
  live: { rates: true, market: true, stocks: true },
  context: function () {
    const t = FinanceDB.moveTotals();
    const goals = FinanceDB.listGoals();
    const moves = FinanceDB.listMoves();
    const parts = [
      `درآمد کل ${t.income} ریال`,
      `خرج کل ${t.expense} ریال`,
      `سرمایه‌گذاری ${t.investment} ریال`,
      `پس‌انداز (درآمد منهای خرج) ${t.savings} ریال`,
      `مانده ${t.net} ریال`,
      `تعداد تراکنش‌ها ${moves.length}`,
    ];
    let txt = "اطلاعات فعلی کاربر (خرج و درآمد): " + parts.join("، ") + ".";
    if (goals.length) {
      txt += "\nاهداف قلک: " + goals.map((g) =>
        `${g.title} (هدف ${g.target_rial} ریال، پس‌اندازشده ${g.saved_rial} ریال)`).join("؛ ") + ".";
    } else {
      txt += "\nاهداف قلک: هنوز هدفی تعیین نشده است.";
    }
    return txt;
  },
});
