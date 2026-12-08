/* -*- coding: utf-8 -*-
 * pro-ui.js — مونیو / تعامل‌های ارتقای UX
 * ------------------------------------------------------------------
 * ۱) نوار پیشرفت اسکرول  ۲) ورود نرم کارت‌ها هنگام دیده‌شدن
 * ۳) ریپل روی دکمه‌ها     ۴) کج‌شدن سه‌بعدی کارت‌های انتخاب بخش
 * ۵) شمارش پویای عددها    ۶) دکمهٔ بازگشت به بالا
 * ۷) کانفتی برای پیام‌های موفقیت (فقط رنگ‌های مونیو)
 * هیچ منطق داده‌ای تغییر نمی‌کند؛ با prefers-reduced-motion سازگار است.
 */
(function () {
  "use strict";

  var DOC = document;
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}

  var COLORS = ["#A20222", "#EEB05D", "#D26707", "#039FB8", "#7BB76D", "#401A87", "#D69376"];

  function $(sel, root) { return (root || DOC).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || DOC).querySelectorAll(sel)); }

  // ============================================ ۱) نوار پیشرفت اسکرول ==== //

  var bar;
  function buildBar() {
    bar = DOC.createElement("div");
    bar.id = "proProgress";
    bar.setAttribute("aria-hidden", "true");
    bar.innerHTML = "<i></i>";
    DOC.body.appendChild(bar);
  }

  /** بلندترین عنصر اسکرول‌شونده که الان دیده می‌شود (پنجره یا محتوای اپ). */
  function scroller() {
    var cands = [DOC.scrollingElement || DOC.documentElement]
      .concat($$("#app.visible, #financeApp.visible, .main-area, .content, #content"));
    var best = cands[0], bestRange = 0;
    cands.forEach(function (el) {
      if (!el || !el.offsetParent && el !== cands[0]) return;
      var range = el.scrollHeight - el.clientHeight;
      var cs = el === cands[0] ? "auto" : getComputedStyle(el).overflowY;
      if (range > bestRange && (cs === "auto" || cs === "scroll" || el === cands[0])) { best = el; bestRange = range; }
    });
    return best;
  }

  var top;
  function buildTop() {
    top = DOC.createElement("button");
    top.id = "proTop";
    top.type = "button";
    top.setAttribute("aria-label", "بازگشت به بالای صفحه");
    top.textContent = "↑";
    top.addEventListener("click", function () {
      var s = scroller();
      try { s.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); } catch (e) { s.scrollTop = 0; }
    });
    DOC.body.appendChild(top);
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var s = scroller();
      var range = s.scrollHeight - s.clientHeight;
      var p = range > 0 ? Math.min(1, Math.max(0, s.scrollTop / range)) : 0;
      if (bar) bar.firstChild.style.transform = "scaleX(" + p.toFixed(4) + ")";
      if (top) top.classList.toggle("on", s.scrollTop > 420);
    });
  }

  // ======================================== ۲) ورود نرم کارت‌ها ==== //

  var REVEAL_SEL = [
    ".card", ".stat-card", ".goal-card", ".hub-hero", ".landing-hero", ".game-stat", ".fp-card", ".fp-kpi", ".fp-chartbox",
    ".path-next", ".mode-headline", ".login-card"
  ].join(",");

  var io = null;
  if ("IntersectionObserver" in window && !reduce) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("pro-in");
          io.unobserve(en.target);
          countUp(en.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
  }

  function scan(root) {
    var list = $$(REVEAL_SEL, root);
    if (root && root.matches && root.matches(REVEAL_SEL)) list.unshift(root);
    var n = 0;
    list.forEach(function (el) {
      if (el.__pro) return;
      el.__pro = 1;
      if (!io) { countUp(el); return; }
      // اگر همین حالا بیرون از دید است، افکت بگیرد؛ وگرنه بی‌صدا نمایش داده شود
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      el.classList.add("pro-reveal");
      el.style.setProperty("--pro-d", Math.min(n++ * 45, 360) + "ms");
      io.observe(el);
    });
  }

  // ============================================ ۳) ریپل دکمه‌ها ==== //

  var RIPPLE_SEL = ".btn, .login-btn, .mode-card, .dlg-btn, .tab-btn, .nav-item, .comm-fab, .mission-btn";

  function onPointerDown(e) {
    if (reduce) return;
    var host = e.target.closest && e.target.closest(RIPPLE_SEL);
    if (!host || host.disabled) return;
    var rect = host.getBoundingClientRect();
    var size = Math.max(rect.width, rect.height) * 2;
    var dot = DOC.createElement("span");
    dot.className = "pro-ripple";
    dot.style.width = dot.style.height = size + "px";
    dot.style.left = (e.clientX - rect.left - size / 2) + "px";
    dot.style.top = (e.clientY - rect.top - size / 2) + "px";
    var pos = getComputedStyle(host).position;
    if (pos === "static") host.style.position = "relative";
    host.classList.add("pro-ripple-host");
    host.appendChild(dot);
    setTimeout(function () { try { dot.remove(); } catch (er) {} }, 700);
  }

  // ====================================== ۴) کج‌شدن کارت‌های انتخاب بخش ==== //

  function applyMove(e) {
    if (reduce) return;
    var gl = e.target.closest && e.target.closest(".card, .fp-card");
    if (gl) {
      var gr = gl.getBoundingClientRect();
      gl.style.setProperty("--mx", ((e.clientX - gr.left) / gr.width * 100).toFixed(1) + "%");
      gl.style.setProperty("--my", ((e.clientY - gr.top) / gr.height * 100).toFixed(1) + "%");
    }
    var card = e.target.closest && e.target.closest(".mode-card");
    if (!card) return;
    var r = card.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width;
    var y = (e.clientY - r.top) / r.height;
    card.style.setProperty("--ry", ((x - 0.5) * -9).toFixed(2) + "deg");
    card.style.setProperty("--rx", ((y - 0.5) * 9).toFixed(2) + "deg");
    card.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    card.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  }
  // حرکت ماوس با rAF گاز می‌گیرد تا هم‌زمان یک فریم بیشتر پردازش نشود
  // (نقش گرادیان دنبال‌کنندهٔ ماوس در هر تکان ماوس بازرسم می‌شد و هاور را می‌لرزاند)
  var moveQueued = false, lastMove = null;
  function onMove(e) {
    lastMove = e;
    if (moveQueued) return;
    moveQueued = true;
    requestAnimationFrame(function () {
      moveQueued = false;
      if (lastMove) applyMove(lastMove);
    });
  }
  function onLeave(e) {
    var card = e.target.closest && e.target.closest(".mode-card");
    if (!card) return;
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  }

  // ========================================== ۵) شمارش پویای عددها ==== //

  var FA = "۰۱۲۳۴۵۶۷۸۹";
  function toLatin(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return FA.indexOf(d); })
      .replace(/٬/g, ",").replace(/٫/g, ".");
  }
  function fmt(n, persian, sep) {
    var s = String(Math.round(n));
    if (sep) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    if (persian) s = s.replace(/\d/g, function (d) { return FA[d]; });
    return s;
  }

  function countUp(root) {
    if (reduce) return;
    var targets = $$(".stat-value, .game-stat-value", root);
    if (root.matches && root.matches(".stat-value, .game-stat-value")) targets.push(root);
    targets.forEach(function (el) {
      if (el.__cnt || el.children.length) return;
      var node = el.firstChild;
      if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return;
      var txt = node.nodeValue;
      var m = txt.match(/[0-9۰-۹][0-9۰-۹,٬]*/);
      if (!m) return;
      var raw = toLatin(m[0]);
      if (/[0-9۰-۹][.٫\/][0-9۰-۹]/.test(txt)) return; // اعشار یا تاریخ را دست نزن
      var target = parseInt(raw.replace(/,/g, ""), 10);
      if (!isFinite(target) || target < 10 || target > 1e12) return;
      el.__cnt = 1;
      var persian = /[۰-۹]/.test(m[0]);
      var sepChar = /٬/.test(m[0]) ? "٬" : (/,/.test(m[0]) ? "," : "");
      var pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length);
      var t0 = null, dur = 900;
      function step(ts) {
        if (!el.isConnected) return;
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        node.nodeValue = pre + fmt(target * eased, persian, sepChar) + post;
        if (p < 1) requestAnimationFrame(step); else node.nodeValue = txt;
      }
      requestAnimationFrame(step);
    });
  }

  // ======================================================== ۷) کانفتی ==== //

  var cv, cx, parts = [], raf = 0;

  function confetti(x, y) {
    if (reduce) return;
    if (!cv) {
      cv = DOC.createElement("canvas");
      cv.id = "proConfetti";
      cv.setAttribute("aria-hidden", "true");
      DOC.body.appendChild(cv);
      cx = cv.getContext("2d");
    }
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    var ox = x == null ? cv.width / 2 : x;
    var oy = y == null ? cv.height * 0.32 : y;
    for (var i = 0; i < 90; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 4 + Math.random() * 9;
      parts.push({
        x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5,
        w: 6 + Math.random() * 7, h: 4 + Math.random() * 6,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        c: COLORS[(Math.random() * COLORS.length) | 0], life: 1
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    cx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(function (p) { return p.life > 0 && p.y < cv.height + 40; });
    parts.forEach(function (p) {
      p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life -= 0.006;
      cx.save();
      cx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
      cx.translate(p.x, p.y); cx.rotate(p.r);
      cx.fillStyle = p.c;
      cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cx.restore();
    });
    if (parts.length) raf = requestAnimationFrame(tick);
    else { raf = 0; cx.clearRect(0, 0, cv.width, cv.height); }
  }

  var WIN_ICONS = /🎉|🏆|🥇|🥈|🥉|🏅|🎖|🎓|🌟|⭐|🎊|👏/;
  function watchToasts() {
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1 || !n.classList || !n.classList.contains("toast")) return;
          var ico = n.querySelector(".toast-icon");
          if (ico && WIN_ICONS.test(ico.textContent)) confetti();
        });
      });
    }).observe(DOC.body, { childList: true });
  }

  // ============================================================== راه‌اندازی ==== //

  function init() {
    buildBar();
    buildTop();

    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll, { passive: true });
    DOC.addEventListener("pointerdown", onPointerDown, { passive: true });
    DOC.addEventListener("pointermove", onMove, { passive: true });
    DOC.addEventListener("pointerout", onLeave, { passive: true });

    scan(DOC.body);
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; scan(DOC.body); onScroll(); });
    }).observe(DOC.body, { childList: true, subtree: true });

    watchToasts();
    onScroll();
  }

  window.ProUI = { confetti: confetti, rescan: function () { scan(DOC.body); } };

  if (DOC.readyState === "loading") DOC.addEventListener("DOMContentLoaded", init);
  else init();
})();
