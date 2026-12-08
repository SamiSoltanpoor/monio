/* تب گزارش‌گیری — mirrors ui/reports_tab.py (بدون سقف پلن؛ خروجی مستقیم مرورگر) */
"use strict";

const TabReports = (() => {
  let excelBtn, pdfBtn, spinner, status;

  function init() {
    excelBtn = document.getElementById("repExcel");
    pdfBtn = document.getElementById("repPdf");
    spinner = document.getElementById("repSpinner");
    status = document.getElementById("repStatus");
    excelBtn.addEventListener("click", () => exportKind("excel"));
    pdfBtn.addEventListener("click", () => exportKind("pdf"));
  }

  function collectData() {
    const stocks = PortfolioDB.listStocks();
    const buys = PortfolioDB.listBuys();
    const sells = PortfolioDB.listSells();
    const dividends = PortfolioDB.listDividends();
    // ردیف‌های وضعیت سهم برای خروجی اکسل
    // unit_price هر خرید = market_value(ریال) ÷ تعداد کل سهام شرکت = قیمت بازار هر سهم
    const holdingsRows = PortfolioDB.portfolioSummary().map((s) => {
      const myBuys = buys.filter((b) => b.stock_name === s.stock_name);
      const lastUnit = myBuys.length ? myBuys[myBuys.length - 1].unit_price : 0;
      const marketValue = s.open_qty > 0 ? lastUnit * s.open_qty : 0;
      return {
        stock_name: s.stock_name,
        total_bought_qty: s.total_bought_qty,
        open_qty: s.open_qty,
        avg_buy: s.total_bought_qty ? Math.round(s.total_buy_cost / s.total_bought_qty) : 0,
        total_cost: s.total_buy_cost,
        market_price: lastUnit,
        market_value: marketValue,
        status: s.open_qty > 0 ? "باز" : "بسته",
        pl: s.total_pl_with_dividend,
        pl_pct: s.total_buy_cost > 0 ? (s.total_pl_with_dividend / s.total_buy_cost * 100).toFixed(2) : "0.00",
      };
    });
    return { stocks, buys, sells, dividends, holdingsRows };
  }

  async function exportKind(kind) {
    excelBtn.disabled = true;
    pdfBtn.disabled = true;
    spinner.classList.add("spinning");
    status.textContent = "در حال تهیه گزارش...";
    // مثل پایتون کمی تاخیر تا اسپینر دیده شود
    await new Promise((r) => setTimeout(r, 150));
    try {
      const data = collectData();
      if (kind === "excel") {
        Exports.exportPortfolioExcel(data);
        status.textContent = "گزارش اکسل با موفقیت دریافت شد.";
        Toast.show("✅", "گزارش ذخیره شد", "فایل اکسل پرتفوی با موفقیت ساخته شد.", "#2E7D37");
      } else {
        Exports.exportPortfolioPdf(data);
        status.textContent = "پنجرهٔ چاپ باز شد؛ مقصد را «ذخیره به‌صورت PDF» بگذارید.";
      }
    } catch (e) {
      status.textContent = "خطا در تهیه گزارش";
      Dlg.warn(`تهیه گزارش با خطا مواجه شد:\n${e.message || e}\n${e.stack || ""}`);
    } finally {
      excelBtn.disabled = false;
      pdfBtn.disabled = false;
      spinner.classList.remove("spinning");
    }
  }

  return { init, refresh: () => {} };
})();
