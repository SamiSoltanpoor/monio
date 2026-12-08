/* تب ارز و طلا — mirrors ui/currency_tab.py + core/currency_service.py (tgju.org) */
"use strict";

const TabCurrency = (() => {
  const AUTO_REFRESH_MS = 5 * 60 * 1000;
  const CURRENCIES = [
    ["price_dollar_rl", "💵 دلار آمریکا"],
    ["price_eur", "💶 یورو"],
    ["price_gbp", "💷 پوند انگلیس"],
    ["price_aed", "🏦 درهم امارات"],
    ["price_try", "🇹🇷 لیر ترکیه"],
  ];
  const GOLD = [
    ["geram18", "طلای ۱۸ عیار"],
    ["geram24", "طلای ۲۴ عیار"],
    ["mesghal", "مثقال طلا"],
  ];
  const COINS = [
    ["sekee", "سکه امامی"],
    ["nim", "نیم سکه"],
  ];

  let spinner, status, refreshBtn, errorEl, timer, loading = false;

  function init() {
    spinner = document.getElementById("curSpinner");
    status = document.getElementById("curStatus");
    refreshBtn = document.getElementById("curRefresh");
    errorEl = document.getElementById("curError");
    refreshBtn.addEventListener("click", loadPrices);
    timer = setInterval(loadPrices, AUTO_REFRESH_MS);
    loadPrices();
  }

  async function loadPrices() {
    if (loading) return;
    loading = true;
    spinner.classList.add("spinning");
    status.textContent = "در حال دریافت قیمت‌ها...";
    refreshBtn.disabled = true;
    errorEl.classList.add("hidden");
    try {
      const map = await Net.fetchTgju();
      fillGrid("curGridCurrency", CURRENCIES, map);
      fillGrid("curGridGold", GOLD, map);
      fillGrid("curGridCoins", COINS, map);
      const now = Jalali.jalaliNow();
      const d = new Date();
      const p = (n) => String(n).padStart(2, "0");
      status.textContent =
        `آخرین به‌روزرسانی: ${now.jy}/${p(now.jm)}/${p(now.jd)} - ${p(d.getHours())}:${p(d.getMinutes())}`;
    } catch (e) {
      status.textContent = "خطا در دریافت اطلاعات";
      errorEl.textContent = `⚠️ برای دریافت قیمت‌ها به اینترنت نیاز است. جزئیات خطا: ${e.message || e}`;
      errorEl.classList.remove("hidden");
    } finally {
      spinner.classList.remove("spinning");
      refreshBtn.disabled = false;
      loading = false;
    }
  }

  function fillGrid(gridId, mapping, map) {
    const grid = document.getElementById(gridId);
    grid.innerHTML = "";
    const items = mapping
      .filter(([slug]) => map[slug] !== undefined && map[slug] !== null)
      .map(([slug, label]) => [label, TextFmt.fmtMoney(map[slug])]);
    if (!items.length) {
      const l = document.createElement("div");
      l.className = "status-note";
      l.textContent = "داده‌ای موجود نیست";
      grid.appendChild(l);
      return;
    }
    items.forEach(([label, price]) => {
      const card = document.createElement("div");
      card.className = "stat-card";
      const t = document.createElement("div");
      t.className = "stat-label";
      t.textContent = label;
      const v = document.createElement("div");
      v.className = "stat-value num";
      v.style.color = "#3B0A15";
      v.textContent = price + " ریال";
      card.append(t, v);
      grid.appendChild(card);
    });
  }

  function dispose() {
    if (timer) clearInterval(timer);
  }

  return { init, refresh: loadPrices, dispose };
})();
