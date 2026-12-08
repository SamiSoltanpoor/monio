/* -*- coding: utf-8 -*-
 * report_domains.js — گزارش‌های Excel و PDF برای «مدیریت خرج و درآمد» و «مدیریت پرتفوی»
 * (از report_xlsx.js و report_pdf.js استفاده می‌کند)
 */
(function (global) {
  "use strict";

  function fa(v) { return global.TextFmt ? TextFmt.faDigits(String(v)) : String(v); }
  function grp(n) { return fa(global.TextFmt ? TextFmt.fmtMoney(Math.round(Number(n) || 0)) : Math.round(n)); }
  function stampName(prefix) {
    var j = Jalali.jalaliNow(), d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    return prefix + "-" + j.jy + p(j.jm) + p(j.jd) + "-" + p(d.getHours()) + p(d.getMinutes());
  }
  function today() { return fa(Jalali.formatJalali(new Date().toISOString(), false)); }
  function nowFull() { return fa(Jalali.formatJalali(new Date().toISOString(), true)); }
  function jd(v) {
    if (!v) return "—";
    try { return fa(Jalali.formatJalali(v, false)); } catch (e) { return "—"; }
  }
  var X = function () { return global.ReportXlsx; };
  var CLR = function () { return global.ReportXlsx.COLORS; };

  /* ================================================================ مالی ==== */
  var Fin = (function () {
    function C() { return global.FinanceCore; }
    function UI() { return global.FinanceUI; }

    function collect() {
      var c = C(), ui = UI();
      var r = ui.currentRange();
      var div = ui.unit() === "ریال" ? 1 : 10;
      var s = c.summarize(r);
      var d = {
        r: r, div: div, unit: ui.unit(), s: s, cmp: c.compareWithPrevious(r),
        expense: c.categoryBreakdown(r, "expense"), income: c.categoryBreakdown(r, "income"),
        series: c.cashflowSeries(r),
        accounts: c.listAccounts(true).map(function (a) { return { a: a, bal: c.accountBalance(a.id) }; }),
        cash: c.totalCash(), assetsTotal: c.totalAssets(), goalsTotal: c.goalSavedTotal(), debts: c.debtTotals(), worth: c.netWorth(),
        budgets: c.listBudgets().map(function (b) { return c.budgetStatus(b); }),
        goals: c.listGoals(), assets: c.listAssets(),
        txs: c.listTransactions({ from: r.start, to: r.end, sort: "datetime", dir: "desc" }),
        fx: c.getFx()
      };
      return d;
    }
    function u(d, rial) { return Math.round((Number(rial) || 0) / d.div); }
    function money(d, rial) { return grp(rial / d.div); }
    function pctTxt(p) { return (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + fa(Math.abs(p).toFixed(0)) + "٪ نسبت به دورهٔ قبل"; }
    function rangeText(d) { return d.r.label + " • " + jd(d.r.start + "T00:00:00") + " تا " + jd(d.r.end + "T00:00:00"); }
    function typeFa(t) { return C().TYPE_FA[t] || t; }
    function txTone(t) { return t === "income" ? "pos" : (t === "transfer" ? "muted" : "neg"); }
    function accountText(t) { return t.account_name + (t.type === "transfer" && t.to_account_name ? " ← " + t.to_account_name : ""); }

    /* ------------------------------------------------------------ Excel ---- */
    function excel() {
      var d = collect(), c = C(), K = CLR();
      var wb = X().workbook({ title: "گزارش مالی مونیو" });
      var unit = d.unit;

      /* --- ۱) خلاصه --- */
      var sh = wb.sheet("خلاصه", { cols: [26, 18, 18, 18, 18, 18], tab: K.red, span: 6, footer: "مونیو — گزارش مالی" });
      sh.banner("مونیو — گزارش خرج و درآمد", rangeText(d), 6);
      sh.meta("تاریخ تهیه: " + nowFull() + "   •   مبالغ به " + unit + "   •   تعداد تراکنش: " + fa(d.s.count), 6);
      sh.gap();
      sh.kpis([
        { label: "درآمد", value: u(d, d.s.income), tone: "good", note: pctTxt(d.cmp.incomePct) },
        { label: "هزینه", value: u(d, d.s.expense), tone: "bad", note: pctTxt(d.cmp.expensePct) },
        { label: "سرمایه‌گذاری", value: u(d, d.s.investment), tone: "info" },
        { label: "تراز دوره", value: u(d, d.s.net), tone: d.s.net >= 0 ? "brand" : "warn", note: d.s.net >= 0 ? "مثبت — خوب پیش می‌روی" : "منفی — مراقب خرج باش" }
      ], 6);
      sh.gap();
      sh.kpis([
        { label: "خالص دارایی", value: u(d, d.worth), tone: "brand" },
        { label: "موجودی نقد", value: u(d, d.cash), tone: "info" },
        { label: "ارزش دارایی‌ها", value: u(d, d.assetsTotal), tone: "good" },
        { label: "بدهی‌ها", value: u(d, d.debts.debt), tone: "bad" }
      ], 6);

      sh.section("هزینه بر اساس دسته", 6);
      if (d.expense.rows.length) {
        sh.table(["دسته", "مبلغ (" + unit + ")", "سهم از کل"],
          d.expense.rows.map(function (x) { return [x.name, u(d, x.total), { v: Math.round(x.pct * 10) / 10 }]; }),
          { formats: ["text", "money", "pct"], totals: [1], bars: { 1: "D26707", 2: "A20222" } });
      } else sh.note("در این بازه هزینه‌ای ثبت نشده است.", 6);

      sh.section("درآمد بر اساس دسته", 6, K.green);
      if (d.income.rows.length) {
        sh.table(["دسته", "مبلغ (" + unit + ")", "سهم از کل"],
          d.income.rows.map(function (x) { return [x.name, u(d, x.total), { v: Math.round(x.pct * 10) / 10 }]; }),
          { formats: ["text", "money", "pct"], totals: [1], bars: { 1: "7BB76D" } });
      } else sh.note("در این بازه درآمدی ثبت نشده است.", 6);

      sh.section("حساب‌ها", 6, "05758A");
      sh.table(["حساب", "نوع", "موجودی (" + unit + ")", "وضعیت"],
        d.accounts.map(function (x) {
          return [x.a.name, c.ACCOUNT_FA[x.a.type] || x.a.type, { v: u(d, x.bal), tone: x.bal < 0 ? "neg" : null }, x.a.closed_at ? { v: "بسته", tone: "muted" } : "فعال"];
        }),
        { formats: ["text", "center", "money", "center"], totals: [2] });

      /* --- ۲) تراکنش‌ها --- */
      var s2 = wb.sheet("تراکنش‌ها", { cols: [14, 13, 30, 18, 22, 18, 22], tab: K.orange, landscape: true, span: 7, footer: "مونیو — تراکنش‌ها" });
      s2.banner("تراکنش‌ها", rangeText(d), 7);
      s2.meta("مبالغ به " + unit + " • برای جست‌وجو و فیلتر از دکمهٔ فیلتر سرستون‌ها استفاده کن", 7);
      s2.gap();
      s2.table(["تاریخ", "نوع", "عنوان", "دسته", "حساب", "مبلغ (" + unit + ")", "برچسب‌ها"],
        d.txs.map(function (t) {
          return [
            jd(t.datetime), { v: typeFa(t.type), tone: txTone(t.type) }, t.title || "", t.category ? t.category.name : "—",
            accountText(t), { v: u(d, t.amount_rial), tone: txTone(t.type) }, (t.tags || []).join("، ")
          ];
        }),
        { formats: ["center", "center", "text", "text", "text", "money", "text"], filter: true, freezeBelowHeader: true });

      /* --- ۳) بودجه و اهداف --- */
      var s3 = wb.sheet("بودجه و اهداف", { cols: [26, 14, 18, 18, 18, 14], tab: K.green, span: 6, footer: "مونیو — بودجه و اهداف" });
      s3.banner("بودجه و اهداف پس‌انداز", "وضعیت در تاریخ " + today(), 6);
      s3.section("بودجه‌ها", 6);
      if (d.budgets.length) {
        s3.table(["عنوان", "دوره", "سقف (" + unit + ")", "مصرف (" + unit + ")", "باقی‌مانده (" + unit + ")", "درصد مصرف"],
          d.budgets.map(function (st) {
            return [st.budget.title, c.FREQ_FA[st.budget.period] || st.budget.period, u(d, st.limit), u(d, st.spent),
              { v: u(d, st.remaining), tone: st.over ? "neg" : "pos" }, { v: Math.round(st.pct * 10) / 10 }];
          }),
          { formats: ["text", "center", "money", "money", "money", "pct"], bars: { 5: "D26707" } });
      } else s3.note("هنوز بودجه‌ای تعریف نشده است.", 6);
      s3.section("اهداف پس‌انداز", 6, K.green);
      if (d.goals.length) {
        s3.table(["هدف", "وضعیت", "مبلغ هدف (" + unit + ")", "پس‌انداز (" + unit + ")", "باقی‌مانده (" + unit + ")", "پیشرفت"],
          d.goals.map(function (g) {
            return [g.title, g.completed ? { v: "تکمیل ✓", tone: "pos" } : "در جریان", u(d, g.target_rial), u(d, g.saved_rial),
              u(d, Math.max(0, g.target_rial - g.saved_rial)), { v: Math.round(g.pct * 10) / 10 }];
          }),
          { formats: ["text", "center", "money", "money", "money", "pct"], bars: { 5: "7BB76D" } });
      } else s3.note("هنوز هدفی ثبت نشده است.", 6);

      /* --- ۴) دارایی‌ها و نرخ‌ها --- */
      var s4 = wb.sheet("دارایی‌ها و نرخ‌ها", { cols: [26, 16, 18, 18, 18, 14], tab: "039FB8", span: 6, footer: "مونیو — دارایی‌ها" });
      s4.banner("دارایی‌ها و نرخ بازار", "نرخ‌ها از tgju گرفته شده است", 6);
      s4.section("دارایی‌ها", 6);
      if (d.assets.length) {
        s4.table(["دارایی", "نوع", "قیمت خرید (" + unit + ")", "ارزش روز (" + unit + ")", "سود/زیان (" + unit + ")", "درصد"],
          d.assets.map(function (a) {
            var pl = a.pl_rial;
            return [a.name + (a.link ? "  🔗" : ""), c.ASSET_FA[a.kind] || a.kind, u(d, a.purchase_price_rial), u(d, a.current_value_rial),
              { v: u(d, pl), tone: pl >= 0 ? "pos" : "neg" }, { v: Math.round(a.pl_pct * 10) / 10, tone: pl >= 0 ? "pos" : "neg" }];
          }),
          { formats: ["text", "center", "money", "money", "money", "pct"], totals: [2, 3, 4], bars: { 3: "039FB8" } });
        s4.note("🔗 یعنی ارزش این دارایی خودکار با نرخ بازار tgju به‌روز می‌شود.", 6);
      } else s4.note("هنوز دارایی‌ای ثبت نشده است.", 6);
      s4.section("نرخ‌های بازار (tgju)", 6, K.orange);
      var rates = c.FX_CATALOG.filter(function (it) { return c.liveRate(it.code) > 0; }).map(function (it) {
        var info = (d.fx.info || {})[it.code] || {};
        var pct = info.pct;
        return [it.label, "هر " + it.unit, u(d, c.liveRate(it.code)),
          pct === null || pct === undefined ? "—" : { v: Math.round(pct * 100) / 100, tone: pct >= 0 ? "pos" : "neg" }];
      });
      if (rates.length) {
        s4.table(["نام", "واحد", "نرخ (" + unit + ")", "تغییر روز"], rates, { formats: ["text", "center", "money", "pct"] });
        if (d.fx.live && d.fx.live.at) s4.note("آخرین به‌روزرسانی نرخ‌ها: " + fa(Jalali.formatJalali(d.fx.live.at, true)), 6);
      } else s4.note("نرخ‌ها هنوز دریافت نشده است.", 6);

      wb.download(stampName("monio-finance") + ".xlsx");
    }

    /* -------------------------------------------------------------- PDF ---- */
    function bucketSeries(series, max) {
      if (series.length <= max) return series.map(function (x) { return { label: x.label, a: x.income, b: x.expense }; });
      var size = Math.ceil(series.length / max), out = [];
      for (var i = 0; i < series.length; i += size) {
        var chunk = series.slice(i, i + size), a = 0, b = 0;
        chunk.forEach(function (x) { a += x.income; b += x.expense; });
        out.push({ label: chunk[0].label, a: a, b: b });
      }
      return out;
    }

    function pdfSpec() {
      var d = collect(), c = C(), ui = UI();
      var unit = d.unit;
      var P = global.ReportPdf.PALETTE;
      var blocks = [];

      blocks.push({ type: "kpis", items: [
        { label: "درآمد", value: money(d, d.s.income), sub: pctTxt(d.cmp.incomePct), tone: "good" },
        { label: "هزینه", value: money(d, d.s.expense), sub: pctTxt(d.cmp.expensePct), tone: "bad" },
        { label: "سرمایه‌گذاری", value: money(d, d.s.investment), sub: unit, tone: "info" },
        { label: "تراز دوره", value: money(d, d.s.net), sub: d.s.net >= 0 ? "مثبت — خوب پیش می‌روی" : "منفی — مراقب خرج باش", tone: d.s.net >= 0 ? "brand" : "warn" }
      ] });
      blocks.push({ type: "kpis", items: [
        { label: "خالص دارایی", value: money(d, d.worth), sub: unit, tone: "brand" },
        { label: "موجودی نقد", value: money(d, d.cash), sub: unit, tone: "info" },
        { label: "ارزش دارایی‌ها", value: money(d, d.assetsTotal), sub: unit, tone: "good" },
        { label: "بدهی‌ها", value: money(d, d.debts.debt), sub: unit, tone: "bad" }
      ] });

      blocks.push({ type: "section", title: "روند درآمد و هزینه" });
      blocks.push(d.series.length
        ? { type: "grouped", series: bucketSeries(d.series, 24), labelA: "درآمد", labelB: "هزینه" }
        : { type: "empty", text: "در این بازه تراکنشی ثبت نشده است." });

      blocks.push({ type: "section", title: "هزینه‌ها بر اساس دسته" });
      if (d.expense.rows.length) {
        var top = d.expense.rows.slice(0, 7), rest = d.expense.rows.slice(7);
        var items = top.map(function (x, i) { return { label: x.name, value: x.total, text: money(d, x.total), color: x.color && /^#/.test(x.color) ? x.color : P[i % P.length] }; });
        if (rest.length) items.push({ label: "سایر", value: rest.reduce(function (a, x) { return a + x.total; }, 0), text: money(d, rest.reduce(function (a, x) { return a + x.total; }, 0)), color: "#9E9E9E" });
        blocks.push({ type: "donut", items: items, centerValue: ui.shortMoney(d.expense.total), centerLabel: "کل هزینه", pct: function (p) { return fa(p.toFixed(0)) + "٪"; } });
      } else blocks.push({ type: "empty", text: "هزینه‌ای در این بازه ثبت نشده است." });

      if (d.income.rows.length) {
        blocks.push({ type: "section", title: "درآمد بر اساس دسته", color: "#2B6A0F" });
        var mx = d.income.rows[0].total;
        blocks.push({ type: "bars", items: d.income.rows.slice(0, 6).map(function (x) {
          return { label: x.name, value: x.total, max: mx, text: money(d, x.total) + " " + unit, color: "#7BB76D" };
        }) });
      }

      blocks.push({ type: "section", title: "حساب‌ها", color: "#05758A" });
      blocks.push({ type: "table", headers: ["حساب", "نوع", "موجودی (" + unit + ")", "وضعیت"], align: ["", "c", "n", "c"],
        rows: d.accounts.map(function (x) {
          return [x.a.name, c.ACCOUNT_FA[x.a.type] || x.a.type, { v: money(d, x.bal), tone: x.bal < 0 ? "neg" : "strong" }, x.a.closed_at ? { v: "بسته", tone: "muted" } : "فعال"];
        }),
        total: ["جمع موجودی", "", money(d, d.cash), ""] });

      if (d.budgets.length) {
        blocks.push({ type: "section", title: "بودجه‌ها", color: "#D26707" });
        blocks.push({ type: "bars", items: d.budgets.map(function (st) {
          return { label: st.budget.title, value: st.spent, max: st.limit || 1,
            text: fa(Math.round(st.pct)) + "٪ — " + money(d, st.spent) + " از " + money(d, st.limit),
            color: st.pct >= 100 ? "#C62828" : st.pct >= 80 ? "#D26707" : "#2B6A0F",
            sub: st.over ? "از سقف گذشته است" : "باقی‌مانده: " + money(d, st.remaining) + " " + unit };
        }) });
      }
      if (d.goals.length) {
        blocks.push({ type: "section", title: "اهداف پس‌انداز", color: "#2B6A0F" });
        blocks.push({ type: "bars", items: d.goals.map(function (g) {
          return { label: (g.icon ? g.icon + " " : "") + g.title, value: g.saved_rial, max: g.target_rial || 1,
            text: fa(Math.round(g.pct)) + "٪ — " + money(d, g.saved_rial) + " از " + money(d, g.target_rial),
            color: g.completed ? "#2B6A0F" : "#039FB8", sub: g.completed ? "هدف تکمیل شد 🎉" : "" };
        }) });
      }
      if (d.assets.length) {
        blocks.push({ type: "section", title: "دارایی‌ها", color: "#039FB8" });
        blocks.push({ type: "table", headers: ["دارایی", "نوع", "قیمت خرید", "ارزش روز", "سود/زیان", "درصد"], align: ["", "c", "n", "n", "n", "n"],
          rows: d.assets.map(function (a) {
            var t = a.pl_rial >= 0 ? "pos" : "neg";
            return [a.name + (a.link ? " 🔗" : ""), c.ASSET_FA[a.kind] || a.kind, money(d, a.purchase_price_rial), money(d, a.current_value_rial),
              { v: (a.pl_rial >= 0 ? "+" : "−") + money(d, Math.abs(a.pl_rial)), tone: t }, { v: fa(a.pl_pct.toFixed(1)) + "٪", tone: t }];
          }) });
        blocks.push({ type: "note", text: "🔗 ارزش این دارایی‌ها خودکار با نرخ بازار tgju به‌روز می‌شود. مبالغ به " + unit + "." });
      }

      blocks.push({ type: "pagebreak" });
      blocks.push({ type: "section", title: "تراکنش‌ها" });
      var LIM = 400, txs = d.txs.slice(0, LIM);
      blocks.push(txs.length ? {
        type: "table", headers: ["تاریخ", "نوع", "عنوان", "دسته", "حساب", "مبلغ (" + unit + ")"], align: ["c", "c", "", "", "", "n"],
        rows: txs.map(function (t) {
          return [jd(t.datetime), { v: typeFa(t.type), tone: txTone(t.type) }, t.title || "—", t.category ? t.category.name : "—", accountText(t),
            { v: money(d, t.amount_rial), tone: txTone(t.type) }];
        }),
        more: d.txs.length > LIM ? "فقط " + fa(LIM) + " تراکنش اول نمایش داده شد؛ فهرست کامل در فایل اکسل موجود است." : ""
      } : { type: "empty", text: "تراکنشی در این بازه ثبت نشده است." });

      return {
        brand: "گزارش خرج و درآمد", title: "گزارش مالی " + d.r.label, subtitle: rangeText(d),
        meta: ["تاریخ تهیه: " + nowFull(), "مبالغ به " + unit, "تعداد تراکنش: " + fa(d.s.count)],
        footer: today(), docTitle: stampName("monio-finance"), blocks: blocks
      };
    }

    function pdf() { return global.ReportPdf.print(pdfSpec()); }
    return { excel: excel, pdf: pdf, pdfSpec: pdfSpec };
  })();

  /* ============================================================== پرتفوی ==== */
  var Port = (function () {
    function plTone(v) { return v >= 0 ? "pos" : "neg"; }
    function summary(data) {
      var h = data.holdingsRows || [];
      var cost = 0, value = 0, pl = 0;
      h.forEach(function (x) { cost += x.total_cost || 0; value += x.market_value || 0; pl += x.pl || 0; });
      return { cost: cost, value: value, pl: pl, pct: cost > 0 ? pl / cost * 100 : 0, open: h.filter(function (x) { return x.open_qty > 0; }).length };
    }
    function lots(data) {
      var out = [];
      (data.stocks || []).forEach(function (st) {
        var bl = (data.buys || []).filter(function (b) { return b.stock_name === st.name; });
        var sl = (data.sells || []).filter(function (s) { return s.stock_name === st.name; });
        bl.forEach(function (b) {
          var sold = 0, sp = 0;
          sl.forEach(function (s) { if (s.buy_id === b.id) { sold += s.quantity; sp = s.sell_price; } });
          out.push({ name: st.name, date: b.buy_datetime, unit: Math.round(b.unit_price), qty: b.quantity, sold: sold, left: b.remaining_qty, sell: sp });
        });
      });
      return out;
    }

    function excel(data) {
      var K = CLR(), s = summary(data), wb = X().workbook({ title: "گزارش پرتفوی مونیو" });
      var sh = wb.sheet("خلاصه پرتفوی", { cols: [24, 14, 18, 20, 18, 20, 20, 12], tab: K.red, span: 8, landscape: true, footer: "مونیو — پرتفوی بورس" });
      sh.banner("مونیو — گزارش پرتفوی بورس", "وضعیت سبد سهام در تاریخ " + today(), 8);
      sh.meta("تاریخ تهیه: " + nowFull() + "   •   مبالغ به ریال   •   تعداد سهم‌ها: " + fa((data.holdingsRows || []).length), 8);
      sh.gap();
      sh.kpis([
        { label: "ارزش کل خرید", value: s.cost, tone: "info" },
        { label: "ارزش فعلی بازار", value: s.value, tone: "brand" },
        { label: "سود / زیان", value: s.pl, tone: s.pl >= 0 ? "good" : "bad", note: (s.pl >= 0 ? "▲ " : "▼ ") + fa(Math.abs(s.pct).toFixed(2)) + "٪" },
        { label: "سهم‌های باز", value: s.open, tone: "warn", fmt: "num" }
      ], 8);
      sh.section("وضعیت سهام", 8);
      var rows = data.holdingsRows || [];
      var hdr = ["نام سهم", "وضعیت", "تعداد باز", "ارزش خرید", "قیمت فعلی", "ارزش بازار", "سود/زیان", "درصد"];
      var bodyRows = rows.map(function (h) {
        var pl = h.pl || 0, pct = Number(h.pl_pct) || 0;
        return [h.stock_name, { v: h.status || "", tone: h.status === "باز" ? "pos" : "muted" }, h.open_qty || 0, h.total_cost || 0,
          h.market_price || 0, h.market_value || 0, { v: pl, tone: plTone(pl) }, { v: pct, tone: plTone(pl) }];
      });
      if (rows.length) {
        sh.table(hdr, bodyRows, { formats: ["text", "center", "num", "money", "money", "money", "money", "pct"], totals: [3, 5, 6], bars: { 5: "D26707" } });
      } else sh.note("هنوز سهمی ثبت نشده است.", 8);

      var l = lots(data);
      var s2 = wb.sheet("گردش معاملات", { cols: [24, 14, 18, 14, 14, 14, 18], tab: K.orange, span: 7, landscape: true, footer: "مونیو — گردش معاملات" });
      s2.banner("گردش معاملات", "خریدها و باقی‌ماندهٔ هر خرید", 7);
      s2.gap();
      if (l.length) {
        s2.table(["نام سهم", "تاریخ خرید", "قیمت واحد", "تعداد کل", "فروش رفته", "باقی‌مانده", "قیمت فروش"],
          l.map(function (x) { return [x.name, jd(x.date), x.unit, x.qty, x.sold, { v: x.left, tone: x.left > 0 ? "pos" : "muted" }, x.sell || 0]; }),
          { formats: ["text", "center", "money", "num", "num", "num", "money"], filter: true, freezeBelowHeader: true });
      } else s2.note("معامله‌ای ثبت نشده است.", 7);

      var dv = data.dividends || [];
      var s3 = wb.sheet("سود نقدی", { cols: [24, 14, 16, 20, 18, 20, 26], tab: K.green, span: 7, footer: "مونیو — سود نقدی" });
      s3.banner("سود نقدی تقسیم‌شده", "سود نقدی دریافتی و در انتظار", 7);
      s3.gap();
      if (dv.length) {
        s3.table(["نام سهم", "تاریخ", "سهام واجد شرایط", "مبلغ کل", "سود هر سهم", "مبلغ دریافتی", "توضیحات"],
          dv.map(function (x) {
            var got = x.status === "paid" ? x.total_amount : 0;
            return [x.stock_name, jd(x.dividend_datetime), x.quantity_at_record, x.total_amount, Math.round(x.amount_per_share), { v: got, tone: got ? "pos" : "muted" }, x.note || ""];
          }),
          { formats: ["text", "center", "num", "money", "money", "money", "text"], totals: [3, 5], bars: { 5: "7BB76D" } });
      } else s3.note("سود نقدی‌ای ثبت نشده است.", 7);
      wb.download(stampName("portfolio-monio") + ".xlsx");
    }

    function pdfSpec(data) {
      var s = summary(data), P = global.ReportPdf.PALETTE, rows = data.holdingsRows || [];
      var blocks = [];
      blocks.push({ type: "kpis", items: [
        { label: "ارزش کل خرید", value: grp(s.cost), sub: "ریال", tone: "info" },
        { label: "ارزش فعلی بازار", value: grp(s.value), sub: "ریال", tone: "brand" },
        { label: "سود / زیان", value: (s.pl >= 0 ? "" : "−") + grp(Math.abs(s.pl)), sub: (s.pl >= 0 ? "▲ " : "▼ ") + fa(Math.abs(s.pct).toFixed(2)) + "٪", tone: s.pl >= 0 ? "good" : "bad" },
        { label: "سهم‌های باز", value: fa(s.open), sub: "از " + fa(rows.length) + " سهم", tone: "warn" }
      ] });

      var held = rows.filter(function (h) { return (h.market_value || 0) > 0; }).sort(function (a, b) { return b.market_value - a.market_value; });
      blocks.push({ type: "section", title: "ترکیب پرتفوی و سود/زیان" });
      if (held.length || rows.length) {
        var top = held.slice(0, 8), rest = held.slice(8);
        var items = top.map(function (h, i) { return { label: h.stock_name, value: h.market_value, text: grp(h.market_value), color: P[i % P.length] }; });
        if (rest.length) { var rv = rest.reduce(function (a, h) { return a + h.market_value; }, 0); items.push({ label: "سایر", value: rv, text: grp(rv), color: "#9E9E9E" }); }
        blocks.push({ type: "pair",
          left: items.length ? { type: "donut", items: items, centerValue: fa(held.length), centerLabel: "سهم باز", pct: function (p) { return fa(p.toFixed(0)) + "٪"; } } : { type: "empty", text: "سهم بازی نیست." },
          right: { type: "diverging", items: rows.slice().sort(function (a, b) { return (b.pl || 0) - (a.pl || 0); }).slice(0, 10).map(function (h) {
            return { label: h.stock_name, value: h.pl || 0, text: ((h.pl || 0) >= 0 ? "+" : "−") + grp(Math.abs(h.pl || 0)) };
          }) } });
      } else blocks.push({ type: "empty", text: "هنوز سهمی ثبت نشده است." });

      blocks.push({ type: "section", title: "وضعیت سهام" });
      blocks.push(rows.length ? {
        type: "table", headers: ["نام سهم", "وضعیت", "تعداد باز", "ارزش خرید", "قیمت فعلی", "ارزش بازار", "سود/زیان", "درصد"], align: ["", "c", "n", "n", "n", "n", "n", "n"],
        rows: rows.map(function (h) {
          var pl = h.pl || 0, t = plTone(pl);
          return [h.stock_name, { v: h.status || "", tone: h.status === "باز" ? "pos" : "muted" }, grp(h.open_qty || 0), grp(h.total_cost),
            h.market_price ? grp(h.market_price) : "—", h.market_value ? grp(h.market_value) : "—",
            { v: (pl >= 0 ? "+" : "−") + grp(Math.abs(pl)), tone: t }, { v: fa((Number(h.pl_pct) || 0).toFixed(2)) + "٪", tone: t }];
        }),
        total: ["جمع کل", "", "", grp(s.cost), "", grp(s.value), { v: (s.pl >= 0 ? "+" : "−") + grp(Math.abs(s.pl)), tone: plTone(s.pl) }, fa(s.pct.toFixed(2)) + "٪"]
      } : { type: "empty", text: "هنوز سهمی ثبت نشده است." });

      var dv = data.dividends || [];
      if (dv.length) {
        blocks.push({ type: "section", title: "سود نقدی تقسیم‌شده", color: "#2B6A0F" });
        var tot = dv.reduce(function (a, x) { return a + (x.status === "paid" ? x.total_amount : 0); }, 0);
        blocks.push({ type: "table", headers: ["نام سهم", "تاریخ", "سهام واجد شرایط", "مبلغ کل", "سود هر سهم", "مبلغ دریافتی"], align: ["", "c", "n", "n", "n", "n"],
          rows: dv.map(function (x) {
            var got = x.status === "paid" ? x.total_amount : 0;
            return [x.stock_name, jd(x.dividend_datetime), grp(x.quantity_at_record), grp(x.total_amount), grp(x.amount_per_share), { v: got ? grp(got) : "—", tone: got ? "pos" : "muted" }];
          }),
          total: ["جمع دریافتی", "", "", "", "", grp(tot)] });
      }

      var l = lots(data), LIM = 150;
      if (l.length) {
        blocks.push({ type: "section", title: "گردش معاملات", color: "#D26707" });
        blocks.push({ type: "table", headers: ["نام سهم", "تاریخ خرید", "قیمت واحد", "تعداد کل", "فروش رفته", "باقی‌مانده"], align: ["", "c", "n", "n", "n", "n"],
          rows: l.slice(0, LIM).map(function (x) { return [x.name, jd(x.date), grp(x.unit), grp(x.qty), grp(x.sold), { v: grp(x.left), tone: x.left > 0 ? "pos" : "muted" }]; }),
          more: l.length > LIM ? "فقط " + fa(LIM) + " ردیف اول نمایش داده شد؛ فهرست کامل در فایل اکسل موجود است." : "" });
      }
      blocks.push({ type: "note", text: "مبالغ به ریال است. سود/زیان شامل سود نقدی دریافتی نیز می‌شود." });
      return {
        brand: "گزارش پرتفوی بورس", title: "گزارش جامع پرتفوی بورس", subtitle: "وضعیت سبد سهام در تاریخ " + today(),
        meta: ["تاریخ تهیه: " + nowFull(), "تعداد سهم: " + fa(rows.length), "مبالغ به ریال"],
        footer: today(), docTitle: stampName("portfolio-monio"), blocks: blocks
      };
    }
    function pdf(data) { return global.ReportPdf.print(pdfSpec(data)); }
    return { excel: excel, pdf: pdf, pdfSpec: pdfSpec };
  })();

  global.ReportKit = { finance: Fin, portfolio: Port, stampName: stampName };
})(typeof window !== "undefined" ? window : globalThis);
