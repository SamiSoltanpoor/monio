/* -*- coding: utf-8 -*-
 * main.js — نقطه ورود وب‌اپل مونیو
 * معادل main.py + ui/main_window.py + ui/finance_window.py + ui/mode_select.py
 *   اسپلش → انتخاب حالت → پوسته برنامه → تعویض تب (با لایهٔ بارگذاری)
 *   منوها، بکاپ/بازیابی، نوار وضعیت، به‌روزرسانی پخشی پس از تغییر داده.
 */
(function (global) {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  // ------------------------------------------------------------ پوسته‌ها ----

  var APPS = {
    market: {
      shellId: "app",
      barId: "mainTabs",
      panesId: "mainPanes",
      statusId: "statusText",
      statusDefault: "آماده به کار — مونیو",
      overlayMs: 350,
      overlayKeys: { dashboard: "market" },
      fadeExclude: ["charts"],
      defaultTab: "dashboard",
      modules: {
        dashboard: function () { return TabDashboard; },
        buy: function () { return TabBuy; },
        sell: function () { return TabSell; },
        dividend: function () { return TabDividend; },
        charts: function () { return TabCharts; },
        currency: function () { return TabCurrency; },
        market_data: function () { return TabMarket; },
        reports: function () { return TabReports; },
        ai: function () { return TabAi; },
      },
      initialized: {},
      current: null,
      onDataChanged: function () {
        ["dashboard", "buy", "sell", "dividend", "charts"].forEach(function (k) {
          refreshModule("market", k);
        });
      },
    },
    finance: {
      shellId: "financeApp",
      barId: "finTabs",
      panesId: "finPanes",
      statusId: "finStatusText",
      statusDefault: "آماده به کار — مونیو (خرج و درآمد)",
      overlayMs: 300,
      overlayKeys: {},
      fadeExclude: ["finance"],
      defaultTab: "finance",
      modules: {
        finance: function () { return TabFinance; },
        piggy: function () { return TabPiggy; },
        fin_ai: function () { return TabAiFinance; },
      },
      initialized: {},
      current: null,
      onDataChanged: function () {
        ["finance", "piggy"].forEach(function (k) {
          refreshModule("finance", k);
        });
      },
    },
  };

  var currentApp = null;
  var startupBackup = null;
  var startupShown = false;

  // --------------------------------------------------------- نوار وضعیت ----

  function status(appKey, text, ms) {
    var app = APPS[appKey];
    if (!app) return;
    var el = $(app.statusId);
    if (!el) return;
    el.textContent = text;
    if (el._statusTimer) clearTimeout(el._statusTimer);
    el._statusTimer = setTimeout(function () {
      el.textContent = app.statusDefault;
    }, ms === undefined ? 4000 : ms);
  }

  // ----------------------------------------------------- تعویض تب‌ها ----

  function moduleFor(appKey, tabKey) {
    var f = APPS[appKey].modules[tabKey];
    return f ? f() : null;
  }

  function refreshModule(appKey, tabKey) {
    var app = APPS[appKey];
    if (!app.initialized[tabKey]) return;
    var mod = moduleFor(appKey, tabKey);
    if (mod && typeof mod.refresh === "function") mod.refresh();
  }

  function switchTab(appKey, tabKey) {
    var app = APPS[appKey];
    if (!app.modules[tabKey]) return;
    var isSame = app.current === tabKey;
    app.current = tabKey;
    if (global.Comm) Comm.log("tab", { app: appKey, tab: tabKey });

    // دکمه‌ها
    var bar = $(app.barId);
    Array.prototype.forEach.call(bar.querySelectorAll(".tab-btn"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabKey);
    });
    revealActiveTab(bar);
    updateTipStrip(appKey, tabKey);

    // پنل‌ها
    var panes = $(app.panesId);
    Array.prototype.forEach.call(panes.querySelectorAll(".tab-pane"), function (p) {
      var active = p.id === "pane-" + tabKey;
      p.classList.toggle("active", active);
      if (active && app.fadeExclude.indexOf(tabKey) < 0) {
        p.classList.remove("fade-in");
        void p.offsetWidth; // ریست انیمیشن
        p.classList.add("fade-in");
        setTimeout(function () { p.classList.remove("fade-in"); }, 300);
      }
    });

    // لایهٔ بارگذاری مثل show_brief
    Loading.showOverlay(app.overlayKeys[tabKey] || tabKey, app.overlayMs);

    if (isSame) {
      refreshModule(appKey, tabKey);
      return;
    }

    var mod = moduleFor(appKey, tabKey);
    if (!mod) return;
    var pane = $("pane-" + tabKey);
    if (!app.initialized[tabKey]) {
      app.initialized[tabKey] = true;
      if (typeof mod.init === "function") mod.init(pane, app.onDataChanged);
    } else if (typeof mod.refresh === "function") {
      mod.refresh();
    }
  }

  // ------------------------------- راهنمای دوستانهٔ هر بخش (۸ تا ۱۸) ----

  // هر تب یک جملهٔ کوتاه و خودمانی دارد تا کاربر جوان بداند الان کجاست و
  // چرا این کار به نفع اوست. متن‌ها با اموجی شروع می‌شوند تا سریع شناخته شوند.

  var TAB_TIPS = {
    market: {
      dashboard: { icon: "🏠", text: "اینجا خلاصهٔ همه‌چیز است: چقدر خریدی و چقدر سود کردی. سبز یعنی سود، قرمز یعنی زیان!" },
      buy: { icon: "📥", text: "خرید سهم یعنی یک تکهٔ کوچک از یک شرکت مال تو می‌شود؛ با بقیه هم‌شریک می‌شوی." },
      sell: { icon: "📤", text: "وقتی می‌فروشی، سود یا زیانت واقعی می‌شود. قیمت فروش را با قیمت خریدت مقایسه کن." },
      dividend: { icon: "💰", text: "بعضی شرکت‌ها بخشی از سودشان را به سهام‌دارها می‌دهند؛ به این می‌گویند «سود نقدی»." },
      charts: { icon: "📈", text: "نمودارها داستان پول تو را تعریف می‌کنند؛ خط بالارونده یعنی ارزش دارایی‌ات بیشتر شده." },
      currency: { icon: "💱", text: "قیمت دلار و طلا بالا و پایین می‌رود و روی ارزش سهم‌ها هم اثر می‌گذارد." },
      market_data: { icon: "📊", text: "اینجا حال‌وهوای کلی بازار را می‌بینی؛ روزهای سبز یعنی بازار مثبت است." },
      reports: { icon: "🗂️", text: "از کارت گزارش بگیر؛ می‌توانی برای خودت نگه داری یا به خانواده‌ات نشان بدهی." },
      ai: { icon: "🤖", text: "دستیار مونیو مثل یک مشاور مهربان است؛ هر سؤالی داشتی همین‌جا بپرس!" }
    },
    finance: {
      finance: { icon: "💵", text: "هر خرج و درآمدی را همین‌جا ثبت کن تا بفهمی پولت دقیقاً کجا می‌رود." },
      piggy: { icon: "🐷", text: "قلک برای هدف‌هایت است؛ پول بریز و ببین چقدر به آرزویت نزدیک شدی." },
      fin_ai: { icon: "🤖", text: "دستیار مالی مونیو کمکت می‌کند عادت‌های خرج کردنت را بهتر بشناسی." }
    }
  };

  function ensureTipStrip(appKey) {
    var shell = $(APPS[appKey].shellId);
    var bar = $(APPS[appKey].barId);
    if (!shell || !bar) return null;
    var tip = shell.querySelector(".fun-tip");
    if (tip) return tip;
    tip = document.createElement("div");
    tip.className = "fun-tip";
    tip.setAttribute("role", "note");
    bar.insertAdjacentElement("afterend", tip);
    return tip;
  }

  function updateTipStrip(appKey, tabKey) {
    var tips = TAB_TIPS[appKey];
    if (!tips) return;
    var tip = ensureTipStrip(appKey);
    if (!tip) return;
    var data = tips[tabKey];
    if (!data) { tip.innerHTML = ""; tip.classList.remove("is-on"); return; }
    tip.innerHTML = "";
    var ico = document.createElement("span");
    ico.className = "fun-tip-ico";
    ico.setAttribute("aria-hidden", "true");
    ico.textContent = data.icon;
    var txt = document.createElement("span");
    txt.className = "fun-tip-txt";
    txt.textContent = data.text;
    tip.appendChild(ico);
    tip.appendChild(txt);
    // انیمیشن ورود دوباره در هر تعویض تب
    tip.classList.remove("is-on");
    void tip.offsetWidth;
    tip.classList.add("is-on");
  }

  function wireTabBars() {
    Object.keys(APPS).forEach(function (appKey) {
      var bar = $(APPS[appKey].barId);
      bar.addEventListener("click", function (e) {
        var btn = e.target.closest(".tab-btn");
        if (!btn) return;
        switchTab(appKey, btn.getAttribute("data-tab"));
      });
    });
  }

  // نوار تب‌ها در گوشی افقی می‌لغزد. این کلاس‌ها به CSS می‌گویند کدام سمت
  // هنوز تب دارد تا فقط همان لبه محو شود و کاربر بفهمد تب بیشتری هست.
  function refreshTabEdges(bar) {
    if (!bar) return;
    var max = bar.scrollWidth - bar.clientWidth;
    var moved = Math.abs(bar.scrollLeft);
    bar.classList.toggle("tabs-scrollable", max > 4);
    bar.classList.toggle("tabs-at-start", moved < 4);
    bar.classList.toggle("tabs-at-end", max <= 4 || moved > max - 4);
  }

  function wireTabEdges() {
    ["mainTabs", "finTabs"].forEach(function (id) {
      var bar = $(id);
      if (!bar) return;
      bar.addEventListener("scroll", function () { refreshTabEdges(bar); }, { passive: true });
      window.addEventListener("resize", function () { refreshTabEdges(bar); });
      refreshTabEdges(bar);
    });
  }

  // تب فعال همیشه کامل دیده شود (در نوار افقی گوشی)
  function revealActiveTab(bar) {
    if (!bar) return;
    refreshTabEdges(bar);
    var active = bar.querySelector(".tab-btn.active");
    if (!active || bar.scrollWidth <= bar.clientWidth + 4) return;
    try {
      active.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    } catch (e) {
      active.scrollIntoView(false);
    }
    refreshTabEdges(bar);
  }

  // ----------------------------------------------------- انتخاب حالت ----

  function hideShells() {
    $("app").classList.remove("visible");
    $("financeApp").classList.remove("visible");
    var monio = $("monioRoot");
    if (monio) monio.classList.remove("monio-on", "monio-booting");
    document.body.classList.remove("monio-mode");
    if (global.CommUI) global.CommUI.setActive(false);
  }

  /** مونیو (آموزش مالی) — پوستهٔ سوم؛ برای اولین بار به‌صورت تنبل راه‌اندازی می‌شود */
  function openMonio() {
    if (global.Comm && !Comm.canOpen("learn")) { denyAccess(); return; }
    var root = $("monioRoot");
    var mode = $("modeScreen");
    hideShells();
    currentApp = "monio";
    // مونیو تا آماده‌شدن کامل (پروفایل، منو و محتوا) نامرئی می‌ماند و صفحهٔ انتخاب
    // برنامه پشتش دیده می‌شود؛ پس دیگر «پوستهٔ خالی که بعد پر و کشیده می‌شود» دیده نمی‌شود.
    root.classList.add("monio-booting", "monio-on");
    document.body.classList.add("monio-mode");
    if (global.CommUI) global.CommUI.setActive(true);
    if (global.Comm) Comm.log("app.open", { app: "monio" });

    var revealed = false;
    function reveal() {
      if (revealed) return;
      revealed = true;
      if (!root.classList.contains("monio-on")) return;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          root.classList.remove("monio-booting");
          if (mode) mode.classList.add("hidden");
        });
      });
    }
    var started = global.MonioApp ? global.MonioApp.start() : Promise.resolve();
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    Promise.all([started, fontsReady]).then(reveal, reveal);
    setTimeout(reveal, 2500); // اگر چیزی گیر کرد، صفحه برای همیشه پنهان نماند
  }

  function denyAccess() {
    if (global.Toast) Toast.show("🔒", "دسترسی ندارید", "حساب شما به این بخش دسترسی ندارد.", "#C62828");
  }

  function openApp(appKey) {
    if (global.Comm && !Comm.canOpen(appKey)) { denyAccess(); return; }
    $("modeScreen").classList.add("hidden");
    hideShells();
    $(APPS[appKey].shellId).classList.add("visible");
    currentApp = appKey;
    if (global.CommUI) global.CommUI.setActive(true);
    if (global.Comm) Comm.log("app.open", { app: appKey });
    if (APPS[appKey].current === null) {
      switchTab(appKey, APPS[appKey].defaultTab);
    } else {
      switchTab(appKey, APPS[appKey].current);
    }
    if (startupBackup && !startupShown) {
      startupShown = true;
      status(appKey, "پشتیبان‌گیری خودکار در " + startupBackup.display + " انجام شد.", 7000);
    }
  }

  function backToModeScreen() {
    if (global.Comm && (Comm.sessionType() === "edu" || Comm.sessionType() === "student")) { logout(); return; }
    hideShells();
    $("modeScreen").classList.remove("hidden");
  }

  function wireModeScreen() {
    $("modeMarket").addEventListener("click", function () { openApp("market"); });
    $("modeFinance").addEventListener("click", function () { openApp("finance"); });
    $("modeLearn").addEventListener("click", openMonio);
    $("monioBackBtn").addEventListener("click", backToModeScreen);
    var outBtn = $("modeLogoutBtn");
    if (outBtn) outBtn.addEventListener("click", logout);
    var admBtn = $("modeAdminBtn");
    if (admBtn) admBtn.addEventListener("click", function () {
      /* ادمین، مدیر مدرسه و معلم به پنل خودشان می‌روند */
      if (!global.Comm || !Comm.canAdminPanel || !Comm.canAdminPanel()) { denyAccess(); return; }
      window.location.href = "admin.html";
    });
    var aboutBtn = $("aboutBtn");
    if (aboutBtn) aboutBtn.addEventListener("click", openAbout);
  }

  // -------------------------------------------------------------- ورود ----

  // ورود آزمایشی روی همین دستگاه: هر نام کاربری با رمز مشترک یک حساب می‌سازد
  // (هر حساب دقیقاً یک گفت‌وگوی پشتیبانی دارد). نام «soltani» با همان رمز،
  // مستقیم پنل مدیریت را باز می‌کند. رمزها در js/comm.js تعریف شده‌اند.

  /** نمایش صفحهٔ ورود (پس از اسپلش و نیز پس از «خروج») */
  function showLogin() {
    hideShells();
    $("modeScreen").classList.add("hidden");
    var scr = $("loginScreen");
    if (!scr) { $("modeScreen").classList.remove("hidden"); return; }
    var err = $("loginError");
    if (err) err.textContent = "";
    var user = $("loginUser");
    var pass = $("loginPass");
    if (user) user.value = "";
    if (pass) { pass.value = ""; pass.type = "password"; }
    var eye = $("loginEye");
    if (eye) {
      eye.classList.remove("on");
      eye.textContent = "\uD83D\uDC41\uFE0F";
      eye.setAttribute("aria-pressed", "false");
      eye.setAttribute("aria-label", "\u0646\u0645\u0627\u06CC\u0634 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631");
    }
    scr.classList.remove("hidden");
    if (user && !user.value) user.focus();
    else if (pass) pass.focus();
  }

  /** اعتبارسنجی ورود؛ بر اساس نوع حساب (ادمین / جامع / آموزشی) به بخش مجاز می‌رود */
  async function tryLogin() {
    var scr = $("loginScreen");
    var err = $("loginError");
    var user = ($("loginUser").value || "").trim();
    var pass = $("loginPass").value || "";
    if (err) err.textContent = "";

    var acc = (global.Comm && user && pass) ? await Comm.authenticate(user, pass) : null;
    if (acc) {
      Comm.setSession(acc.username, acc.type);
      Comm.touchUser(acc.username, acc.type);
      Comm.log("login", { role: acc.type });

      scr.classList.add("hidden");
      applyAccess(acc.type);
      /* مدیر مدرسه و معلم، پنل مدیریت محدود خودشان را دارند */
      if (acc.type === "school" || acc.type === "teacher") {
        window.location.href = "admin.html";
        return;
      }
      if (global.CommUI) {
        global.CommUI.setActive(false);
        global.CommUI.onEntry();
      }
      if (acc.type === "edu" || acc.type === "student") {
        openMonio();             // حساب آموزشی و دانش‌آموز: مستقیم آموزش مالی
      } else {
        $("modeScreen").classList.remove("hidden");
      }
      return;
    }

    if (err) {
      if (!user || !pass) err.textContent = "نام کاربری و رمز عبور را بنویس 🙂";
      else if (global.Comm && Comm.authFailureReason(user) === "offline") err.textContent = "سرور در دسترس نیست. سایت را با سرور Node.js اجرا کنید: node server/src/server.js";
      else if (global.Comm && Comm.authFailureReason(user) === "expired") err.textContent = "مدت این حساب تمام شده است. برای تمدید با پشتیبانی تماس بگیر ⏳";
      else if (global.Comm && Comm.authFailureReason(user) === "disabled") err.textContent = "این حساب غیرفعال شده است. با پشتیبانی تماس بگیر 🔒";
      else err.textContent = "نام کاربری یا رمز عبور درست نیست 🙈";
    }
    var card = $("loginCard");
    if (card) {
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
    }
    $("loginPass").value = "";
    $("loginPass").focus();
  }

  /** تنظیم ظاهر برنامه بر اساس نوع حساب (آموزشی: دکمهٔ بازگشت به «خروج» تبدیل می‌شود) */
  function applyAccess(type) {
    document.body.setAttribute("data-acct", type || "");
    var adminBtn = $("modeAdminBtn");
    if (adminBtn) {
      var panelOk = type === "admin" || type === "school" || type === "teacher";
      adminBtn.hidden = !panelOk;
      /* جدا از ویژگی hidden، نمایش را هم صریح تنظیم می‌کنیم تا هیچ قاعدهٔ
       * CSS دکمه را برای کاربر عادی برنگرداند. */
      adminBtn.style.display = panelOk ? "" : "none";
      adminBtn.setAttribute("aria-hidden", panelOk ? "false" : "true");
      adminBtn.tabIndex = panelOk ? 0 : -1;
      if (panelOk) {
        adminBtn.title = type === "admin" ? "رفتن به پنل مدیریت"
          : (type === "school" ? "پنل مدیر مدرسه" : "پنل معلم");
      }
    }
    var back = $("monioBackBtn");
    if (back) {
      var edu = type === "edu" || type === "student";
      back.textContent = edu ? "🚪" : "↩️";
      back.title = edu ? "خروج از حساب" : "بازگشت به صفحهٔ انتخاب برنامه";
      back.setAttribute("aria-label", edu ? "خروج" : "بازگشت");
    }
  }

  /** خروج از حساب و برگشت به صفحهٔ ورود */
  function logout() {
    if (global.Comm) {
      Comm.log("logout", {});
      Comm.clearSession();
    }
    document.body.removeAttribute("data-acct");
    currentApp = null;
    if (global.CommUI) global.CommUI.setActive(false);
    showLogin();
  }

  function wireLogin() {
    var scr = $("loginScreen");
    if (!scr) return;
    $("loginBtn").addEventListener("click", tryLogin);

    // دکمهٔ چشم: نمایش/پنهان کردن رمز عبور
    var eye = $("loginEye");
    var pass = $("loginPass");
    if (eye && pass) {
      eye.addEventListener("click", function () {
        var show = pass.type === "password";
        pass.type = show ? "text" : "password";
        eye.classList.toggle("on", show);
        eye.textContent = show ? "\uD83D\uDE48" : "\uD83D\uDC41\uFE0F";
        eye.setAttribute("aria-pressed", show ? "true" : "false");
        eye.setAttribute("aria-label", show
          ? "\u067E\u0646\u0647\u0627\u0646 \u06A9\u0631\u062F\u0646 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631"
          : "\u0646\u0645\u0627\u06CC\u0634 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631");
        pass.focus();
      });
    }

    scr.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); tryLogin(); }
    });
  }

  // ------------------------------------------- دکمه‌های نوار برند ----

  // پشتیبانی: کانال اسپارکس + شناسهٔ پشتیبان در تلگرام
  var SUPPORT_CHANNEL = "https://t.me/+qdW5e3qdgsk3Zjlk";
  var SUPPORT_ADMIN = "@Sparks_support_ir";
  var SUPPORT_ADMIN_URL = "https://t.me/Sparks_support_ir";

  function openSupport() {
    var overlay = document.createElement("div");
    overlay.className = "dlg-overlay";
    var box = document.createElement("div");
    box.className = "dlg-box";
    box.innerHTML =
      '<div class="dlg-title">پشتیبانی</div>' +
      '<div class="dlg-text" style="line-height:2.2">' +
      "سؤال، پیشنهاد یا مشکلی دارید؟ از راه‌های زیر با ما در ارتباط باشید.<br><br>" +
      '<a href="' + SUPPORT_CHANNEL + '" target="_blank" rel="noopener" style="color:#A20222;font-weight:700;">' +
      "📣 کانال اسپارکس در تلگرام</a><br><br>" +
      "پشتیبانی مستقیم در تلگرام: " +
      '<a href="' + SUPPORT_ADMIN_URL + '" target="_blank" rel="noopener" ' +
      'style="color:#A20222;font-weight:700;direction:ltr;display:inline-block;">' + SUPPORT_ADMIN + "</a>" +
      "</div>" +
      '<div class="dlg-buttons"><button class="dlg-btn secondary" type="button">بستن</button></div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("dlg-in"); });
    var close = function () {
      overlay.classList.remove("dlg-in");
      overlay.classList.add("dlg-out");
      setTimeout(function () { overlay.remove(); }, 160);
    };
    box.querySelector("button").addEventListener("click", close);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
  }

  /** پنجرهٔ «درباره ما»: معرفی برنامه، تیم اسپارکس و همکاران */
  /** «۳ فصل و ۳۰ درس» — از برنامهٔ درسی خوانده می‌شود تا با فصل‌های تازهٔ پنل مدیریت هم‌خوان بماند. */
  function aboutChapterLabel(sep) {
    var chs = 3, lss = 30;
    if (typeof CURRICULUM !== "undefined" && CURRICULUM.length) {
      /* اگر فصل تازه‌ای در پنل مدیریت ساخته شده باشد، اول روی داده اعمال شود */
      if (global.Comm && global.Comm.applyContentOverrides) {
        try { global.Comm.applyContentOverrides(); } catch (e) {}
      }
      chs = CURRICULUM.length;
      lss = CURRICULUM.reduce(function (s, c) { return s + c.lessons.length; }, 0);
    }
    var fa = function (n) {
      return typeof toPersianDigits === "function" ? toPersianDigits(n) : String(n);
    };
    return fa(chs) + " فصل" + (sep ? sep + fa(lss) + " درس" : " • " + fa(lss) + " درس");
  }

  function openAbout() {
    var partners = [
      {
        img: "sponser/dina.png",
        name: "شرکت سبدگردانی دینا",
        desc: "همراه ما در آموزش و توسعهٔ سواد مالی"
      },
      {
        img: "sponser/afra.png",
        name: "شرکت ارزش‌آفرینان افراسود",
        desc: "همراه ما در آموزش و توسعهٔ سواد مالی"
      },
      {
        img: "sponser/tab.jpg",
        name: "خانم هلیا طباطبایی",
        desc: "نویسندهٔ کتاب‌های آموزش مالی کودکان",
        cls: "about-img-round"
      }
    ];

    var overlay = document.createElement("div");
    overlay.className = "dlg-overlay";
    var box = document.createElement("div");
    box.className = "dlg-box about-box";

    var partnersHtml = partners.map(function (p, i) {
      return (
        '<div class="about-partner ap-' + ((i % 3) + 1) + '">' +
        '<img class="' + (p.cls || "") + '" src="' + p.img + '" alt="' + p.name + '">' +
        '<div class="about-partner-info">' +
        '<div class="about-partner-name">' + p.name + "</div>" +
        '<div class="about-partner-desc">' + p.desc + "</div>" +
        "</div></div>"
      );
    }).join("");

    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "دربارهٔ مونیو");
    box.innerHTML =
      '<button class="about-close" type="button" aria-label="بستن پنجره">✕</button>' +
      '<div class="about-hero">' +
      '<span class="about-spark as1" aria-hidden="true">✦</span>' +
      '<span class="about-spark as2" aria-hidden="true">✦</span>' +
      '<img class="about-hero-logo" src="assets/mon.jpg?v=2" alt="مونیو">' +
      '<div class="about-hero-title">مونیو</div>' +
      '<div class="about-hero-sub">سواد مالی برای کودکان و نوجوانان ۸ تا ۱۸ سال</div>' +
      '<div class="about-chips">' +
      '<span class="about-chip">🎯 ۸ تا ۱۸ سال</span>' +
      '<span class="about-chip">📚 ' + aboutChapterLabel() + '</span>' +
      '<span class="about-chip">🎮 ۳ بازی</span>' +
      '<span class="about-chip">🎓 آموزش و ابزار مالی</span>' +
      "</div></div>" +
      '<div class="about-scroll">' +
      '<div class="about-lead">' +
      '<img class="about-sparks-logo" src="sponser/sparks.png" alt="اسپارکس">' +
      '<div class="about-lead-text">' +
      '<div class="about-lead-name">گروه اسپارکس</div>' +
      '<div class="about-lead-sub">این سایت توسط گروه اسپارکس توسعه داده شده است.</div>' +
      "</div></div>" +
      '<div class="about-body">' +
      "مونیو یک سایت برای مدیریت پول و آموزش سواد مالی است؛ " +
      "مدیریت پرتفوی بورس و خرج و درآمد، و آموزش مالی " +
      "کودکان و نوجوانان ۸ تا ۱۸ سال در " + aboutChapterLabel(" و ") + " همراه با ویدیو، خلاصه و آزمون." +
      "</div>" +
      '<div class="about-section-title">همکاران ما</div>' +
      '<div class="about-partners">' + partnersHtml + "</div>" +
      "</div>" +
      '<div class="about-foot">' +
      '<span class="about-version">مونیو • نسخهٔ ۱.۰</span>' +
      '<button class="dlg-btn primary about-done" type="button">بستن</button>' +
      "</div>";

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("dlg-in"); });
    var close = function () {
      document.removeEventListener("keydown", onKey);
      overlay.classList.remove("dlg-in");
      overlay.classList.add("dlg-out");
      setTimeout(function () { overlay.remove(); }, 180);
    };
    var onKey = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    box.querySelector(".about-close").addEventListener("click", close);
    box.querySelector(".about-done").addEventListener("click", close);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
  }

  /** دکمه‌های نوار برند در هر دو برنامه: «بازگشت» */
  function wireAppActions() {
    ["mainBackBtn", "finBackBtn"].forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener("click", backToModeScreen);
    });
  }

  // ------------------------------------------------- بکاپ/بازیابی ----

  /** معادل ui/backup_dialog.py — انتخاب یک بکاپ از لیست */
  function openRestoreDialog(entries) {
    return new Promise(function (resolve) {
      var overlay = document.createElement("div");
      overlay.className = "dlg-overlay";
      var box = document.createElement("div");
      box.className = "dlg-backup";

      var head = document.createElement("div");
      head.className = "dlg-backup-head";
      head.textContent =
        "یک نسخه پشتیبان را انتخاب کنید. " +
        "کنار هر بکاپ تاریخ ساخت آن (برای همان تاریخ) نمایش داده شده است; " +
        "جدیدترین بکاپ در بالای لیست قرار دارد.";
      box.appendChild(head);

      var wrap = document.createElement("div");
      wrap.className = "table-wrap backup-table";
      var tbl = document.createElement("table");
      tbl.className = "data-table";
      tbl.innerHTML =
        "<thead><tr><th>تاریخ بکاپ</th><th>بخش</th><th>نوع</th><th>حجم</th></tr></thead>";
      var tbody = document.createElement("tbody");
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      box.appendChild(wrap);

      var selected = null;
      entries.forEach(function (e) {
        var tr = document.createElement("tr");
        tr.className = "backup-row";
        [e.display, e.section || "سهام", Backup.kindFa(e.kind), Backup.fmtSize(e.size)]
          .forEach(function (v) {
            var td = document.createElement("td");
            td.textContent = v;
            td.style.textAlign = "center";
            tr.appendChild(td);
          });
        tr.addEventListener("click", function () {
          Array.prototype.forEach.call(tbody.querySelectorAll(".backup-row"), function (r) {
            r.classList.remove("selected");
          });
          tr.classList.add("selected");
          selected = e;
          restoreBtn.disabled = false;
        });
        tbody.appendChild(tr);
      });

      var btnRow = document.createElement("div");
      btnRow.className = "dlg-buttons";
      btnRow.style.justifyContent = "flex-start";
      btnRow.style.marginTop = "14px";
      var restoreBtn = document.createElement("button");
      restoreBtn.className = "dlg-btn primary";
      restoreBtn.type = "button";
      restoreBtn.textContent = "بازیابی";
      restoreBtn.disabled = true;
      var cancelBtn = document.createElement("button");
      cancelBtn.className = "dlg-btn secondary";
      cancelBtn.type = "button";
      cancelBtn.textContent = "انصراف";
      btnRow.append(restoreBtn, cancelBtn);
      box.appendChild(btnRow);

      overlay.appendChild(box);
      document.body.appendChild(overlay);
      requestAnimationFrame(function () { overlay.classList.add("dlg-in"); });

      function close(value) {
        document.removeEventListener("keydown", onKey);
        overlay.classList.remove("dlg-in");
        overlay.classList.add("dlg-out");
        setTimeout(function () { overlay.remove(); }, 160);
        resolve(value);
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); close(null); }
      }
      document.addEventListener("keydown", onKey);
      overlay.addEventListener("click", function (e) { if (e.target === overlay) close(null); });
      restoreBtn.addEventListener("click", function () { close(selected); });
      cancelBtn.addEventListener("click", function () { close(null); });
    });
  }

  async function doBackup(section, appKey) {
    var entry;
    try {
      entry = Backup.createBackup("manual", section);
    } catch (exc) {
      Dlg.warn("پشتیبان‌گیری با خطا مواجه شد:\n" + (exc && exc.message ? exc.message : exc));
      return;
    }
    var msg = section === "مالی"
      ? "نسخه پشتیبان خرج و درآمد ساخته شد.\n\n" +
        "تاریخ بکاپ: " + entry.display + "\nمسیر: " + entry.path
      : "نسخه پشتیبان (بکاپ) با موفقیت ساخته شد.\n\n" +
        "تاریخ بکاپ: " + entry.display + "\nمسیر: " + entry.path;
    await Dlg.info(msg);
    status(appKey, (section === "مالی" ? "بکاپ مالی در " : "بکاپ دستی در ") +
      entry.display + " ساخته شد.");
  }

  function refreshAfterRestore() {
    Object.keys(APPS).forEach(function (appKey) {
      Object.keys(APPS[appKey].initialized).forEach(function (tabKey) {
        if (APPS[appKey].initialized[tabKey]) refreshModule(appKey, tabKey);
      });
    });
  }

  async function doRestore(appKey) {
    var sectionFilter = appKey === "finance" ? "مالی" : null;
    var entries = Backup.listBackups(sectionFilter);
    if (!entries.length) {
      await Dlg.info(appKey === "finance"
        ? "هنوز هیچ نسخه پشتیبان مالی وجود ندارد.\n\nاز دکمهٔ «بکاپ» یک نسخه بسازید."
        : "هنوز هیچ نسخه پشتیبان (بکاپ) وجود ندارد.\n\n" +
          "برای شروع، از دکمهٔ «بکاپ» در همین صفحه یک نسخه پشتیبان بسازید.");
      return;
    }

    var entry = await openRestoreDialog(entries);
    if (!entry) return;

    var confirmText = appKey === "finance"
      ? "با بازیابی، تمام اطلاعات خرج و درآمد و قلک با نسخهٔ پشتیبان جایگزین می‌شود.\n\nادامه می‌دهید؟"
      : "با بازیابی، تمام اطلاعات فعلی با محتوای نسخه پشتیبان انتخاب‌شده جایگزین می‌شود.\n\nادامه می‌دهید؟";
    var ok = await Dlg.confirm(confirmText, "بازیابی نسخه پشتیبان");
    if (!ok) return;

    // بکاپ امنیتی از وضعیت فعلی، قبل از بازیابی
    var safety = null;
    try {
      var sMarket = Backup.createBackup("manual", "سهام");
      var sFinance = Backup.createBackup("manual", "مالی");
      safety = entry.section === "مالی" ? sFinance : sMarket;
    } catch (exc) { safety = null; }

    try {
      Backup.restoreBackup(entry);
      PortfolioDB.initDb();
      FinanceDB.initDb();
    } catch (exc) {
      Dlg.warn("بازیابی با خطا مواجه شد:\n" + (exc && exc.message ? exc.message : exc));
      return;
    }

    refreshAfterRestore();

    if (appKey === "finance") {
      var fmsg = "بازیابی خرج و درآمد با موفقیت انجام شد.\n";
      if (safety) {
        fmsg += "\nقبل از بازیابی یک نسخهٔ امنیتی ساخته شد (تاریخ: " + safety.display + ").";
      }
      await Dlg.info(fmsg);
      status("finance", "اطلاعات مالی از نسخه پشتیبان بازیابی شد.");
    } else {
      var mmsg = "بازیابی با موفقیت انجام شد.\n";
      if (safety) {
        mmsg += "\nقبل از بازیابی، از وضعیت فعلی یک نسخه امنیتی ساخته شد " +
          "(تاریخ: " + safety.display + ") که در لیست بکاپ‌ها موجود است.";
      }
      await Dlg.info(mmsg);
      status("market", "اطلاعات از نسخه پشتیبان بازیابی شد.");
    }
  }

  // دکمه‌های بکاپ/بازیابی از هدر برداشته شده‌اند؛ بکاپ خودکار و مسیرهای دادهٔ
  // درون تنظیمات دست‌نخورده باقی می‌مانند و اگر دکمه‌ای در آینده اضافه شد، این
  // اتصال بدون خطا برقرار می‌شود.
  function wireBackupButtons() {
    var mb = $("mainBackupBtn");
    var mr = $("mainRestoreBtn");
    var fb = $("finBackupBtn");
    var fr = $("finRestoreBtn");
    if (mb) mb.addEventListener("click", function () { doBackup("سهام", "market"); });
    if (mr) mr.addEventListener("click", function () { doRestore("market"); });
    if (fb) fb.addEventListener("click", function () { doBackup("مالی", "finance"); });
    if (fr) fr.addEventListener("click", function () { doRestore("finance"); });
  }

  // ------------------------------------------------------------ راه‌اندازی ----

  async function boot() {
    /* داده‌ها روی سرور هستند؛ پیش از هر کاری وضعیت حساب خوانده می‌شود */
    if (global.ServerApi) { try { await ServerApi.ready; } catch (e) {} }
    // ناحیهٔ چاپ (PDF از طریق window.print)
    var printArea = document.createElement("div");
    printArea.id = "printArea";
    document.body.appendChild(printArea);

    PortfolioDB.initDb();
    FinanceDB.initDb();

    try { startupBackup = Backup.autoBackupIfDue(); } catch (e) { startupBackup = null; }

    wireTabBars();
    wireTabEdges();
    wireModeScreen();
    wireLogin();
    wireAppActions();
    wireBackupButtons();

    if (global.CommUI) global.CommUI.init();
    if (global.Comm) Comm.loadSharedAccounts();

    Loading.runSplash(function () {
      // ادمینی که از پنل مدیریت برمی‌گردد، بدون ورود دوباره وارد صفحهٔ انتخاب برنامه می‌شود
      var sessType = (global.Comm && Comm.sessionType) ? Comm.sessionType() : null;
      if ((sessType === "school" || sessType === "teacher") && Comm.canAdminPanel()) {
        window.location.href = "admin.html";
        return;
      }
      if (sessType === "admin" && Comm.canOpen("learn")) {
        $("loginScreen").classList.add("hidden");
        applyAccess("admin");
        if (global.CommUI) { global.CommUI.setActive(false); global.CommUI.onEntry(); }
        $("modeScreen").classList.remove("hidden");
        return;
      }
      showLogin();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
