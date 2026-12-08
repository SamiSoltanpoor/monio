/* -*- coding: utf-8 -*-
 * toast.js — نوتیفیکیشن‌های یکپارچهٔ برنامه (بالا و سمت راست)
 *
 * ویژگی‌ها:
 *  - بالا-راست صفحه؛ در گوشی تمام‌عرض زیر لبهٔ بالای صفحه
 *  - مدت نمایش متناسب با طول متن (حداقل ۵ ثانیه) و خطاها بیشتر می‌مانند
 *  - با رفتن موس روی آن یا لمس کردنش، شمارش متوقف می‌شود
 *  - دکمهٔ بستن، نوار زمان، چیدمان زیر هم، حذف پیام‌های تکراری
 *  - برای خوانندهٔ صفحه (aria-live) اعلام می‌شود
 *
 * API:
 *   Toast.show(icon, title, message, accent, ms)   ← بخش خرج و درآمد و بقیه
 *   Toast.simple(message, type)                    ← type: ok | success | error | warn | info
 */
(function (global) {
  "use strict";

  var MAX_VISIBLE = 4;
  var host = null;
  var TYPES = {
    ok: { icon: "✅", accent: "#2E7D32" },
    success: { icon: "✅", accent: "#2E7D32" },
    error: { icon: "❌", accent: "#C62828" },
    warn: { icon: "⚠️", accent: "#D26707" },
    info: { icon: "ℹ️", accent: "#0B4F8A" }
  };

  function ensureHost() {
    if (host && document.body.contains(host)) return host;
    host = document.createElement("div");
    host.id = "mnToastHost";
    host.className = "mn-toast-host";
    host.setAttribute("role", "region");
    host.setAttribute("aria-live", "polite");
    host.setAttribute("aria-label", "اعلان‌ها");
    document.body.appendChild(host);
    return host;
  }

  /** مدت نمایش بر اساس طول متن: خواندن راحت و بدون عجله */
  function durationFor(text, isError) {
    var len = String(text || "").length;
    var ms = 5000 + len * 45;
    if (isError) ms += 1500;
    return Math.max(5000, Math.min(ms, 10000));
  }

  function showToast(icon, title, message, accent, ms) {
    var h = ensureHost();
    accent = accent || "#D26707";
    title = title || "";
    message = message || "";
    var total = ms === undefined ? durationFor(title + " " + message, accent === "#C62828") : ms;

    // پیام تکراری که همین الان دیده می‌شود: فقط شمارش دوباره از اول
    var kids = h.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k._alive && k._sig === icon + "|" + title + "|" + message) { k._restart(); return { close: k._close, el: k }; }
    }
    while (h.children.length >= MAX_VISIBLE) { var first = h.firstChild; if (first._close) first._close(true); else first.remove(); }

    var el = document.createElement("div");
    el.className = "mn-toast";
    el._alive = true;
    el._sig = icon + "|" + title + "|" + message;
    el.style.setProperty("--mn-accent", accent);
    el.style.setProperty("--mn-dur", total + "ms");
    el.setAttribute("role", accent === "#C62828" ? "alert" : "status");

    var ic = document.createElement("div");
    ic.className = "mn-toast-icon";
    ic.textContent = icon || "ℹ️";
    var body = document.createElement("div");
    body.className = "mn-toast-body";
    if (title) { var t = document.createElement("div"); t.className = "mn-toast-title"; t.textContent = title; body.appendChild(t); }
    if (message) { var m = document.createElement("div"); m.className = "mn-toast-msg"; m.textContent = message; body.appendChild(m); }
    var x = document.createElement("button");
    x.type = "button"; x.className = "mn-toast-x"; x.setAttribute("aria-label", "بستن"); x.textContent = "✕";
    var bar = document.createElement("div");
    bar.className = "mn-toast-bar";
    el.appendChild(ic); el.appendChild(body); el.appendChild(x); el.appendChild(bar);
    h.appendChild(el);

    var timer = null, remaining = total, startedAt = 0, paused = false;
    function run() { startedAt = Date.now(); clearTimeout(timer); timer = setTimeout(close, remaining); }
    function pause() {
      if (paused || !el._alive) return;
      paused = true; clearTimeout(timer);
      remaining = Math.max(1200, remaining - (Date.now() - startedAt));
      el.classList.add("paused");
    }
    function resume() {
      if (!paused || !el._alive) return;
      paused = false; el.classList.remove("paused");
      el.style.setProperty("--mn-dur", remaining + "ms");
      bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = "";
      run();
    }
    function close(instant) {
      if (!el._alive) return;
      el._alive = false; clearTimeout(timer);
      if (instant === true) { el.remove(); return; }
      el.classList.add("leaving");
      setTimeout(function () { try { el.remove(); } catch (e) {} }, 260);
    }
    el._close = close;
    el._restart = function () {
      paused = false; el.classList.remove("paused"); remaining = total;
      el.style.setProperty("--mn-dur", total + "ms");
      bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = "";
      run();
    };

    el.addEventListener("mouseenter", pause);
    el.addEventListener("mouseleave", resume);
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("touchend", function () { setTimeout(resume, 1500); }, { passive: true });
    el.addEventListener("focusin", pause);
    el.addEventListener("focusout", resume);
    x.addEventListener("click", function (e) { e.stopPropagation(); close(); });
    // وقتی تب پنهان است، شمارش متوقف می‌شود تا پیام دیده‌نشده نرود
    document.addEventListener("visibilitychange", function () { if (!el._alive) return; if (document.hidden) pause(); else resume(); });

    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("in"); }); });
    run();
    return { close: close, el: el };
  }

  /** پیام ساده با نوع: برای آموزش مالی و پنل ادمین */
  function simple(message, type) {
    var t = TYPES[type] || TYPES.info;
    return showToast(t.icon, "", message, t.accent);
  }

  global.Toast = { show: showToast, simple: simple };
})(window);
