/* -*- coding: utf-8 -*-
 * loading.js — معادل ui/splash.py (اسپلش) و LoadingOverlay (لایه هنگام تعویض تب)
 * ورود برنامه: ۶ مرحله در ۳۰۰۰ میلی‌ثانیه؛ تعویض تب: ۳۵۰ میلی‌ثانیه.
 */
(function (global) {
  "use strict";

  var SPLASH_STEPS = [
    [0, "بیدار کردن مغز پول‌ساز... 🧠", "🧠"],
    [14, "چیدن درس‌های بامزه روی هم... 📚", "📚"],
    [28, "شمردن سکه‌ها و اسکناس‌ها... 🪙", "🪙"],
    [43, "کشیدن نمودارهای رنگی... 📈", "📈"],
    [57, "پر کردن قلک پس‌انداز... 🐷", "🐷"],
    [71, "روشن کردن بازی‌های هیجان‌انگیز... 🎮", "🎮"],
    [86, "چسباندن نشان‌ها و گواهی‌ها... 🏆", "🏆"],
    [100, "همه چیز آماده است؛ بزن بریم! 🎉", "🎉"],
  ];
  var SPLASH_TOTAL_MS = 3000;

  var TAB_LOADING_MESSAGES = {
    market: "داشبورد دارد مرتب می‌شود... 🏠",
    buy: "فرم خرید آماده می‌شود... 📥",
    sell: "فرم فروش آماده می‌شود... 📤",
    dividend: "سود نقدی در حال محاسبه است... 💰",
    charts: "نمودارها در حال رنگ‌آمیزی‌اند... 📈",
    currency: "قیمت ارز و طلا در حال به‌روزرسانی است... 💱",
    market_data: "داده‌های بازار در راه‌اند... 📊",
    reports: "گزارش در حال آماده‌سازی است... 🗂",
    ai: "دستیار هوشمند دارد فکر می‌کند... 🤖",
    finance: "خرج و درآمد در حال بارگذاری است... 💸",
    piggy: "قلک در حال تکان خوردن است... 🐷",
  };

  // ----------------------------------------------------------------- اسپلش ----

  function runSplash(onDone) {
    var el = document.getElementById("splash");
    if (!el) { onDone(); return; }

    var barFill = el.querySelector("#splash-fill");
    var pctLabel = el.querySelector("#splash-pct");
    var msgLabel = el.querySelector("#splash-msg");
    var mascot = el.querySelector("#splashMascot");

    el.classList.add("splash-visible");
    var stepIndex = 0;
    var delay = SPLASH_TOTAL_MS / SPLASH_STEPS.length;

    function runStep() {
      if (stepIndex >= SPLASH_STEPS.length) {
        el.classList.remove("splash-visible");
        el.classList.add("splash-hidden");
        setTimeout(function () { el.style.display = "none"; }, 350);
        try { onDone(); } catch (e) { console.error(e); }
        return;
      }
      var step = SPLASH_STEPS[stepIndex];
      var pct = step[0], msg = step[1], emoji = step[2];
      // یک عنصر جابه‌جا/ناقص نباید زنجیرهٔ اسپلش را برای همیشه متوقف کند
      try {
        if (barFill) barFill.style.width = pct + "%";
        if (pctLabel) pctLabel.textContent = (global.TextFmt ? TextFmt.faDigits(pct) : pct) + "٪";
        if (msgLabel) msgLabel.textContent = msg;
        if (mascot && emoji) {
          mascot.textContent = emoji;
          mascot.classList.remove("pop");
          void mascot.offsetWidth; // ریست انیمیشن
          mascot.classList.add("pop");
        }
      } catch (e) { /* ادامهٔ مراحل */ }
      stepIndex++;
      setTimeout(runStep, delay);
    }
    runStep();
  }

  // ----------------------------------------------------- لایهٔ تعویض تب ----

  var overlayTimer = null;

  function showOverlay(tabKey, ms) {
    var el = document.getElementById("loadingOverlay");
    if (!el) return;
    var msg = TAB_LOADING_MESSAGES[tabKey] || "در حال بارگذاری...";
    el.querySelector("#overlayMsg").textContent = msg;
    el.classList.add("visible");
    var spinner = el.querySelector(".overlay-spinner");
    if (spinner) spinner.classList.add("spinning");
    if (overlayTimer) clearTimeout(overlayTimer);
    overlayTimer = setTimeout(hideOverlay, ms === undefined ? 350 : ms);
  }

  function hideOverlay() {
    var el = document.getElementById("loadingOverlay");
    if (!el) return;
    el.classList.remove("visible");
    var spinner = el.querySelector(".overlay-spinner");
    if (spinner) spinner.classList.remove("spinning");
  }

  global.Loading = {
    runSplash: runSplash,
    showOverlay: showOverlay,
    hideOverlay: hideOverlay,
    TAB_LOADING_MESSAGES: TAB_LOADING_MESSAGES,
    SPLASH_STEPS: SPLASH_STEPS,
  };
})(window);
