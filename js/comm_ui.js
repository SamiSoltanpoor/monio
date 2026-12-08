/* -*- coding: utf-8 -*-
 * comm_ui.js — پنجرهٔ پشتیبانی، صندوق پیام و دکمه‌های شناور مونیو
 * در هر سه بخش (پرتفوی، خرج و درآمد، آموزش مالی) همین دکمه‌ها دیده می‌شوند.
 */
(function (global) {
  "use strict";

  if (typeof global.Comm === "undefined") return;

  var $ = function (id) { return document.getElementById(id); };
  var dock = null;
  var active = false;
  var openKind = null;      // 'support' | 'inbox' | null
  var ticker = null;

  // ------------------------------------------------------------ ابزار ---- //

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function faNum(n) {
    try { return Number(n).toLocaleString("fa-IR"); }
    catch (e) { return String(n); }
  }

  function faTime(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso);
      var today = new Date();
      var sameDay = d.toDateString() === today.toDateString();
      var time = d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
      if (sameDay) return time;
      return d.toLocaleDateString("fa-IR", { month: "short", day: "numeric" }) + " • " + time;
    } catch (e) { return ""; }
  }

  function faDay(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString("fa-IR", {
        year: "numeric", month: "long", day: "numeric"
      });
    } catch (e) { return ""; }
  }

  // ------------------------------------------------------------ داک ---- //

  function buildDock() {
    if (dock) return dock;
    dock = document.createElement("div");
    dock.className = "comm-dock";
    dock.innerHTML =
      '<button class="comm-fab comm-fab-mail" type="button" id="commFabMail" aria-label="صندوق پیام">' +
        '<span class="comm-fab-ico" aria-hidden="true">✉️</span>' +
        '<span class="comm-fab-txt">پیام‌ها</span>' +
        '<span class="comm-fab-badge" id="commMailBadge" hidden>۰</span>' +
      '</button>' +
      '<button class="comm-fab comm-fab-help" type="button" id="commFabHelp" aria-label="پشتیبانی">' +
        '<span class="comm-fab-ico" aria-hidden="true">💬</span>' +
        '<span class="comm-fab-txt">پشتیبانی</span>' +
        '<span class="comm-fab-badge" id="commHelpBadge" hidden>۰</span>' +
      '</button>';
    // در گوشی فقط یک دکمهٔ کوچک دیده می‌شود که با لمس آن پیام‌ها و پشتیبانی باز می‌شوند
    var tg = document.createElement("button");
    tg.type = "button"; tg.id = "commDockToggle"; tg.className = "comm-dock-toggle";
    tg.setAttribute("aria-label", "پیام‌ها و پشتیبانی"); tg.setAttribute("aria-expanded", "false");
    tg.innerHTML = '<span class="comm-toggle-ico" aria-hidden="true">💬</span>' +
      '<span class="comm-fab-badge" id="commTotalBadge" hidden>۰</span>';
    dock.appendChild(tg);
    document.body.appendChild(dock);
    function setOpen(on) {
      dock.classList.toggle("open", !!on);
      tg.setAttribute("aria-expanded", on ? "true" : "false");
      tg.querySelector(".comm-toggle-ico").textContent = on ? "✕" : "💬";
    }
    tg.addEventListener("click", function (e) { e.stopPropagation(); setOpen(!dock.classList.contains("open")); });
    document.addEventListener("click", function (e) { if (dock.classList.contains("open") && !dock.contains(e.target)) setOpen(false); });
    $("commFabMail").addEventListener("click", function () { setOpen(false); openInbox(); });
    $("commFabHelp").addEventListener("click", function () { setOpen(false); openSupport(); });
    return dock;
  }

  function refreshBadges() {
    if (!dock) return;
    var user = Comm.currentUser();
    var mail = user ? Comm.unreadInbox(user) : 0;
    var help = user ? Comm.supportUnread(user) : 0;
    var mb = $("commMailBadge");
    var hb = $("commHelpBadge");
    if (mb) {
      mb.hidden = mail <= 0;
      mb.textContent = mail > 9 ? "+۹" : faNum(mail);
    }
    if (hb) {
      hb.hidden = help <= 0;
      hb.textContent = help > 9 ? "+۹" : faNum(help);
    }
    var total = mail + help;
    var tb = $("commTotalBadge");
    if (tb) { tb.hidden = total <= 0; tb.textContent = total > 9 ? "+۹" : faNum(total); }
    dock.classList.toggle("has-unread", total > 0);
  }

  function setActive(on) {
    active = !!on;
    buildDock();
    dock.classList.toggle("on", active);
    if (active) {
      refreshBadges();
      if (!ticker) ticker = setInterval(refreshBadges, 4000);
    } else if (ticker) {
      clearInterval(ticker);
      ticker = null;
    }
    if (!active) closeOverlays();
  }

  // ------------------------------------------------- پوشش/پنجره‌ها ---- //

  var overlays = [];

  function closeOverlays() {
    overlays.slice().forEach(function (o) { o.remove(); });
    overlays = [];
    openKind = null;
    document.removeEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.key === "Escape" && overlays.length) {
      e.preventDefault();
      closeOverlays();
    }
  }

  function mount(overlay) {
    overlays.push(overlay);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("in"); });
    document.addEventListener("keydown", onKey);
  }

  function closeWithAnim(overlay) {
    overlay.classList.remove("in");
    overlay.classList.add("out");
    setTimeout(function () {
      overlay.remove();
      var i = overlays.indexOf(overlay);
      if (i >= 0) overlays.splice(i, 1);
      if (!overlays.length) {
        openKind = null;
        document.removeEventListener("keydown", onKey);
      }
    }, 170);
  }

  // ------------------------------------------------------ پشتیبانی ---- //

  function openSupport() {
    var user = Comm.currentUser();
    if (!user) return;
    closeOverlays();
    openKind = "support";

    var thread = Comm.getThread(user, true);
    Comm.markSupportRead(user, "user");
    refreshBadges();
    Comm.log("support.open", {});

    var lastStamp = "";
    var overlay = document.createElement("div");
    overlay.className = "comm-overlay";
    overlay.innerHTML =
      '<div class="comm-sheet comm-chat" role="dialog" aria-modal="true" aria-label="پشتیبانی مونیو">' +
        '<header class="comm-head">' +
          '<span class="comm-head-ava" aria-hidden="true">🎧</span>' +
          '<span class="comm-head-info">' +
            '<b>پشتیبانی مونیو</b>' +
            '<small><i class="comm-live"></i> معمولاً در کمتر از یک روز جواب می‌دهیم</small>' +
          '</span>' +
          '<button class="comm-close" type="button" aria-label="بستن">✕</button>' +
        '</header>' +
        '<div class="comm-log" id="commLog" role="log" aria-live="polite"></div>' +
        '<div class="comm-compose">' +
          '<textarea class="comm-input" id="commInput" rows="1" placeholder="پیامت را بنویس…" aria-label="متن پیام"></textarea>' +
          '<button class="comm-send" type="button" id="commSend" aria-label="ارسال پیام"><span aria-hidden="true">➤</span></button>' +
        '</div>' +
        '<div class="comm-hint">هر سؤالی داری همین‌جا بپرس؛ این گفت‌وگو در همهٔ بخش‌ها یکی است. Enter ارسال</div>' +
      '</div>';

    function renderLog() {
      var log = $("commLog");
      if (!log) return;
      var t = Comm.getThread(user, false);
      if (!t) return;
      lastStamp = t.updatedAt;
      log.innerHTML = t.messages.map(function (m, idx) {
        var mine = m.from !== "admin";
        var prev = idx > 0 ? t.messages[idx - 1] : null;
        var groupStart = !prev || (prev.from !== m.from) ||
          (new Date(m.at) - new Date(prev.at) > 5 * 60000);
        return (
          '<div class="comm-row ' + (mine ? "me" : "them") + (groupStart ? " group-start" : "") + '">' +
            (groupStart ? '<span class="comm-ava" aria-hidden="true">' + (mine ? "🙂" : "🎧") + '</span>' : '<span class="comm-ava ghost" aria-hidden="true"></span>') +
            '<div class="comm-bubble-wrap">' +
              '<div class="comm-bubble">' + esc(m.text).replace(/\n/g, "<br>") + '</div>' +
              '<small class="comm-time">' + esc(faTime(m.at)) + '</small>' +
            '</div>' +
          '</div>'
        );
      }).join("");
      log.scrollTop = log.scrollHeight;
    }

    function send() {
      var input = $("commInput");
      if (!input) return;
      var text = input.value.trim();
      if (!text) return;
      Comm.sendSupport(user, "user", text);
      Comm.log("support.send", {});
      input.value = "";
      input.style.height = "auto";
      renderLog();
      refreshBadges();
    }

    mount(overlay);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeWithAnim(overlay); });
    overlay.querySelector(".comm-close").addEventListener("click", function () { closeWithAnim(overlay); });
    $("commSend").addEventListener("click", send);
    var input = $("commInput");
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    input.addEventListener("input", function () {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 120) + "px";
    });
    renderLog();
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 220);

    // پیام تازه از سمت مدیر: هر دو ثانیه بررسی می‌شود (پنل در تب دیگر)
    var poll = setInterval(function () {
      if (!document.body.contains(overlay)) { clearInterval(poll); return; }
      var t = Comm.getThread(user, false);
      if (t && t.updatedAt !== lastStamp) {
        Comm.markSupportRead(user, "user");
        renderLog();
        refreshBadges();
      }
    }, 2000);
  }

  // --------------------------------------------------- صندوق پیام ---- //

  function openInbox() {
    var user = Comm.currentUser();
    if (!user) return;
    closeOverlays();
    openKind = "inbox";
    Comm.log("inbox.open", {});

    var list = Comm.listBroadcasts();
    var readIds = [];
    try {
      var map = JSON.parse(localStorage.getItem("monio.inbox.read") || "{}");
      readIds = map[String(user).toLowerCase()] || [];
    } catch (e) { readIds = []; }

    var overlay = document.createElement("div");
    overlay.className = "comm-overlay";
    overlay.innerHTML =
      '<div class="comm-sheet comm-inbox" role="dialog" aria-modal="true" aria-label="صندوق پیام">' +
        '<header class="comm-head">' +
          '<span class="comm-head-ava" aria-hidden="true">📬</span>' +
          '<span class="comm-head-info"><b>صندوق پیام</b><small>' +
            (list.length ? faNum(list.length) + " پیام از تیم مونیو" : "فعلاً پیامی نداری") +
          '</small></span>' +
          (list.length ? '<button class="comm-markall" type="button" id="commMarkAll">خواندن همه</button>' : "") +
          '<button class="comm-close" type="button" aria-label="بستن">✕</button>' +
        '</header>' +
        '<div class="comm-mail-list" id="commMailList">' +
          (list.length ? list.map(function (b) {
            var unread = readIds.indexOf(b.id) < 0;
            return '<article class="comm-mail' + (unread ? " unread" : "") + '">' +
              '<div class="comm-mail-top">' +
                '<span class="comm-mail-dot" aria-hidden="true"></span>' +
                '<b class="comm-mail-title">' + esc(b.title) + '</b>' +
                '<span class="comm-mail-date">' + esc(faDay(b.at)) + '</span>' +
              '</div>' +
              '<p class="comm-mail-body">' + esc(b.body).replace(/\n/g, "<br>") + '</p>' +
            '</article>';
          }).join("") :
          '<div class="comm-empty"><div class="comm-empty-ico">📭</div>' +
          '<div class="comm-empty-title">صندوقت خالی است</div>' +
          '<div class="comm-empty-txt">هر وقت مدیر پیامی بفرستد، همین‌جا می‌بینی.</div></div>') +
        '</div>' +
      '</div>';

    mount(overlay);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeWithAnim(overlay); });
    overlay.querySelector(".comm-close").addEventListener("click", function () { closeWithAnim(overlay); });
    var markAll = $("commMarkAll");
    if (markAll) {
      markAll.addEventListener("click", function () {
        Comm.markInboxRead(user);
        overlay.querySelectorAll(".comm-mail").forEach(function (m) { m.classList.remove("unread"); });
        markAll.disabled = true;
        markAll.textContent = "✓ خوانده شد";
        refreshBadges();
      });
    }
    // باز کردن صندوق = خوانده‌شدن پیام‌ها (نقطه‌های تازه برای دیدن یک لحظه می‌مانند)
    if (list.length) {
      Comm.markInboxRead(user);
      setTimeout(refreshBadges, 600);
    }
  }

  // ---------------------------------------------- اعلان ورود به برنامه ---- //

  function onEntry() {
    var user = Comm.currentUser();
    if (!user) return;
    buildDock();
    refreshBadges();
    var mail = Comm.unreadInbox(user);
    var help = Comm.supportUnread(user);
    if (!mail && !help) return;

    var old = document.querySelector(".comm-notice");
    if (old) old.remove();

    var notice = document.createElement("div");
    notice.className = "comm-notice";
    var lines = [];
    if (mail) lines.push('<b>' + faNum(mail) + ' پیام تازه</b> از تیم مونیو داری');
    if (help) lines.push('<b>' + faNum(help) + ' پاسخ تازه</b> از پشتیبانی داری');
    notice.innerHTML =
      '<span class="comm-notice-ico" aria-hidden="true">📬</span>' +
      '<div class="comm-notice-txt"><div class="comm-notice-title">خوش آمدی! شما پیام دارید</div>' +
        '<div class="comm-notice-sub">' + lines.join(" • ") + '</div></div>' +
      '<button class="comm-notice-go" type="button">' + (mail ? "دیدن پیام‌ها" : "دیدن پشتیبانی") + '</button>' +
      '<button class="comm-notice-x" type="button" aria-label="بستن">✕</button>';

    document.body.appendChild(notice);
    requestAnimationFrame(function () { notice.classList.add("in"); });
    var hide = function () {
      notice.classList.remove("in");
      setTimeout(function () { notice.remove(); }, 260);
    };
    notice.querySelector(".comm-notice-go").addEventListener("click", function () {
      hide();
      if (mail) openInbox(); else openSupport();
    });
    notice.querySelector(".comm-notice-x").addEventListener("click", hide);
    setTimeout(function () { if (document.body.contains(notice)) hide(); }, 11000);
  }

  // ------------------------------------------------------ راه‌اندازی ---- //

  function init() {
    buildDock();
    refreshBadges();
    Comm.onChange(function (kind) {
      if (kind === "support" || kind === "inbox" || kind === "broadcast" || kind === "session") {
        refreshBadges();
      }
    });
    window.addEventListener("storage", function (e) {
      if (!e.key || e.key.indexOf("monio.") !== 0) return;
      refreshBadges();
    });
  }

  global.CommUI = {
    init: init,
    setActive: setActive,
    onEntry: onEntry,
    openSupport: openSupport,
    openInbox: openInbox,
    refreshBadges: refreshBadges
  };
})(window);
