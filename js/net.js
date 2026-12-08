/* Network helpers: tgju.org (currency, gold & market indices) and
   shakhesban.com (live stock quotes). Both require a CORS proxy in the browser. */
"use strict";

const Net = (() => {
  /* زنجیره پراکسی‌های CORS؛ مرتب‌شده از سریع‌ترین/پایدارترین.
     کاربر می‌تواند پراکسی شخصی خودش را اضافه کند:
       localStorage.setItem("porta.proxy_url", "http://localhost:8080/?url={url}")
     که اولویت بالاتری نسبت به پراکسی‌های عمومی دارد. */
  const USER_PROXY_KEY = "porta.proxy_url";

  const PROXIES = [
    // allorigins پایدارترین گزینه برای سایت‌های ایرانی (tgju) است، پس اول امتحان می‌شود.
    { name: "allorigins", make: (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u) },
    { name: "corsproxy", make: (u) => "https://corsproxy.io/?url=" + encodeURIComponent(u) },
    { name: "codetabs", make: (u) => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u) },
    // r.jina.ai: خروجی HTML خام صفحه را برمی‌گرداند (برای JSON جواب نمی‌دهد)
    { name: "jina", make: (u) => "https://r.jina.ai/" + u, headers: { "x-return-format": "html" } },
  ];

  let proxyIdx = 0;

  /* پراکسی‌هایی که تازه شکست خورده‌اند مدتی کنار گذاشته می‌شوند تا هر درخواست
     معطل تمام‌شدن تایم‌اوت پراکسی‌های مرده نماند. */
  const badUntil = {};
  const COOLDOWN_TIMEOUT_MS = 3 * 60 * 1000; // قطع اتصال / تایم‌اوت (پراکسی‌های خراب کمتر امتحان شوند)
  const COOLDOWN_HTTP_MS = 5 * 60 * 1000;  // پاسخ خطای HTTP (مثل 401/422)

  function userProxy() {
    try {
      const tpl = localStorage.getItem(USER_PROXY_KEY);
      if (tpl && tpl.indexOf("{url}") >= 0) return tpl;
    } catch (e) { /* ignore */ }
    return null;
  }

  /**
   * متن خام از پشت پراکسی‌های CORS.
   * @param {string} url
   * @param {number} [timeoutMs]
   * @param {(text:string)=>boolean} [validate] پاسخ باید این شرط را داشته باشد
   * @param {{penalizeOnValidate?: boolean, okStatuses?: number[]}} [opts] اگر false باشد، رد شدنِ شرطِ
   *        validate پراکسی را جریمه نمی‌کند (برای «نسخهٔ کامل‌تر صفحه» استفاده می‌شود).
   *        okStatuses: کدهای HTTP که بدون جریمه پذیرفته می‌شوند (مثلاً 404 برای «نماد پیدا نشد»).
   */
  async function fetchText(url, timeoutMs = 12000, validate = null, opts = {}) {
    const penalizeOnValidate = opts.penalizeOnValidate !== false;
    const okStatuses = opts.okStatuses || [];
    const now = Date.now();
    const chain = [];
    const up = userProxy();
    if (up) chain.push({ name: "user", make: (u) => up.replace("{url}", encodeURIComponent(u)) });
    for (let i = 0; i < PROXIES.length; i++) {
      const p = PROXIES[(proxyIdx + i) % PROXIES.length];
      if ((badUntil[p.name] || 0) > now) continue;
      chain.push(p);
    }
    // اگر همه در دورهٔ تنفس بودند، باز هم همه را امتحان کن
    const candidates = chain.length ? chain : (up ? [{ name: "user", make: (u) => up.replace("{url}", encodeURIComponent(u)) }] : []).concat(PROXIES);

    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      const p = candidates[i];
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(p.make(url), { signal: ctrl.signal, headers: p.headers || {} });
        clearTimeout(t);
        if (!res.ok && okStatuses.indexOf(res.status) < 0) {
          badUntil[p.name] = Date.now() + COOLDOWN_HTTP_MS;
          lastErr = new Error("HTTP " + res.status + " (" + p.name + ")");
          continue;
        }
        const txt = await res.text();
        // پاسخ خالی یا صفحهٔ خطای خود پراکسی را قبول نکن
        if (!txt || txt.length < 20) {
          badUntil[p.name] = Date.now() + COOLDOWN_HTTP_MS;
          lastErr = new Error("empty response (" + p.name + ")");
          continue;
        }
        // اگر پاسخ از نوع مورد انتظار نبود (مثلاً صفحهٔ خطای پراکسی با کد ۲۰۰)
        // همین پراکسی را رد کن و سراغ بعدی برو.
        if (validate && !validate(txt)) {
          if (penalizeOnValidate) badUntil[p.name] = Date.now() + COOLDOWN_HTTP_MS;
          lastErr = new Error("invalid response (" + p.name + ")");
          continue;
        }
        delete badUntil[p.name];
        // به یاد بیاور کدام پراکسی عمومی کار کرد تا دفعهٔ بعد از همان شروع شود
        const idx = PROXIES.findIndex((x) => x.name === p.name);
        if (idx >= 0) proxyIdx = idx;
        return txt;
      } catch (e) {
        clearTimeout(t);
        badUntil[p.name] = Date.now() + COOLDOWN_TIMEOUT_MS;
        lastErr = e;
      }
    }
    throw lastErr || new Error("خطا در اتصال");
  }

  async function fetchJson(url, timeoutMs = 12000) {
    // فقط پاسخ‌هایی را بپذیر که واقعاً JSON معتبر باشند
    const txt = await fetchText(url, timeoutMs, (t) => {
      try { JSON.parse(t); return true; } catch (e) { return false; }
    });
    return JSON.parse(txt);
  }

  /* ------------------------------ tgju.org ------------------------------ */
  /* گروه‌بندی نمادهای tgju برای نمایش در تب‌ها و پاسخ‌های هوش مصنوعی */
  const TGJU_SLUGS = {
    dollar: "price_dollar_rl",
    eur: "price_eur",
    gbp: "price_gbp",
    aed: "price_aed",
    try: "price_try",
    geram18: "geram18",
    geram24: "geram24",
    mesghal: "mesghal",
    sekee: "sekee",
    nim: "nim",
    bourse: "gc30",            // شاخص کل بورس تهران
    bourseAlt: "boursex",      // همان شاخص (ردیف جایگزین)
    ons: "ons",
    oil: "oil_brent",
    bitcoin: "crypto-bitcoin",
    tether: "crypto-tether-irr",
    silver: "silver",
  };

  /* شاخص‌های جهانی (با tgju)
     شناسهٔ اول همان `data-market-row` ردیف مربوط در صفحهٔ اصلی tgju است؛
     عنصر سوم (کلمات) برای تطبیق با نام فارسی به کار می‌رود اگر روزی شناسه عوض شود. */
  const WORLD_INDICES = [
    ["1768595", "🇺🇸 داوجونز", ["داوجونز"]],
    ["1768579", "🇺🇸 اس‌اند‌پی ۵۰۰", ["اس & پی 500", "اس & پی", "S&P"]],
    ["1771331", "🇺🇸 نزدک", ["نزدک"]],
    ["1772684", "🇬🇧 فوتسی ۱۰۰", ["فتسی"]],
    ["1768553", "🇩🇪 داکس آلمان", ["دکس"]],
    ["1768632", "🇯🇵 نیکی ۲۲۵", ["نیکی"]],
    ["1772050", "🇨🇳 شانگهای چین", ["شانگهای"]],
    ["1768528", "🇫🇷 کک ۴۰", ["کک فرانسه", "کک"]],
  ];

  /**
   * ردیف شاخص‌های جهانی را از دادهٔ خام tgju پیدا می‌کند.
   * اول با شناسه، بعد با نام فارسی (فقط بین ردیف‌های شماره‌دار، تا ردیف‌های
   * قدیمی که نام یکسان دارند انتخاب نشود).
   * @returns {Array<[string, {label:string,price:number,change:number,pct:number}|null]>}
   */
  function worldRows(rows) {
    const numericKeys = Object.keys(rows).filter((k) => /^[0-9]+$/.test(k));
    return WORLD_INDICES.map(([slug, label, words]) => {
      let r = rows[slug];
      if ((!r || r.price === null) && Array.isArray(words) && words.length) {
        r = numericKeys.map((k) => rows[k]).find((row) => {
          if (!row || row.price === null) return false;
          const lbl = String(row.label || "");
          return words.some((w) => lbl.indexOf(w) >= 0);
        }) || null;
      }
      return [label, (r && r.price !== null) ? r : null];
    });
  }

  /* شاخص‌های بازار سرمایهٔ ایران (بورس تهران و فرابورس) از ردیف‌های tgju.
     فرابورس ردیفِ شناسه‌دار ندارد و با نامش پیدا می‌شود. */
  const MARKET_INDICES = [
    { key: "bourse", slugs: ["gc30", "boursex"], words: ["شاخص كل", "شاخص کل"] },
    { key: "farabourse", slugs: [], words: ["شاخص فرابورس"] },
  ];

  /** ردیف شاخص بازار سرمایه را پیدا می‌کند: اول با شناسه، بعد با نام فارسی. */
  function marketIndexRow(rows, def) {
    for (let i = 0; i < def.slugs.length; i++) {
      const r = rows[def.slugs[i]];
      if (r && r.price !== null) return r;
    }
    const keys = Object.keys(rows);
    for (let pass = 0; pass < 2; pass++) { // ۰) تطبیق دقیق  ۱) شروع‌شدن با واژه
      for (let i = 0; i < keys.length; i++) {
        const r = rows[keys[i]];
        if (!r || r.price === null) continue;
        const lbl = normLabel(r.label);
        const hit = def.words.some((w) => (pass === 0) ? lbl === w : lbl.indexOf(w) === 0);
        if (hit) return r;
      }
    }
    return null;
  }

  /* نرخ‌های کلیدی بازار (با tgju) */
  const KEY_RATES = [
    ["price_dollar_rl", "💵 دلار آمریکا"],
    ["price_eur", "💶 یورو"],
    ["geram18", "🥇 طلای ۱۸ عیار"],
    ["sekee", "🪙 سکه امامی"],
    ["ons", "🌍 انس طلا (دلار)"],
    ["oil_brent", "🛢 نفت برنت (دلار)"],
    ["crypto-bitcoin", "₿ بیت‌کوین (دلار)"],
    ["crypto-tether-irr", "🪙 تتر (ریال)"],
  ];

  /* واژه‌های فارسی هر نماد برای پرسش‌های هوش مصنوعی (ترتیب مهم است: خاص‌تر اول) */
  const TGJU_KEYWORDS = [
    [["دلار"], ["price_dollar_rl", "💵 دلار آمریکا"]],
    [["یورو"], ["price_eur", "💶 یورو"]],
    [["پوند"], ["price_gbp", "💷 پوند انگلیس"]],
    [["درهم"], ["price_aed", "🏦 درهم امارات"]],
    [["لیر"], ["price_try", "🇹🇷 لیر ترکیه"]],
    [["طلای 24", "طلا 24", "طلای ۲۴", "طلا ۲۴", "گرم 24", "گرم ۲۴"], ["geram24", "🥇 طلای ۲۴ عیار"]],
    [["طلای 18", "طلا 18", "طلای ۱۸", "طلا ۱۸", "گرم 18", "گرم ۱۸", "طلا"], ["geram18", "🥇 طلای ۱۸ عیار"]],
    [["مثقال"], ["mesghal", "⚖️ مثقال طلا"]],
    [["نیم سکه"], ["nim", "🪙 نیم سکه"]],
    [["سکه"], ["sekee", "🪙 سکه امامی"]],
    [["انس طلا", "انس"], ["ons", "🌍 انس طلا (دلار)"]],
    [["نفت", "برنت"], ["oil_brent", "🛢 نفت برنت (دلار)"]],
    [["بیت‌کوین", "بیت کوین", "بیتکوین"], ["crypto-bitcoin", "₿ بیت‌کوین (دلار)"]],
    [["تتر"], ["crypto-tether-irr", "🪙 تتر (ریال)"]],
    [["نقره"], ["silver", "🌍 انس نقره (دلار)"]],
  ];

  function numFrom(txt) {
    if (txt === null || txt === undefined) return null;
    const cleaned = String(txt).replace(/[,٬\s]/g, "");
    if (!cleaned || !/[0-9۰-۹]/.test(cleaned)) return null;
    const n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
  }

  /* نرمال‌سازی برچسب ردیف‌ها (فاصلهٔ تفکیک‌کنندهٔ نیمه‌ها حذف می‌شود) */
  function normLabel(t) {
    return String(t || "").replace(/\u200c/g, " ").replace(/\s+/g, " ").trim();
  }

  /**
   * هر ردیف tgju را به ساختار { label, price, change, pct } تبدیل می‌کند.
   * ساختار HTML ردیف‌ها: [<th>برچسب</th>, <td>قیمت</td>, <td>(درصد%) تغییر</td>, …]
   * بعضی ردیف‌ها (مثل شاخص فرابورس) شناسه ندارند و با برچسبشان شناسایی می‌شوند؛
   * درصد تغییر گاهی فقط در تولتیپ ردیف (data-title) یا از روی جهت high/low موجود است.
   */
  function parseTgjuRows(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const rows = {};
    doc.querySelectorAll("tr[data-market-row]").forEach((tr) => {
      let slug = tr.getAttribute("data-market-row");
      const th = tr.querySelector("th");
      const label = th ? normLabel(th.textContent) : slug;
      if (!slug) slug = label ? "name:" + label : "";
      if (!slug) return;
      const tds = tr.querySelectorAll("td");
      let price = numFrom(tr.getAttribute("data-price"));
      if (price === null && tds.length) price = numFrom(tds[0].textContent);
      let change = null, pct = null;
      // ۱) سلول‌های جدول به شکل «(درصد%) مقدار»
      for (let i = 1; i < tds.length; i++) {
        const m = tds[i].textContent.match(/\(([-0-9.]+)%\)\s*([-0-9,.٬]+)/);
        if (m) { pct = parseFloat(m[1]); change = numFrom(m[2]); break; }
      }
      // ۲) تولتیپ ردیف (برای شاخص‌ها معمولاً کامل‌ترین منبع است)
      if (change === null) {
        const tm = (tr.getAttribute("data-title") || "").match(/\(([-0-9.]+)%\)\s*([-0-9,.٬]+)/);
        if (tm) { pct = parseFloat(tm[1]); change = numFrom(tm[2]); }
      }
      // ۳) فقط عدد خام؛ جهت تغییر از کلاس high/low ستون گرفته می‌شود
      if (change === null && tds.length >= 2 && !/[()]/.test(tds[1].textContent)) {
        change = numFrom(tds[1].textContent);
        if (change !== null) {
          if (tds[1].querySelector(".low")) change = -Math.abs(change);
          else if (tds[1].querySelector(".high")) change = Math.abs(change);
        }
      }
      // ۴) درصد از روی تغییر (شاخص‌هایی که فقط مقدار تغییر دارند)
      if (pct === null && change !== null && price !== null && (price - change) !== 0) {
        pct = (change / (price - change)) * 100;
      }
      const existing = rows[slug];
      // نخستین ردیفی که قیمت دارد ملاک است
      if (existing && existing.price !== null) return;
      rows[slug] = { label, price, change, pct };
    });
    return rows;
  }

  function parseTgju(html) {
    const rows = parseTgjuRows(html);
    const map = {};
    Object.keys(rows).forEach((slug) => {
      if (rows[slug].price !== null) map[slug] = rows[slug].price;
    });
    return map;
  }

  /* یک بار گرفتن صفحهٔ tgju و استفادهٔ مشترک در چند تب (با عمر کوتاه) */
  let tgjuCache = { at: 0, rows: null, promise: null };
  const TGJU_TTL_MS = 60 * 1000;

  async function fetchTgjuRows(maxAgeMs) {
    const ttl = maxAgeMs === undefined ? TGJU_TTL_MS : maxAgeMs;
    const now = Date.now();
    if (tgjuCache.rows && (now - tgjuCache.at) < ttl) return tgjuCache.rows;
    if (tgjuCache.promise) return tgjuCache.promise;
    const URL_TGJU = "https://www.tgju.org/";
    const hasRows = (t) => t.indexOf("data-market-row") >= 0;
    /* نسخهٔ «کامل» صفحه شامل جدول شاخص‌های جهانی است؛ بعضی از پراکسی‌ها
       نسخهٔ سبک‌تری می‌آورند، پس اول نسخهٔ کامل خواسته می‌شود (بی‌جریمه)
       و در بدترین حالت به نسخهٔ معمولی برمی‌گردیم. */
    const hasFullPage = (t) => hasRows(t) && t.indexOf("داوجونز") >= 0;
    tgjuCache.promise = (async () => {
      let html;
      try {
        html = await fetchText(URL_TGJU, 12000, hasFullPage, { penalizeOnValidate: false });
      } catch (e) {
        html = await fetchText(URL_TGJU, 12000, hasRows);
      }
      const rows = parseTgjuRows(html);
      tgjuCache = { at: Date.now(), rows: rows, promise: null };
      return rows;
    })();
    try {
      return await tgjuCache.promise;
    } catch (e) {
      tgjuCache.promise = null;
      throw e;
    }
  }

  async function fetchTgju() {
    const rows = await fetchTgjuRows();
    const map = {};
    Object.keys(rows).forEach((slug) => {
      if (rows[slug].price !== null) map[slug] = rows[slug].price;
    });
    return map;
  }

  function tgjuPrice(map, key) {
    const slug = TGJU_SLUGS[key];
    return (slug && map[slug] !== undefined) ? map[slug] : null;
  }

  /* ---------------------------- shakhesban.com ----------------------------
     tsetmc از بیرون (هم از این دستگاه و هم از پراکسی‌های عمومی) در دسترس نیست.
     شاخص‌بان (بازار آنلاین tgju) برای هر نماد بورسی صفحهٔ سرور-رندر دارد و
     دادهٔ اولیهٔ قیمت را به‌صورت JSON داخل همان صفحه می‌گذارد. */
  const SHAKHESBAN_URL = "https://www.shakhesban.com/markets/stock/";

  /** آبجکت initial صفحهٔ نماد را از HTML خام می‌خواند (قیمت‌ها به تومان). */
  function parseShakhesban(html) {
    if (!html || html.indexOf('"tickerSymbol') < 0) return null;
    const blockM = html.match(/\\"initial\\":\{[^}]+\}/);
    if (!blockM) return null;
    let init = null;
    try {
      const raw = blockM[0];
      // متن داخل رشتهٔ JS صفحه با \" نقل‌قول شده؛ ساده برمی‌گردانیمش و JSON می‌خوانیم
      init = JSON.parse(raw.slice(raw.indexOf("{")).replace(/\\"/g, '"'));
    } catch (e) { return null; }
    const price = numFrom(init.last_price);
    if (price === null) return null;
    // نام و نماد در بلوک «اطلاعات ابزار» دوبار escape شده‌اند؛ پشتوانه: عنوان صفحه
    const nameM = html.match(/\\+"name\\+":\\+"([^\\"]+)\\+",\\+"tickerSymbol\\+":\\+"([^\\"]+)\\"/);
    const titleM = html.match(/<title>([^<]+?)\s+-\s*دریک نگاه/);
    const pctFrac = numFrom(init.change_pct);
    return {
      name: (titleM ? titleM[1].trim() : "") || (nameM ? nameM[1] : "") || (init.name || ""),
      symbol: nameM ? nameM[2] : "",
      price: price,                              // تومان
      change: numFrom(init.change),              // تومان
      pct: pctFrac === null ? null : pctFrac * 100,
      finalPrice: numFrom(init.final_price),
      finalChange: numFrom(init.final_change),
      yesterday: numFrom(init.yesterday_price),
      open: numFrom(init.open_price),
      low: numFrom(init.low_price),
      high: numFrom(init.high_price),
      volume: numFrom(init.volume),
      value: numFrom(init.value),
      marketCap: numFrom(init.market_cap),       // ریال
      tradeTime: init.trade_time || null,        // ISO با وقت UTC
      state: init.state || null,                 // open / closed
    };
  }

  /* نتیجهٔ جست‌وجوی نماد کمی نگه داشته می‌شود تا فشردن چندبارهٔ دکمه سرور را درگیر نکند */
  const quoteCache = {}; // symbol(lower) -> { at, data }
  const QUOTE_TTL_MS = 60 * 1000;

  /**
   * قیمت زندهٔ یک نماد بورسی را از شاخص‌بان می‌گیرد.
   * @param {string} query نماد معاملاتی (مثلاً: فولاد)
   * @returns {Promise<{name:string,symbol:string,price:number,...}>}
   */
  async function stockQuote(query) {
    const q = String(query || "").trim();
    if (!q) throw new Error("نام نماد خالی است");
    const tries = [q.replace(/\s+/g, "")];
    const noZwnj = tries[0].replace(/\u200c/g, "");
    if (noZwnj !== tries[0]) tries.push(noZwnj);
    const cached = quoteCache[tries[0].toLowerCase()];
    if (cached && (Date.now() - cached.at) < QUOTE_TTL_MS) return cached.data;
    let notFound = false, lastErr = null;
    for (let i = 0; i < tries.length; i++) {
      try {
        const html = await fetchText(
          SHAKHESBAN_URL + encodeURIComponent(tries[i]), 12000,
          (t) => t.indexOf("__next_f") >= 0,   // صفحهٔ نماد یا 404 هر دو Next.js هستند
          { okStatuses: [404] }
        );
        const data = parseShakhesban(html);
        if (data) {
          quoteCache[tries[0].toLowerCase()] = { at: Date.now(), data: data };
          return data;
        }
        notFound = true;                     // صفحه 404 یا بدون دادهٔ نماد
      } catch (e) { lastErr = e; }
    }
    if (notFound) throw new Error("نماد پیدا نشد");
    throw lastErr || new Error("نماد پیدا نشد");
  }

  return {
    fetchText, fetchJson,
    fetchTgju, fetchTgjuRows, parseTgjuRows, tgjuPrice,
    TGJU_SLUGS, TGJU_KEYWORDS, WORLD_INDICES, KEY_RATES, worldRows,
    MARKET_INDICES, marketIndexRow,
    numFrom,
    parseShakhesban, stockQuote,
  };
})();
