/* -*- coding: utf-8 -*-
 * ux-v2.js — تعامل‌های ارتقای بزرگ رابط کاربری مونیو
 * ------------------------------------------------------------------
 * ۱) نشانگر لغزان تب‌ها (pill) که با تغییر تب نرم جابه‌جا می‌شود
 * ۲) اسکرول خودکار تب فعال به وسط نوار
 * ۳) هماهنگی با تب‌های پویا و تغییر اندازه/چرخش صفحه
 * هیچ منطق داده‌ای یا مالی تغییر نمی‌کند و با
 * prefers-reduced-motion کاملاً سازگار است.
 */
(function () {
  "use strict";

  var DOC = document;
  var reduce = false;
  try {
    reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) { /* مرورگر قدیمی */ }

  var INK = "ux-tab-ink";

  function px(v) { return (parseFloat(v) || 0) + "px"; }

  function position(bar) {
    var ink = bar.querySelector("." + INK);
    var active = bar.querySelector(".tab-btn.active");
    if (!ink || !active) return;

    var b = active.getBoundingClientRect();
    var r = bar.getBoundingClientRect();
    var cs = getComputedStyle(bar);
    var bl = parseFloat(cs.borderLeftWidth) || 0;
    var bt = parseFloat(cs.borderTopWidth) || 0;

    // افزودن مقدار اسکرول، مختصات محتوا را می‌دهد تا نشانگر
    // هنگام اسکرول افقی نوار هم دقیقاً روی دکمه بماند.
    var x = b.left - r.left - bl + (bar.scrollLeft || 0);
    var y = b.top - r.top - bt + (bar.scrollTop || 0);

    ink.style.width = b.width + "px";
    ink.style.height = b.height + "px";
    ink.style.transform = "translate(" + x + "px," + y + "px)";
  }

  function ensureInk(bar) {
    if (!bar) return null;
    var ink = bar.querySelector("." + INK);
    if (!ink) {
      ink = DOC.createElement("span");
      ink.className = INK;
      ink.setAttribute("aria-hidden", "true");
      bar.insertBefore(ink, bar.firstChild);
      bar.classList.add("has-ink");
      // اولین قالب‌بندی بعد از درج، بدون انیمیشن پرش
      if (!reduce) {
        ink.style.transition = "none";
        void ink.offsetWidth;
        ink.style.transition = "";
      }
    }
    return ink;
  }

  function scrollActive(bar) {
    var active = bar.querySelector(".tab-btn.active");
    if (!active || !bar.scrollWidth || bar.scrollWidth <= bar.clientWidth + 2) return;
    try {
      active.scrollIntoView({ inline: "center", block: "nearest", behavior: reduce ? "auto" : "smooth" });
    } catch (e) {
      // مرورگر قدیمی: بدون اسکرول نرم
      try { active.scrollIntoView(false); } catch (e2) {}
    }
  }

  function setup(bar) {
    if (!bar || bar.dataset.ux2Ready === "1") {
      if (bar) position(bar);
      return;
    }
    bar.dataset.ux2Ready = "1";
    ensureInk(bar);
    position(bar);
    scrollActive(bar);

    // کلیک/تغییر تب: موقعیت را در چند فریم جلوتر هماهنگ کن
    bar.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest(".tab-btn") : null;
      if (!btn) return;
      window.requestAnimationFrame(function () { position(bar); });
      window.setTimeout(function () { position(bar); scrollActive(bar); }, 60);
      window.setTimeout(function () { position(bar); }, 260);
    }, { passive: true });

    // اگر کلاس active توسط کدهای دیگر عوض شد
    if (!bar._ux2MO && "MutationObserver" in window) {
      bar._ux2MO = new MutationObserver(function () { position(bar); });
      bar._ux2MO.observe(bar, {
        subtree: true,
        attributes: true,
        attributeFilter: ["class"]
      });
    }
  }

  function all() {
    var bars = DOC.querySelectorAll(".tab-bar");
    Array.prototype.forEach.call(bars, setup);
  }

  var rafId = 0;
  function onResize() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = window.requestAnimationFrame(function () {
      Array.prototype.forEach.call(DOC.querySelectorAll(".tab-bar"), position);
    });
  }

  function boot() {
    all();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });

    // تب‌هایی که دیرتر ساخته می‌شوند (مثلاً بعد از ورود)
    if ("MutationObserver" in window) {
      var mo = new MutationObserver(function () { all(); });
      mo.observe(DOC.body, { childList: true, subtree: true });
    }
    // اگر فونت دیرتر آماده شد، دوباره اندازه‌گیری کن
    if (DOC.fonts && DOC.fonts.ready && DOC.fonts.ready.then) {
      DOC.fonts.ready.then(onResize).catch(function () {});
    }
  }

  if (DOC.readyState === "loading") DOC.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
