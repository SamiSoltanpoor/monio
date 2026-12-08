/* Report exports: .xlsx via XLSX_Lite (mirrors exports/excel_export.py and
   exports/finance_excel.py) and PDF via the print stylesheet. */
"use strict";

const Exports = (() => {

  const APP_TITLE = "مونیو";
  const APP_SUBTITLE = "برنامه مدیریت پرتفوی بورس و هزینه‌ها";
  const PORTFOLIO_TITLE = "مونیو — گزارش جامع پرتفوی بورس";
  const FIN_TITLE = "مونیو — گزارش خرج و درآمد و قلک";

  const jDateStr = (d) => d ? Jalali.formatJalali(d, false) : "—";

  /* مجموع خلاصه از روی ردیف‌های موجودی (holdingsRows) */
  function summaryTotals(data) {
    const hr = data.holdingsRows || [];
    return {
      total_buy_cost: hr.reduce((a, h) => a + (h.total_cost || 0), 0),
      total_market_value: hr.reduce((a, h) => a + (h.market_value || 0), 0),
      total_pl: hr.reduce((a, h) => a + (h.pl || 0), 0),
    };
  }

  const stamp = () => {
    const j = Jalali.jalaliNow();
    const d = new Date();
    const p = (n, l = 2) => String(n).padStart(l, "0");
    return `${j.jy}${p(j.jm)}${p(j.jd)}-${p(d.getHours())}${p(d.getMinutes())}`;
  };

  /* ============================== portfolio Excel ============================== */
  function portfolioExcelFileName() {
    return `portfolio-monio-${stamp()}.xlsx`;
  }

  function exportPortfolioExcel(data, filename) {
    if (window.ReportKit) { ReportKit.portfolio.excel(data); return; }
    const { stocks, buys, sells, dividends } = data;
    const wb = XLSX_Lite.createWorkbook();
    const sh = XLSX_Lite.addSheet(wb, "پرتفوی بورس", { rtl: true, freezeRow: 6, colWidths: [18, 14, 14, 18, 14, 18, 14, 18, 16] });

    XLSX_Lite.addMergedTitle(sh, APP_TITLE, 9);
    XLSX_Lite.addMergedTitle(sh, APP_SUBTITLE, 9);
    XLSX_Lite.addMergedTitle(sh, PORTFOLIO_TITLE, 9);
    XLSX_Lite.appendRow(sh, []); // spacer
    XLSX_Lite.appendRow(sh, [
      { v: "تاریخ گزارش:", bold: true }, { v: jDateStr(new Date()) }, { v: "" },
      { v: "سهام فعال:", bold: true }, { v: stocks.length },
    ]);

    // holdings
    const summary = summaryTotals(data);
    XLSX_Lite.appendRow(sh, [{ v: "خلاصه پرتفوی", bold: true, merge: 9 }]);
    XLSX_Lite.appendRow(sh, [
      { v: "ارزش کل خرید:" }, { v: summary.total_buy_cost, t: "n", merge: 2 },
      { v: "ارزش فعلی:" }, { v: summary.total_market_value, t: "n", merge: 2 },
      { v: "سود/زیان:" }, { v: summary.total_pl, t: "n", merge: 2 },
    ]);
    XLSX_Lite.appendRow(sh, []);

    XLSX_Lite.appendRow(sh, [{ v: "وضعیت سهام", bold: true, merge: 9 }]);
    XLSX_Lite.appendRow(sh, [
      { v: "نام سهام" }, { v: "تعداد" }, { v: "میانگین قیمت خرید" },
      { v: "ارزش خرید" }, { v: "قیمت فعلی" }, { v: "ارزش بازار" },
      { v: "وضعیت" }, { v: "سود/زیان" }, { v: "درصد" },
    ]);
    (data.holdingsRows || []).forEach((h) => {
      XLSX_Lite.appendRow(sh, [
        { v: h.stock_name }, { v: h.total_bought_qty, t: "n" }, { v: h.avg_buy, t: "n" },
        { v: h.total_cost, t: "n" }, { v: h.market_price ?? 0, t: "n" },
        { v: h.market_value ?? 0, t: "n" }, { v: h.status || "" },
        { v: h.pl ?? 0, t: "n" }, { v: h.pl_pct ? `${h.pl_pct}` : "" },
      ]);
    });

    // open lots per stock
    XLSX_Lite.appendRow(sh, []);
    XLSL_openLots(sh, stocks, buys, sells);

    // dividends
    if (dividends && dividends.length) {
      XLSX_Lite.appendRow(sh, []);
      XLSX_Lite.appendRow(sh, [{ v: "سود نقدی تقسیم‌شده", bold: true, merge: 9 }]);
      XLSX_Lite.appendRow(sh, [
        { v: "نام سهام" }, { v: "تاریخ" }, { v: "سهام واجد شرایط" },
        { v: "مبلغ کل پرداختی" }, { v: "سود هر سهم" }, { v: "مبلغ دریافتی" }, { v: "توضیحات" },
      ]);
      dividends.forEach((d) => {
        XLSX_Lite.appendRow(sh, [
          { v: d.stock_name }, { v: jDateStr(new Date(d.dividend_datetime)) },
          { v: d.quantity_at_record, t: "n" }, { v: d.total_amount, t: "n" },
          { v: Math.round(d.amount_per_share), t: "n" },
          { v: d.status === "paid" ? d.total_amount : 0, t: "n" },
          { v: d.note || "" },
        ]);
      });
    }
    XLSX_Lite.download(wb, filename || portfolioExcelFileName());
  }

  // open lots helper (kept separate to mirror the Python structure)
  function XLSL_openLots(sh, stocks, buys, sells) {
    XLSX_Lite.appendRow(sh, [{ v: "گردش معاملات (باقیمانده خریدها)", bold: true, merge: 9 }]);
    XLSX_Lite.appendRow(sh, [
      { v: "نام سهام" }, { v: "تاریخ خرید" }, { v: "قیمت واحد خرید" },
      { v: "تعداد کل" }, { v: "فروش رفته" }, { v: "باقیمانده" }, { v: "قیمت فروش" },
    ]);
    stocks.forEach((st) => {
      const bl = buys.filter((b) => b.stock_name === st.name);
      const sl = sells.filter((s) => s.stock_name === st.name);
      bl.forEach((b) => {
        let sold = 0, sellPrice = 0;
        sl.forEach((s) => { if (s.buy_id === b.id) { sold += s.quantity; sellPrice = s.sell_price; } });
        XLSX_Lite.appendRow(sh, [
          { v: st.name }, { v: jDateStr(new Date(b.buy_datetime)) }, { v: Math.round(b.unit_price), t: "n" },
          { v: b.quantity, t: "n" }, { v: sold, t: "n" }, { v: b.remaining_qty, t: "n" }, { v: sellPrice, t: "n" },
        ]);
      });
    });
  }

  /* ============================== finance Excel ============================== */
  function financeExcelFileName() {
    return `finance-monio-${stamp()}.xlsx`;
  }

  function exportFinanceExcel(data, filename) {
    const { moves, goals } = data;
    const wb = XLSX_Lite.createWorkbook();
    const sh = XLSX_Lite.addSheet(wb, "خرج و درآمد", { rtl: true, freezeRow: 6, colWidths: [16, 14, 16, 18, 16, 24] });

    XLSX_Lite.addMergedTitle(sh, APP_TITLE, 6);
    XLSX_Lite.addMergedTitle(sh, APP_SUBTITLE, 6);
    XLSX_Lite.addMergedTitle(sh, FIN_TITLE, 6);
    XLSX_Lite.appendRow(sh, []);
    XLSX_Lite.appendRow(sh, [
      { v: "تاریخ گزارش:", bold: true }, { v: jDateStr(new Date()) },
      { v: "تعداد تراکنش:" }, { v: moves.length, t: "n" },
    ]);

    // totals
    const totals = FinanceDB.moveTotals();
    XLSX_Lite.appendRow(sh, [{ v: "خلاصه مالی", bold: true, merge: 6 }]);
    XLSX_Lite.appendRow(sh, [
      { v: "کل درآمد:" }, { v: totals.income, t: "n", merge: 2 },
      { v: "کل خرج:" }, { v: totals.expense, t: "n", merge: 2 },
    ]);
    XLSX_Lite.appendRow(sh, [
      { v: "کل سرمایه‌گذاری:" }, { v: totals.investment, t: "n", merge: 2 },
      { v: "پس‌انداز:" }, { v: totals.savings, t: "n", merge: 2 },
    ]);
    XLSX_Lite.appendRow(sh, [
      { v: "خالص:" }, { v: totals.net, t: "n", merge: 5 },
    ]);

    // movements
    XLSX_Lite.appendRow(sh, []);
    XLSX_Lite.appendRow(sh, [{ v: "تراکنش‌ها", bold: true, merge: 6 }]);
    XLSX_Lite.appendRow(sh, [
      { v: "نوع" }, { v: "مبلغ (ریال)" }, { v: "تاریخ" }, { v: "ساعت" }, { v: "توضیحات" },
    ]);
    moves.forEach((m) => {
      XLSX_Lite.appendRow(sh, [
        { v: FinanceDB.TYPE_FA[m.move_type] || m.move_type }, { v: m.amount_rial, t: "n" },
        { v: jDateStr(new Date(m.move_datetime)) },
        { v: String(m.move_datetime || "").slice(11, 16) },
        { v: m.note || "" },
      ]);
    });

    // goals
    if (goals && goals.length) {
      XLSX_Lite.appendRow(sh, []);
      XLSX_Lite.appendRow(sh, [{ v: "اهداف پس‌انداز", bold: true, merge: 6 }]);
      XLSX_Lite.appendRow(sh, [
        { v: "عنوان" }, { v: "مبلغ هدف" }, { v: "مبلغ فعلی" }, { v: "درصد" },
      ]);
      goals.forEach((g) => {
        XLSX_Lite.appendRow(sh, [
          { v: g.title }, { v: g.target_rial, t: "n" }, { v: g.saved_rial, t: "n" },
          { v: `${Math.round(g.pct || 0)}%` },
        ]);
      });
    }
    XLSX_Lite.download(wb, filename || financeExcelFileName());
  }

  /* ================================== PDF ================================== */
  /* Uses window.print() with the print stylesheet in css/print.css. The caller
     fills #printArea with the report DOM (see buildPortfolioReport). */
  function printReport(titleHtml, bodyHtml) {
    const area = document.getElementById("printArea");
    area.innerHTML = `
      <div class="pr-band">${esc_(titleHtml)}</div>
      <div class="pr-meta">تاریخ گزارش: ${jDateStr(new Date())}</div>
      <div class="pr-body">${bodyHtml}</div>
      <div class="pr-foot">صفحه ۱</div>`;
    window.print();
  }
  const esc_ = (s) => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function prTable(headers, rows, cls = "") {
    return `<table class="pr-tbl ${cls}"><thead><tr>${headers.map(h => `<th>${esc_(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc_(c ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  function exportPortfolioPdf(data) {
    if (window.ReportKit) { ReportKit.portfolio.pdf(data); return; }
    const { stocks, dividends, holdingsRows } = data;
    const summary = summaryTotals(data);
    let html = "";
    html += `<h2>خلاصه پرتفوی</h2>` + prTable(
      ["ارزش کل خرید (ریال)", "ارزش فعلی (ریال)", "سود/زیان (ریال)", "تعداد سهام"],
      [[W.groupDigits(summary.total_buy_cost), W.groupDigits(summary.total_market_value),
        W.groupDigits(summary.total_pl), String(stocks.length)]]
    );
    html += `<h2>وضعیت سهام</h2>` + prTable(
      ["نام سهام", "تعداد", "میانگین خرید", "ارزش خرید", "قیمت فعلی", "ارزش بازار", "سود/زیان", "درصد"],
      (holdingsRows || []).map(h => [
        h.stock_name, h.total_bought_qty, W.groupDigits(h.avg_buy), W.groupDigits(h.total_cost),
        h.market_price ? W.groupDigits(h.market_price) : "—",
        h.market_value ? W.groupDigits(h.market_value) : "—",
        W.groupDigits(h.pl ?? 0), (h.pl_pct != null ? `${h.pl_pct}%` : "—"),
      ])
    );
    if (dividends && dividends.length) {
      html += `<h2>سود نقدی تقسیم‌شده</h2>` + prTable(
        ["نام سهام", "تاریخ", "سهام واجد شرایط", "مبلغ کل پرداختی", "سود هر سهم", "مبلغ دریافتی"],
        dividends.map(d => [
          d.stock_name, jDateStr(new Date(d.dividend_datetime)), d.quantity_at_record,
          W.groupDigits(d.total_amount), W.groupDigits(Math.round(d.amount_per_share)),
          W.groupDigits(d.status === "paid" ? d.total_amount : 0),
        ])
      );
    }
    printReport(PORTFOLIO_TITLE, html);
  }

  function exportFinancePdf(data) {
    const { moves, goals } = data;
    const totals = FinanceDB.moveTotals();
    let html = "";
    html += `<h2>خلاصه مالی</h2>` + prTable(
      ["کل درآمد (ریال)", "کل خرج (ریال)", "کل سرمایه‌گذاری (ریال)", "پس‌انداز (ریال)", "خالص (ریال)"],
      [[W.groupDigits(totals.income), W.groupDigits(totals.expense), W.groupDigits(totals.investment),
        W.groupDigits(totals.savings), W.groupDigits(totals.net)]]
    );
    html += `<h2>تراکنش‌ها</h2>` + prTable(
      ["نوع", "مبلغ (ریال)", "تاریخ", "توضیحات"],
      moves.map(m => [
        FinanceDB.TYPE_FA[m.move_type] || m.move_type, W.groupDigits(m.amount_rial),
        jDateStr(new Date(m.move_datetime)), m.note || "",
      ])
    );
    if (goals && goals.length) {
      html += `<h2>اهداف پس‌انداز</h2>` + prTable(
        ["عنوان", "مبلغ هدف", "مبلغ فعلی", "درصد پیشرفت"],
        goals.map(g => [
          g.title, W.groupDigits(g.target_rial), W.groupDigits(g.saved_rial),
          `${Math.round(g.pct || 0)}%`,
        ])
      );
    }
    printReport(FIN_TITLE, html);
  }

  return {
    portfolioExcelFileName, financeExcelFileName,
    exportPortfolioExcel, exportFinanceExcel,
    exportPortfolioPdf, exportFinancePdf,
  };
})();
