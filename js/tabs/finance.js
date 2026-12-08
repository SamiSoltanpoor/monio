/* -*- coding: utf-8 -*-
 * تب «خرج و درآمد» — داشبورد، تراکنش‌ها و فرم‌های ثبت
 * بخش‌های دیگر (حساب‌ها، بودجه، اهداف، …) در tabs/finance_more.js هستند.
 */
(function () {
  "use strict";

  if (!window.FinanceUI) return;
  var UI = window.FinanceUI;
  var C = null;
  function core() { C = UI.core || window.FinanceCore; return C; }
  var TOMAN = 10;

  var filters = {
    q: "", type: "all", account_id: "", category_id: "",
    sort: "datetime", dir: "desc", from: "", to: "", min: "", max: "",
  };

  /* ------------------------------------------------------------ کمکی ---- */

  function typeBadge(type) {
    var fa = { income: "درآمد", expense: "هزینه", investment: "سرمایه‌گذاری", transfer: "انتقال" };
    return UI.badge(fa[type] || type, type);
  }

  function amountNode(t) {
    // تراکنش ارزی: نمایش مبلغ ارزی + معادل ریالی
    if (t.currency && t.currency !== "IRR" && t.amount_fx !== null && t.amount_fx !== undefined) {
      var n = UI.el("div");
      n.style.whiteSpace = "nowrap";
      n.style.textAlign = "left";
      var sign = t.type === "income" ? "+ " : (t.type === "expense" || t.type === "investment" ? "− " : "");
      var cls = t.type === "income" ? "fp-up" : (t.type === "expense" || t.type === "investment" ? "fp-down" : "fp-neutral");
      var main = UI.el("div", cls, sign + TextFmt.faDigits(TextFmt.fmtMoney(t.amount_fx)) + " " + t.currency);
      main.style.fontWeight = "800";
      n.appendChild(main);
      n.appendChild(UI.el("div", "fp-tx-note", "≈ " + UI.money(t.amount_rial)));
      return n;
    }
    var v = UI.moneyPlain(t.amount_rial);
    var n2;
    if (t.type === "income") n2 = UI.el("span", "fp-up", "+ " + v);
    else if (t.type === "expense" || t.type === "investment") n2 = UI.el("span", "fp-down", "− " + v);
    else n2 = UI.el("span", "fp-neutral", v);
    n2.style.fontWeight = "800";
    n2.style.whiteSpace = "nowrap";
    return n2;
  }

  function catNode(cat) {
    if (!cat) return UI.el("span", "fp-help", "بدون دسته");
    var w = UI.el("span");
    var dot = UI.el("span", "", "●");
    dot.style.color = cat.color || "#8D6E63";
    dot.style.marginInlineEnd = "4px";
    w.appendChild(dot);
    w.appendChild(document.createTextNode((cat.icon ? cat.icon + " " : "") + cat.name));
    return w;
  }

  function addFreq(iso, freq, n) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) d = new Date();
    if (freq === "daily") d.setDate(d.getDate() + n);
    else if (freq === "weekly") d.setDate(d.getDate() + 7 * n);
    else if (freq === "monthly") {
      var day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
      var dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, dim));
    } else if (freq === "yearly") {
      var day2 = d.getDate(); d.setDate(1); d.setFullYear(d.getFullYear() + n);
      var dim2 = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day2, dim2));
    }
    return d;
  }

  /* ============================== داشبورد ============================== */

  function renderDashboard(body) {
    var r = UI.currentRange();
    var s = core().summarize(r);
    var cmp = core().compareWithPrevious(r);
    var goals = core().listGoals();
    var goalSaved = goals.reduce(function (a, g) { return a + g.saved_rial; }, 0);
    var cash = core().totalCash();
    var st = core().getSettings();
    var w = st.dashboardWidgets || {};
    function on(k) { return w[k] !== false; }

    var tools = UI.el("div", "fp-inline");
    tools.style.marginBottom = "10px";
    tools.appendChild(UI.btn("⚙️ شخصی‌سازی داشبورد", "ghost small", customizeDashboard));
    body.appendChild(tools);

    if (on("kpis")) {
      var kpis = UI.el("div", "fp-grid kpi");
      kpis.appendChild(UI.kpi("موجودی حساب‌ها", UI.money(cash), UI.num(core().listAccounts().length) + " حساب فعال", "#039FB8", "🏦"));
      kpis.appendChild(UI.kpi("درآمد " + r.label, UI.money(s.income), UI.changeSub(cmp.incomePct, true), "#2E7D32", "💰"));
      kpis.appendChild(UI.kpi("هزینه " + r.label, UI.money(s.expense), UI.changeSub(cmp.expensePct, false), "#C62828", "💸"));
      kpis.appendChild(UI.kpi("تراز دوره", UI.money(s.net), s.net >= 0 ? "مثبت — خوب پیش می‌روی" : "منفی — هزینه‌ها بیشتر از درآمد", s.net >= 0 ? "#D26707" : "#A20220", "⚖️"));
      kpis.appendChild(UI.kpi("پس‌انداز در اهداف", UI.money(goalSaved), UI.num(goals.length) + " هدف", "#6A1B9A", "🎯"));
      kpis.appendChild(UI.kpi("خالص دارایی", UI.money(core().netWorth()), "نقد + دارایی + طلب − بدهی", "#0B4F8A", "💎"));
      body.appendChild(kpis);
    }

    // اعلان‌های مهم
    var notes = core().notifications().slice(0, 3);
    if (on("alerts") && notes.length) {
      var alertCard = UI.card("🔔 هشدارهای مهم", [UI.btn("همهٔ اعلان‌ها", "ghost small", function () { UI.go("notifications"); })]);
      notes.forEach(function (n) {
        var row = UI.el("div", "fp-note " + n.level);
        row.appendChild(UI.el("div", "fp-note-ico", n.level === "danger" ? "⛔" : n.level === "warn" ? "⚠️" : n.level === "success" ? "🎉" : "ℹ️"));
        var mid = UI.el("div");
        mid.appendChild(UI.el("div", "fp-note-title", n.title));
        mid.appendChild(UI.el("div", "fp-note-text", n.text));
        row.appendChild(mid);
        row.appendChild(UI.btn("مشاهده", "small", function () { UI.go(n.view); }));
        alertCard.appendChild(row);
      });
      body.appendChild(alertCard);
    }

    // نمودارها
    if (on("charts")) {
    var grid = UI.el("div", "fp-split");
    var left = UI.el("div");
    var months = core().monthSeries(6);
    UI.charts.barGrouped(left, months.map(function (m) {
      return { label: m.label, a: m.income, b: m.expense };
    }), { title: "درآمد و هزینهٔ ۶ ماه اخیر" });
    UI.charts.line(left, core().balanceSeries(r).map(function (p) {
      return { label: p.label, value: p.value };
    }), { title: "روند موجودی نقدی — " + r.label });
    grid.appendChild(left);

    var right = UI.el("div");
    var br = core().categoryBreakdown(r, "expense");
    UI.charts.pie(right, br.rows.map(function (c) {
      return { name: c.name, value: c.total, color: c.color, icon: c.icon };
    }), { title: "سهم دسته‌های هزینه" });
    grid.appendChild(right);
    body.appendChild(grid);
    }

    // آخرین تراکنش‌ها + بیشترین هزینه‌ها
    var two = UI.el("div", "fp-split");
    if (on("recent")) {
    var recent = UI.card("🧾 آخرین تراکنش‌ها", [UI.btn("همه", "ghost small", function () { UI.go("transactions"); })]);
    var rows = core().listTransactions({ limit: 7 });
    if (!rows.length) recent.appendChild(UI.empty("هنوز تراکنشی ثبت نشده است. از «ثبت سریع» شروع کن."));
    else {
      rows.forEach(function (t) {
        var row = UI.el("div");
        row.style.cssText = "display:flex;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px solid #F6E9DE;";
        var mid = UI.el("div");
        mid.style.flex = "1";
        var title = UI.el("div", "fp-tx-title", t.title || t.type_fa);
        mid.appendChild(title);
        var meta = UI.el("div", "fp-tx-note", UI.jalali(t.datetime) + " • " + (t.account_name || "—") + (t.category ? " • " + t.category.name : ""));
        mid.appendChild(meta);
        row.appendChild(mid);
        row.appendChild(amountNode(t));
        recent.appendChild(row);
      });
    }
    two.appendChild(recent);
    }

    if (on("top")) {
    var top = UI.card("📈 بیشترین هزینه‌های " + r.label);
    var st = core().topExpenses(r, 6);
    if (!st.length) top.appendChild(UI.empty("در این بازه هزینه‌ای ثبت نشده است."));
    else {
      st.forEach(function (t, i) {
        var row = UI.el("div");
        row.style.cssText = "display:flex;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px solid #F6E9DE;";
        var rank = UI.el("span", "fp-badge muted", UI.num(i + 1));
        row.appendChild(rank);
        var mid = UI.el("div");
        mid.style.flex = "1";
        mid.appendChild(UI.el("div", "fp-tx-title", t.title || t.type_fa));
        mid.appendChild(UI.el("div", "fp-tx-note", t.category ? (t.category.icon + " " + t.category.name) : "بدون دسته"));
        row.appendChild(mid);
        row.appendChild(UI.el("span", "fp-down", UI.moneyPlain(t.amount_rial)));
        top.appendChild(row);
      });
    }
    two.appendChild(top);
    }
    if (two.childNodes.length) body.appendChild(two);

    // وضعیت بودجه‌ها
    var budgets = core().listBudgets();
    if (on("budgets") && budgets.length) {
      var bc = UI.card("🎯 وضعیت بودجه‌ها", [UI.btn("مدیریت", "ghost small", function () { UI.go("budgets"); })]);
      budgets.slice(0, 3).forEach(function (b) {
        var stt = core().budgetStatus(b);
        var line = UI.el("div");
        line.style.marginBottom = "10px";
        var head = UI.el("div", "fp-goal-amounts");
        head.appendChild(UI.el("span", "", b.title));
        head.appendChild(UI.el("span", "fp-help", Math.round(stt.pct) + "٪ از " + UI.money(stt.limit)));
        line.appendChild(head);
        line.appendChild(progressBar(stt.pct));
        bc.appendChild(line);
      });
      body.appendChild(bc);
    }
  }

  function customizeDashboard() {
    var st = core().getSettings();
    var w = st.dashboardWidgets || {};
    var items = [
      ["kpis", "کارت‌های آماری (موجودی، درآمد، هزینه، تراز)"],
      ["alerts", "هشدارهای مهم"],
      ["charts", "نمودارها (درآمد/هزینه، روند موجودی، سهم دسته‌ها)"],
      ["recent", "آخرین تراکنش‌ها"],
      ["top", "بیشترین هزینه‌های بازه"],
      ["budgets", "وضعیت بودجه‌ها"],
    ];
    var body = UI.el("div", "fp-form");
    var checks = {};
    items.forEach(function (it) {
      var c = UI.check(it[1], w[it[0]] !== false);
      checks[it[0]] = c;
      body.appendChild(c.node);
    });
    var foot = UI.el("div", "fp-inline");
    foot.appendChild(UI.btn("💾 ذخیره", "primary", function () {
      var nw = {};
      items.forEach(function (it) { nw[it[0]] = checks[it[0]].input.checked; });
      core().setSettings({ dashboardWidgets: nw });
      m.close();
      UI.toast("⚙️", "ذخیره شد", "چیدمان داشبورد به‌روز شد.");
      UI.render();
    }));
    foot.appendChild(UI.btn("انصراف", "ghost", function () { m.close(); }));
    var m = UI.modal({ title: "⚙️ شخصی‌سازی داشبورد", body: body, foot: foot });
  }

  function progressBar(pct) {
    var p = UI.el("div", "fp-progress");
    var i = UI.el("i");
    i.style.width = Math.max(0, Math.min(100, pct)) + "%";
    if (pct >= 100) i.className = "danger";
    else if (pct >= 80) i.className = "warn";
    p.appendChild(i);
    return p;
  }

  /* ============================ تراکنش‌ها ============================ */

  function renderTransactions(body) {
    var toolbar = UI.el("div", "fp-toolbar");
    var search = UI.input({ placeholder: "جست‌وجو در عنوان، یادداشت، برچسب…" });
    search.value = filters.q;
    search.className = "fp-input grow";
    search.addEventListener("input", UI.debounce(function () { filters.q = search.value.trim(); apply(); }, 220));
    toolbar.appendChild(search);

    var typeSel = UI.selectFrom([
      { value: "all", label: "همهٔ انواع" },
      { value: "income", label: "درآمد" },
      { value: "expense", label: "هزینه" },
      { value: "investment", label: "سرمایه‌گذاری" },
      { value: "transfer", label: "انتقال" },
    ], filters.type);
    typeSel.addEventListener("change", function () {
      filters.type = typeSel.value;
      rebuildCategory();
      apply();
    });
    toolbar.appendChild(typeSel);

    var accSel = UI.selectFrom(UI.accountOptions(true), filters.account_id);
    accSel.addEventListener("change", function () { filters.account_id = accSel.value; apply(); });
    toolbar.appendChild(accSel);

    var catWrap = UI.el("span");
    toolbar.appendChild(catWrap);
    var catSel = null;
    function rebuildCategory() {
      UI.el("span", "");
      catWrap.innerHTML = "";
      var opts;
      if (filters.type === "income") opts = UI.categoryOptions("income", true);
      else if (filters.type === "expense" || filters.type === "investment") opts = UI.categoryOptions("expense", true);
      else {
        opts = [{ value: "", label: "همهٔ دسته‌ها" }];
        opts = opts.concat(UI.categoryOptions("expense", true).slice(1));
        var inc = UI.categoryOptions("income", true).slice(1);
        inc.forEach(function (o) { opts.push({ value: o.value, label: "درآمد: " + o.label }); });
      }
      catSel = UI.selectFrom(opts, filters.category_id);
      catSel.addEventListener("change", function () { filters.category_id = catSel.value; apply(); });
      catWrap.appendChild(catSel);
    }
    rebuildCategory();

    var sortSel = UI.selectFrom([
      { value: "datetime", label: "مرتب‌سازی: تاریخ" },
      { value: "amount", label: "مرتب‌سازی: مبلغ" },
      { value: "category", label: "مرتب‌سازی: دسته" },
    ], filters.sort);
    sortSel.addEventListener("change", function () { filters.sort = sortSel.value; apply(); });
    toolbar.appendChild(sortSel);

    var dirBtn = UI.btn(filters.dir === "desc" ? "⬇️ نزولی" : "⬆️ صعودی", "small", function () {
      filters.dir = filters.dir === "desc" ? "asc" : "desc";
      dirBtn.textContent = filters.dir === "desc" ? "⬇️ نزولی" : "⬆️ صعودی";
      apply();
    });
    toolbar.appendChild(dirBtn);

    toolbar.appendChild(UI.btn("➕ تراکنش", "primary small", function () { quickAdd(); }));
    body.appendChild(toolbar);

    // فیلترهای پیشرفته: بازهٔ تاریخ و محدودهٔ مبلغ
    var adv = UI.el("div", "fp-toolbar");
    adv.style.marginTop = "2px";
    var fromInp = UI.input({ placeholder: "از تاریخ ۱۴۰۴/۰۸/۰۱", dir: "ltr" });
    fromInp.style.width = "142px";
    var toInp = UI.input({ placeholder: "تا تاریخ ۱۴۰۴/۰۸/۳۰", dir: "ltr" });
    toInp.style.width = "142px";
    var minInp = UI.input({ placeholder: "حداقل مبلغ (تومان)", dir: "ltr", inputMode: "numeric" });
    minInp.style.width = "152px";
    var maxInp = UI.input({ placeholder: "حداکثر مبلغ (تومان)", dir: "ltr", inputMode: "numeric" });
    maxInp.style.width = "152px";

    function parseDay(v) {
      if (!v || !String(v).trim()) return null;
      var j = Jalali.parseJalaliInput(String(v).trim());
      if (!j) return null;
      return Jalali.toGregorianIso(j.jy, j.jm, j.jd, 0, 0).slice(0, 10);
    }
    function applyAdv() {
      var fd = parseDay(fromInp.value);
      var td = parseDay(toInp.value);
      if (fromInp.value.trim() && !fd) { Dlg.warn("تاریخ شروع نامعتبر است (مثل ۱۴۰۴/۰۸/۰۱)."); return; }
      if (toInp.value.trim() && !td) { Dlg.warn("تاریخ پایان نامعتبر است (مثل ۱۴۰۴/۰۸/۳۰)."); return; }
      filters.from = fd || "";
      filters.to = td || "";
      filters.min = W.toLatinDigits(minInp.value).replace(/[,٬\s]/g, "");
      filters.max = W.toLatinDigits(maxInp.value).replace(/[,٬\s]/g, "");
      apply();
    }
    adv.appendChild(UI.el("span", "fp-help", "فیلتر پیشرفته:"));
    adv.appendChild(fromInp);
    adv.appendChild(toInp);
    adv.appendChild(minInp);
    adv.appendChild(maxInp);
    adv.appendChild(UI.btn("اعمال فیلتر", "small", applyAdv));
    adv.appendChild(UI.btn("پاک کردن", "ghost small", function () {
      fromInp.value = ""; toInp.value = ""; minInp.value = ""; maxInp.value = "";
      filters.from = ""; filters.to = ""; filters.min = ""; filters.max = "";
      apply();
    }));
    body.appendChild(adv);

    var totals = UI.el("div", "fp-totals");
    totals.id = "fpTxTotals";
    body.appendChild(totals);

    var holder = UI.el("div");
    body.appendChild(holder);

    function apply() {
      var r = UI.currentRange();
      var q = {
        type: filters.type, account_id: filters.account_id, category_id: filters.category_id,
        q: filters.q, sort: filters.sort, dir: filters.dir, limit: UI.state.limit,
      };
      if (filters.from) q.from = filters.from;
      if (filters.to) q.to = filters.to;
      if (UI.state.rangeKey !== "all") {
        if (!filters.from) q.from = r.start;
        if (!filters.to) q.to = r.end;
      }
      var minRaw = W.toLatinDigits(filters.min || "").replace(/[,٬\s]/g, "");
      var maxRaw = W.toLatinDigits(filters.max || "").replace(/[,٬\s]/g, "");
      if (minRaw !== "" && Number(minRaw) >= 0) q.min = Math.round(Number(minRaw) * TOMAN);
      if (maxRaw !== "" && Number(maxRaw) >= 0) q.max = Math.round(Number(maxRaw) * TOMAN);

      var rows = core().listTransactions(q);
      var sum = { income: 0, expense: 0, investment: 0, transfer: 0 };
      rows.forEach(function (t) { if (sum[t.type] !== undefined) sum[t.type] += t.amount_rial; });

      totals.innerHTML = "";
      totals.appendChild(tagTotal("درآمد", UI.money(sum.income), "fp-up"));
      totals.appendChild(tagTotal("هزینه", UI.money(sum.expense), "fp-down"));
      totals.appendChild(tagTotal("سرمایه‌گذاری", UI.money(sum.investment), "fp-neutral"));
      totals.appendChild(tagTotal("تعداد", UI.num(rows.length), "fp-neutral"));

      UI.el("div", "");
      holder.innerHTML = "";
      if (!rows.length) {
        holder.appendChild(UI.empty("تراکنشی با این فیلترها پیدا نشد."));
        return;
      }
      var tableRows = rows.map(function (t) {
        var dateCell = UI.el("div");
        dateCell.appendChild(UI.el("div", "", UI.jalali(t.datetime, false)));
        dateCell.appendChild(UI.el("div", "fp-tx-note", UI.jalali(t.datetime).split(" - ")[1] || ""));
        var titleCell = UI.el("div");
        titleCell.appendChild(UI.el("div", "fp-tx-title", t.title || t.type_fa));
        if (t.note) titleCell.appendChild(UI.el("div", "fp-tx-note", t.note));
        if (t.tags && t.tags.length) {
          var tw = UI.el("div");
          t.tags.forEach(function (x) { tw.appendChild(UI.tagChip(x)); });
          titleCell.appendChild(tw);
        }
        var accText = t.type === "transfer"
          ? (t.account_name + " ← " + (t.to_account_name || "—"))
          : t.account_name;
        var acts = UI.el("div", "fp-row-actions");
        if (t.receipt) {
          acts.appendChild(UI.iconBtn("📎", "مشاهدهٔ رسید", function () { viewReceipt(t.receipt); }));
        }
        acts.appendChild(UI.iconBtn("✏️", "ویرایش", function () {
          if (t.type === "transfer") openTransferModal(t);
          else openTxModal(t);
        }));
        acts.appendChild(UI.iconBtn("🗑", "حذف", function () { removeTx(t); }));
        return [dateCell, typeBadge(t.type), titleCell, catNode(t.category), accText, amountNode(t), acts];
      });
      holder.appendChild(UI.table(
        ["تاریخ", "نوع", "عنوان", "دسته", "حساب", "مبلغ (" + UI.unit() + ")", "عملیات"],
        tableRows
      ));
      if (rows.length >= UI.state.limit) {
        holder.appendChild(UI.btn("نمایش بیشتر", "", function () {
          UI.state.limit += 60;
          apply();
        }));
      }
    }
    apply();
  }

  function tagTotal(label, value, cls) {
    var w = UI.el("span");
    w.appendChild(document.createTextNode(label + ": "));
    w.appendChild(UI.el("b", cls, value));
    return w;
  }

  /* ------------------------------------------------------- حذف/رسید ---- */

  async function removeTx(t) {
    var ok = await Dlg.confirm("تراکنش «" + (t.title || t.type_fa) + "» حذف شود؟\nموجودی حساب‌ها و گزارش‌ها خودکار به‌روز می‌شوند.", "حذف تراکنش");
    if (!ok) return;
    core().deleteTransaction(t.id);
    UI.toast("🗑", "حذف شد", "تراکنش حذف و موجودی‌ها به‌روز شد.", "#C62828");
    UI.afterChange();
  }

  function viewReceipt(dataUrl) {
    var img = document.createElement("img");
    img.src = dataUrl;
    img.style.maxWidth = "100%";
    img.style.borderRadius = "12px";
    UI.modal({ title: "رسید / فاکتور", body: img, wide: true });
  }

  /* -------------------------------------------------- فرم تراکنش ---- */

  function openTxModal(tx) {
    var editing = !!tx;
    var body = UI.el("div", "fp-form two");

    var typeSel = UI.selectFrom([
      { value: "income", label: "درآمد" },
      { value: "expense", label: "هزینه" },
      { value: "investment", label: "سرمایه‌گذاری" },
    ], tx ? tx.type : "expense");
    body.appendChild(UI.field("نوع تراکنش", typeSel));

    var titleInp = UI.input({ value: tx ? tx.title : "", placeholder: "مثلاً: خرید کتاب، پول تو جیبی…" });
    body.appendChild(UI.field("عنوان", titleInp));

    // ارز تراکنش (پشتیبانی چندارزی)
    var txCurrency = tx && tx.currency ? tx.currency : "IRR";
    var curSel = UI.selectFrom(UI.currencyOptions(), txCurrency);
    var initAmount = tx ? (txCurrency !== "IRR" && tx.amount_fx !== null && tx.amount_fx !== undefined ? tx.amount_fx * 10 : tx.amount_rial) : null;
    var amt = UI.amountInput(initAmount);
    var amtLabel = UI.el("label", "fp-label", txCurrency === "IRR" ? "مبلغ (تومان)" : "مبلغ (" + txCurrency + ")");
    var amtRow = UI.el("div", "fp-row");
    amtRow.appendChild(amtLabel);
    amtRow.appendChild(amt.node);
    var amtHelp = UI.el("div", "fp-help", "");
    amtRow.appendChild(amtHelp);
    function syncCur() {
      var cv = curSel.value || "IRR";
      amtLabel.textContent = cv === "IRR" ? "مبلغ (تومان)" : "مبلغ (" + cv + ")";
      if (cv === "IRR") { amtHelp.textContent = "با انتخاب ارز خارجی، مبلغ با نرخ امروز tgju به ریال تبدیل و ذخیره می‌شود."; return; }
      var r = core().liveRate ? core().liveRate(cv) : 0;
      amtHelp.textContent = r
        ? "نرخ امروز tgju: هر " + cv + " = " + UI.money(r) + " (خودکار)"
        : "نرخ این ارز هنوز از tgju دریافت نشده است؛ چند لحظه صبر کنید.";
    }
    curSel.addEventListener("change", syncCur);
    syncCur();
    if (window.FxLive && !window.FxLive.hasRates()) window.FxLive.refresh(false).then(syncCur);
    body.appendChild(UI.field("ارز تراکنش", curSel));
    body.appendChild(amtRow);

    var dateEdit = UI.dateInput(tx ? tx.datetime : null);
    body.appendChild(UI.field("تاریخ و ساعت", dateEdit));

    var catWrap = UI.el("div");
    var catSel = null;
    function fillCats(selected) {
      catWrap.innerHTML = "";
      var kind = typeSel.value === "income" ? "income" : "expense";
      catSel = UI.selectFrom(UI.categoryOptions(kind, false), selected !== undefined ? selected : (tx ? tx.category_id : ""));
      catWrap.appendChild(catSel);
    }
    fillCats();
    typeSel.addEventListener("change", function () { fillCats(""); });
    body.appendChild(UI.field("دسته‌بندی", catWrap));

    var accSel = UI.selectFrom(UI.accountOptions(false), tx ? tx.account_id : "");
    body.appendChild(UI.field("حساب", accSel));

    // برچسب‌ها با پیشنهاد از برچسب‌های قبلی
    var dl = document.createElement("datalist");
    dl.id = "fpTagsList";
    var seen = {};
    core().listTransactions({ limit: 400 }).forEach(function (t) {
      (t.tags || []).forEach(function (x) { seen[x] = true; });
    });
    Object.keys(seen).slice(0, 40).forEach(function (x) {
      var o = document.createElement("option");
      o.value = x;
      dl.appendChild(o);
    });
    document.body.appendChild(dl);
    var tagsInp = UI.input({
      value: tx && tx.tags ? tx.tags.join("، ") : "",
      placeholder: "با ویرگول جدا کنید: مدرسه، هدیه",
      list: "fpTagsList",
    });
    body.appendChild(UI.field("برچسب‌ها", tagsInp, "با «،» یا «,» جدا کنید."));

    var noteInp = UI.textarea({ value: tx ? tx.note : "", placeholder: "توضیح اختیاری…" });
    var noteRow = UI.field("یادداشت", noteInp);
    noteRow.classList.add("span2");
    body.appendChild(noteRow);

    // رسید
    var receiptData = tx ? tx.receipt : null;
    var receiptBox = UI.el("div", "fp-receipt-preview");
    var fileInp = document.createElement("input");
    fileInp.type = "file";
    fileInp.accept = "image/*";
    fileInp.className = "fp-file";
    function drawReceipt() {
      receiptBox.innerHTML = "";
      if (receiptData) {
        var img = document.createElement("img");
        img.src = receiptData;
        img.alt = "رسید";
        receiptBox.appendChild(img);
        receiptBox.appendChild(UI.btn("حذف رسید", "danger small", function () {
          receiptData = null;
          drawReceipt();
        }));
      } else {
        receiptBox.appendChild(fileInp);
        receiptBox.appendChild(UI.el("span", "fp-help", "تصویر رسید یا فاکتور (اختیاری)."));
      }
    }
    fileInp.addEventListener("change", function () {
      var f = fileInp.files && fileInp.files[0];
      if (!f) return;
      compressImage(f, function (dataUrl) {
        receiptData = dataUrl;
        drawReceipt();
      });
    });
    drawReceipt();
    var recRow = UI.field("رسید / فاکتور", receiptBox);
    recRow.classList.add("span2");
    body.appendChild(recRow);

    // تکرارشونده
    var repCheck = UI.check("این تراکنش تکرار می‌شود", false);
    var freqSel = UI.selectFrom([
      { value: "daily", label: "روزانه" },
      { value: "weekly", label: "هفتگی" },
      { value: "monthly", label: "ماهانه" },
      { value: "yearly", label: "سالانه" },
    ], "monthly");
    var modeSel = UI.selectFrom([
      { value: "auto", label: "ثبت خودکار" },
      { value: "manual", label: "با تأیید من" },
    ], "manual");
    var repWrap = UI.el("div", "fp-form two");
    repWrap.appendChild(UI.field("تکرار", freqSel));
    repWrap.appendChild(UI.field("نحوهٔ ثبت", modeSel, "قاعده از دورهٔ بعد فعال می‌شود."));
    repWrap.style.display = "none";
    repCheck.input.addEventListener("change", function () {
      repWrap.style.display = repCheck.input.checked ? "grid" : "none";
    });

    var repBox = UI.el("div", "");
    repBox.classList.add("span2");
    repBox.appendChild(repCheck.node);
    repBox.appendChild(repWrap);
    if (!editing) body.appendChild(repBox);

    var foot = UI.el("div", "fp-inline");
    var saveBtn = UI.btn(editing ? "💾 ذخیرهٔ تغییرات" : "✅ ثبت", "primary");
    foot.appendChild(saveBtn);
    foot.appendChild(UI.btn("انصراف", "ghost", function () { m.close(); }));

    var m = UI.modal({ title: editing ? "ویرایش تراکنش" : "ثبت تراکنش", body: body, foot: foot });

    saveBtn.addEventListener("click", function () {
      var currency = curSel.value || "IRR";
      var amount, amountFx = null;
      if (currency === "IRR") {
        amount = amt.rial();
      } else {
        var fxVal = amt.toman();
        if (!(fxVal > 0)) { Dlg.warn("مبلغ را وارد کنید (بزرگ‌تر از صفر)."); return; }
        try { amount = core().fxToRial(fxVal, currency); } catch (e) { Dlg.warn(e.message || String(e)); return; }
        amountFx = fxVal;
      }
      if (!(amount > 0)) { Dlg.warn("مبلغ را وارد کنید (بزرگ‌تر از صفر)."); return; }
      var title = titleInp.value.trim();
      var dt = dateEdit.toIso() || core().nowIso();
      var tags = tagsInp.value.split(/[،,]/).map(function (s) { return s.trim(); }).filter(Boolean);
      var payload = {
        type: typeSel.value,
        title: title,
        amount_rial: amount,
        currency: currency,
        amount_fx: amountFx,
        datetime: dt,
        category_id: catSel.value ? Number(catSel.value) : null,
        account_id: accSel.value ? Number(accSel.value) : null,
        tags: tags,
        note: noteInp.value.trim(),
        receipt: receiptData,
      };
      try {
        var txId;
        if (editing) { core().updateTransaction(tx.id, payload); txId = tx.id; }
        else { txId = core().addTransaction(payload); }
        if (!editing && repCheck.input.checked) {
          var next = addFreq(dt, freqSel.value, 1);
          core().addRecurring({
            type: typeSel.value, title: payload.title || "تراکنش تکرارشونده",
            amount_rial: amount, account_id: payload.account_id, category_id: payload.category_id,
            note: payload.note, freq: freqSel.value,
            start_date: core().dayOf(next.toISOString ? next.toISOString() : core().nowIso()),
            mode: modeSel.value,
          });
        }
        void txId;
      } catch (e) {
        Dlg.warn(e.message || String(e));
        return;
      }
      m.close();
      if (dl.parentNode) dl.parentNode.removeChild(dl);
      UI.toast("✅", editing ? "ویرایش شد" : "ثبت شد", "تراکنش با موفقیت ذخیره شد.");
      UI.afterChange();
    });
  }

  /* ------------------------------------------------- فرم ثبت سریع ---- */

  function quickAdd(prefill) {
    prefill = prefill || {};
    var body = UI.el("div", "fp-form two");
    var typeSel = UI.selectFrom([
      { value: "expense", label: "هزینه" },
      { value: "income", label: "درآمد" },
      { value: "investment", label: "سرمایه‌گذاری" },
    ], prefill.type || "expense");
    var amt = UI.amountInput(prefill.amount_rial || null);
    var titleInp = UI.input({ value: prefill.title || "", placeholder: "بابت چه چیزی؟" });
    var catWrap = UI.el("div");
    var catSel = null;
    function fillCats(selected) {
      catWrap.innerHTML = "";
      var kind = typeSel.value === "income" ? "income" : "expense";
      catSel = UI.selectFrom(UI.categoryOptions(kind, false), selected || "");
      catWrap.appendChild(catSel);
    }
    fillCats(prefill.category_id || "");
    typeSel.addEventListener("change", function () { fillCats(""); });
    var accSel = UI.selectFrom(UI.accountOptions(false), prefill.account_id || "");

    body.appendChild(UI.field("نوع", typeSel));
    body.appendChild(UI.field("مبلغ (تومان)", amt.node));
    body.appendChild(UI.field("عنوان", titleInp));
    body.appendChild(UI.field("دسته", catWrap));
    body.appendChild(UI.field("حساب", accSel));

    var foot = UI.el("div", "fp-inline");
    var saveBtn = UI.btn("✅ ثبت", "primary");
    foot.appendChild(saveBtn);
    foot.appendChild(UI.btn("فرم کامل…", "", function () {
      m.close();
      openTxModal(null);
    }));
    var m = UI.modal({ title: "⚡ ثبت سریع تراکنش", body: body, foot: foot });

    function save() {
      var amount = amt.rial();
      if (!(amount > 0)) { Dlg.warn("مبلغ را وارد کنید."); return; }
      try {
        core().addTransaction({
          type: typeSel.value,
          title: titleInp.value.trim(),
          amount_rial: amount,
          datetime: core().nowIso(),
          category_id: catSel.value ? Number(catSel.value) : null,
          account_id: accSel.value ? Number(accSel.value) : null,
        });
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("⚡", "ثبت شد", "تراکنش سریع ذخیره شد.", "#039FB8");
      UI.afterChange();
    }
    saveBtn.addEventListener("click", save);
    body.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); }
    });
  }

  /* ---------------------------------------------------- فرم انتقال ---- */

  function openTransferModal(tx) {
    var body = UI.el("div", "fp-form two");
    var fromSel = UI.selectFrom(UI.accountOptions(false), tx ? tx.account_id : "");
    var toSel = UI.selectFrom(UI.accountOptions(false), tx ? tx.to_account_id : "");
    var amt = UI.amountInput(tx ? tx.amount_rial : null);
    var dateEdit = UI.dateInput(tx ? tx.datetime : null);
    var noteInp = UI.input({ value: tx ? tx.note : "", placeholder: "توضیح اختیاری…" });

    body.appendChild(UI.field("از حساب", fromSel));
    body.appendChild(UI.field("به حساب", toSel));
    body.appendChild(UI.field("مبلغ (تومان)", amt.node));
    body.appendChild(UI.field("تاریخ", dateEdit));
    var nr = UI.field("یادداشت", noteInp);
    nr.classList.add("span2");
    body.appendChild(nr);

    var note = UI.el("div", "fp-help", "انتقال بین حساب‌ها درآمد یا هزینه محسوب نمی‌شود و فقط موجودی دو حساب را تغییر می‌دهد.");
    note.classList.add("span2");
    body.appendChild(note);

    var foot = UI.el("div", "fp-inline");
    var saveBtn = UI.btn(tx ? "💾 ذخیره" : "✅ انتقال", "primary");
    foot.appendChild(saveBtn);
    foot.appendChild(UI.btn("انصراف", "ghost", function () { m.close(); }));
    var m = UI.modal({ title: tx ? "ویرایش انتقال" : "انتقال وجه بین حساب‌ها", body: body, foot: foot });

    saveBtn.addEventListener("click", function () {
      var amount = amt.rial();
      if (!(amount > 0)) { Dlg.warn("مبلغ را وارد کنید."); return; }
      if (!fromSel.value || !toSel.value) { Dlg.warn("حساب مبدأ و مقصد را انتخاب کنید."); return; }
      if (fromSel.value === toSel.value) { Dlg.warn("حساب مبدأ و مقصد یکی است."); return; }
      try {
        var dt = dateEdit.toIso() || core().nowIso();
        if (tx) {
          core().updateTransaction(tx.id, {
            type: "transfer", amount_rial: amount, account_id: Number(fromSel.value),
            to_account_id: Number(toSel.value), datetime: dt, note: noteInp.value.trim(),
            title: "انتقال بین حساب‌ها",
          });
        } else {
          core().addTransfer(fromSel.value, toSel.value, amount, dt, noteInp.value.trim());
        }
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🔄", "انتقال انجام شد", "موجودی حساب‌ها به‌روز شد.");
      UI.afterChange();
    });
  }

  /* --------------------------------------------------- فرم گروهی ---- */

  function groupAdd() {
    var body = UI.el("div");
    body.appendChild(UI.el("div", "fp-help", "چند تراکنش را با هم ثبت کن. تاریخ همه، امروز ثبت می‌شود."));
    var list = UI.el("div");
    list.style.marginTop = "10px";
    body.appendChild(list);

    var rows = [];
    function addRow() {
      var row = UI.el("div", "fp-grow");
      row.style.marginBottom = "8px";
      var t = UI.selectFrom([
        { value: "expense", label: "هزینه" },
        { value: "income", label: "درآمد" },
        { value: "investment", label: "سرمایه‌گذاری" },
      ], "expense");
      var title = UI.input({ placeholder: "عنوان" });
      var amount = UI.input({ placeholder: "مبلغ تومان", dir: "ltr", inputMode: "numeric" });
      amount.className = "fp-input fp-gamount";
      var del = UI.iconBtn("✕", "حذف ردیف", function () {
        var i = rows.indexOf(obj);
        if (i >= 0) rows.splice(i, 1);
        row.remove();
      });
      var obj = { type: t, title: title, amount: amount, row: row };
      row.appendChild(t);
      row.appendChild(title);
      row.appendChild(amount);
      row.appendChild(del);
      rows.push(obj);
      list.appendChild(row);
    }
    addRow();

    body.appendChild(UI.btn("➕ افزودن ردیف", "small", addRow));

    var foot = UI.el("div", "fp-inline");
    var saveBtn = UI.btn("✅ ثبت همه", "primary");
    foot.appendChild(saveBtn);
    foot.appendChild(UI.btn("انصراف", "ghost", function () { m.close(); }));
    var m = UI.modal({ title: "🧾 ثبت گروهی تراکنش‌ها", body: body, foot: foot, wide: true });

    saveBtn.addEventListener("click", function () {
      var added = 0, errors = [];
      rows.forEach(function (r, i) {
        var raw = W.toLatinDigits(r.amount.value).replace(/[,٬\s]/g, "");
        var toman = Number(raw);
        if (!toman || toman <= 0) { if (r.title.value.trim()) errors.push("ردیف " + (i + 1) + ": مبلغ نامعتبر"); return; }
        try {
          core().addTransaction({
            type: r.type.value,
            title: r.title.value.trim() || "تراکنش گروهی",
            amount_rial: Math.round(toman * TOMAN),
            datetime: core().nowIso(),
          });
          added += 1;
        } catch (e) { errors.push("ردیف " + (i + 1) + ": " + e.message); }
      });
      if (!added) { Dlg.warn(errors.length ? errors.join("\n") : "هیچ ردیف معتبری وجود ندارد."); return; }
      m.close();
      UI.toast("✅", "ثبت گروهی", UI.num(added) + " تراکنش ثبت شد." + (errors.length ? " (" + errors.length + " ردیف رد شد)" : ""));
      UI.afterChange();
    });
  }

  /* --------------------------------------------------- ورودی صوتی ---- */

  function voiceAdd() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      Dlg.warn("مرورگر شما از ورودی صوتی پشتیبانی نمی‌کند. از Chrome یا Edge استفاده کنید یا تراکنش را دستی ثبت کنید.");
      return;
    }
    var rec = new SR();
    rec.lang = "fa-IR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    var t = UI.toast("🎙️", " گوش می‌دهم…", "مثلاً بگو: «پنج هزار تومان خرید نان»", "#039FB8", 9000);
    rec.onresult = function (e) {
      if (t) t.close();
      var text = e.results[0][0].transcript || "";
      var parsed = parseVoice(text);
      quickAdd(parsed);
      UI.toast("🎙️", "شنیده شد", text + (parsed.amount_rial ? " • مبلغ تخمینی: " + UI.money(parsed.amount_rial) : " • مبلغ را خودت وارد کن"), "#039FB8", 8000);
    };
    rec.onerror = function () {
      if (t) t.close();
      Dlg.warn("ورودی صوتی ناموفق بود. دوباره تلاش کن یا دستی ثبت کن.");
    };
    rec.onend = function () { if (t) t.close(); };
    try { rec.start(); } catch (e) { if (t) t.close(); Dlg.warn("شروع ضبط ممکن نشد."); }
  }

  function parseVoice(text) {
    var s = String(text || "");
    var latin = s.replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); });
    var out = { title: s.trim(), type: "expense", amount_rial: null };
    if (/(گرفتم|دریافت|حقوق|درآمد|هدیه|فروختم|پول تو جیبی)/.test(s)) out.type = "income";
    if (/(سرمایه|پس‌انداز|پس انداز)/.test(s)) out.type = "investment";
    var m = latin.match(/(\d+(?:[.,]\d+)?)\s*(هزار|میلیون|میلیارد)?/);
    if (m) {
      var v = Number(String(m[1]).replace(/,/g, ""));
      var mult = m[2] === "هزار" ? 1000 : m[2] === "میلیون" ? 1000000 : m[2] === "میلیارد" ? 1000000000 : 1;
      v = v * mult;
      if (/ریال/.test(s)) out.amount_rial = Math.round(v);
      else out.amount_rial = Math.round(v * TOMAN);
    }
    // حذف عدد و واحدها از عنوان
    out.title = s.replace(/[۰-۹0-9.,٬]+/g, " ")
      .replace(/(هزار|میلیون|میلیارد|تومان|ریال)/g, " ")
      .replace(/\s+/g, " ").trim();
    return out;
  }

  /* ------------------------------------------------------ فشرده‌سازی ---- */

  function compressImage(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 900;
        var w = img.width, h = img.height;
        if (w > max || h > max) {
          var k = Math.min(max / w, max / h);
          w = Math.round(w * k); h = Math.round(h * k);
        }
        var cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        var dataUrl;
        try { dataUrl = cv.toDataURL("image/jpeg", 0.72); }
        catch (e) { dataUrl = reader.result; }
        if (dataUrl.length > 900000) {
          Dlg.warn("تصویر حتی پس از فشرده‌سازی بزرگ است؛ تصویر کوچک‌تری انتخاب کنید.");
          return;
        }
        cb(dataUrl);
      };
      img.onerror = function () { Dlg.warn("تصویر خوانده نشد."); };
      img.src = reader.result;
    };
    reader.onerror = function () { Dlg.warn("فایل خوانده نشد."); };
    reader.readAsDataURL(file);
  }

  /* --------------------------------------------------------- خروجی ---- */

  function exportExcel() {
    if (!window.ReportKit) { Dlg.warn("ماژول گزارش بارگذاری نشده است."); return; }
    try {
      ReportKit.finance.excel();
      UI.toast("📊", "فایل اکسل ساخته شد", "گزارش کامل با چند برگهٔ رنگی دانلود شد.");
    } catch (e) {
      Dlg.warn("تهیهٔ فایل اکسل ناموفق بود:\n" + (e.message || e));
    }
  }

  function printFinance() {
    if (!window.ReportKit) { Dlg.warn("ماژول گزارش بارگذاری نشده است."); return; }
    try {
      ReportKit.finance.pdf().then(function () {
        UI.toast("📄", "گزارش PDF آماده شد", "در پنجرهٔ چاپ، مقصد را «ذخیره به‌صورت PDF» بگذار.");
      });
    } catch (e) {
      Dlg.warn("تهیهٔ گزارش PDF ناموفق بود:\n" + (e.message || e));
    }
  }

  /* ------------------------------------------------------- راه‌اندازی ---- */

  function init(pane, onDataChanged) {
    UI.mount(pane, onDataChanged);
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "i" || e.key === "I")) {
        var shell = document.getElementById("financeApp");
        if (shell && shell.classList.contains("visible")) {
          e.preventDefault();
          quickAdd();
        }
      }
    });
  }

  function refresh() { UI.refresh(); }

  window.TabFinance = { init: init, refresh: refresh };

  UI.actions.quickAdd = function () { quickAdd(); };
  UI.actions.transfer = function () { openTransferModal(null); };
  UI.actions.group = groupAdd;
  UI.actions.voice = voiceAdd;

  UI.register({
    dashboard: renderDashboard,
    transactions: renderTransactions,
  });

  // در دسترس برای بخش گزارش‌ها
  UI.openTxModal = openTxModal;
  UI.quickAdd = quickAdd;
  UI.openTransferModal = openTransferModal;
  UI.progressBar = progressBar;
  UI.printFinance = printFinance;
  UI.exportFinanceExcel = exportExcel;
  UI.compressImage = compressImage;
})();
