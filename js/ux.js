/* -*- coding: utf-8 -*-
 * ux.js — لایهٔ کوچک تعامل و حرکت برای رابط کاربری مونیو
 * فقط ظاهر را زنده می‌کند و هیچ منطق مالی/داده‌ای را تغییر نمی‌دهد:
 *   ۱) موج لمسی (ripple) روی دکمه‌ها و کارت‌ها
 *   ۲) ورود نرم کارت‌ها هنگام دیده‌شدن (بدون پنهان‌کردن دائمی محتوا)
 *   ۳) هماهنگ‌شدن با محتوایی که بعداً رندر می‌شود (داشبورد مالی و پنل مدیریت)
 */
(function () {
  "use strict";

  var doc = document;
  var reduce = false;
  try {
    reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { /* مرورگر قدیمی */ }

  doc.documentElement.classList.add("ux-ready");

  /* ------------------------------------------------------------ موج لمسی ---- */

  var RIPPLE_TARGET = ".btn, .fp-btn, .login-btn, .adm-btn, .mode-card, .tab-btn, .fp-navbtn, .fp-chip, .adm-gate-btn";

  function addRipple(target, x, y) {
    var r = target.getBoundingClientRect();
    var size = Math.max(r.width, r.height) * 1.15;
    var span = doc.createElement("span");
    span.className = "ux-ripple";
    span.style.width = span.style.height = size + "px";
    span.style.left = (x - r.left - size / 2) + "px";
    span.style.top = (y - r.top - size / 2) + "px";
    target.appendChild(span);
    window.setTimeout(function () {
      if (span.parentNode) span.parentNode.removeChild(span);
    }, 640);
  }

  if (!reduce && window.PointerEvent) {
    doc.addEventListener("pointerdown", function (e) {
      var target = e.target && e.target.closest ? e.target.closest(RIPPLE_TARGET) : null;
      if (!target || target.hasAttribute("disabled")) return;
      addRipple(target, e.clientX, e.clientY);
    }, { passive: true });
  }

  /* --------------------------------------------------- ورود نرم کارت‌ها ---- */

  var REVEAL = ".fp-card, .fp-kpi, .card-frame, .stat-card, .adm-card, .adm-kpi, .mode-card";
  var observer = null;

  function revealNow(node) {
    node.classList.add("ux-in");
    if (observer) observer.unobserve(node);
  }

  if (!reduce && "IntersectionObserver" in window) {
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) revealNow(en.target);
      });
    }, { root: null, rootMargin: "0px 0px -4% 0px", threshold: 0.02 });
  }

  function mark(root, stagger) {
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll(REVEAL);
    Array.prototype.forEach.call(nodes, function (node, i) {
      if (node.classList.contains("ux-reveal") || node.classList.contains("ux-in")) return;
      var r = node.getBoundingClientRect();
      // چیزی که همین حالا دیده می‌شود هرگز پنهان نمی‌شود؛ فقط کارت‌های
      // پایین صفحه با اسکرول نرم بالا می‌آیند. این کار از چشمک‌زدن در
      // رندرهای پیاپی داشبورد جلوگیری می‌کند.
      if (r.top < window.innerHeight - 40 && r.bottom > 0) return;
      node.classList.add("ux-reveal");
      if (stagger) node.style.transitionDelay = Math.min(i % 8, 7) * 38 + "ms";
      if (observer) observer.observe(node);
      else node.classList.add("ux-in");
    });
  }

  function watch(id) {
    var box = doc.getElementById(id);
    if (!box) return;
    var timer = null;
    mark(box, true);
    if (!("MutationObserver" in window)) return;
    new MutationObserver(function () {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(function () { mark(box, true); }, 70);
    }).observe(box, { childList: true, subtree: true });
  }

  function boot() {
    mark(doc, false);
    watch("fpBody");
    watch("admContent");
    watch("monioRoot");
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
