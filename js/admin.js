/* -*- coding: utf-8 -*-
 * admin.js — پنل مدیریت مونیو
 * داشبورد آماری، پیام‌رسان پشتیبانی، پیام همگانی، ویرایش درس/ویدیو/سؤال، کاربران.
 * همهٔ داده‌ها از js/comm.js خوانده می‌شود.
 */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var PAL = {
    maroon: "#A20222",
    maroon900: "#65081A",
    rose: "#D69376",
    amber: "#EEB05D",
    orange: "#D26707",
    green: "#2B6A0F",
    greenLight: "#7BB76D",
    teal: "#039FB8",
    blue: "#024BB1",
    purple: "#401A87"
  };

  var GRADS = {
    primary: "linear-gradient(135deg,#A20222,#D26707)",
    teal: "linear-gradient(135deg,#039FB8,#024BB1)",
    green: "linear-gradient(135deg,#7BB76D,#2B6A0F)",
    sun: "linear-gradient(135deg,#EEB05D,#D26707)",
    purple: "linear-gradient(135deg,#7B54C9,#401A87)",
    rose: "linear-gradient(135deg,#D69376,#A20222)"
  };

  var THEME_KEY = "monio.admin.theme";

  var state = {
    view: "dash",
    thread: null,
    threadQuery: "",
    chapter: null,
    lesson: null,
    quizDraft: null,
    modal: null,
    lastSupportStamp: "",
    lastUnread: 0
  };

  // ============================================================ ابزار ==== //

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function fa(n) {
    try { return Number(n || 0).toLocaleString("fa-IR"); }
    catch (e) { return String(n); }
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function dayKey(d) {
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function dateFa(iso, withTime) {
    if (!iso) return "—";
    try {
      var d = new Date(iso);
      var opts = { year: "numeric", month: "long", day: "numeric" };
      var s = d.toLocaleDateString("fa-IR", opts);
      if (withTime) s += " • " + d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
      return s;
    } catch (e) { return String(iso); }
  }

  function shortDateFa(d) {
    try {
      return d.toLocaleDateString("fa-IR", { month: "short", day: "numeric" });
    } catch (e) { return ""; }
  }

  function relTime(iso) {
    if (!iso) return "—";
    var diff = Date.now() - new Date(iso).getTime();
    if (isNaN(diff)) return "—";
    var min = Math.round(diff / 60000);
    if (min < 1) return "همین حالا";
    if (min < 60) return fa(min) + " دقیقه پیش";
    var h = Math.round(min / 60);
    if (h < 24) return fa(h) + " ساعت پیش";
    var d = Math.round(h / 24);
    if (d === 1) return "دیروز";
    if (d < 30) return fa(d) + " روز پیش";
    return dateFa(iso);
  }

  function avatarColor(name) {
    var colors = [GRADS.primary, GRADS.teal, GRADS.green, GRADS.sun, GRADS.purple, GRADS.rose];
    var sum = 0;
    String(name || "?").split("").forEach(function (ch) { sum += ch.charCodeAt(0); });
    return colors[sum % colors.length];
  }

  function initials(name) {
    var s = String(name || "?").trim();
    return s ? s.charAt(0) : "?";
  }

  function avatarHtml(name, cls) {
    return '<span class="adm-avatar ' + (cls || "") + '" style="background:' +
      avatarColor(name) + '">' + esc(initials(name)) + '</span>';
  }

  function toast(msg, type) {
    if (window.Toast && Toast.simple) { Toast.simple(msg, type === "warn" ? "warn" : (type === "error" ? "error" : "ok")); return; }
    var old = document.querySelector(".adm-toast");
    if (old) old.remove();
    var t = document.createElement("div");
    t.className = "adm-toast " + (type || "ok");
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("in"); });
    setTimeout(function () { t.remove(); }, 6000);
  }

  // ------------------------------------- نقش کاربر و محدودهٔ دسترسی ---- //
  // سه نقش پنل دارند: ادمین سایت، مدیر مدرسه (محدود به کاربران خودش) و
  // معلم (فقط مشاهدهٔ دانش‌آموزان کلاس خودش؛ بدون ساخت کاربر).

  function role() {
    var a = Comm.sessionAccount ? Comm.sessionAccount() : null;
    return a ? a.type : "admin";
  }
  function isAdminRole() { return role() === "admin"; }
  function isSchoolRole() { return role() === "school"; }
  function isTeacherRole() { return role() === "teacher"; }
  function myName() { return String(Comm.currentUser() || ""); }

  /** حساب‌های تحت مدیریت این مدیر مدرسه */
  function myKids() {
    return isSchoolRole() ? Comm.listOwnedAccounts(myName()) : [];
  }
  function myKidsByType(t) {
    return myKids().filter(function (a) { return a.type === t; });
  }

  /** کلاس‌های قابل مشاهده: ادمین همه، مدیر مدرسه کلاس‌های خودش، معلم کلاس خودش */
  function myClasses() {
    if (isAdminRole()) return Comm.listClasses();
    if (isTeacherRole()) {
      /* کلاس‌ها متعلق به مدیر مدرسه‌اند؛ معلم کلاسی را می‌بیند که معلمش خودش است */
      var me = myName().toLowerCase();
      return Comm.listClasses().filter(function (c) { return c.teacher === me; });
    }
    return Comm.listClasses(myName());
  }

  /** دانش‌آموزان کلاس‌های یک معلم */
  function teacherStudents() {
    var ids = {};
    myClasses().forEach(function (c) { ids[c.id] = 1; });
    return Comm.listAccounts().filter(function (a) {
      return a.type === "student" && a.classId && ids[a.classId];
    });
  }

  /** مجموعهٔ نام‌های کاربری که این نقش اجازهٔ دیدن فعالیتشان را دارد */
  function scopeKeys() {
    if (isAdminRole()) return null;
    var set = {};
    var list = isTeacherRole() ? teacherStudents() : myKids();
    list.forEach(function (a) { set[String(a.username).toLowerCase()] = 1; });
    return set;
  }

  function scopedUsers() {
    var users = Comm.listUsers();
    var keys = scopeKeys();
    if (!keys) return users;
    return users.filter(function (u) { return keys[String(u.key || u.name).toLowerCase()]; });
  }

  /** آمار استفادهٔ هر کاربر در بازهٔ مشخص */
  function usageFor(days) {
    var out = {};
    var cut = days ? Date.now() - days * 86400000 : 0;
    allEvents().forEach(function (e) {
      if (!e.account) return;
      var t = new Date(e.t).getTime();
      if (days && !isNaN(t) && t < cut) return;
      var k = String(e.account).toLowerCase();
      var u = out[k] || (out[k] = { events: 0, lessons: 0, quizzes: 0, passed: 0, scoreSum: 0, last: null });
      u.events++;
      if (!u.last || t > new Date(u.last).getTime()) u.last = e.t;
      if (e.type === "monio.lesson") u.lessons++;
      if (e.type === "monio.quiz") {
        u.quizzes++;
        if (e.passed) u.passed++;
        if (typeof e.percent === "number") u.scoreSum += e.percent;
      }
    });
    return out;
  }

  // -------------------------------------------------- دسترسی به درس‌ها ---- //

  function allChapters() {
    return typeof CURRICULUM !== "undefined" ? CURRICULUM : [];
  }

  function chapterById(id) {
    return allChapters().filter(function (c) { return c.id === id; })[0] || null;
  }

  function lessonInfo(id) {
    var list = allChapters();
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < list[i].lessons.length; j++) {
        if (list[i].lessons[j].id === id) {
          return { chapter: list[i], lesson: list[i].lessons[j] };
        }
      }
    }
    return null;
  }

  function baseLesson(id) {
    var info = lessonInfo(id);
    return info ? info.lesson : null;
  }

  function effectiveLesson(id) {
    var base = baseLesson(id);
    if (!base) return null;
    var overrides = Comm.lessonOverrides()[id];
    var out = Object.assign({}, base);
    if (overrides) {
      if (overrides.title) out.title = overrides.title;
      if (typeof overrides.content === "string") out.content = overrides.content;
      if (typeof overrides.video === "string") out.video = overrides.video;
    }
    return out;
  }

  function baseQuiz(id) {
    return (typeof DEFAULT_QUIZ !== "undefined" && DEFAULT_QUIZ[id]) ? DEFAULT_QUIZ[id] : [];
  }

  function viewName(v) {
    var map = {
      dashboard: "خونه من", learn: "ماجراجویی یادگیری", finance: "کیف پول من",
      goals: "آرزوها و هدف‌ها", games: "دنیای بازی مونیو", analysis: "مغز مونیو",
      achievements: "جام‌ها و مدال‌ها", certificates: "گواهی‌های من",
      parent: "بخش پدر و مادر", profile: "خودِ من", lesson: "درس"
    };
    return map[v] || v || "—";
  }

  function tabName(app, tab) {
    var map = {
      dashboard: "داشبورد", buy: "خرید", sell: "فروش", dividend: "سود نقدی",
      charts: "نمودارها", currency: "ارز و طلا", market_data: "بازار",
      reports: "گزارش‌گیری", ai: "هوش مصنوعی", finance: "خرج و درآمد",
      piggy: "قلک پس‌انداز", fin_ai: "دستیار هوشمند"
    };
    return map[tab] || tab || "—";
  }

  function appName(app) {
    return { market: "مدیریت پرتفوی", finance: "خرج و درآمد", monio: "آموزش مالی" }[app] || app || "—";
  }

  // ============================================================= آمار ==== //

  function allEvents() {
    var list = Comm.events();
    var keys = scopeKeys();
    if (!keys) return list;
    return list.filter(function (e) {
      return e.account && keys[String(e.account).toLowerCase()];
    });
  }

  function within(days) {
    var cut = Date.now() - days * 86400000;
    return allEvents().filter(function (e) {
      var t = new Date(e.t).getTime();
      return !isNaN(t) && t >= cut;
    });
  }

  /** رویدادهای کاربران (ورود مدیر به پنل، کاربر فعال حساب نمی‌شود) */
  function withinUsers(days) {
    return within(days).filter(function (e) { return e.role !== "admin"; });
  }

  function uniqueUsers(list) {
    var set = {};
    list.forEach(function (e) { if (e.account) set[String(e.account).toLowerCase()] = 1; });
    return Object.keys(set);
  }

  function dailySeries(days) {
    var out = [];
    var now = new Date();
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      out.push({ date: d, key: dayKey(d), count: 0, users: {}, label: shortDateFa(d) });
    }
    var map = {};
    out.forEach(function (o) { map[o.key] = o; });
    allEvents().forEach(function (e) {
      var d = new Date(e.t);
      if (isNaN(d.getTime())) return;
      var row = map[dayKey(d)];
      if (!row) return;
      row.count++;
      if (e.account) row.users[String(e.account).toLowerCase()] = 1;
    });
    out.forEach(function (o) { o.userCount = Object.keys(o.users).length; });
    return out;
  }

  function sectionShare30() {
    var counts = { monio: 0, market: 0, finance: 0, support: 0 };
    withinUsers(30).forEach(function (e) {
      var type = String(e.type || "");
      if (type.indexOf("monio") === 0) counts.monio++;
      else if (type === "tab" || type === "app.open") {
        if (e.app === "market") counts.market++;
        else if (e.app === "finance") counts.finance++;
        else if (e.app === "monio") counts.monio++;
      } else if (type.indexOf("support") === 0 || type === "inbox.open") counts.support++;
    });
    return [
      { label: "آموزش مالی", value: counts.monio, color: PAL.teal },
      { label: "مدیریت پرتفوی", value: counts.market, color: PAL.blue },
      { label: "خرج و درآمد", value: counts.finance, color: PAL.green },
      { label: "پشتیبانی و پیام", value: counts.support, color: PAL.amber }
    ].filter(function (s) { return s.value > 0; });
  }

  function topLessons(days, limit) {
    var map = {};
    within(days).forEach(function (e) {
      if (e.type !== "monio.lesson" || !e.lessonId) return;
      map[e.lessonId] = (map[e.lessonId] || 0) + 1;
    });
    return Object.keys(map).map(function (id) {
      var info = lessonInfo(id);
      return {
        id: id,
        label: info ? info.lesson.title : id,
        chapter: info ? info.chapter.title : "",
        value: map[id]
      };
    }).sort(function (a, b) { return b.value - a.value; }).slice(0, limit || 6);
  }

  function peakHours(days) {
    var buckets = [
      { label: "شب (۰–۶)", from: 0, to: 6, value: 0, color: PAL.purple },
      { label: "صبح (۶–۱۲)", from: 6, to: 12, value: 0, color: PAL.teal },
      { label: "بعدازظهر (۱۲–۱۸)", from: 12, to: 18, value: 0, color: PAL.amber },
      { label: "غروب (۱۸–۲۴)", from: 18, to: 24, value: 0, color: PAL.orange }
    ];
    within(days).forEach(function (e) {
      var h = new Date(e.t).getHours();
      if (isNaN(h)) return;
      var b = buckets.filter(function (x) { return h >= x.from && h < x.to; })[0];
      if (b) b.value++;
    });
    return buckets;
  }

  function computeKpis() {
    var list = allEvents();
    var last30 = withinUsers(30);
    var last7 = withinUsers(7);
    var todayKey = dayKey(new Date());
    var users = scopedUsers().filter(function (u) { return u.role !== "admin"; });
    var threads = Comm.listThreads().filter(function (t) {
      if (isAdminRole()) return true;
      var keys = scopeKeys();
      return keys && keys[String(t.account).toLowerCase()];
    });

    var activeToday = {};
    last30.forEach(function (e) {
      if (!e.account) return;
      var d = new Date(e.t);
      if (dayKey(d) === todayKey) activeToday[String(e.account).toLowerCase()] = 1;
    });
    users.forEach(function (u) {
      if (u.lastSeen && dayKey(new Date(u.lastSeen)) === todayKey) activeToday[u.key] = 1;
    });

    var mau = uniqueUsers(last30);
    var avgEvents = mau.length ? Math.round(last30.length / mau.length) : 0;

    var daysMap = {};
    last30.forEach(function (e) {
      if (!e.account) return;
      var k = String(e.account).toLowerCase();
      daysMap[k] = daysMap[k] || {};
      daysMap[k][dayKey(new Date(e.t))] = 1;
    });
    var dayCounts = Object.keys(daysMap).map(function (k) { return Object.keys(daysMap[k]).length; });
    var avgDays = dayCounts.length
      ? Math.round(dayCounts.reduce(function (a, b) { return a + b; }, 0) / dayCounts.length * 10) / 10
      : 0;

    var messages = threads.reduce(function (sum, t) { return sum + (t.messages || []).length; }, 0);
    var quiz30 = last30.filter(function (e) { return e.type === "monio.quiz"; });
    var passRate = quiz30.length
      ? Math.round(quiz30.filter(function (e) { return e.passed; }).length / quiz30.length * 100)
      : 0;

    return {
      activeToday: Object.keys(activeToday).length,
      active7: uniqueUsers(last7).length,
      mau: mau.length,
      users: users.length,
      avgEvents: avgEvents,
      avgDays: avgDays,
      lessons30: last30.filter(function (e) { return e.type === "monio.lesson"; }).length,
      quiz30: quiz30.length,
      passRate: passRate,
      messages: messages,
      threads: threads.length,
      unread: Comm.adminUnread(),
      broadcasts: Comm.listBroadcasts().length,
      totalEvents: list.length
    };
  }

  // ========================================================== نمودار ==== //

  function barChart(items, opt) {
    opt = opt || {};
    var W = 760, H = opt.height || 214, padL = 38, padR = 10, padT = 18, padB = 34;
    var values = items.map(function (i) { return i.value || 0; });
    var max = Math.max.apply(null, [1].concat(values));
    var n = items.length || 1;
    var innerW = W - padL - padR;
    var gap = Math.min(12, Math.max(3, innerW / n * 0.26));
    var bw = Math.max(4, (innerW - gap * (n - 1)) / n);
    var uid = "grad" + Math.random().toString(36).slice(2, 8);
    var ticks = 4;
    var grid = "";
    for (var g = 0; g <= ticks; g++) {
      var y = padT + (H - padT - padB) * g / ticks;
      var val = Math.round(max * (ticks - g) / ticks);
      grid += '<line class="grid-line" x1="' + padL + '" x2="' + (W - padR) +
        '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      grid += '<text x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) +
        '" text-anchor="end">' + fa(val) + '</text>';
    }
    var bars = "";
    items.forEach(function (it, i) {
      var v = it.value || 0;
      var h = v > 0 ? Math.max(3, v / max * (H - padT - padB)) : 1.5;
      var x = padL + i * (bw + gap);
      var y = padT + (H - padT - padB) - h;
      bars += '<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
        '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) +
        '" rx="' + Math.min(7, bw / 2).toFixed(1) + '" fill="url(#' + uid + ')">' +
        '<title>' + esc(it.label) + ': ' + fa(v) + '</title></rect>';
      if (n <= 8 || i % 2 === 0) {
        bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - padB + 16) +
          '" text-anchor="middle">' + esc(it.label) + '</text>';
      }
    });
    return '<svg class="adm-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + (opt.color || PAL.teal) + '"/>' +
      '<stop offset="100%" stop-color="' + (opt.color2 || PAL.blue) + '"/>' +
      '</linearGradient></defs>' + grid + bars + '</svg>';
  }

  function donutChart(segments, centerNum, centerLbl) {
    var total = segments.reduce(function (s, x) { return s + x.value; }, 0);
    var size = 180, c = size / 2, r = 68, sw = 24;
    var circ = 2 * Math.PI * r;
    if (!total) {
      return '<div class="adm-empty" style="padding:18px"><div class="adm-empty-ico">🍩</div>' +
        '<div class="adm-empty-txt">هنوز داده‌ای برای این نمودار نیست</div></div>';
    }
    var off = 0;
    var rings = "";
    segments.forEach(function (s) {
      var len = circ * (s.value / total);
      var draw = Math.max(len - 2, 0.6);
      rings += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' +
        s.color + '" stroke-width="' + sw + '" stroke-dasharray="' + draw.toFixed(2) + ' ' +
        (circ - draw).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) +
        '" transform="rotate(-90 ' + c + ' ' + c + ')"><title>' + esc(s.label) + ': ' +
        fa(s.value) + '</title></circle>';
      off += len;
    });
    return '<svg class="adm-donut" viewBox="0 0 ' + size + ' ' + size + '" role="img">' + rings +
      '<text class="center-num" x="' + c + '" y="' + (c + 2) + '" text-anchor="middle">' +
      esc(centerNum || "") + '</text>' +
      '<text class="center-lbl" x="' + c + '" y="' + (c + 20) + '" text-anchor="middle">' +
      esc(centerLbl || "") + '</text></svg>';
  }

  function hbars(items, colors) {
    if (!items.length) {
      return '<div class="adm-empty" style="padding:16px"><div class="adm-empty-txt">داده‌ای ثبت نشده</div></div>';
    }
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    return '<div class="adm-hbars">' + items.map(function (it, i) {
      var pct = Math.max(3, Math.round(it.value / max * 100));
      var color = it.color || (colors ? colors[i % colors.length] : GRADS.teal);
      return '<div class="adm-hbar-row"><div>' +
        '<div class="adm-hbar-top"><b>' + esc(it.label) + '</b>' +
        (it.chapter ? '<span>' + esc(it.chapter) + '</span>' : '') + '</div>' +
        '<div class="adm-hbar-track"><div class="adm-hbar-fill" style="width:' + pct +
        '%;background:' + color + '"></div></div></div>' +
        '<div class="adm-hbar-val">' + fa(it.value) + '</div></div>';
    }).join("") + '</div>';
  }

  // ====================================================== اجزای مشترک ==== //

  function kpiCard(icon, label, value, note, grad) {
    return '<article class="adm-kpi" style="--kpi-grad:' + grad + '">' +
      '<div class="adm-kpi-top"><span class="adm-kpi-ico">' + icon + '</span>' +
      '<span class="adm-kpi-label">' + esc(label) + '</span></div>' +
      '<div class="adm-kpi-value">' + esc(value) + '</div>' +
      (note ? '<div class="adm-kpi-note">' + note + '</div>' : "") +
      '</article>';
  }

  function card(title, icon, body, headExtra) {
    return '<section class="adm-card">' +
      '<div class="adm-card-head">' +
        '<div class="adm-card-title"><span class="ico">' + icon + '</span>' + esc(title) + '</div>' +
        '<div class="adm-spacer"></div>' + (headExtra || "") +
      '</div>' + body + '</section>';
  }

  function emptyState(icon, title, txt, btnHtml) {
    return '<div class="adm-empty"><div class="adm-empty-ico">' + icon + '</div>' +
      '<div class="adm-empty-title">' + esc(title) + '</div>' +
      (txt ? '<div class="adm-empty-txt">' + esc(txt) + '</div>' : "") +
      (btnHtml || "") + '</div>';
  }

  // ========================================================= داشبورد ==== //

  function describeEvent(e) {
    switch (e.type) {
      case "login": return "ورود به برنامه";
      case "app.open": return "باز کردن " + appName(e.app);
      case "tab": return "تب «" + tabName(e.app, e.tab) + "» در " + appName(e.app);
      case "monio.view": return "صفحهٔ «" + viewName(e.view) + "»";
      case "monio.lesson": {
        var info = lessonInfo(e.lessonId);
        return "درس «" + (info ? info.lesson.title : e.lessonId) + "»";
      }
      case "monio.quiz": {
        var li = lessonInfo(e.lessonId);
        return "آزمون" + (li ? " «" + li.lesson.title + "»" : "") + " • " + fa(e.percent) + "٪" +
          (e.passed ? " ✅" : " ❌");
      }
      case "support.open": return "باز کردن پشتیبانی";
      case "support.send": return "ارسال پیام به پشتیبانی";
      case "inbox.open": return "دیدن صندوق پیام";
      case "tab.open": return "باز کردن تب";
      default: return e.type || "رویداد";
    }
  }

  function eventIcon(type) {
    var t = String(type || "");
    if (t.indexOf("support") === 0) return "💬";
    if (t === "inbox.open") return "📬";
    if (t.indexOf("monio.quiz") === 0) return "📝";
    if (t.indexOf("monio.lesson") === 0) return "📖";
    if (t.indexOf("monio") === 0) return "🎓";
    if (t === "login") return "🔑";
    if (t === "tab") return "🗂";
    return "📊";
  }

  function renderDash() {
    var k = computeKpis();
    var series = dailySeries(14);
    var share = sectionShare30();
    var lessons = topLessons(30, 6);
    var hours = peakHours(30);
    var recent = allEvents().slice(-9).reverse();
    var users = Comm.listUsers();
    var threads = Comm.listThreads();

    var html = "";

    if (k.unread > 0) {
      html += '<div class="adm-alert"><span class="adm-alert-ico">🔔</span>' +
        '<span><b>' + fa(k.unread) + ' پیام خوانده‌نشده</b> در پشتیبانی داری.</span>' +
        '<span class="adm-spacer"></span>' +
        '<button class="adm-btn sm primary" data-act="open-support">دیدن پیام‌ها</button></div>';
    }

    html += '<div class="adm-quick">' +
      ('<button class="adm-quick-btn primary" data-act="goto-support">' +
        '<span class="adm-quick-ico">💬</span>' +
        '<span class="adm-quick-body"><b>پشتیبانی</b><small>' +
        (k.unread > 0 ? fa(k.unread) + ' پیام خوانده‌نشده' : 'گفت‌وگوهای کاربران') +
        '</small></span><span class="adm-quick-go">←</span></button>') +
      ('<button class="adm-quick-btn" data-act="goto-broadcast">' +
        '<span class="adm-quick-ico">📣</span>' +
        '<span class="adm-quick-body"><b>پیام همگانی</b><small>ارسال پیام به همهٔ کاربران</small></span>' +
        '<span class="adm-quick-go">←</span></button>') +
      ('<button class="adm-quick-btn" data-act="goto-users">' +
        '<span class="adm-quick-ico">👥</span>' +
        '<span class="adm-quick-body"><b>کاربران</b><small>' + fa(users.length) + ' حساب ثبت‌شده</small></span>' +
        '<span class="adm-quick-go">←</span></button>') +
      '</div>';

    html += '<div class="adm-kpis">' +
      kpiCard("🟢", "کاربران فعال امروز", fa(k.activeToday),
        "در ۷ روز: <b>" + fa(k.active7) + " کاربر</b>", GRADS.green) +
      kpiCard("👥", "کاربران فعال ماه", fa(k.mau),
        "کل حساب‌ها: " + fa(k.users), GRADS.teal) +
      kpiCard("📈", "میانگین استفادهٔ ماهانه", fa(k.avgEvents),
        "رویداد به ازای هر کاربر", GRADS.primary) +
      kpiCard("🗓", "میانگین روزهای فعال", fa(k.avgDays),
        "روز در ۳۰ روز گذشته", GRADS.sun) +
      kpiCard("📖", "دروس بازشده (۳۰ روز)", fa(k.lessons30),
        "آزمون: " + fa(k.quiz30) + " • قبولی " + fa(k.passRate) + "٪", GRADS.purple) +
      kpiCard("💬", "گفت‌وگوهای پشتیبانی", fa(k.threads),
        "کل پیام‌ها: " + fa(k.messages), GRADS.rose) +
      '</div>';

    html += '<div class="adm-grid two">' +
      card("فعالیت ۱۴ روز اخیر", "📊",
        barChart(series.map(function (d) {
          return { label: d.label, value: d.count };
        }), { color: PAL.teal, color2: PAL.blue }),
        '<span class="adm-pill info">' + fa(k.totalEvents) + ' رویداد ثبت‌شده</span>') +
      card("سهم بخش‌ها (۳۰ روز)", "🍩",
        '<div class="adm-donut-wrap">' +
          donutChart(share, fa(share.reduce(function (s, x) { return s + x.value; }, 0)), "رویداد") +
          '<div class="adm-legend">' + share.map(function (s) {
            return '<div class="adm-legend-item"><span class="adm-legend-dot" style="background:' +
              s.color + '"></span>' + esc(s.label) +
              '<span class="adm-legend-val">' + fa(s.value) + '</span></div>';
          }).join("") + '</div></div>') +
      '</div>';

    html += '<div class="adm-grid even">' +
      card("پربازدیدترین درس‌ها (۳۰ روز)", "🏆", hbars(lessons, [GRADS.primary, GRADS.teal, GRADS.green, GRADS.sun, GRADS.purple, GRADS.rose])) +
      card("ساعات اوج استفاده", "⏰", hbars(hours)) +
      '</div>';

    html += '<div class="adm-grid two">' +
      card("آخرین رویدادها", "🕒",
        recent.length ? '<div class="adm-list">' + recent.map(function (e) {
          return '<div class="adm-list-row">' +
            '<span class="adm-list-name" style="font-size:17px;flex:none;width:26px">' + eventIcon(e.type) + '</span>' +
            '<div class="adm-list-main"><div class="adm-list-name">' + esc(e.account || "مهمان") +
            ' <span style="color:var(--muted);font-weight:600">— ' + esc(describeEvent(e)) + '</span></div>' +
            '<div class="adm-list-meta">' + esc(relTime(e.t)) + '</div></div></div>';
        }).join("") + '</div>' :
          emptyState("🕒", "هنوز رویدادی ثبت نشده", "با ورود به برنامه، آمار این‌جا پر می‌شود."),
        '<button class="adm-btn sm ghost" data-act="seed">✨ دادهٔ نمونه</button>') +
      card("کاربران اخیر", "👥",
        users.length ? '<div class="adm-list">' + users.slice(0, 6).map(function (u) {
          return '<div class="adm-list-row">' + avatarHtml(u.name) +
            '<div class="adm-list-main"><div class="adm-list-name">' + esc(u.name) + '</div>' +
            '<div class="adm-list-meta">' + fa(u.logins || 0) + ' ورود • ' + esc(relTime(u.lastSeen)) + '</div></div>' +
            '<span class="adm-pill ' + (u.role === "admin" ? "warn" : "") + '">' +
            (u.role === "admin" ? "مدیر" : "دانش‌آموز") + '</span></div>';
        }).join("") + '</div>' :
          emptyState("👥", "هنوز کاربری ثبت نشده", "هر کسی که وارد برنامه شود این‌جا فهرست می‌شود."),
        '<button class="adm-btn sm ghost" data-act="goto-users">همهٔ کاربران</button>') +
      '</div>';

    html += card("گفت‌وگوهای اخیر پشتیبانی", "💬",
      threads.length ? '<div class="adm-list">' + threads.slice(0, 4).map(function (t) {
        var last = t.messages[t.messages.length - 1];
        return '<button class="adm-thread" data-act="thread" data-account="' + esc(t.account) + '">' +
          avatarHtml(t.name || t.account) +
          '<span class="adm-thread-body"><span class="adm-thread-top"><span class="adm-thread-name">' +
          esc(t.name || t.account) + '</span><span class="adm-thread-time">' + esc(relTime(t.updatedAt)) +
          '</span></span><span class="adm-thread-prev" style="display:block">' +
          esc(last ? last.text : "") + '</span></span>' +
          (t.adminUnread ? '<span class="adm-thread-badge">' + fa(t.adminUnread) + '</span>' : "") +
          '</button>';
      }).join("") + '</div>' :
        emptyState("💬", "هنوز پیامی از کاربران نیست", "پیام‌های پشتیبانی این‌جا نمایش داده می‌شوند."),
      '<button class="adm-btn sm ghost" data-act="goto-support">صفحهٔ پشتیبانی</button>');

    if (Comm.hasDemo()) {
      html += '<div class="adm-hint" style="text-align:center">دادهٔ نمونه فقط برای پیش‌نمایش است. ' +
        '<button class="adm-btn sm danger" data-act="clear-demo" style="margin-inline-start:8px">پاک کردن دادهٔ نمونه</button></div>';
    }

    return html;
  }

  // ====================================================== پشتیبانی ==== //

  function threadFingerprint() {
    var threads = Comm.listThreads();
    return threads.map(function (t) { return t.account + ":" + t.updatedAt + ":" + t.adminUnread; }).join("|");
  }

  function renderSupport(markRead) {
    var threads = Comm.listThreads();
    if (state.thread && !threads.some(function (t) { return t.account === state.thread; })) {
      state.thread = null;
    }
    if (!state.thread && threads.length) state.thread = threads[0].account;

    var q = state.threadQuery.trim().toLowerCase();
    var filtered = threads.filter(function (t) {
      if (!q) return true;
      return String(t.name || t.account).toLowerCase().indexOf(q) >= 0 ||
        (t.messages || []).some(function (m) { return String(m.text).toLowerCase().indexOf(q) >= 0; });
    });

    var current = threads.filter(function (t) { return t.account === state.thread; })[0] || null;

    var html = "";
    if (!threads.length) {
      html += card("پشتیبانی", "💬",
        emptyState("📭", "هنوز گفت‌وگویی وجود ندارد",
          "وقتی کاربری از داخل برنامه پیام بفرستد، همین‌جا نمایش داده می‌شود."));
      return html;
    }

    var listHtml = '<div class="adm-msg-list">' +
      '<div class="adm-msg-search"><input class="adm-input" id="admThreadSearch" type="search" ' +
      'placeholder="جست‌وجوی نام یا متن پیام…" value="' + esc(state.threadQuery) + '"></div>' +
      '<div class="adm-threads">' +
      (filtered.length ? filtered.map(function (t) {
        var last = t.messages[t.messages.length - 1];
        return '<button class="adm-thread' + (t.account === state.thread ? " active" : "") +
          (t.adminUnread ? " has-unread" : "") + '" data-act="thread" data-account="' + esc(t.account) + '">' +
          avatarHtml(t.name || t.account) +
          '<span class="adm-thread-body"><span class="adm-thread-top"><span class="adm-thread-name">' +
          esc(t.name || t.account) + '</span><span class="adm-thread-time">' + esc(relTime(t.updatedAt)) +
          '</span></span><span class="adm-thread-prev" style="display:block">' +
          (last ? (last.from === "admin" ? "شما: " : "") + esc(last.text) : "بدون پیام") + '</span></span>' +
          (t.adminUnread ? '<span class="adm-thread-badge">' + fa(t.adminUnread) + '</span>' : "") +
          '</button>';
      }).join("") :
        '<div class="adm-empty" style="padding:22px 10px"><div class="adm-empty-txt">نتیجه‌ای پیدا نشد</div></div>') +
      '</div></div>';

    var chatHtml = '';
    if (current) {
      var msgs = current.messages || [];
      chatHtml = '<div class="adm-chat">' +
        '<div class="adm-chat-head">' + avatarHtml(current.name || current.account) +
          '<div class="adm-chat-head-info"><b>' + esc(current.name || current.account) + '</b>' +
          '<small>' + fa(msgs.length) + ' پیام • آخرین فعالیت ' + esc(relTime(current.updatedAt)) + '</small></div>' +
          '<div class="adm-spacer"></div>' +
          '<button class="adm-btn sm ghost" data-act="delete-thread" data-account="' + esc(current.account) + '">حذف گفت‌وگو</button>' +
        '</div>' +
        '<div class="adm-chat-log" id="admChatLog">' + msgs.map(function (m, i) {
          var mine = m.from === "admin";
          var prev = i > 0 ? msgs[i - 1] : null;
          var groupStart = !prev || prev.from !== m.from ||
            (new Date(m.at) - new Date(prev.at) > 5 * 60000);
          return '<div class="adm-bubble-row ' + (mine ? "me" : "them") +
            (groupStart ? " group-start" : "") + '">' +
            '<span class="adm-ava' + (groupStart ? "" : " ghost") + '">' + (mine ? "🎧" : esc(initials(current.name))) + '</span>' +
            '<div class="adm-bubble-wrap"><div class="adm-bubble">' +
            esc(m.text).replace(/\n/g, "<br>") + '</div>' +
            '<small class="adm-bubble-time">' + esc(dateFa(m.at, true)) + '</small></div></div>';
        }).join("") + '</div>' +
        '<div class="adm-chat-compose">' +
          '<textarea class="adm-chat-input" id="admReply" rows="1" placeholder="پاسخ را بنویس… (Enter ارسال)"></textarea>' +
          '<button class="adm-send" type="button" data-act="send-reply" aria-label="ارسال">➤</button>' +
        '</div></div>';
    } else {
      chatHtml = '<div class="adm-chat">' +
        emptyState("💬", "یک گفت‌وگو را انتخاب کن", "پیام‌ها و پاسخ‌ها این‌جا نمایش داده می‌شوند.") + '</div>';
    }

    if (markRead !== false && current && current.adminUnread) {
      Comm.markSupportRead(current.account, "admin");
      current.adminUnread = 0;
      updateBadges();
    }

    html += '<section class="adm-card adm-msg">' + listHtml + chatHtml + '</section>';
    return html;
  }

  function sendReply() {
    var box = $("admReply");
    if (!box) return;
    var text = box.value.trim();
    if (!text || !state.thread) return;
    Comm.sendSupport(state.thread, "admin", text);
    box.value = "";
    box.style.height = "auto";
    render();
    toast("پاسخ برای کاربر ارسال شد ✅");
  }

  // ====================================================== پیام همگانی ==== //

  function renderBroadcast() {
    var users = Comm.listUsers();
    var sent = Comm.listBroadcasts();

    var form = '<div class="adm-form-grid">' +
      '<div class="adm-form-row full"><label for="bTitle">عنوان پیام</label>' +
        '<input class="adm-input" id="bTitle" type="text" maxlength="80" placeholder="مثلاً: درس‌های تازهٔ فصل سوم اضافه شد"></div>' +
      '<div class="adm-form-row full"><label for="bBody">متن پیام</label>' +
        '<textarea class="adm-textarea" id="bBody" placeholder="سلام! …"></textarea></div>' +
      '<div class="adm-form-row full" style="flex-direction:row;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<button class="adm-btn primary" data-act="send-broadcast">📣 ارسال به همه</button>' +
        '<span class="adm-hint">گیرندگان: ' + fa(users.length) + ' حساب روی این دستگاه • در صندوق پیام همه دیده می‌شود.</span>' +
      '</div></div>';

    var listHtml = sent.length
      ? '<div class="adm-sent-list">' + sent.map(function (b) {
        return '<article class="adm-sent">' +
          '<div class="adm-sent-top"><span>📣</span>' +
          '<span class="adm-sent-title">' + esc(b.title) + '</span>' +
          '<span class="adm-sent-date">' + esc(dateFa(b.at, true)) + '</span>' +
          '<button class="adm-btn sm danger" data-act="delete-broadcast" data-id="' + esc(b.id) + '">حذف</button>' +
          '</div><p class="adm-sent-body">' + esc(b.body || "—") + '</p></article>';
      }).join("") + '</div>'
      : emptyState("📬", "هنوز پیامی نفرستاده‌ای", "اولین پیام همگانی‌ات را از فرم بالا بفرست.");

    return card("ارسال پیام همگانی", "📣", form,
        '<span class="adm-pill info">' + fa(sent.length) + ' پیام ارسال‌شده</span>') +
      card("پیام‌های ارسال‌شده", "🗂", listHtml);
  }

  // ================================================== درس‌ها و سؤال‌ها ==== //

  function currentChapter() {
    var list = allChapters();
    if (!list.length) return null;
    if (!state.chapter || !chapterById(state.chapter)) state.chapter = list[0].id;
    return chapterById(state.chapter);
  }

  function currentLessonId() {
    var ch = currentChapter();
    if (!ch) return null;
    if (!ch.lessons.length) { state.lesson = null; return null; }
    if (!state.lesson || !ch.lessons.some(function (l) { return l.id === state.lesson; })) {
      state.lesson = ch.lessons[0].id;
    }
    return state.lesson;
  }

  function renderContent() {
    var chapters = allChapters();
    if (!chapters.length) {
      return card("درس‌ها", "📚", emptyState("⚠️", "دادهٔ درس‌ها بارگذاری نشد", "js/monio/data.js پیدا نشد."));
    }
    var ch = currentChapter();
    var lessonId = currentLessonId();
    var overrides = Comm.lessonOverrides();

    var chapterChips = '<div class="adm-chapters">' + chapters.map(function (c) {
      return '<button class="adm-chip' + (c.id === ch.id ? " active" : "") +
        '" data-act="chapter" data-id="' + esc(c.id) + '">' + esc(c.icon + " " + c.title) + '</button>';
    }).join("") +
      '<button class="adm-chip add" data-act="new-chapter">➕ فصل تازه</button></div>';

    var chapterBar = '<div class="adm-chapter-bar">' +
      '<span>🎯 مناسب ' + fa(ch.ageMin) + ' تا ' + fa(ch.ageMax) + ' سال</span>' +
      '<div class="adm-spacer"></div>' +
      '<button class="adm-btn sm ghost" data-act="edit-chapter">⚙️ تنظیمات فصل</button>' +
      (Comm.isCustomChapter(ch.id) ? '<button class="adm-btn sm danger" data-act="delete-chapter">🗑 حذف فصل</button>' : "") +
      '</div>';

    var lessonHead = '<div class="adm-lessons-head">' +
      '<b>درس‌های این فصل</b><span class="adm-pill">' + fa(ch.lessons.length) + '</span>' +
      '<div class="adm-spacer"></div>' +
      '<button class="adm-btn sm primary" data-act="new-lesson">➕ درس تازه</button>' +
      '</div>';

    var lessonList = '<div class="adm-lessons">' + ch.lessons.map(function (l, i) {
      return '<button class="adm-lesson' + (l.id === lessonId ? " active" : "") +
        (overrides[l.id] ? " edited" : "") + '" data-act="lesson" data-id="' + esc(l.id) + '">' +
        '<span class="adm-lesson-idx">' + fa(i + 1) + '</span>' +
        '<span class="adm-lesson-txt" title="' + esc(l.title) + '">' + esc(l.title) + '</span></button>';
    }).join("") + '</div>';

    var side = '<div>' + chapterChips + chapterBar + lessonHead + lessonList + '</div>';

    if (!lessonId) {
      return '<div class="adm-content-grid">' + side + '<div>' +
        card("ویرایش درس", "✏️", emptyState("📚", "این فصل هنوز درسی ندارد",
          "با دکمهٔ «➕ درس تازه» اولین درس این فصل را بساز؛ بعد می‌توانی متن، ویدیو و سؤال‌هایش را همین‌جا تنظیم کنی.")) +
        '</div></div>';
    }

    if (!state.quizDraft) loadQuizDraft(lessonId);
    var lesson = effectiveLesson(lessonId);
    var isEdited = !!overrides[lessonId];

    var editor = '<div class="adm-editor-head">' +
      '<h2>' + esc(lesson.title) + '</h2>' +
      (isEdited ? '<span class="adm-toggle-note">✓ ویرایش‌شده در پنل</span>' : '<span class="adm-pill">متن اصلی</span>') +
      '<div class="adm-spacer"></div>' +
      (Comm.isCustomLesson(lessonId) ? '<button class="adm-btn sm danger" data-act="delete-lesson">🗑 حذف درس</button>' : "") +
      (isEdited ? '<button class="adm-btn sm ghost" data-act="reset-lesson">↺ بازگردانی متن اصلی</button>' : "") +
      '<button class="adm-btn sm primary" data-act="save-lesson">💾 ذخیره تغییرات</button>' +
      '</div>' +
      '<div class="adm-form-grid">' +
        '<div class="adm-form-row full"><label>عنوان درس</label>' +
          '<input class="adm-input" id="cTitle" type="text" value="' + esc(lesson.title) + '"></div>' +
        '<div class="adm-form-row full"><label>آدرس ویدیوی درس</label>' +
          '<input class="adm-input" id="cVideo" type="text" dir="ltr" placeholder="https://…/lesson.mp4" value="' +
          esc(lesson.video || "") + '">' +
          '<div class="adm-hint">خالی بگذارید تا ویدیو از پوشهٔ <b dir=\"ltr\">videos/فصل/قسمت/video.mp4</b> خوانده شود. فقط برای ویدیوی خارج از پوشه، آدرس mp4 بنویسید.</div></div>' +
        '<div class="adm-form-row full"><label>متن و خلاصهٔ درس</label>' +
          '<textarea class="adm-textarea" id="cContent" style="min-height:150px">' + esc(lesson.content) + '</textarea></div>' +
      '</div>';

    var questions = state.quizDraft || [];
    var quizHtml = '<div class="adm-questions">' +
      (questions.length ? questions.map(function (q, qi) {
        var isMcq = q.type !== "tf";
        var optList = q.options || [];
        var opts = optList.length ? optList.map(function (opt, oi) {
          return '<label class="adm-opt' + (Number(q.correct) === oi ? " correct" : "") + '">' +
            '<input type="radio" name="correct-' + qi + '" data-qi="' + qi + '" data-field="correct" ' +
            'value="' + oi + '"' + (Number(q.correct) === oi ? " checked" : "") + '>' +
            '<input type="text" data-qi="' + qi + '" data-field="opt" data-oi="' + oi + '" value="' +
            esc(opt) + '" placeholder="گزینهٔ ' + fa(oi + 1) + '"></label>';
        }).join("") :
          '<div class="adm-hint">برای این سؤال گزینه‌ای تعریف نشده است؛ اول نوع را «چندگزینه‌ای» کن.</div>';

        return '<div class="adm-q">' +
          '<div class="adm-q-head">' +
            '<span class="adm-q-num">' + fa(qi + 1) + '</span>' +
            '<select class="adm-q-type" data-qi="' + qi + '" data-field="type">' +
              '<option value="mcq"' + (isMcq ? " selected" : "") + '>چندگزینه‌ای</option>' +
              '<option value="tf"' + (!isMcq ? " selected" : "") + '>درست / غلط</option>' +
            '</select>' +
            '<button class="adm-btn sm danger adm-q-del" data-act="delete-question" data-qi="' + qi + '">حذف</button>' +
          '</div>' +
          '<div class="adm-form-row"><label>متن سؤال</label>' +
            '<input class="adm-input" data-qi="' + qi + '" data-field="q" value="' + esc(q.q || "") + '"></div>' +
          (isMcq ? '<div class="adm-q-options">' + opts + '</div>' +
            '<div class="adm-hint">گزینهٔ درست را با دکمهٔ رادیویی کنارش انتخاب کن.</div>'
            : '<div class="adm-form-row" style="margin-top:8px"><label>پاسخ درست</label>' +
              '<select class="adm-select" data-qi="' + qi + '" data-field="correct-tf" ' +
              'style="max-width:200px">' +
              '<option value="true"' + (q.correct === true ? " selected" : "") + '>درست</option>' +
              '<option value="false"' + (q.correct === false ? " selected" : "") + '>غلط</option>' +
              '</select></div>') +
          '<div class="adm-form-row" style="margin-top:8px"><label>توضیح پاسخ (اختیاری)</label>' +
            '<input class="adm-input" data-qi="' + qi + '" data-field="explain" value="' +
            esc(q.explain || "") + '"></div>' +
          '</div>';
      }).join("") : emptyState("📝", "برای این درس سؤالی نیست",
        "با دکمهٔ «افزودن سؤال» اولین سؤال را بساز.")) + '</div>';

    var quizPanel = card("آزمون پایان درس", "📝",
      '<div class="adm-editor-head" style="margin-bottom:10px">' +
        '<span class="adm-pill">' + fa(questions.length) + ' سؤال</span>' +
        (Comm.quizOverrides()[lessonId] ? '<span class="adm-toggle-note">✓ ویرایش‌شده</span>' : "") +
        '<div class="adm-spacer"></div>' +
        '<button class="adm-btn sm ghost" data-act="add-question">➕ افزودن سؤال</button>' +
        (Comm.quizOverrides()[lessonId] ? '<button class="adm-btn sm ghost" data-act="reset-quiz">↺ بازگردانی</button>' : "") +
        '<button class="adm-btn sm primary" data-act="save-quiz">💾 ذخیره سؤال‌ها</button>' +
      '</div>' + quizHtml,
      '<span class="adm-hint">تغییرات پس از ذخیره، در اجرای بعدی برنامه اعمال می‌شود.</span>');

    return '<div class="adm-content-grid">' + side + '<div>' + card("ویرایش درس", "✏️", editor) + quizPanel + '</div></div>';
  }

  function selectLesson(id) {
    state.lesson = id;
    loadQuizDraft(id);
    render();
  }

  function loadQuizDraft(lessonId) {
    var override = Comm.quizOverrides()[lessonId];
    var draft = clone(override || baseQuiz(lessonId) || []);
    // چهار جای گزینه برای ویرایش راحت‌تر
    draft.forEach(function (q) {
      if (q.type === "tf") return;
      q.options = Array.isArray(q.options) ? q.options.slice() : [];
      while (q.options.length < 4) q.options.push("");
    });
    state.quizDraft = draft;
  }

  function saveLesson() {
    var id = currentLessonId();
    if (!id) return;
    var title = ($("cTitle").value || "").trim();
    var content = $("cContent").value || "";
    var video = ($("cVideo").value || "").trim();
    if (!title) { toast("عنوان درس نمی‌تواند خالی باشد", "warn"); return; }
    Comm.setLessonOverride(id, { title: title, content: content, video: video });
    toast("درس ذخیره شد ✅");
    render();
  }

  function saveQuiz() {
    var id = currentLessonId();
    if (!id) return;
    var draft = state.quizDraft || [];
    var clean = [];
    for (var i = 0; i < draft.length; i++) {
      var q = draft[i];
      if (!String(q.q || "").trim()) {
        toast("متن سؤال " + fa(i + 1) + " خالی است", "warn");
        return;
      }
      if (q.type === "tf") {
        clean.push({ type: "tf", q: String(q.q).trim(), correct: !!q.correct, explain: String(q.explain || "") });
        continue;
      }
      // گزینه‌های خالی حذف می‌شوند و شمارهٔ گزینهٔ درست جابه‌جا می‌شود
      var opts = [];
      var correct = 0;
      (q.options || []).forEach(function (opt, oi) {
        var text = String(opt || "").trim();
        if (!text) return;
        if (Number(q.correct) === oi) correct = opts.length;
        opts.push(text);
      });
      if (opts.length < 2) {
        toast("سؤال " + fa(i + 1) + " حداقل به دو گزینه نیاز دارد", "warn");
        return;
      }
      clean.push({ type: "mcq", q: String(q.q).trim(), options: opts, correct: correct, explain: String(q.explain || "") });
    }
    Comm.setQuizOverride(id, clean);
    toast("سؤال‌های آزمون ذخیره شد ✅");
    render();
  }

  // ====================================================== فصل / درس ==== //

  var CHAPTER_COLORS = [
    ["primary", "قرمز مونیو"],
    ["warm", "نارنجی"],
    ["success", "سبز"],
    ["info", "آبی"],
    ["achievement", "بنفش"]
  ];

  function modalTitle(kind) {
    return {
      "acct-new": "حساب جدید", "acct-edit": "ویرایش حساب", "acct-pass": "رمز جدید", "acct-renew": "تمدید حساب", "acct-created": "اطلاعات ورود", "chapter-new": "فصل تازه", "chapter-edit": "تنظیمات فصل", "lesson-new": "درس تازه", "class-new": "کلاس تازه", "class-edit": "تغییر نام کلاس", "class-chapters": "دسترسی فصل‌های کلاس" }[kind] || "ویرایش";
  }

  function openModal(kind, ctx) {
    state.modal = { kind: kind, ctx: ctx || {} };
    var box = $("admModal");
    if (!box) return;
    $("admModalTitle").textContent = modalTitle(kind);
    $("admModalBody").innerHTML = modalBodyHtml(kind, state.modal.ctx);
    var saveBtn = $("admModalSave"), cancelBtn = $("admModalCancel");
    if (saveBtn && !saveBtn.getAttribute("data-label")) saveBtn.setAttribute("data-label", saveBtn.innerHTML);
    if (saveBtn) saveBtn.innerHTML = kind === "acct-created" ? "✔️ بستن" : saveBtn.getAttribute("data-label");
    if (cancelBtn) cancelBtn.style.display = kind === "acct-created" ? "none" : "";
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add("in"); });
    var first = box.querySelector("input, textarea");
    if (first) setTimeout(function () { try { first.focus(); first.select(); } catch (e) {} }, 90);
  }

  function closeModal() {
    var box = $("admModal");
    state.modal = null;
    if (!box) return;
    box.classList.remove("in");
    box.hidden = true;
  }

  function modalBodyHtml(kind, ctx) {
    if (kind.indexOf("acct-") === 0) return acctModalHtml(kind, ctx);
    if (kind === "class-new" || kind === "class-edit") {
      var cc = ctx || {};
      return '<div class="adm-form-grid"><div class="adm-form-row full"><label>نام کلاس</label>' +
        '<input class="adm-input" id="mTitle" type="text" value="' + esc(cc.name || "") +
        '" placeholder="مثلاً کلاس پنجم — الف"></div></div>' +
        '<div class="adm-hint">بعد از ساختن کلاس، معلمش را از جدول کلاس‌ها تعیین کنید و دانش‌آموزان را از بخش «کاربران» یا «کلاس‌ها» به آن وصل کنید.</div>';
    }
    if (kind === "class-chapters") {
      var ccx = ctx || {};
      var selected = Array.isArray(ccx.chapters) ? ccx.chapters : [];
      var onlySome = selected.length > 0;
      var boxes = allChapters().map(function (c) {
        var on = selected.indexOf(c.id) >= 0;
        return '<label class="adm-check"><input type="checkbox" class="mCh" value="' + esc(c.id) + '"' + (on ? ' checked' : '') +
          '><span>' + esc(c.icon + ' ' + c.title) + '</span></label>';
      }).join("");
      return '<div class="adm-form-grid">' +
        '<div class="adm-form-row full"><label>دسترسی این کلاس</label>' +
          '<div class="adm-radios">' +
            '<label class="adm-check"><input type="radio" name="mChMode" value="all"' + (onlySome ? '' : ' checked') + '><span>همهٔ فصل‌ها</span></label>' +
            '<label class="adm-check"><input type="radio" name="mChMode" value="some"' + (onlySome ? ' checked' : '') + '><span>فقط فصل‌های انتخاب‌شده</span></label>' +
          '</div></div>' +
        '<div class="adm-form-row full"><label>فصل‌های مجاز</label><div class="adm-checks mChList">' + boxes + '</div></div>' +
        '</div>' +
        '<div class="adm-hint">دانش‌آموزان این کلاس فقط فصل‌های تیک‌خورده را می‌بینند؛ بقیهٔ فصل‌ها برایشان قفل می‌شود.</div>';
    }
    if (kind === "lesson-new") {
      return '<div class="adm-form-grid">' +
        '<div class="adm-form-row full"><label>عنوان درس</label>' +
          '<input class="adm-input" id="mTitle" type="text" placeholder="مثلاً: پس‌انداز برای آرزوها"></div>' +
        '<div class="adm-form-row full"><label>متن درس (اختیاری)</label>' +
          '<textarea class="adm-textarea" id="mContent" style="min-height:110px" placeholder="خلاصه یا متن درس…"></textarea></div>' +
        '<div class="adm-form-row full"><label>آدرس ویدیو (اختیاری)</label>' +
          '<input class="adm-input" id="mVideo" type="text" dir="ltr" placeholder="https://…/lesson.mp4"></div>' +
        '</div><div class="adm-hint">بعد از ساختن، از همین صفحه می‌توانی متن، ویدیو و سؤال‌هایش را کامل کنی.</div>';
    }
    var c = ctx || {};
    var ageMin = c.ageMin != null ? c.ageMin : 8;
    var ageMax = c.ageMax != null ? c.ageMax : 18;
    return '<div class="adm-form-grid">' +
      '<div class="adm-form-row full"><label>عنوان فصل</label>' +
        '<input class="adm-input" id="mTitle" type="text" value="' + esc(c.title || "") +
        '" placeholder="مثلاً: پول و بازی"></div>' +
      '<div class="adm-form-row"><label>ایموجی فصل</label>' +
        '<input class="adm-input" id="mIcon" type="text" maxlength="4" value="' + esc(c.icon || "📘") + '"></div>' +
      '<div class="adm-form-row"><label>رنگ فصل</label>' +
        '<select class="adm-select" id="mColor">' + CHAPTER_COLORS.map(function (pair) {
          return '<option value="' + pair[0] + '"' +
            ((c.color || "primary") === pair[0] ? " selected" : "") + '>' + pair[1] + '</option>';
        }).join("") + '</select></div>' +
      '<div class="adm-form-row"><label>از سن</label>' +
        '<input class="adm-input" id="mAgeMin" type="number" min="8" max="18" value="' + ageMin + '"></div>' +
      '<div class="adm-form-row"><label>تا سن</label>' +
        '<input class="adm-input" id="mAgeMax" type="number" min="8" max="18" value="' + ageMax + '"></div>' +
      '</div><div class="adm-hint">بازهٔ سنی یعنی چه کسانی این فصل را می‌بینند؛ مثلاً «۸ تا ۱۲ سال».</div>';
  }

  function saveModal() {
    var m = state.modal;
    if (!m) return;
    if (m.kind.indexOf("acct-") === 0) { saveAccountModal(m); return; }
    if (m.kind === "class-chapters") {
      var modeEl = document.querySelector('input[name="mChMode"]:checked');
      var mode = modeEl ? modeEl.value : "all";
      var ids = mode === "some"
        ? [].slice.call(document.querySelectorAll(".mChList .mCh")).filter(function (i) { return i.checked; }).map(function (i) { return i.value; })
        : [];
      if (mode === "some" && !ids.length) { toast("حداقل یک فصل را تیک بزن", "warn"); return; }
      try {
        Comm.setClassChapters(m.ctx.id, ids);
        closeModal();
        render();
        toast(ids.length ? "دسترسی فصل‌ها ذخیره شد ✅" : "کلاس به همهٔ فصل‌ها دسترسی دارد ✅");
      } catch (err) { toast(err.message || "خطا در ذخیره", "warn"); }
      return;
    }
    var title = ($("mTitle").value || "").trim();
    if (!title) { toast("عنوان را بنویس", "warn"); $("mTitle").focus(); return; }

    if (m.kind === "class-new" || m.kind === "class-edit") {
      try {
        if (m.kind === "class-new") Comm.createClass(title);
        else Comm.renameClass(m.ctx.id, title);
        closeModal();
        render();
        toast("کلاس ذخیره شد ✅");
      } catch (err) { toast(err.message || "خطا در ذخیره کلاس", "warn"); }
      return;
    }

    if (m.kind === "lesson-new") {
      var created = Comm.addLesson(m.ctx.chapterId, {
        title: title,
        content: $("mContent").value || "",
        video: ($("mVideo").value || "").trim()
      });
      Comm.applyContentOverrides();
      closeModal();
      state.chapter = m.ctx.chapterId;
      state.lesson = created.id;
      state.quizDraft = null;
      render();
      toast("درس تازه اضافه شد ✅");
      return;
    }

    var icon = ($("mIcon").value || "📘").trim() || "📘";
    var color = $("mColor").value;
    var ageMin = Math.max(8, Math.min(18, Number($("mAgeMin").value) || 8));
    var ageMax = Math.max(ageMin, Math.min(18, Number($("mAgeMax").value) || 18));
    var patch = { title: title, icon: icon, color: color, ageMin: ageMin, ageMax: ageMax };

    if (m.kind === "chapter-new") {
      var ch = Comm.addChapter(patch);
      Comm.applyContentOverrides();
      closeModal();
      state.chapter = ch.id;
      state.lesson = null;
      state.quizDraft = null;
      render();
      toast("فصل «" + ch.title + "» ساخته شد 🎉");
      return;
    }

    if (Comm.isCustomChapter(m.ctx.id)) Comm.updateCustomChapter(m.ctx.id, patch);
    else Comm.setChapterOverride(m.ctx.id, patch);
    Comm.applyContentOverrides();
    closeModal();
    render();
    toast("تنظیمات فصل ذخیره شد ✅");
  }

  // ========================================================= کاربران ==== //

  function className(id) {
    if (!id) return "—";
    var c = Comm.findClass(id);
    return c ? c.name : "—";
  }

  function renderUsers() {
    var users = scopedUsers();
    var keys = scopeKeys();
    var threads = Comm.listThreads().filter(function (t) {
      return isAdminRole() || (keys && keys[String(t.account).toLowerCase()]);
    });
    var threadMap = {};
    threads.forEach(function (t) { threadMap[String(t.account).toLowerCase()] = t; });
    var classes = myClasses();
    var usage = usageFor(30);
    var showSupport = isAdminRole();
    var canAssign = isSchoolRole();

    var userMap = {};
    users.forEach(function (u) { userMap[String(u.key || u.name).toLowerCase()] = u; });
    /* ادمین فهرست کاربران برنامه را می‌بیند؛ مدیر مدرسه و معلم باید همهٔ
     * دانش‌آموزان و معلم‌های خودشان را ببینند، حتی اگر هنوز وارد نشده باشند. */
    var base = isAdminRole()
      ? users.map(function (u) { return { name: String(u.name || u.key || ""), role: u.role }; })
      : (isTeacherRole() ? teacherStudents() : myKids()).map(function (a) { return { name: a.username, role: a.type }; });

    var rows = base.map(function (row) {
      var name = row.name;
      var k = name.toLowerCase();
      var u = userMap[k] || {};
      var t = threadMap[k];
      var acc = Comm.getAccount(name) || {};
      var label = acc.display || u.name || name;
      var st = usage[k] || { events: 0, lessons: 0, quizzes: 0, passed: 0, scoreSum: 0 };
      var avg = st.quizzes ? Math.round(st.scoreSum / st.quizzes) : 0;
      var passPct = st.quizzes ? Math.round((st.passed || 0) / st.quizzes * 100) : null;
      var lastSeenIso = u.lastSeen || st.last || acc.lastLogin || null;
      var classCell;
      if (canAssign && acc.owner) {
        classCell = '<select class="adm-select sm" data-act="assign-class" data-user="' + esc(name) + '">' +
          '<option value="">بدون کلاس</option>' +
          classes.map(function (c) {
            return '<option value="' + esc(c.id) + '"' + (acc.classId === c.id ? " selected" : "") + '>' + esc(c.name) + '</option>';
          }).join("") + '</select>';
      } else {
        classCell = esc(className(acc.classId));
      }
      return '<tr data-name="' + esc((label + " " + name).toLowerCase()) + '">' +
        '<td><span class="who">' + avatarHtml(label) + esc(label) + (acc.username ? '<small dir="ltr" class="adm-pill">@' + esc(acc.username) + '</small>' : '') + '</span></td>' +
        '<td><span class="adm-pill ' + (row.role === "admin" ? "warn" : (row.role === "teacher" ? "info" : "live")) + '">' +
        esc((Comm.ACCOUNT_TYPES[row.role] || { label: "کاربر" }).label) + '</span></td>' +
        '<td>' + classCell + '</td>' +
        '<td>' + fa(u.logins || 0) + '</td>' +
        '<td>' + fa(st.events) + '</td>' +
        '<td>' + fa(st.lessons) + '</td>' +
        '<td>' + fa(st.quizzes) + (st.quizzes ? ' <small>(' + fa(avg) + '٪)</small>' : '') + '</td>' +
        '<td>' + (passPct === null ? "—" : '<span class="adm-pill ' + (passPct >= 70 ? "live" : passPct >= 50 ? "info" : "warn") + '">' + fa(passPct) + '٪</span>') + '</td>' +
        '<td data-last-key="' + esc(name) + '" data-last="' + esc(lastSeenIso || "") + '">' + esc(lastSeenIso ? relTime(lastSeenIso) : "—") + '</td>' +
        (showSupport ? '<td>' + (t ? (t.adminUnread ? '<span class="adm-pill warn">' + fa(t.adminUnread) + ' پیام تازه</span>'
          : '<span class="adm-pill live">پاسخ داده‌شده</span>') : '<span class="adm-pill">—</span>') + '</td>' : '') +
        (showSupport ? '<td>' + (t ? '<button class="adm-btn sm ghost" data-act="thread" data-account="' +
          esc(t.account) + '">باز کردن چت</button>' : "—") + '</td>' : '') +
        '</tr>';
    }).join("");

    var table = base.length
      ? (isAdminRole() ? '<div class="adm-toolbar"><input class="adm-input" id="admUserSearch" type="search" placeholder="جست‌وجوی نام کاربر…"></div>' : '') +
        '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>کاربر</th><th>نقش</th><th>کلاس</th><th>ورودها</th><th>فعالیت ۳۰ روز</th><th>درس</th><th>آزمون</th><th>قبولی</th><th>آخرین فعالیت</th>' +
        (showSupport ? '<th>پشتیبانی</th><th></th>' : '') +
        '</tr></thead><tbody id="admUserRows">' + rows + '</tbody></table></div>'
      : emptyState("👥", "هنوز کاربری ثبت نشده", isAdminRole() ? "با ورود هر کاربر به برنامه، این‌جا فهرست می‌شود."
        : "هنوز دانش‌آموز یا معلمی نساخته‌اید؛ از بخش «حساب‌ها» اضافه کنید.");

    var k = computeKpis();
    var title = isTeacherRole() ? "دانش‌آموزان کلاس من" : (isSchoolRole() ? "دانش‌آموزان و معلم‌های من" : "کاربران برنامه");
    return '<div class="adm-kpis">' +
      kpiCard("👥", isAdminRole() ? "کل کاربران" : "کاربران من", fa(isAdminRole() ? k.users : base.length), "", GRADS.teal) +
      kpiCard("🟢", "فعال امروز", fa(k.activeToday), "", GRADS.green) +
      kpiCard("📅", "فعال ۳۰ روز", fa(k.mau), "میانگین " + fa(k.avgDays) + " روز فعال", GRADS.sun) +
      kpiCard("🔑", "کل ورودها", fa(base.reduce(function (s, r) { return s + ((userMap[r.name.toLowerCase()] || {}).logins || 0); }, 0)), "", GRADS.primary) +
      '</div>' + card(title, "👥", table);
  }

  // ==================== آخرین ورود (تازه‌سازی هر ۲ دقیقه) ==================== //

  var lastLoginTimer = null;

  /** تازه‌ترین زمان از بین زمان سرور و زمانی که همین حالا نشان داده شده */
  function newestIso(a, b) {
    var ta = a ? new Date(a).getTime() : 0;
    var tb = b ? new Date(b).getTime() : 0;
    if (!isFinite(ta)) ta = 0;
    if (!isFinite(tb)) tb = 0;
    if (!ta && !tb) return null;
    return ta >= tb ? a : b;
  }

  /** فقط ستون «آخرین ورود» را به‌روز می‌کند؛ جدول و کادر جست‌وجو دست‌نخورده می‌مانند */
  function paintLastLogin() {
    var cells = document.querySelectorAll("[data-last-key]");
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var acc = Comm.getAccount(cell.getAttribute("data-last-key")) || {};
      var iso = newestIso(acc.lastLogin || null, cell.getAttribute("data-last") || null);
      if (!iso) continue;
      cell.setAttribute("data-last", iso);
      cell.textContent = relTime(iso);
    }
  }

  /** فهرست حساب‌ها را از سرور می‌گیرد و همان‌جا جای‌گذاری می‌کند */
  function refreshLastLogin() {
    if (document.hidden) return;
    fetch("/api/accounts", { credentials: "same-origin", cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.accounts && window.ServerApi && ServerApi.setAccounts) {
          ServerApi.setAccounts(data.accounts);
        }
        paintLastLogin();
      })
      .catch(function () { /* سرور در دسترس نیست */ });
  }

  function startLastLoginTicker() {
    if (lastLoginTimer) return;
    lastLoginTimer = setInterval(refreshLastLogin, 120000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) refreshLastLogin();
    });
  }

  // ========================================================= حساب‌ها ==== //

  var TYPE_PILL = { admin: "warn", school: "warn", teacher: "info", student: "live", full: "live", edu: "info" };
  var TYPE_ICON = { admin: "🛡️", school: "🏫", teacher: "👩‍🏫", student: "🎒", full: "🌟", edu: "🎓" };

  function fmtDate(iso) {
    if (!iso) return "—";
    try { return new Date(iso).toLocaleDateString("fa-IR"); } catch (e) { return "—"; }
  }

  function renderAccounts() {
    var isAdmin = isAdminRole();
    var accts = isAdmin ? Comm.listAccounts() : Comm.listOwnedAccounts(myName());
    var count = function (t) { return accts.filter(function (a) { return a.type === t; }).length; };
    var types = Comm.ACCOUNT_TYPES;

    var legendKeys = isAdmin ? ["school", "teacher", "student", "full", "edu", "admin"] : ["student", "teacher"];
    var legendText = {
      school: "پنل مدیریت محدود دارد: فقط کاربران خودش، کلاس‌های خودش و میزان استفادهٔ آن‌ها را می‌بیند.",
      teacher: "پنل فقط-خواندنی دارد: کلاس خودش و استفادهٔ دانش‌آموزانش را می‌بیند و نمی‌تواند کاربر بسازد.",
      student: "فقط به آموزش مالی دسترسی دارد؛ مدت و سطح دسترسی‌اش از مدیر مدرسه پیروی می‌کند.",
      full: "به آموزش مالی، خرج و درآمد و مدیریت پرتفوی دسترسی دارد؛ به پنل مدیریت دسترسی ندارد.",
      edu: "فقط به بخش آموزش مالی دسترسی دارد.",
      admin: "به پنل مدیریت و همهٔ بخش‌های برنامه دسترسی دارد؛ همهٔ درس‌ها برایش بدون قفل باز است."
    };
    var legend = '<div class="acct-legend">' + legendKeys.map(function (t) {
      return '<div class="acct-legend-item"><span class="acct-legend-ico">' + TYPE_ICON[t] + '</span><div><b>' +
        esc(types[t].label) + '</b><p>' + esc(legendText[t]) + '</p></div></div>';
    }).join("") + '</div>';

    var classes = myClasses();
    var rows = accts.map(function (a) {
      var self = myName().toLowerCase() === a.username.toLowerCase();
      var classCell = a.owner
        ? '<select class="adm-select sm" data-act="assign-class" data-user="' + esc(a.username) + '">' +
          '<option value="">بدون کلاس</option>' +
          classes.map(function (c) {
            return '<option value="' + esc(c.id) + '"' + (a.classId === c.id ? " selected" : "") + '>' + esc(c.name) + '</option>';
          }).join("") + '</select>'
        : '<span class="adm-pill">—</span>';
      return '<tr data-name="' + esc((a.username + " " + a.display).toLowerCase()) + '">' +
        '<td><span class="who">' + avatarHtml(a.display) + '<span class="acct-name"><b>' + esc(a.display) + '</b><small dir="ltr">@' + esc(a.username) + '</small></span></span></td>' +
        '<td><span class="adm-pill ' + (TYPE_PILL[a.type] || "") + '">' + TYPE_ICON[a.type] + " " + esc(types[a.type].label) + '</span></td>' +
        (isAdmin ? '<td>' + (a.owner ? esc(a.ownerName || a.owner) : '<span class="adm-pill">—</span>') + '</td>' : '') +
        '<td>' + classCell + '</td>' +
        '<td>' + (a.blockedByOwner ? '<span class="adm-pill warn">تعلیق با مدیر</span>'
          : a.expired ? '<span class="adm-pill warn">منقضی</span>'
          : a.active ? '<span class="adm-pill live">فعال</span>' : '<span class="adm-pill warn">غیرفعال</span>') + '</td>' +
        '<td>' + planPill(a) + '</td>' +
        '<td data-last-key="' + esc(a.username) + '" data-last="' + esc(a.lastLogin || "") + '">' + esc(a.lastLogin ? relTime(a.lastLogin) : "هنوز وارد نشده") + '</td>' +
        '<td class="acct-actions">' +
          '<button class="adm-btn sm ghost" data-act="acct-edit" data-user="' + esc(a.username) + '" title="ویرایش">✏️</button>' +
          '<button class="adm-btn sm ghost" data-act="acct-pass" data-user="' + esc(a.username) + '" title="رمز جدید">🔑</button>' +
          (isAdmin && a.type !== "admin" && !a.inherited ? '<button class="adm-btn sm ghost" data-act="acct-renew" data-user="' + esc(a.username) + '" title="تمدید / تعیین مدت">🔄</button>' : '') +
          (self ? "" : '<button class="adm-btn sm ghost" data-act="acct-toggle" data-user="' + esc(a.username) + '" title="' + (a.active ? "غیرفعال کردن" : "فعال کردن") + '">' + (a.active ? "⏸️" : "▶️") + '</button>' +
          '<button class="adm-btn sm ghost danger" data-act="acct-del" data-user="' + esc(a.username) + '" title="حذف">🗑️</button>') +
        '</td></tr>';
    }).join("");

    var table = accts.length
      ? (isAdmin ? '<div class="adm-toolbar"><input class="adm-input" id="admAcctSearch" type="search" placeholder="جست‌وجوی نام کاربری…"></div>' : '') +
        '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>حساب</th><th>نوع</th>' + (isAdmin ? '<th>مدیر مدرسه</th>' : '') +
        '<th>کلاس</th><th>وضعیت</th><th>مدت حساب</th><th>آخرین ورود</th><th></th>' +
        '</tr></thead><tbody id="admAcctRows">' + rows + '</tbody></table></div>'
      : emptyState("🔑", "هنوز حسابی ساخته نشده", isAdmin
        ? "با دکمهٔ «حساب جدید» برای کاربران نام کاربری و رمز بسازید."
        : "با دکمهٔ «حساب جدید» دانش‌آموز یا معلم بسازید؛ وقتی مدیر مدرسه‌ای بسازید، از همین‌جا اضافه کنید.");

    var head = accts.length || true
      ? (isAdmin ? '<button class="adm-btn sm ghost" data-act="acct-export">⬇️ خروجی حساب‌ها</button>' +
        '<button class="adm-btn sm ghost" data-act="acct-import">⬆️ ورود حساب‌ها</button>' : '') +
        '<button class="adm-btn sm" data-act="acct-new">➕ حساب جدید</button>'
      : '';

    var me = Comm.sessionAccount() || {};
    var myPlan = '<div class="adm-hint">🎫 اشتراک شما: <b>' + (Comm.PLANS[me.plan] ? Comm.PLANS[me.plan].label : "—") + '</b>' +
      (me.expiresAt ? ' — ' + fa(me.daysLeft) + ' روز مانده' : ' — دائمی') +
      '<br>👨‍👩‍👧 دانش‌آموزان و معلمانی که می‌سازید، به همین مدت و همین سطح دسترسی هستند؛ وقتی اشتراک شما تمام شود، آن‌ها هم خودکار تعلیق می‌شوند و با شارژ شدن دوبارهٔ حساب شما باز می‌شوند.</div>';

    var kpis = '<div class="adm-kpis">' +
      kpiCard("🔑", isAdmin ? "کل حساب‌ها" : "دانش‌آموزان", fa(isAdmin ? accts.length : count("student")),
        fa(accts.filter(function (a) { return a.expired; }).length) + " منقضی‌شده", GRADS.primary) +
      (isAdmin ? kpiCard("🏫", "مدیر مدرسه", fa(count("school")), "", GRADS.sun)
        : kpiCard("👩‍🏫", "معلمان", fa(count("teacher")), "", GRADS.purple)) +
      kpiCard("🌟", "حساب جامع", fa(count("full")), "", GRADS.green) +
      kpiCard("🎓", "حساب آموزشی", fa(count("edu")), "", GRADS.teal) +
      '</div>';

    return kpis + card("دسترسی هر نوع حساب", "🧭", legend) +
      card("حساب‌های کاربری", "👤", table, head) +
      (isAdmin ? '' : myPlan) +
      (isAdmin ? '<div class="adm-hint acct-sync">💡 برای اینکه حساب‌های ساخته‌شده روی همهٔ دستگاه‌ها کار کنند، بعد از هر تغییر «خروجی حساب‌ها» را بزنید و فایل <b dir="ltr">accounts.json</b> را کنار فایل <b dir="ltr">index.html</b> روی هاست بگذارید (جایگزین فایل قبلی)؛ برنامه آن را خودکار می‌خواند.</div>' : '');
  }

  function genPassword() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    var out = "";
    try {
      var arr = new Uint32Array(10);
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) out += chars.charAt(arr[i] % chars.length);
    } catch (e) {
      for (var j = 0; j < 10; j++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    var ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return Promise.resolve(ok);
  }

  function planOptions(sel) {
    return Object.keys(Comm.PLANS).map(function (k) {
      return '<option value="' + k + '"' + (k === sel ? " selected" : "") + '>' + esc(Comm.PLANS[k].label) + '</option>';
    }).join("");
  }

  /** حساب ادمین دائمی است؛ دانش‌آموز/معلم مدت را از مدیر مدرسه می‌گیرد */
  function syncPlanField() {
    var t = $("mType"), p = $("mPlan");
    var child = !!(t && Comm.isChildType(t.value));
    if (t && p) {
      var isAdminType = t.value === "admin";
      if (isAdminType) p.value = "forever";
      p.disabled = isAdminType || child || !isAdminRole();
    }
    var row = $("mOwnerRow");
    if (row) row.hidden = !(child && isAdminRole());
  }

  function planPill(a) {
    if (a.blockedByOwner) return '<span class="adm-pill warn">تعلیق با مدیر مدرسه</span>';
    if (a.plan === "forever" || !a.expiresAt) return '<span class="adm-pill info">♾️ دائمی</span>';
    var label = esc(Comm.PLANS[a.plan] ? Comm.PLANS[a.plan].label : "");
    if (a.inherited) label = "از مدیر • " + label;
    if (a.expired) return '<span class="adm-pill warn">' + label + ' • تمام شد</span>';
    var cls = a.daysLeft <= 7 ? "warn" : "live";
    return '<span class="adm-pill ' + cls + '">' + label + ' • ' + fa(a.daysLeft) + ' روز مانده</span>';
  }

  function typeOptions(sel) {
    var allowed = isAdminRole() ? Object.keys(Comm.ACCOUNT_TYPES) : ["student", "teacher"];
    return allowed.map(function (t) {
      var d = Comm.ACCOUNT_TYPES[t];
      return '<option value="' + t + '"' + (t === sel ? " selected" : "") + '>' + TYPE_ICON[t] + " " + esc(d.label) + " — " + esc(d.desc) + '</option>';
    }).join("");
  }

  /** فهرست مدیران مدرسه برای انتخاب والد حساب */
  function ownerOptions(sel) {
    var schools = Comm.listAccounts().filter(function (a) { return a.type === "school"; });
    return schools.map(function (a) {
      return '<option value="' + esc(a.username) + '"' + (a.username === sel ? " selected" : "") + '>🏫 ' + esc(a.display) + ' (@' + esc(a.username) + ')</option>';
    }).join("");
  }

  function acctModalHtml(kind, c) {
    c = c || {};
    if (kind === "acct-new") {
      var sch = isAdminRole();
      return '<div class="adm-form-grid">' +
        '<div class="adm-form-row"><label>نام کاربری</label><input class="adm-input" id="mUser" type="text" dir="ltr" autocomplete="off" placeholder="مثلاً ali_2026"></div>' +
        '<div class="adm-form-row"><label>نام نمایشی (اختیاری)</label><input class="adm-input" id="mDisplay" type="text" placeholder="مثلاً علی رضایی"></div>' +
        '<div class="adm-form-row full"><label>رمز عبور</label><div class="acct-passrow"><input class="adm-input" id="mPass" type="password" dir="ltr" autocomplete="new-password" placeholder="دست‌کم ۶ نویسه">' +
        '<button type="button" class="adm-btn sm ghost" data-act="acct-gen">🎲 رمز تصادفی</button></div></div>' +
        '<div class="adm-form-row"><label>نوع حساب</label><select class="adm-select" id="mType">' + typeOptions(sch ? "school" : "student") + '</select></div>' +
        '<div class="adm-form-row"><label>مدت حساب</label><select class="adm-select" id="mPlan"' + (sch ? '' : ' disabled') + '>' + planOptions("m1") + '</select></div>' +
        (sch ? '<div class="adm-form-row" id="mOwnerRow" hidden><label>مدیر مدرسه</label><select class="adm-select" id="mOwner">' + ownerOptions("") + '</select></div>' : '') +
        '<div class="adm-form-row full"><label>یادداشت (اختیاری)</label><input class="adm-input" id="mNote" type="text" placeholder="مثلاً کلاس پنجم / مشتری آقای احمدی"></div>' +
        '</div><div class="adm-hint">' + (sch
          ? 'برای «مدیر مدرسه» مدت حساب را انتخاب کنید؛ دانش‌آموزان و معلمانی که او می‌سازد، خودکار همان مدت و همان سطح دسترسی را می‌گیرند و با پایان اشتراک او تعلیق می‌شوند. اگر برای دانش‌آموز/معلم مدیر مدرسه انتخاب کنید، مدت او از همان مدیر می‌آید.'
          : 'مدت و سطح دسترسی شما از اشتراک مدیر مدرسه پیروی می‌کند؛ دانش‌آموز و معلمی که می‌سازید همان مقدار دسترسی دارند.') + ' رمز بعد از ساخت قابل مشاهده نیست؛ اطلاعات ورود را کپی کنید.</div>';
    }
    if (kind === "acct-edit") {
      return '<div class="adm-form-grid">' +
        '<div class="adm-form-row"><label>نام کاربری</label><input class="adm-input" type="text" dir="ltr" value="' + esc(c.username) + '" disabled></div>' +
        '<div class="adm-form-row"><label>نام نمایشی</label><input class="adm-input" id="mDisplay" type="text" value="' + esc(c.display) + '"></div>' +
        '<div class="adm-form-row full"><label>نوع حساب</label><select class="adm-select" id="mType">' + typeOptions(c.type) + '</select></div>' +
        '<div class="adm-form-row full"><label>یادداشت</label><input class="adm-input" id="mNote" type="text" value="' + esc(c.note) + '"></div></div>' +
        (isAdminRole() ? '' : '<div class="adm-hint">مدت و سطح دسترسی این حساب از اشتراک شما پیروی می‌کند و با پایان اشتراک شما تعلیق می‌شود.</div>');
    }
    if (kind === "acct-pass") {
      return '<div class="adm-form-grid"><div class="adm-form-row full"><label>رمز جدید برای «' + esc(c.username) + '»</label>' +
        '<div class="acct-passrow"><input class="adm-input" id="mPass" type="password" dir="ltr" autocomplete="new-password" placeholder="دست‌کم ۶ نویسه">' +
        '<button type="button" class="adm-btn sm ghost" data-act="acct-gen">🎲 رمز تصادفی</button></div></div></div>' +
        '<div class="adm-hint">رمز قبلی از کار می‌افتد. رمز جدید را برای کاربر بفرستید.</div>';
    }
    if (kind === "acct-renew") {
      var cur = Comm.getAccount(c.username) || {};
      var st = cur.expired ? "مدت قبلی تمام شده است" : (cur.plan === "forever" ? "مدت فعلی: دائمی" : "مدت فعلی: " + (Comm.PLANS[cur.plan] || { label: "" }).label + " — " + fa(cur.daysLeft) + " روز مانده");
      return '<div class="adm-form-grid"><div class="adm-form-row full"><label>مدت جدید برای «' + esc(c.username) + '»</label>' +
        '<select class="adm-select" id="mPlan">' + planOptions(cur.plan && cur.plan !== "forever" ? cur.plan : "m1") + '</select></div></div>' +
        '<div class="adm-hint">' + esc(st) + '. مدت تازه از همین لحظه حساب می‌شود و حساب دوباره روشن می‌شود.</div>';
    }
    // acct-created
    var t = Comm.ACCOUNT_TYPES[c.type] || { label: "" };
    return '<div class="acct-created"><div class="acct-created-ico">✅</div><h3>' + (c.reset ? "رمز تازه ثبت شد" : "حساب ساخته شد") + '</h3>' +
      '<div class="acct-cred"><div><span>نام کاربری</span><b dir="ltr">' + esc(c.username) + '</b></div>' +
      '<div><span>رمز عبور</span><b dir="ltr">' + esc(c.password) + '</b></div>' +
      '<div><span>نوع حساب</span><b>' + esc(t.label) + '</b></div>' +
      (c.planLabel ? '<div><span>مدت حساب</span><b>' + esc(c.planLabel) + '</b></div>' : '') + '</div>' +
      '<button type="button" class="adm-btn" data-act="acct-copy" data-text="' + esc("نام کاربری: " + c.username + "\nرمز عبور: " + c.password) + '">📋 کپی اطلاعات ورود</button>' +
      '<p class="adm-hint">این رمز فقط همین حالا نمایش داده می‌شود.</p></div>';
  }

  async function saveAccountModal(m) {
    try {
      if (m.kind === "acct-new") {
        var ownerBox = $("mOwner");
        var planBox = $("mPlan");
        var acc = await Comm.createAccount({
          username: $("mUser").value, display: $("mDisplay").value, password: $("mPass").value,
          type: $("mType").value, plan: planBox ? planBox.value : "forever", note: $("mNote").value,
          owner: ownerBox ? ownerBox.value : ""
        });
        var pw = $("mPass").value;
        closeModal();
        render();
        var planTxt = (Comm.PLANS[acc.plan] || { label: "—" }).label +
          (acc.inherited ? " (مثل مدیر مدرسه)" : "");
        openModal("acct-created", { username: acc.username, password: pw, type: acc.type, planLabel: planTxt });
        return;
      }
      if (m.kind === "acct-renew") {
        var ra = await Comm.renewAccount(m.ctx.username, $("mPlan").value);
        closeModal(); render(); toast("حساب تمدید شد ✅ — " + Comm.PLANS[ra.plan].label);
        return;
      }
      if (m.kind === "acct-edit") {
        await Comm.updateAccount(m.ctx.username, { display: $("mDisplay").value, type: $("mType").value, note: $("mNote").value });
        closeModal(); render(); toast("تغییرات ذخیره شد ✅");
        return;
      }
      if (m.kind === "acct-pass") {
        var np = $("mPass").value;
        await Comm.setAccountPassword(m.ctx.username, np);
        closeModal(); render();
        openModal("acct-created", { username: m.ctx.username, password: np, type: (Comm.getAccount(m.ctx.username) || {}).type, reset: true });
        return;
      }
      closeModal();
    } catch (err) {
      toast(err.message || "خطا در ذخیره", "warn");
    }
  }

  async function handleAccountClick(act, btn) {
    var user = btn.getAttribute("data-user");
    switch (act) {
      case "acct-new": openModal("acct-new"); return true;
      case "acct-edit": openModal("acct-edit", Comm.getAccount(user)); return true;
      case "acct-pass": openModal("acct-pass", { username: user }); return true;
      case "acct-renew": openModal("acct-renew", { username: user }); return true;
      case "acct-gen": var f = $("mPass"); if (f) { f.value = genPassword(); f.focus(); } return true;
      case "acct-copy":
        copyText(btn.getAttribute("data-text") || "").then(function (ok) { toast(ok ? "کپی شد 📋" : "کپی نشد؛ دستی کپی کنید", ok ? "ok" : "warn"); });
        return true;
      case "acct-toggle":
        try {
          var a = Comm.getAccount(user);
          await Comm.updateAccount(user, { active: !a.active });
          render(); toast(a.active ? "حساب غیرفعال شد" : "حساب فعال شد");
        } catch (err) { toast(err.message, "warn"); }
        return true;
      case "acct-del":
        if (!window.confirm("حساب «" + user + "» برای همیشه حذف شود؟")) return true;
        try { await Comm.deleteAccount(user); render(); toast("حساب حذف شد"); }
        catch (err) { toast(err.message, "warn"); }
        return true;
      case "acct-export":
        var blob = new Blob([JSON.stringify(Comm.exportAccounts(), null, 2)], { type: "application/json" });
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob); link.download = "accounts.json";
        document.body.appendChild(link); link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 800);
        toast("فایل حساب‌ها دانلود شد ⬇️");
        return true;
      case "acct-import":
        var inp = document.createElement("input");
        inp.type = "file"; inp.accept = "application/json,.json";
        inp.addEventListener("change", function () {
          var file = inp.files && inp.files[0];
          if (!file) return;
          var rd = new FileReader();
          rd.onload = async function () {
            try {
              var res = await Comm.importAccounts(JSON.parse(rd.result));
              render(); toast(res.added + " حساب تازه و " + (res.updated || 0) + " حساب به‌روز شد ✅");
            } catch (err) { toast(err.message || "فایل معتبر نیست", "warn"); }
          };
          rd.readAsText(file);
        });
        inp.click();
        return true;
    }
    return false;
  }

  // ========================================================= کلاس‌ها ==== //

  function teacherOptionsFor(owner, sel) {
    var list = Comm.listAccounts().filter(function (a) {
      return a.type === "teacher" && a.owner === owner;
    });
    return '<option value="">بدون معلم</option>' + list.map(function (t) {
      return '<option value="' + esc(t.username) + '"' + (t.username === sel ? " selected" : "") +
        '>👩‍🏫 ' + esc(t.display) + '</option>';
    }).join("");
  }

  /** مصرف یک کلاس در ۳۰ روز گذشته */
  function classUsage(cls, students, usage) {
    var members = students.filter(function (s) { return s.classId === cls.id; });
    var sum = { events: 0, lessons: 0, quizzes: 0, passed: 0, scoreSum: 0 };
    members.forEach(function (m) {
      var st = usage[String(m.username).toLowerCase()];
      if (!st) return;
      sum.events += st.events; sum.lessons += st.lessons; sum.quizzes += st.quizzes;
      sum.passed += (st.passed || 0); sum.scoreSum += st.scoreSum;
    });
    sum.members = members.length;
    sum.avg = sum.quizzes ? Math.round(sum.scoreSum / sum.quizzes) : 0;
    sum.pass = sum.quizzes ? Math.round(sum.passed / sum.quizzes * 100) : null;
    return sum;
  }

  /** داده‌های هر دانش‌آموز برای جدول‌ها و کارت‌های پنل مدرسه */
  function studentRows(days) {
    var usage = usageFor(days || 30);
    var kids = (isTeacherRole() ? teacherStudents() : myKids()).filter(function (a) { return a.type === "student"; });
    var weekCut = Date.now() - 7 * 86400000;
    return kids.map(function (a) {
      var st = usage[String(a.username).toLowerCase()] ||
        { events: 0, lessons: 0, quizzes: 0, passed: 0, scoreSum: 0, last: null };
      var lastTs = st.last ? new Date(st.last).getTime() : (a.lastLogin ? new Date(a.lastLogin).getTime() : 0);
      return {
        acc: a, name: a.display || a.username, st: st,
        pass: st.quizzes ? Math.round(st.passed / st.quizzes * 100) : null,
        avg: st.quizzes ? Math.round(st.scoreSum / st.quizzes) : null,
        lastTs: lastTs, active7: lastTs >= weekCut
      };
    });
  }

  /** نمودار ستونی فعالیت چند روز اخیر (فقط همان محدودهٔ این نقش) */
  function activityBars(n) {
    var days = n || 14;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var buckets = [], map = {};
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(today); d.setDate(today.getDate() - i);
      buckets.push({ d: d, key: dayKey(d), count: 0 });
      map[dayKey(d)] = buckets.length - 1;
    }
    allEvents().forEach(function (e) {
      var idx = map[dayKey(new Date(e.t))];
      if (idx !== undefined) buckets[idx].count++;
    });
    var max = buckets.reduce(function (m, b) { return Math.max(m, b.count); }, 1);
    var bars = buckets.map(function (b) {
      var h = Math.max(3, Math.round(b.count / max * 100));
      return '<i style="height:' + h + '%" title="' +
        esc(b.d.toLocaleDateString("fa-IR", { month: "long", day: "numeric" })) + ' — ' + fa(b.count) + ' فعالیت"></i>';
    }).join("");
    var labels = buckets.map(function (b, i) {
      return '<span>' + (i % 2 === 0 ? fa(b.d.getDate()) : "") + '</span>';
    }).join("");
    return '<div class="sch-bars">' + bars + '</div><div class="sch-days">' + labels + '</div>';
  }

  /** نوار شاخص (مثلاً نرخ قبولی) */
  function meterRow(label, pct, valueHtml) {
    var w = Math.max(0, Math.min(100, pct || 0));
    return '<div class="sch-meter"><div class="sch-meter-top"><span>' + esc(label) + '</span><b>' + valueHtml + '</b></div>' +
      '<div class="sch-meter-bar"><i style="width:' + w + '%"></i></div></div>';
  }

  /** خلاصهٔ فصل‌های مجاز یک کلاس؛ آرایه خالی = همهٔ فصل‌ها */
  function classChapterSummary(c) {
    var ids = Array.isArray(c.chapters) ? c.chapters : [];
    if (!ids.length) return "همهٔ فصل‌ها";
    return ids.map(function (id) {
      var ch = chapterById(id);
      return ch ? ch.title : id;
    }).join("، ");
  }

  function renderClasses() {
    var isAdmin = isAdminRole();
    var classes = myClasses();
    var canManage = isAdmin || isSchoolRole();
    var students = isAdmin ? Comm.listAccounts().filter(function (a) { return a.type === "student"; })
      : (isTeacherRole() ? teacherStudents() : myKidsByType("student"));
    var usage = usageFor(30);
    var byId = {};
    classes.forEach(function (c) { byId[c.id] = c; });

    var rows = classes.map(function (c) {
      var st = classUsage(c, students, usage);
      var teacherCell = canManage
        ? '<select class="adm-select sm" data-act="class-teacher" data-id="' + esc(c.id) + '">' + teacherOptionsFor(c.owner, c.teacher) + '</select>'
        : esc(c.teacher ? ((Comm.getAccount(c.teacher) || {}).display || c.teacher) : "—");
      return '<tr data-name="' + esc(c.name.toLowerCase()) + '">' +
        '<td><b>' + esc(c.name) + '</b>' + (isAdmin ? '<div class="adm-pill">' + esc(c.owner) + '</div>' : '') + '</td>' +
        '<td>' + teacherCell + '</td>' +
        '<td>' + fa(st.members) + '</td>' +
        '<td>' + fa(st.events) + '</td>' +
        '<td>' + fa(st.lessons) + '</td>' +
        '<td>' + fa(st.quizzes) + (st.quizzes ? ' <small>(' + fa(st.avg) + '٪)</small>' : '') + '</td>' +
        '<td>' + (st.pass === null ? "—" : '<span class="adm-pill ' + (st.pass >= 70 ? "live" : st.pass >= 50 ? "info" : "warn") + '">' + fa(st.pass) + '٪</span>') + '</td>' +
        '<td><span class="adm-pill ' + ((Array.isArray(c.chapters) && c.chapters.length) ? "info" : "") + '">' + esc(classChapterSummary(c)) + '</span></td>' +
        (canManage ? '<td class="acct-actions">' +
          '<button class="adm-btn sm ghost" data-act="class-chapters" data-id="' + esc(c.id) + '" title="دسترسی فصل‌ها">📚</button>' +
          '<button class="adm-btn sm ghost" data-act="class-edit" data-id="' + esc(c.id) + '" title="تغییر نام">✏️</button>' +
          '<button class="adm-btn sm ghost danger" data-act="class-del" data-id="' + esc(c.id) + '" title="حذف کلاس">🗑️</button></td>' : '') +
        '</tr>';
    }).join("");

    var table = classes.length
      ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>کلاس</th><th>معلم</th><th>دانش‌آموز</th><th>فعالیت ۳۰ روز</th><th>درس</th><th>آزمون</th><th>قبولی</th><th>فصل‌ها</th>' +
        (canManage ? '<th></th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>'
      : emptyState("🏫", "هنوز کلاسی ساخته نشده", canManage
        ? "با دکمهٔ «کلاس جدید» کلاس بسازید، دانش‌آموزان را در آن بچینید و معلمش را تعیین کنید."
        : "مدیر مدرسه هنوز کلاسی به شما اختصاص نداده است.");

    /* دانش‌آموزانی که هنوز در هیچ کلاسی نیستند */
    var free = students.filter(function (s) { return !s.classId || !byId[s.classId]; });
    var freeTable = "";
    if (canManage && free.length) {
      freeTable = card("دانش‌آموزان بدون کلاس", "🎒",
        '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>دانش‌آموز</th><th>کلاس</th></tr></thead><tbody>' +
        free.map(function (s) {
          return '<tr><td><span class="who">' + avatarHtml(s.display) + esc(s.display) + '</span></td><td>' +
            '<select class="adm-select sm" data-act="assign-class" data-user="' + esc(s.username) + '">' +
            '<option value="">بدون کلاس</option>' +
            classes.filter(function (c) { return c.owner === s.owner; }).map(function (c) {
              return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
            }).join("") + '</select></td></tr>';
        }).join("") + '</tbody></table></div>');
    }

    var head = canManage ? '<button class="adm-btn sm" data-act="class-new">➕ کلاس جدید</button>' : "";

    return '<div class="adm-kpis">' +
      kpiCard("🏫", "کلاس‌ها", fa(classes.length), "", GRADS.primary) +
      kpiCard("🎒", "دانش‌آموزان", fa(students.length), fa(free.length) + " بدون کلاس", GRADS.teal) +
      kpiCard("📅", "فعالیت ۳۰ روز", fa(students.reduce(function (s, a) {
        var st = usage[String(a.username).toLowerCase()]; return s + (st ? st.events : 0);
      }, 0)), "", GRADS.green) +
      kpiCard("📚", "درس‌های دیده‌شده", fa(students.reduce(function (s, a) {
        var st = usage[String(a.username).toLowerCase()]; return s + (st ? st.lessons : 0);
      }, 0)), "", GRADS.sun) +
      '</div>' + card("کلاس‌ها و مصرفشان", "🏫", table, head) + freeTable;
  }

  /** داشبورد نقش‌های مدرسه: کلاس‌ها، دانش‌آموزان، مصرف و شاخص‌های یادگیری */
  function renderSchoolDash() {
    var k = computeKpis();
    var rows = studentRows(30);
    var classes = myClasses();
    var teachers = isTeacherRole() ? [] : myKidsByType("teacher");
    var usage = usageFor(30);
    var accounts = rows.map(function (r) { return r.acc; });

    var active7 = rows.filter(function (r) { return r.active7; }).length;
    var quizzes = rows.reduce(function (s, r) { return s + r.st.quizzes; }, 0);
    var passed = rows.reduce(function (s, r) { return s + r.st.passed; }, 0);
    var lessons = rows.reduce(function (s, r) { return s + r.st.lessons; }, 0);
    var passRate = quizzes ? Math.round(passed / quizzes * 100) : 0;
    var avgScore = quizzes ? Math.round(rows.reduce(function (s, r) { return s + r.st.scoreSum; }, 0) / quizzes) : 0;
    var activePct = rows.length ? Math.round(active7 / rows.length * 100) : 0;
    var me = Comm.sessionAccount() || {};
    var scopeName = isTeacherRole()
      ? (classes[0] ? classes[0].name : "کلاس من")
      : (me.display || me.username || "مدرسهٔ من");

    var hero = '<div class="adm-hero"><div><h2>' + esc(isTeacherRole() ? "پنل معلم" : "پنل مدیر مدرسه") + '</h2><p>' +
      esc(isTeacherRole() ? "کلاس «" + scopeName + "» و پیشرفت دانش‌آموزانش" : scopeName + " — نمای کامل کلاس‌ها، دانش‌آموزان و یادگیری") + '</p></div>' +
      '<div class="adm-hero-side">' + planPill(me) + '</div></div>';

    /* عملکرد کلاس‌ها */
    var classTable = classes.length
      ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>کلاس</th><th>معلم</th><th>دانش‌آموز</th><th>فعالیت</th><th>درس</th><th>آزمون</th><th>قبولی</th></tr></thead><tbody>' +
        classes.map(function (c) {
          var st = classUsage(c, accounts, usage);
          var t = c.teacher ? ((Comm.getAccount(c.teacher) || {}).display || c.teacher) : "—";
          return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + esc(t) + '</td><td>' + fa(st.members) + '</td>' +
            '<td>' + fa(st.events) + '</td><td>' + fa(st.lessons) + '</td><td>' + fa(st.quizzes) + '</td>' +
            '<td>' + (st.pass === null ? "—" : '<span class="adm-pill ' + (st.pass >= 70 ? "live" : st.pass >= 50 ? "info" : "warn") + '">' + fa(st.pass) + '٪</span>') + '</td></tr>';
        }).join("") + '</tbody></table></div>'
      : emptyState("🏫", "کلاسی وجود ندارد", isTeacherRole() ? "مدیر مدرسه هنوز کلاسی به شما اختصاص نداده است." : "از بخش «کلاس‌ها» کلاس بسازید.");

    /* دانش‌آموزانی که فعالیت کم یا قبولی پایینی دارند */
    var risk = rows.filter(function (r) {
      return !r.active7 || (r.pass !== null && r.pass < 60);
    }).sort(function (a, b) { return (a.lastTs || 0) - (b.lastTs || 0); }).slice(0, 8);

    var riskTable = risk.length
      ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>دانش‌آموز</th><th>کلاس</th><th>آخرین فعالیت</th><th>قبولی</th><th>وضعیت</th></tr></thead><tbody>' +
        risk.map(function (r) {
          var status = !r.active7 ? '<span class="adm-pill warn">بدون فعالیت ۷ روز</span>'
            : '<span class="adm-pill info">قبولی کم</span>';
          return '<tr><td><span class="who">' + avatarHtml(r.name) + esc(r.name) + '</span></td>' +
            '<td>' + esc(className(r.acc.classId)) + '</td>' +
            '<td>' + esc(r.lastTs ? relTime(new Date(r.lastTs).toISOString()) : "هیچ‌وقت") + '</td>' +
            '<td>' + (r.pass === null ? "—" : fa(r.pass) + '٪') + '</td><td>' + status + '</td></tr>';
        }).join("") + '</tbody></table></div>'
      : emptyState("✅", "همه‌چیز مرتب است", "همهٔ دانش‌آموزان در هفتهٔ اخیر فعال بوده‌اند و قبولی‌شان بالای ۶۰٪ است.");

    /* پرمصرف‌ترین دانش‌آموزان */
    var top = rows.slice().sort(function (a, b) { return b.st.events - a.st.events; }).slice(0, 6);
    var maxEvents = top.length ? Math.max(1, top[0].st.events) : 1;
    var topTable = top.length
      ? '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
        '<th>دانش‌آموز</th><th>کلاس</th><th>فعالیت ۳۰ روز</th><th>درس</th><th>آزمون</th><th>قبولی</th></tr></thead><tbody>' +
        top.map(function (r) {
          var w = Math.round(r.st.events / maxEvents * 100);
          return '<tr><td><span class="who">' + avatarHtml(r.name) + esc(r.name) + '</span></td>' +
            '<td>' + esc(className(r.acc.classId)) + '</td>' +
            '<td><span class="sch-inline-bar"><i style="width:' + w + '%"></i></span>' + fa(r.st.events) + '</td>' +
            '<td>' + fa(r.st.lessons) + '</td><td>' + fa(r.st.quizzes) + '</td>' +
            '<td>' + (r.pass === null ? "—" : fa(r.pass) + '٪') + '</td></tr>';
        }).join("") + '</tbody></table></div>'
      : emptyState("🎒", "هنوز دانش‌آموزی فعالیتی نداشته", "وقتی دانش‌آموزان وارد درس‌ها و آزمون‌ها شوند، مصرفشان این‌جا دیده می‌شود.");

    var learnCard = '<div class="sch-meters">' +
      meterRow("نرخ قبولی آزمون‌ها", passRate, fa(passRate) + '٪') +
      meterRow("میانگین نمرهٔ آزمون", avgScore, fa(avgScore) + '٪') +
      meterRow("دانش‌آموزان فعال هفته", activePct, fa(active7) + ' از ' + fa(rows.length)) +
      meterRow("میانگین درس هر دانش‌آموز", Math.min(100, rows.length ? Math.round(lessons / rows.length) : 0), fa(rows.length ? (Math.round(lessons / rows.length * 10) / 10) : 0) + ' درس') +
      '</div>';

    return hero +
      '<div class="adm-kpis">' +
      kpiCard("🎒", "دانش‌آموزان", fa(rows.length), fa(active7) + " فعال در ۷ روز", GRADS.teal) +
      kpiCard("🏫", isTeacherRole() ? "کلاس من" : "کلاس‌ها", fa(classes.length), isTeacherRole() ? "" : fa(teachers.length) + " معلم", GRADS.primary) +
      kpiCard("📅", "فعال امروز", fa(k.activeToday), fa(k.mau) + " نفر در ۳۰ روز", GRADS.green) +
      kpiCard("📚", "درس‌های دیده‌شده", fa(k.lessons30), fa(lessons) + " درس در مدرسهٔ شما", GRADS.purple) +
      kpiCard("🧠", "آزمون‌ها", fa(quizzes), "نرخ قبولی " + fa(passRate) + "٪", GRADS.sun) +
      kpiCard("🏆", "میانگین نمره", fa(avgScore) + "٪", "میانگین همهٔ آزمون‌ها", GRADS.rose) +
      '</div>' +
      '<div class="adm-grid-2">' +
        card("روند فعالیت ۱۴ روز اخیر", "📈", activityBars(14)) +
        card("شاخص‌های یادگیری", "🎯", learnCard) +
      '</div>' +
      card("عملکرد کلاس‌ها (۳۰ روز)", "🏫", classTable) +
      (risk.length ? card("دانش‌آموزانی که به توجه نیاز دارند", "⚠️", riskTable) : '') +
      card("پرمصرف‌ترین دانش‌آموزان (۳۰ روز)", "🏆", topTable);
  }

  // ========================================================== رندر ==== //

  var TITLES = {
    dash: ["داشبورد", "یک نگاه کامل به استفاده، پیام‌ها و محتوای برنامه"],
    support: ["پشتیبانی", "همهٔ گفت‌وگوهای کاربران، مثل یک پیام‌رسان"],
    broadcast: ["پیام همگانی", "پیام به صندوق همهٔ کاربران"],
    content: ["درس‌ها و سؤال‌ها", "ساختن فصل و درس تازه، ویرایش متن، ویدیو و سؤال‌های آزمون"],
    users: ["کاربران", "فهرست حساب‌ها و فعالیت آن‌ها"],
    classes: ["کلاس‌ها", "کلاس‌بندی دانش‌آموزان، تعیین معلم هر کلاس و مصرف هر کلاس"],
    accounts: ["حساب‌ها", "ساخت حساب کاربری، تعیین نوع دسترسی و مدیریت رمزها"]
  };

  /* هر نقش فقط بخش‌های مربوط به خودش را می‌بیند */
  var VIEWS_BY_ROLE = {
    admin: ["dash", "support", "broadcast", "content", "accounts", "users"],
    school: ["dash", "users", "classes", "accounts"],
    teacher: ["dash", "users"]
  };
  function allowedViews() { return VIEWS_BY_ROLE[role()] || VIEWS_BY_ROLE.teacher; }

  /** دکمه‌های منو و نشانه‌های بالای صفحه را با نقش هماهنگ می‌کند */
  function applyRoleUI() {
    var allow = allowedViews();
    Array.prototype.forEach.call($("admNav").querySelectorAll("[data-view]"), function (b) {
      var ok = allow.indexOf(b.getAttribute("data-view")) >= 0;
      b.hidden = !ok;
      b.style.display = ok ? "" : "none";
    });
    var bell = $("admBell");
    if (bell) { bell.hidden = !isAdminRole(); bell.style.display = isAdminRole() ? "" : "none"; }
    /* جست‌وجو و میان‌بر (Ctrl+K) فقط برای ادمین سایت است */
    var cmdBtn = $("admCmdBtn");
    if (cmdBtn) { cmdBtn.hidden = !isAdminRole(); cmdBtn.style.display = isAdminRole() ? "" : "none"; }
    var cmdBox = $("admCmd");
    if (cmdBox && !isAdminRole()) cmdBox.hidden = true;
    var brand = document.querySelector(".adm-brand-text small");
    if (brand) brand.textContent = isAdminRole() ? "پنل مدیریت" : (isSchoolRole() ? "پنل مدیر مدرسه" : "پنل معلم");
  }

  function render() {
    var content = $("admContent");
    var html = "";
    if (allowedViews().indexOf(state.view) < 0) state.view = "dash";
    switch (state.view) {
      case "support": html = renderSupport(true); break;
      case "broadcast": html = renderBroadcast(); break;
      case "content": html = renderContent(); break;
      case "users": html = renderUsers(); break;
      case "classes": html = renderClasses(); break;
      case "accounts": html = renderAccounts(); break;
      default: state.view = "dash"; html = isAdminRole() ? renderDash() : renderSchoolDash();
    }
    content.innerHTML = html;

    var t = TITLES[state.view] || TITLES.dash;
    $("admTitle").textContent = t[0];
    $("admSubtitle").textContent = t[1] + " • " + new Date().toLocaleDateString("fa-IR", {
      weekday: "long", year: "numeric", month: "long", day: "numeric"
    });

    Array.prototype.forEach.call($("admNav").querySelectorAll("button"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-view") === state.view);
    });

    if (state.view === "support") {
      $("admContent").querySelectorAll(".adm-thread").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-account") === state.thread);
      });
      state.lastSupportStamp = threadFingerprint();
      var log = $("admChatLog");
      if (log) log.scrollTop = log.scrollHeight;
    }
    updateBadges();
  }

  /** رندر دوبارهٔ صفحهٔ پشتیبانی بدون از دست دادن متنِ در حال نوشتن */
  function refreshSupportView() {
    var box = $("admReply");
    var draft = box ? box.value : "";
    render();
    var again = $("admReply");
    if (again) again.value = draft;
    var log = $("admChatLog");
    if (log) log.scrollTop = log.scrollHeight;
  }

  function updateBadges() {
    if (!isAdminRole()) return;
    var n = Comm.adminUnread();
    if (state.lastUnread === undefined || state.lastUnread === null) state.lastUnread = n;
    else if (n > state.lastUnread && state.view !== "support") {
      toast("💬 " + fa(n) + " پیام خوانده‌نشده در پشتیبانی", "warn");
    }
    state.lastUnread = n;
    var badge = $("navBadgeSupport");
    if (badge) {
      badge.hidden = n <= 0;
      badge.textContent = n > 9 ? "+۹" : fa(n);
    }
  }

  // ========================================================= رویدادها ==== //

  function handleClick(e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var act = btn.getAttribute("data-act");
    if (act.indexOf("acct-") === 0 && handleAccountClick(act, btn)) return;

    switch (act) {
      case "seed":
        Comm.seedDemo();
        toast("دادهٔ نمونه ساخته شد ✨");
        render();
        break;
      case "clear-demo":
        Comm.clearDemo();
        toast("دادهٔ نمونه پاک شد");
        render();
        break;
      case "open-support":
      case "goto-support":
        state.view = "support";
        render();
        break;
      case "goto-users":
        state.view = "users";
        render();
        break;
      case "goto-classes":
        state.view = "classes";
        render();
        break;
      case "class-new":
        openModal("class-new");
        break;
      case "class-chapters": {
        var cch = Comm.findClass(btn.getAttribute("data-id"));
        if (cch) openModal("class-chapters", { id: cch.id, name: cch.name, chapters: cch.chapters });
        break;
      }
      case "class-edit": {
        var cls = Comm.findClass(btn.getAttribute("data-id"));
        if (cls) openModal("class-edit", { id: cls.id, name: cls.name });
        break;
      }
      case "class-del": {
        var cd2 = Comm.findClass(btn.getAttribute("data-id"));
        if (!cd2) break;
        if (!window.confirm("کلاس «" + cd2.name + "» حذف شود؟ دانش‌آموزانش بدون کلاس می‌شوند.")) break;
        try { Comm.deleteClass(cd2.id); render(); toast("کلاس حذف شد"); }
        catch (err) { toast(err.message, "warn"); }
        break;
      }
      case "goto-broadcast":
        state.view = "broadcast";
        render();
        break;
      case "thread":
        state.thread = btn.getAttribute("data-account");
        state.view = "support";
        render();
        var replyBox = $("admReply");
        if (replyBox) replyBox.focus();
        break;
      case "send-reply":
        sendReply();
        break;
      case "delete-thread":
        if (btn.getAttribute("data-account") === state.thread) state.thread = null;
        Comm.deleteThread(btn.getAttribute("data-account"));
        toast("گفت‌وگو حذف شد");
        render();
        break;
      case "send-broadcast": {
        var title = ($("bTitle").value || "").trim();
        var body = ($("bBody").value || "").trim();
        if (!title && !body) { toast("عنوان یا متن پیام را بنویس", "warn"); return; }
        Comm.sendBroadcast(title, body);
        Comm.log("broadcast.send", {});
        toast("پیام برای همه ارسال شد 📣");
        render();
        break;
      }
      case "delete-broadcast":
        Comm.deleteBroadcast(btn.getAttribute("data-id"));
        toast("پیام حذف شد");
        render();
        break;
      case "chapter":
        state.chapter = btn.getAttribute("data-id");
        state.lesson = null;
        state.quizDraft = null;
        render();
        break;
      case "new-chapter":
        openModal("chapter-new");
        break;
      case "edit-chapter": {
        var ce = currentChapter();
        if (!ce) return;
        openModal("chapter-edit", {
          id: ce.id, title: ce.title, icon: ce.icon, color: ce.color,
          ageMin: ce.ageMin, ageMax: ce.ageMax
        });
        break;
      }
      case "delete-chapter": {
        var cd = currentChapter();
        if (!cd) return;
        if (!window.confirm("فصل «" + cd.title + "» و درس‌هایی که در پنل برایش ساخته‌ای پاک شود؟")) return;
        Comm.deleteChapter(cd.id);
        Comm.applyContentOverrides();
        state.chapter = null;
        state.lesson = null;
        state.quizDraft = null;
        render();
        toast("فصل حذف شد");
        break;
      }
      case "new-lesson":
        openModal("lesson-new", { chapterId: currentChapter().id });
        break;
      case "delete-lesson": {
        var dl = currentLessonId();
        if (!dl) return;
        if (!window.confirm("این درس پاک شود؟")) return;
        Comm.deleteLesson(dl);
        Comm.applyContentOverrides();
        state.lesson = null;
        state.quizDraft = null;
        render();
        toast("درس حذف شد");
        break;
      }
      case "lesson":
        selectLesson(btn.getAttribute("data-id"));
        break;
      case "save-lesson":
        saveLesson();
        break;
      case "reset-lesson":
        Comm.resetLessonOverride(currentLessonId());
        toast("متن اصلی درس بازگردانی شد");
        render();
        break;
      case "add-question": {
        state.quizDraft = state.quizDraft || [];
        state.quizDraft.push({
          type: "mcq", q: "", options: ["", "", "", ""], correct: 0, explain: ""
        });
        render();
        var qs = document.querySelectorAll(".adm-q");
        if (qs.length) qs[qs.length - 1].scrollIntoView({ block: "center", behavior: "smooth" });
        break;
      }
      case "delete-question": {
        var qi = Number(btn.getAttribute("data-qi"));
        state.quizDraft.splice(qi, 1);
        render();
        break;
      }
      case "save-quiz":
        saveQuiz();
        break;
      case "reset-quiz":
        Comm.resetQuizOverride(currentLessonId());
        loadQuizDraft(currentLessonId());
        toast("سؤال‌های اصلی بازگردانی شد");
        render();
        break;
    }
  }

  function handleInput(e) {
    if (e.target && e.target.id === "admAcctSearch") {
      var q = e.target.value.trim().toLowerCase();
      Array.prototype.forEach.call(document.querySelectorAll("#admAcctRows tr"), function (tr) {
        tr.style.display = !q || (tr.getAttribute("data-name") || "").indexOf(q) >= 0 ? "" : "none";
      });
      return;
    }
    var target = e.target;

    if (target.id === "admThreadSearch") {
      state.threadQuery = target.value;
      var pos = target.selectionStart;
      render();
      var again = $("admThreadSearch");
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (err) {} }
      return;
    }

    if (target.id === "admUserSearch") {
      var q = target.value.trim().toLowerCase();
      document.querySelectorAll("#admUserRows tr").forEach(function (tr) {
        tr.style.display = !q || tr.getAttribute("data-name").indexOf(q) >= 0 ? "" : "none";
      });
      return;
    }

    if (target.id === "admReply") {
      target.style.height = "auto";
      target.style.height = Math.min(target.scrollHeight, 110) + "px";
      return;
    }

    if (target.id === "bBody" || target.id === "bTitle") return;

    // ویرایش سؤال‌ها
    var qi = target.getAttribute("data-qi");
    if (qi !== null && state.quizDraft) {
      var q = state.quizDraft[Number(qi)];
      if (!q) return;
      var field = target.getAttribute("data-field");
      if (field === "q") q.q = target.value;
      else if (field === "explain") q.explain = target.value;
      else if (field === "opt") {
        q.options = q.options || [];
        q.options[Number(target.getAttribute("data-oi"))] = target.value;
      }
    }
  }

  function handleChange(e) {
    var target = e.target;
    var act = target.getAttribute("data-act");
    if (act === "assign-class") {
      try {
        Comm.assignStudentClass(target.getAttribute("data-user"), target.value);
        render();
        toast("کلاس ذخیره شد ✅");
      } catch (err) { toast(err.message, "warn"); render(); }
      return;
    }
    if (act === "class-teacher") {
      try {
        Comm.setClassTeacher(target.getAttribute("data-id"), target.value);
        render();
        toast("معلم کلاس ذخیره شد ✅");
      } catch (err) { toast(err.message, "warn"); render(); }
      return;
    }
    var qi = target.getAttribute("data-qi");
    if (qi === null || !state.quizDraft) return;
    var q = state.quizDraft[Number(qi)];
    if (!q) return;
    var field = target.getAttribute("data-field");

    if (field === "type") {
      q.type = target.value;
      if (q.type === "mcq") {
        q.options = q.options && q.options.length ? q.options : ["", "", "", ""];
        q.correct = Number(q.correct);
      } else {
        q.correct = typeof q.correct === "boolean" ? q.correct : true;
      }
      render();
    } else if (field === "correct") {
      q.correct = Number(target.value);
      render();
    } else if (field === "correct-tf") {
      q.correct = target.value === "true";
    }
  }

  // ============================================================ تم ==== //

  function applyTheme(theme) {
    var t = theme === "dark" ? "dark" : "light";
    state.theme = t;
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    var chooser = $("admThemeChooser");
    var light = $("admThemeLight");
    var dark = $("admThemeDark");
    if (chooser && light && dark) {
      chooser.classList.toggle("active", state.theme === "light");
      light.classList.toggle("active", state.theme === "light");
      dark.classList.toggle("active", state.theme === "dark");
    }
  }

  // ========================================================== ورود ==== //

  function wireGate() {
    var btn = $("admLoginBtn");
    btn.addEventListener("click", tryGateLogin);
    ["admUser", "admPass"].forEach(function (id) {
      $(id).addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); tryGateLogin(); }
      });
    });
  }

  async function tryGateLogin() {
    var user = ($("admUser").value || "").trim();
    var pass = $("admPass").value || "";
    var err = $("admGateErr");
    err.textContent = "";
    var gateAcc = await Comm.authenticate(user, pass);
    if (gateAcc && (gateAcc.type === "admin" || gateAcc.type === "school" || gateAcc.type === "teacher")) {
      Comm.setSession(gateAcc.username, gateAcc.type);
      Comm.touchUser(gateAcc.username, gateAcc.type);
      Comm.log("login", { role: gateAcc.type });
      err.textContent = "";
      $("admPass").value = "";
      enterApp();
      return;
    }
    var why = Comm.authFailureReason(user);
    err.textContent = why === "offline" ? "سرور در دسترس نیست. سایت را با سرور Node.js اجرا کنید: node server/src/server.js"
      : gateAcc ? "این حساب دسترسی مدیریت ندارد 🙈"
      : why === "expired" ? "اشتراک این حساب تمام یا تعلیق شده است ⏳"
      : why === "disabled" ? "این حساب غیرفعال شده است ⛔"
      : "نام کاربری یا رمز درست نیست 🙈";
    $("admPass").value = "";
  }

  function enterApp() {
    $("admGate").hidden = true;
    $("admApp").hidden = false;
    applyRoleUI();
    render();
  }

  // ===================================================== راه‌اندازی ==== //

  async function boot() {
    /* داده‌ها و نشست روی سرور هستند */
    if (window.ServerApi) { try { await ServerApi.ready; } catch (e) {} }
    // فصل‌ها و درس‌های ساخته‌شده در پنل، و ویرایش‌های متن/ویدیو، روی داده اعمال شوند
    if (typeof Comm !== "undefined" && Comm.applyContentOverrides) {
      try { Comm.applyContentOverrides(); } catch (e) {}
    }      applyTheme((function () {      try { return localStorage.getItem(THEME_KEY) || "light"; } catch (e) { return "light"; }
    })());

    wireGate();

    // منوی موبایل
    $("admBurger").addEventListener("click", function () {
      $("admSide").classList.add("open");
      $("admScrim").classList.add("on");
    });
    $("admScrim").addEventListener("click", function () {
      $("admSide").classList.remove("open");
      $("admScrim").classList.remove("on");
    });

    $("admNav").addEventListener("click", function (e) {
      var b = e.target.closest("[data-view]");
      if (!b) return;
      state.view = b.getAttribute("data-view");
      $("admSide").classList.remove("open");
      $("admScrim").classList.remove("on");
      render();
    });

    $("admThemeLight").addEventListener("click", function () { applyTheme("light"); });
    $("admThemeDark").addEventListener("click", function () { applyTheme("dark"); });

    $("admModalClose").addEventListener("click", closeModal);
    $("admModalCancel").addEventListener("click", closeModal);
    $("admModalSave").addEventListener("click", saveModal);
    $("admModal").addEventListener("click", function (e) {
      if (e.target === $("admModal")) closeModal();
    });
    $("admModalBody").addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var a = b.getAttribute("data-act");
      if (a.indexOf("acct-") === 0) handleAccountClick(a, b);
    });
    $("admModalBody").addEventListener("change", function (e) {
      if (e.target && e.target.id === "mType") syncPlanField();
    });
    $("admModalBody").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); saveModal(); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.modal) closeModal();
    });

    $("admLogout").addEventListener("click", function () {
      Comm.clearSession();
      location.reload();
    });

    $("admContent").addEventListener("click", handleClick);
    $("admContent").addEventListener("input", handleInput);
    $("admContent").addEventListener("change", handleChange);
    $("admContent").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && e.target.id === "admReply") {
        e.preventDefault();
        sendReply();
      }
    });

    Comm.onChange(function (kind) {
      updateBadges();
    });

    window.addEventListener("storage", function (e) {
      if (!e.key || e.key.indexOf("monio.") !== 0) return;
      updateBadges();
      if (state.view === "support" && threadFingerprint() !== state.lastSupportStamp) {
        refreshSupportView();
      }
    });

    // پیام تازه از کاربر
    setInterval(function () {
      updateBadges();
      if (state.view !== "support") return;
      if (threadFingerprint() === state.lastSupportStamp) return;
      refreshSupportView();
    }, 3000);

    // آخرین ورود کاربران: هر ۲ دقیقه از سرور تازه می‌شود
    startLastLoginTicker();

    /* پنل فقط با رمز باز می‌شود؛ سشن به‌تنهایی کافی نیست. اگر همین تب
       چند لحظه پیش با رمز وارد شده باشد، دوباره پرسیده نمی‌شود. */
    var gateUser = Comm.currentUser && Comm.currentUser();
    if (Comm.canAdminPanel && Comm.canAdminPanel() &&
        Comm.gatePassed && gateUser && Comm.gatePassed(gateUser)) {
      enterApp();
    } else {
      $("admGate").hidden = false;
      $("admApp").hidden = true;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
