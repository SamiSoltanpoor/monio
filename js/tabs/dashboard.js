/* تب داشبورد — mirrors ui/dashboard_tab.py */
"use strict";

const TabDashboard = (() => {
  let cards = {}, table, pieHolder;

  function init(container) {
    container.innerHTML = "";
    const head = document.createElement("div");
    head.className = "pane-head";
    head.innerHTML = `<h2 class="pane-title">داشبورد پرتفوی</h2>`;
    const sub = document.createElement("span");
    sub.className = "pane-sub";
    sub.id = "dashSubtitle";
    head.appendChild(sub);
    container.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "stats-grid";
    grid.id = "dashCards";
    const defs = [
      ["invested", "سرمایه‌گذاری کل (خریدها)"],
      ["realized", "سود/زیان تحقق‌یافته"],
      ["dividend", "مجموع سود نقدی دریافتی"],
      ["total", "سود/زیان کلی (با سود نقدی)"],
      ["pct", "درصد سود/زیان کل"],
    ];
    defs.forEach(([k, label]) => {
      const c = W.statCard(label, "۰ ریال", "dash-" + k);
      cards[k] = c.querySelector(".stat-value");
      grid.appendChild(c);
    });
    container.appendChild(grid);

    container.appendChild(W.sectionTitle("📊 خلاصه وضعیت به تفکیک سهم"));

    const row = document.createElement("div");
    row.className = "split-row";
    const main = document.createElement("div");
    main.className = "split-main";
    table = W.table([
      "سهم", "تعداد خریداری‌شده", "موجودی فعلی", "سرمایه‌گذاری کل",
      "سود/زیان تحقق‌یافته", "سود نقدی دریافتی", "سود/زیان کلی",
    ]);
    main.appendChild(table);
    const frame = document.createElement("div");
    frame.className = "card-frame pie-frame";
    pieHolder = document.createElement("div");
    frame.appendChild(pieHolder);
    row.append(main, frame);
    container.appendChild(row);

    refresh();
  }

  function refresh() {
    const summary = PortfolioDB.portfolioSummary();

    const totalInvested = summary.reduce((a, s) => a + s.total_invested, 0);
    const totalRealized = summary.reduce((a, s) => a + s.realized_pl, 0);
    const totalDividend = summary.reduce((a, s) => a + s.dividend_income, 0);
    const totalAll = totalRealized + totalDividend;

    cards.invested.textContent = TextFmt.fmtMoney(totalInvested) + " ریال";
    cards.realized.textContent = TextFmt.fmtMoney(totalRealized) + " ریال";
    cards.dividend.textContent = TextFmt.fmtMoney(totalDividend) + " ریال";
    cards.total.textContent = TextFmt.fmtMoney(totalAll) + " ریال";

    const totalBuyCost = summary.reduce((a, s) => a + s.total_buy_cost, 0);
    const pct = totalBuyCost > 0 ? (totalAll / totalBuyCost * 100) : 0.0;
    const sign = pct > 0 ? "+" : "";
    cards.pct.textContent = `${sign}${pct.toFixed(2)}٪`;
    cards.pct.style.color = pct >= 0 ? "#2B6A0F" : "#A20222";

    document.getElementById("dashSubtitle").textContent =
      `${window.TextFmt && TextFmt.faDigits ? TextFmt.faDigits(summary.length) : summary.length} سهم ثبت‌شده`;

    // نمودار دایره‌ای: فقط سهم‌هایی که موجودی دارند
    pieHolder.innerHTML = "";
    const items = summary
      .filter((s) => s.open_qty > 0)
      .map((s) => ({ name: s.stock_name, value: s.total_buy_cost }));
    items.sort((a, b) => b.value - a.value);
    W.pieChart(pieHolder, items, { height: 420 });

    const rows = summary.map((s) => {
      const cells = [
        s.stock_name,
        String(s.total_bought_qty),
        String(s.open_qty),
        TextFmt.fmtMoney(s.total_invested),
        TextFmt.fmtMoney(s.realized_pl),
        TextFmt.fmtMoney(s.dividend_income),
        TextFmt.fmtMoney(s.total_pl_with_dividend),
      ];
      return cells;
    });
    table.setRows(rows);
    // رنگ‌آمیزی ستون‌های ۴ و ۶
    const body = table.querySelectorAll("tbody tr");
    body.forEach((tr, i) => {
      const s = summary[i];
      if (!s) return;
      [4, 6].forEach((col) => {
        const td = tr.children[col];
        if (!td) return;
        const num = col === 4 ? s.realized_pl : s.total_pl_with_dividend;
        td.style.color = num >= 0 ? "#2B6A0F" : "#A20222";
      });
    });
  }

  return { init, refresh };
})();
