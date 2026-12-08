/* -*- coding: utf-8 -*-
 * admin-pro.js — پنل مدیریت مونیو / تعامل‌های «اتاق فرمان»
 * ------------------------------------------------------------------
 * روی admin.js سوار می‌شود و فقط DOM را بهبود می‌دهد (منطق پنل دست‌نخورده):
 *  ۱) نوار کناری جمع‌شونده (به‌خاطر سپرده می‌شود)
 *  ۲) جستجو و میان‌بر Ctrl+K  +  Alt+۱..۵ برای پرش به بخش‌ها
 *  ۳) کارت خوش‌آمدگویی + نقشهٔ حرارتی فعالیت در داشبورد
 *  ۴) شمارش پویای عددهای آماری
 *  ۵) مرتب‌سازی ستون‌ها، فیلتر نقش و خروجی CSV در جدول کاربران
 *  ۶) شمارندهٔ نویسه در ویرایشگر درس، زنگ اعلان، ریپل دکمه‌ها
 */
(function () {
  "use strict";

  var DOC = document;
  var $ = function (id) { return DOC.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || DOC).querySelectorAll(sel)); };
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}

  var COLLAPSE_KEY = "monio.admin.collapsed";
  var FA = "۰۱۲۳۴۵۶۷۸۹";

  function fa(n) { return String(n).replace(/\d/g, function (d) { return FA[d]; }); }
  function toLatin(s) { return String(s).replace(/[۰-۹]/g, function (d) { return FA.indexOf(d); }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }

  var VIEWS = [
    { id: "dash", ico: "📊", title: "داشبورد", hint: "آمار و نمای کلی" },
    { id: "support", ico: "💬", title: "پشتیبانی", hint: "گفت‌وگوهای کاربران" },
    { id: "broadcast", ico: "📣", title: "پیام همگانی", hint: "ارسال پیام به همه" },
    { id: "content", ico: "📚", title: "درس‌ها و سؤال‌ها", hint: "ویرایش محتوا" },
    { id: "users", ico: "👥", title: "کاربران", hint: "فهرست حساب‌ها" }
  ];

  function currentView() {
    var b = $$("#admNav button.active")[0];
    return b ? b.getAttribute("data-view") : "dash";
  }
  function goView(id) {
    var b = $$("#admNav button").filter(function (x) { return x.getAttribute("data-view") === id; })[0];
    if (b) b.click();
  }

  // ======================================================= ۱) نوار کناری ==== //

  function setupSidebar() {
    var app = $("admApp");
    if (!app) return;

    var side = $("admSide");
    // برچسب‌دار کردن متن دکمه‌های پایین نوار تا در حالت جمع‌شده پنهان شود
    $$(".adm-side-link", side).forEach(function (el) {
      if (el.querySelector(".adm-side-txt")) return;
      var t = el.textContent.trim();
      var i = t.indexOf(" ");
      if (i < 0) return;
      el.title = t.slice(i + 1);
      el.innerHTML = "<span aria-hidden=\"true\">" + esc(t.slice(0, i)) + "</span> <span class=\"adm-side-txt\">" + esc(t.slice(i + 1)) + "</span>";
    });

    // راهنمای میان‌بر و tooltip برای حالت جمع‌شده
    $$("#admNav button").forEach(function (b, i) {
      b.setAttribute("data-key", "Alt+" + fa(i + 1));
      var lbl = b.querySelector("span");
      if (lbl) b.title = lbl.textContent;
    });

    function apply(c) {
      app.classList.toggle("collapsed", c);
      var btn = $("admCollapse");
      if (btn) {
        btn.setAttribute("aria-label", c ? "باز کردن منو" : "جمع‌کردن منو");
        btn.title = c ? "باز کردن منو" : "جمع‌کردن منو";
      }
    }
    apply(store(COLLAPSE_KEY) === "1");
    var cb = $("admCollapse");
    if (cb) cb.addEventListener("click", function () {
      var c = !app.classList.contains("collapsed");
      apply(c);
      store(COLLAPSE_KEY, c ? "1" : "0");
    });
  }

  // =========================================================== ۲) Ctrl+K ==== //

  var cmd = { open: false, items: [], sel: 0 };

  function buildItems() {
    var items = [];
    VIEWS.forEach(function (v, i) {
      items.push({ g: "بخش‌ها", ico: v.ico, t: v.title, s: v.hint, k: "Alt+" + fa(i + 1), q: v.title + " " + v.id + " " + v.hint, run: function () { goView(v.id); } });
    });
    items.push({ g: "کارهای سریع", ico: "🌓", t: "تغییر تم روشن/تاریک", s: "", q: "تم تاریک روشن dark light theme شب", run: function () {
      var dark = DOC.documentElement.getAttribute("data-theme") === "dark";
      var b = $(dark ? "admThemeLight" : "admThemeDark"); if (b) b.click();
    } });
    items.push({ g: "کارهای سریع", ico: "↩️", t: "دیدن برنامهٔ مونیو", s: "app.html", q: "برنامه سایت اصلی app", run: function () { location.href = "app.html"; } });
    items.push({ g: "کارهای سریع", ico: "🚪", t: "خروج از پنل", s: "", q: "خروج logout", run: function () { var b = $("admLogout"); if (b) b.click(); } });

    // کاربران
    try {
      if (window.Comm && Comm.listUsers) {
        var threads = {};
        (Comm.listThreads ? Comm.listThreads() : []).forEach(function (t) { threads[String(t.account).toLowerCase()] = t; });
        Comm.listUsers().forEach(function (u) {
          var th = threads[String(u.key || u.name).toLowerCase()];
          items.push({
            g: "کاربران", ico: "👤", t: u.name, s: th ? "باز کردن گفت‌وگو" : "نمایش در فهرست", q: u.name + " user کاربر",
            run: function () {
              if (th) {
                goView("support");
                var el = $$(".adm-thread").filter(function (x) { return x.getAttribute("data-account") === th.account; })[0];
                if (el) el.click();
              } else {
                goView("users");
                var inp = $("admUserSearch");
                if (inp) { inp.value = u.name; inp.dispatchEvent(new Event("input", { bubbles: true })); }
              }
            }
          });
        });
      }
    } catch (e) {}

    // درس‌ها
    try {
      if (typeof CURRICULUM !== "undefined") {
        CURRICULUM.forEach(function (ch) {
          (ch.lessons || []).forEach(function (l) {
            items.push({
              g: "درس‌ها", ico: "📖", t: l.title, s: ch.title, q: l.title + " " + ch.title + " lesson درس",
              run: function () {
                goView("content");
                var c = $$("[data-act=chapter]").filter(function (x) { return x.getAttribute("data-id") === ch.id; })[0];
                if (c) c.click();
                var le = $$("[data-act=lesson]").filter(function (x) { return x.getAttribute("data-id") === l.id; })[0];
                if (le) le.click();
              }
            });
          });
        });
      }
    } catch (e) {}
    return items;
  }

  function norm(s) { return toLatin(String(s)).toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌‍]/g, " "); }

  function renderCmd(query) {
    var q = norm(query || "").trim();
    var all = cmd.all;
    var res = !q ? all.filter(function (x) { return x.g === "بخش‌ها" || x.g === "کارهای سریع"; })
      : all.filter(function (x) { return q.split(/\s+/).every(function (w) { return norm(x.q + " " + x.t).indexOf(w) >= 0; }); }).slice(0, 40);
    cmd.items = res;
    cmd.sel = 0;
    var list = $("admCmdList");
    if (!res.length) { list.innerHTML = "<div class=\"adm-cmd-empty\">چیزی پیدا نشد 🙈</div>"; return; }
    var html = "", lastG = "";
    res.forEach(function (it, i) {
      if (it.g !== lastG) { html += "<div class=\"adm-cmd-group\">" + esc(it.g) + "</div>"; lastG = it.g; }
      html += "<button type=\"button\" class=\"adm-cmd-item" + (i === 0 ? " sel" : "") + "\" role=\"option\" data-i=\"" + i + "\">" +
        "<span class=\"ci-ico\">" + it.ico + "</span><span>" + esc(it.t) + "</span>" +
        (it.k ? "<small><kbd>" + esc(it.k) + "</kbd></small>" : (it.s ? "<small>" + esc(it.s) + "</small>" : "")) + "</button>";
    });
    list.innerHTML = html;
  }

  function select(i) {
    if (!cmd.items.length) return;
    cmd.sel = (i + cmd.items.length) % cmd.items.length;
    $$(".adm-cmd-item").forEach(function (el, idx) { el.classList.toggle("sel", idx === cmd.sel); });
    var el = $$(".adm-cmd-item")[cmd.sel];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }

  function run(i) {
    var it = cmd.items[i];
    closeCmd();
    if (it) setTimeout(function () { it.run(); }, 30);
  }

  function openCmd() {
    var box = $("admCmd");
    if (!box || $("admApp").hidden) return;
    cmd.all = buildItems();
    box.hidden = false;
    cmd.open = true;
    $("admCmdInput").value = "";
    renderCmd("");
    requestAnimationFrame(function () { box.classList.add("in"); });
    setTimeout(function () { $("admCmdInput").focus(); }, 40);
  }
  function closeCmd() {
    var box = $("admCmd");
    if (!box || !cmd.open) return;
    cmd.open = false;
    box.classList.remove("in");
    setTimeout(function () { box.hidden = true; }, 180);
  }

  function setupCmd() {
    var btn = $("admCmdBtn");
    if (btn && isAdminRole()) btn.addEventListener("click", openCmd);
    var input = $("admCmdInput");
    if (!input) return;
    input.addEventListener("input", function () { renderCmd(input.value); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); select(cmd.sel + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); select(cmd.sel - 1); }
      else if (e.key === "Enter") { e.preventDefault(); run(cmd.sel); }
    });
    $("admCmdList").addEventListener("click", function (e) {
      var b = e.target.closest(".adm-cmd-item");
      if (b) run(Number(b.getAttribute("data-i")));
    });
    $("admCmdList").addEventListener("mousemove", function (e) {
      var b = e.target.closest(".adm-cmd-item");
      if (b && Number(b.getAttribute("data-i")) !== cmd.sel) select(Number(b.getAttribute("data-i")));
    });
    $("admCmd").addEventListener("mousedown", function (e) { if (e.target === $("admCmd")) closeCmd(); });

    DOC.addEventListener("keydown", function (e) {
      if (!isAdminRole()) return;   // پنل مدیر مدرسه/معلم جست‌وجو و میان‌بر ندارد
      if (e.key === "Escape" && cmd.open) { closeCmd(); return; }
      var k = (e.key || "").toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "k") { e.preventDefault(); cmd.open ? closeCmd() : openCmd(); return; }
      if (e.altKey && /^[1-5]$/.test(e.key) && !$("admApp").hidden) { e.preventDefault(); goView(VIEWS[Number(e.key) - 1].id); return; }
      var tag = (e.target && e.target.tagName) || "";
      if (k === "/" && !/INPUT|TEXTAREA|SELECT/.test(tag) && !cmd.open && !$("admApp").hidden) { e.preventDefault(); openCmd(); }
    });
  }

  // ============================================ ۳) داشبورد: خوش‌آمد + حرارتی ==== //

  function eventsNonAdmin() {
    try { return Comm.events().filter(function (e) { return e.role !== "admin"; }); } catch (e) { return []; }
  }
  function dayKey(d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return "شب بخیر";
    if (h < 12) return "صبح بخیر";
    if (h < 17) return "ظهر بخیر";
    if (h < 20) return "عصر بخیر";
    return "شب بخیر";
  }

  function buildHero() {
    var ev = eventsNonAdmin();
    var tk = dayKey(new Date());
    var today = {};
    var lessons = 0;
    ev.forEach(function (e) {
      var d = new Date(e.t);
      if (dayKey(d) === tk) {
        if (e.account) today[String(e.account).toLowerCase()] = 1;
        if (e.type === "monio.lesson") lessons++;
      }
    });
    var unread = 0, users = 0;
    try { unread = Comm.adminUnread(); users = Comm.listUsers().filter(function (u) { return u.role !== "admin"; }).length; } catch (e) {}

    var date = new Date().toLocaleDateString("fa-IR", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    var el = DOC.createElement("section");
    el.className = "ap-hero";
    el.innerHTML =
      "<div><span class=\"ap-hero-eyebrow\">✨ " + esc(date) + "</span>" +
      "<h2>" + greeting() + "، <em>مدیر مونیو</em> 👋</h2>" +
      "<p>" + (unread > 0 ? "چند پیام تازه منتظر جواب توست. " : "همه‌چیز آرومه و پیام بی‌پاسخی نداری. ") +
      "برای رفتن به هر جای پنل، Ctrl+K را بزن.</p>" +
      "<div class=\"ap-hero-chips\">" +
      "<button type=\"button\" class=\"ap-hero-chip\" data-go=\"users\">🟢 فعال امروز <b>" + fa(Object.keys(today).length) + "</b></button>" +
      "<button type=\"button\" class=\"ap-hero-chip\" data-go=\"support\">💬 پیام خوانده‌نشده <b>" + fa(unread) + "</b></button>" +
      "<button type=\"button\" class=\"ap-hero-chip\" data-go=\"users\">👥 دانش‌آموز <b>" + fa(users) + "</b></button>" +
      "<button type=\"button\" class=\"ap-hero-chip\" data-go=\"content\">📖 درس بازشده امروز <b>" + fa(lessons) + "</b></button>" +
      "</div></div>" +
      "<img src=\"assets/mascot/monio-happy.png?v=2\" alt=\"\" aria-hidden=\"true\">";
    el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-go]");
      if (b) goView(b.getAttribute("data-go"));
    });
    return el;
  }

  function buildHeatmap() {
    var WEEKS = 14;
    var counts = {};
    var ev = eventsNonAdmin();
    ev.forEach(function (e) { var k = dayKey(new Date(e.t)); counts[k] = (counts[k] || 0) + 1; });

    // شروع از شنبهٔ ۱۳ هفته قبل؛ هفتهٔ ایرانی از شنبه شروع می‌شود
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var offset = (now.getDay() + 1) % 7;               // شنبه=۰
    var start = new Date(now); start.setDate(now.getDate() - offset - (WEEKS - 1) * 7);

    var max = 0, cells = [], total = 0, activeDays = 0;
    for (var i = 0; i < WEEKS * 7; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var future = d > now;
      var c = future ? 0 : (counts[dayKey(d)] || 0);
      if (c > max) max = c;
      total += c; if (c) activeDays++;
      cells.push({ d: d, c: c, future: future });
    }
    var html = cells.map(function (x, i) {
      var l = 0;
      if (x.c > 0) { var r = x.c / (max || 1); l = r > .75 ? 4 : r > .5 ? 3 : r > .25 ? 2 : 1; }
      var label = x.d.toLocaleDateString("fa-IR", { month: "long", day: "numeric" }) + " — " + fa(x.c) + " رویداد";
      return "<i data-l=\"" + l + "\" style=\"--n:" + i + (x.future ? ";visibility:hidden" : "") + "\" title=\"" + esc(label) + "\"" +
        (x.d.getTime() === now.getTime() ? " class=\"today\"" : "") + "></i>";
    }).join("");

    var sec = DOC.createElement("section");
    sec.className = "adm-card";
    sec.innerHTML =
      "<div class=\"adm-card-head\"><div class=\"adm-card-title\"><span class=\"ico\">🗓</span>نقشهٔ فعالیت ۱۴ هفتهٔ اخیر</div>" +
      "<div class=\"adm-spacer\"></div><span class=\"adm-pill info\">" + fa(activeDays) + " روز فعال • " + fa(total) + " رویداد</span></div>" +
      "<div class=\"ap-heat-wrap\"><div class=\"ap-heat\" style=\"grid-template-columns:repeat(" + WEEKS + ",1fr)\">" + html + "</div>" +
      "<div class=\"ap-heat-legend\">کم <i data-l=\"0\"></i><i data-l=\"1\"></i><i data-l=\"2\"></i><i data-l=\"3\"></i><i data-l=\"4\"></i> زیاد</div></div>";
    return sec;
  }

  function enhanceDash(root) {
    if (root.querySelector(".ap-hero")) return;
    var first = root.firstElementChild;
    if (!first) return;
    root.insertBefore(buildHero(), root.firstChild);

    // نقشهٔ حرارتی قبل از «آخرین رویدادها»
    var grids = $$(".adm-grid", root);
    var anchor = grids[grids.length - 1] || null;
    var heat = buildHeatmap();
    if (anchor) anchor.parentNode.insertBefore(heat, anchor); else root.appendChild(heat);
  }

  // ============================================== ۴) شمارش پویای عددها ==== //

  function countUp(root) {
    if (reduce) return;
    $$(".adm-kpi-value, .adm-donut .center-num", root).forEach(function (el) {
      if (el.__cnt) return;
      el.__cnt = 1;
      var txt = el.textContent.trim();
      if (!/^[0-9۰-۹][0-9۰-۹,٬]*$/.test(txt)) return;
      var target = parseInt(toLatin(txt).replace(/[,٬]/g, ""), 10);
      if (!isFinite(target) || target < 2) return;
      var t0 = null, dur = 800;
      (function step(ts) {
        if (!el.isConnected) return;
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = p < 1 ? fa(Math.round(target * e)) : txt;
        if (p < 1) requestAnimationFrame(step);
      })(performance.now());
    });
  }

  // ============================================== ۵) جدول کاربران ==== //

  function cellVal(td) {
    var t = td.textContent.trim();
    var n = parseFloat(toLatin(t).replace(/[^\d.]/g, ""));
    return { t: t, n: isNaN(n) ? null : n };
  }

  function csvEscape(s) { s = String(s).replace(/\s+/g, " ").trim(); return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; }

  function enhanceUsers(root) {
    var table = root.querySelector(".adm-table");
    var tb = $("admUserRows");
    if (!table || !tb || table.__pro) return;
    table.__pro = 1;

    var toolbar = root.querySelector(".adm-toolbar");
    var role = "all";
    function apply() {
      var q = (($("admUserSearch") || {}).value || "").trim().toLowerCase();
      var shown = 0;
      $$("tr", tb).forEach(function (tr) {
        var isAdmin = /مدیر/.test(tr.children[1].textContent);
        var okRole = role === "all" || (role === "admin" ? isAdmin : !isAdmin);
        var okQ = !q || (tr.getAttribute("data-name") || "").indexOf(q) >= 0;
        tr.style.display = okRole && okQ ? "" : "none";
        if (okRole && okQ) shown++;
      });
      var c = root.querySelector(".ap-count");
      if (c) c.textContent = fa(shown) + " کاربر";
    }

    if (toolbar) {
      var chips = DOC.createElement("div");
      chips.className = "ap-chipset";
      chips.innerHTML = "<button type=\"button\" class=\"on\" data-r=\"all\">همه</button><button type=\"button\" data-r=\"student\">دانش‌آموز</button><button type=\"button\" data-r=\"admin\">مدیر</button>";
      chips.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        role = b.getAttribute("data-r");
        $$("button", chips).forEach(function (x) { x.classList.toggle("on", x === b); });
        apply();
      });
      var exp = DOC.createElement("button");
      exp.type = "button"; exp.className = "adm-btn sm ghost"; exp.textContent = "⬇️ خروجی CSV";
      exp.addEventListener("click", function () {
        var head = $$("thead th", table).slice(0, 6).map(function (th) { return csvEscape(th.textContent.replace(/[▲▼]/g, "")); }).join(",");
        var rows = $$("tr", tb).filter(function (tr) { return tr.style.display !== "none"; }).map(function (tr) {
          return $$("td", tr).slice(0, 6).map(function (td) { return csvEscape(td.textContent); }).join(",");
        });
        var blob = new Blob(["﻿" + head + "\n" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
        var a = DOC.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "monio-users-" + new Date().toISOString().slice(0, 10) + ".csv";
        DOC.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      });
      var count = DOC.createElement("span");
      count.className = "ap-count";
      toolbar.appendChild(chips); toolbar.appendChild(exp); toolbar.appendChild(count);
      var inp = $("admUserSearch");
      if (inp) inp.addEventListener("input", apply);
      apply();
    }

    // مرتب‌سازی با کلیک روی عنوان ستون
    $$("thead th", table).forEach(function (th, idx) {
      if (!th.textContent.trim()) return;
      th.title = "مرتب‌سازی";
      th.addEventListener("click", function () {
        var dir = th.getAttribute("data-sort") === "asc" ? "desc" : "asc";
        $$("thead th", table).forEach(function (x) { x.removeAttribute("data-sort"); });
        th.setAttribute("data-sort", dir);
        var rows = $$("tr", tb);
        rows.sort(function (a, b) {
          var x = cellVal(a.children[idx]), y = cellVal(b.children[idx]);
          var r = (x.n !== null && y.n !== null && idx === 2) ? x.n - y.n : x.t.localeCompare(y.t, "fa");
          return dir === "asc" ? r : -r;
        });
        rows.forEach(function (r) { tb.appendChild(r); });
      });
    });
  }

  // ============================================ ۶) ویرایشگر درس + ریپل ==== //

  function enhanceContent(root) {
    $$("textarea.adm-textarea", root).forEach(function (ta) {
      if (ta.__cnt) return;
      ta.__cnt = 1;
      var c = DOC.createElement("span");
      c.className = "ap-counter";
      ta.insertAdjacentElement("afterend", c);
      function upd() {
        var n = ta.value.length;
        var words = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
        c.textContent = fa(n) + " نویسه • " + fa(words) + " واژه";
        c.classList.toggle("warn", n > 1200);
      }
      ta.addEventListener("input", upd);
      upd();
    });
  }

  function onPointerDown(e) {
    if (reduce) return;
    var host = e.target.closest && e.target.closest(".adm-btn, .adm-gate-btn, .adm-chip, .adm-quick-btn, .ap-hero-chip");
    if (!host || host.disabled) return;
    var r = host.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
    var d = DOC.createElement("span");
    d.className = "ap-ripple";
    d.style.cssText = "width:" + s + "px;height:" + s + "px;left:" + (e.clientX - r.left - s / 2) + "px;top:" + (e.clientY - r.top - s / 2) + "px";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.style.overflow = host.style.overflow || "hidden";
    host.appendChild(d);
    setTimeout(function () { try { d.remove(); } catch (er) {} }, 700);
  }

  // ======================================================== ۷) زنگ اعلان ==== //

  var lastUnread = null;
  function syncBell() {
    var n = 0;
    try { n = Comm.adminUnread(); } catch (e) {}
    var b = $("admBell"), c = $("admBellCount");
    if (!b || !c || !isAdminRole()) return;
    c.hidden = n <= 0;
    c.textContent = n > 9 ? "+۹" : fa(n);
    if (lastUnread !== null && n > lastUnread && !reduce) {
      b.classList.remove("ring"); void b.offsetWidth; b.classList.add("ring");
    }
    lastUnread = n;
  }

  // =========================================================== راه‌اندازی ==== //

  var revealIO = null;
  function reveal(root) {
    if (reduce || !("IntersectionObserver" in window)) return;
    if (!revealIO) {
      revealIO = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("ap-in"); revealIO.unobserve(en.target); } });
      }, { threshold: 0.05 });
    }
    var n = 0;
    $$(".adm-card, .adm-kpi, .adm-quick-btn", root).forEach(function (el) {
      if (el.__rv) return;
      el.__rv = 1;
      el.classList.add("ap-reveal");
      el.style.setProperty("--ap-d", Math.min(n++ * 50, 400) + "ms");
      revealIO.observe(el);
    });
  }

  /** مدیر مدرسه و معلم پنل محدود دارند؛ افکت‌های مخصوص ادمین برایشان اجرا نشود */
  function isAdminRole() {
    try {
      var a = Comm.sessionAccount && Comm.sessionAccount();
      return !a || a.type === "admin";
    } catch (e) { return true; }
  }

  function onContent() {
    var root = $("admContent");
    if (!root) return;
    var v = currentView();
    var adminRole = isAdminRole();
    if (v === "dash" && adminRole) enhanceDash(root);
    if (v === "users" && adminRole) enhanceUsers(root);
    if (v === "content") enhanceContent(root);
    countUp(root);
    reveal(root);
    syncBell();
  }

  function init() {
    setupSidebar();
    setupCmd();
    DOC.addEventListener("pointerdown", onPointerDown, { passive: true });

    var content = $("admContent");
    if (content) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; onContent(); });
      }).observe(content, { childList: true });
      // «محتوا» بعد از هر تایپ در ویرایشگر دوباره‌رندر نمی‌شود، پس شمارنده پایدار است
    }
    var bell = $("admBell");
    if (bell) bell.addEventListener("click", function () { goView("support"); });
    setInterval(syncBell, 4000);
    onContent();
  }

  // اگر پنل پشت صفحهٔ ورود است، هر بار که نمایان شد راه‌اندازی کامل شود
  if (DOC.readyState === "loading") DOC.addEventListener("DOMContentLoaded", init);
  else init();
})();
