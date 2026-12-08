/* -*- coding: utf-8 -*-
 * تب بازار — داده زندهٔ بازار
 *   شاخص کل بورس تهران، شاخص کل فرابورس و نرخ‌های کلیدی ← tgju.org (با پراکسی CORS)
 *   قیمت نمادهای بورسی (جست‌وجو) ← shakhesban.com (شاخص‌بان، بازار آنلاین tgju)
 */
"use strict";

const TabMarket = (() => {
  const AUTO_REFRESH_MS = 5 * 60 * 1000;
  const GREEN = "#2B6A0F";
  const RED = "#A20222";
  const USD_SLUGS = new Set(["ons", "oil_brent", "crypto-bitcoin", "silver"]);

  let spinner, status, refreshBtn, errorEl, timer, symbolInput, symbolBtn, symbolResult, symbolCards;
  let busy = false, searching = false;
  const cards = {};
  const symCards = {};

  const num = (v, d = 0) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
  const fa = (t) => TextFmt.faDigits(String(t));
  const money = (n) => fa(TextFmt.fmtMoney(n));

  /* ------------------------------ UI ------------------------------ */

  function buildCards(gridId, defs, store) {
    const grid = document.getElementById(gridId);
    grid.innerHTML = "";
    defs.forEach(([key, label]) => {
      const c = W.statCard(label, "—", gridId + "-" + key);
      store[key] = c.querySelector(".stat-value");
      grid.appendChild(c);
    });
  }

  function init() {
    spinner = document.getElementById("mktSpinner");
    status = document.getElementById("mktStatus");
    refreshBtn = document.getElementById("mktRefresh");
    errorEl = document.getElementById("mktError");
    symbolInput = document.getElementById("mktSymbol");
    symbolBtn = document.getElementById("mktSymbolBtn");
    symbolResult = document.getElementById("mktSymbolResult");
    symbolCards = document.getElementById("mktSymbolCards");

    refreshBtn.addEventListener("click", loadMarket);
    symbolBtn.addEventListener("click", searchSymbol);
    symbolInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); searchSymbol(); }
    });
    timer = setInterval(loadMarket, AUTO_REFRESH_MS);

    const indexDefs = (prefix, label) => [
      [prefix + "_index", `📈 ${label}`],
      [prefix + "_change", `📉 تغییر ${label.replace("شاخص کل ", "")}`],
      [prefix + "_pct", `📊 درصد تغییر`],
    ];
    buildCards("mktBourseCards", indexDefs("b", "شاخص کل بورس"), cards);
    buildCards("mktFarabourseCards", indexDefs("f", "شاخص کل فرابورس"), cards);
    buildCards("mktRateCards", Net.KEY_RATES.map(([slug, label]) => ["r_" + slug, label]), cards);
    buildCards("mktSymbolCards", [
      ["s_price", "💰 آخرین قیمت (تومان)"],
      ["s_change", "📉 تغییر قیمت"],
      ["s_pct", "📊 درصد تغییر"],
      ["s_final", "🏁 قیمت پایانی"],
      ["s_high", "🔺 بیشترین قیمت"],
      ["s_low", "🔻 کمترین قیمت"],
    ], symCards);

    loadMarket();
  }

  /* ---------------------------- دریافت داده ---------------------------- */

  async function loadMarket() {
    if (busy) return;
    busy = true;
    spinner.classList.add("spinning");
    status.textContent = "در حال دریافت اطلاعات بازار...";
    refreshBtn.disabled = true;
    errorEl.classList.add("hidden");
    try {
      const rows = await Net.fetchTgjuRows();
      Net.MARKET_INDICES.forEach((def) => renderIndex(rows, def, def.key === "bourse" ? "b" : "f"));
      renderRates(rows);
      const now = Jalali.jalaliNow();
      const d = new Date();
      const p = (n) => String(n).padStart(2, "0");
      status.textContent =
        `آخرین به‌روزرسانی: ${TextFmt.faDigits(`${now.jy}/${p(now.jm)}/${p(now.jd)} - ${p(d.getHours())}:${p(d.getMinutes())}`)}`;
    } catch (e) {
      status.textContent = "خطا در دریافت اطلاعات بازار";
      errorEl.textContent = `⚠️ برای دریافت قیمت‌ها به اینترنت نیاز است. جزئیات خطا: ${e.message || e}`;
      errorEl.classList.remove("hidden");
    } finally {
      spinner.classList.remove("spinning");
      refreshBtn.disabled = false;
      busy = false;
    }
  }

  /* ----------------------------- نمایش‌ها ----------------------------- */

  function pctColor(el, pct) {
    el.style.color = (pct === null || pct === undefined) ? ""
      : (pct >= 0 ? GREEN : RED);
  }

  function renderIndex(rows, def, prefix) {
    const elI = cards[prefix + "_index"];
    const elC = cards[prefix + "_change"];
    const elP = cards[prefix + "_pct"];
    const idx = Net.marketIndexRow(rows, def);
    if (!idx || idx.price === null) {
      elI.textContent = "—"; elC.textContent = "—"; elP.textContent = "—";
      pctColor(elC, null); pctColor(elP, null);
      return;
    }
    elI.textContent = `${money(idx.price)} واحد`;

    let change = idx.change, pct = idx.pct;
    if (pct === null || pct === undefined) {
      if (change !== null && change !== undefined && idx.price - change !== 0) {
        pct = (change / (idx.price - change)) * 100;
      }
    }
    if (change !== null && change !== undefined) {
      const sign = change >= 0 ? "+" : "−";
      elC.textContent = `${sign}${money(Math.abs(change))} واحد`;
      pctColor(elC, change);
    } else {
      elC.textContent = "—";
      pctColor(elC, null);
    }
    if (pct !== null && pct !== undefined) {
      elP.textContent = TextFmt.fmtPercent(pct, 2);
      pctColor(elP, pct);
    } else {
      elP.textContent = "—";
      pctColor(elP, null);
    }
  }

  function renderRates(rows) {
    Net.KEY_RATES.forEach(([slug]) => {
      const el = cards["r_" + slug];
      if (!el) return;
      const r = rows[slug];
      if (!r || r.price === null) {
        el.textContent = "—";
        pctColor(el, null);
        return;
      }
      const unit = USD_SLUGS.has(slug) ? "دلار" : "ریال";
      el.textContent = `${money(r.price)} ${unit}`;
      pctColor(el, r.pct);
    });
  }

  /* --------------------- جست‌وجوی نماد (شاخص‌بان) --------------------- */

  function fmtTehranTime(iso) {
    if (!iso) return "";
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit",
      }).format(new Date(iso));
    } catch (e) { return ""; }
  }

  function setSym(key, text, colorBy) {
    const el = symCards[key];
    if (!el) return;
    el.textContent = text;
    pctColor(el, colorBy);
  }

  function toman(n) {
    return (n === null || n === undefined) ? "—" : `${money(Math.round(n))} تومان`;
  }

  function showQuote(s, q) {
    const name = s.name || q;
    const sym = s.symbol || q;
    symbolCards.classList.remove("hidden");
    setSym("s_price", toman(s.price), s.change);
    if (s.change !== null && s.change !== undefined) {
      const sign = s.change >= 0 ? "+" : "−";
      setSym("s_change", `${sign}${money(Math.round(Math.abs(s.change)))} تومان`, s.change);
    } else setSym("s_change", "—", null);
    setSym("s_pct", (s.pct === null || s.pct === undefined) ? "—" : TextFmt.fmtPercent(s.pct, 2), s.pct);
    setSym("s_final", toman(s.finalPrice), s.finalChange);
    setSym("s_high", toman(s.high), null);
    setSym("s_low", toman(s.low), null);
    symbolResult.style.color = "";
    const time = fmtTehranTime(s.tradeTime);
    const state = s.state === "open" ? " — بازار باز است" : "";
    symbolResult.textContent = `${name} (${sym})${time ? ` — آخرین معامله ساعت ${time}` : ""}${state}`;
  }

  async function searchSymbol() {
    if (searching) return;
    const q = (symbolInput.value || "").trim();
    symbolCards.classList.add("hidden");
    symbolResult.style.color = "";
    if (!q) {
      symbolResult.textContent = "⚠️ ابتدا نام نماد را بنویسید (مثلاً: فولاد).";
      return;
    }
    searching = true;
    symbolBtn.disabled = true;
    symbolResult.textContent = "در حال جست‌وجوی نماد...";
    try {
      const s = await Net.stockQuote(q);
      showQuote(s, q);
    } catch (e) {
      symbolResult.textContent =
        "⚠️ نمادی با این نام پیدا نشد. نام «نماد معاملاتی» را دقیق بنویسید " +
        "(مثلاً: فولاد، خودرو، شپنا، اخابر)؛ نام شرکت جست‌وجو نمی‌شود.";
    } finally {
      symbolBtn.disabled = false;
      searching = false;
    }
  }

  function dispose() {
    if (timer) clearInterval(timer);
  }

  return { init, refresh: loadMarket, dispose };
})();
