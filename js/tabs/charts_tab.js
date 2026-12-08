/* تب نمودارها — mirrors ui/charts_tab.py (سه حالت نمودار روی canvas) */
"use strict";

const TabCharts = (() => {
  let modeSel, stockSel, stockLabel, stage;
  const FA_COLORS = { gold: "#D26707", green: "#2B6A0F", red: "#A20222", blue: "#039FB8", grid: "rgba(101,8,26,.13)", bg: "#FFFDFB" };

  const jalaliLabel = (iso) => {
    try { return Jalali.formatJalali(iso, false); } catch (e) { return ""; }
  };
  // تاریخ محلی از timestamp (بدون UTC تا روز عوض نشود)
  const localIso = (t) => {
    const d = new Date(t);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
  };
  const moneyLabel = (v) => TextFmt.fmtMoney(v);

  function init(container) {
    modeSel = document.getElementById("chartMode");
    stockSel = document.getElementById("chartStock");
    stockLabel = document.getElementById("chartStockLabel");
    stage = document.querySelector("#pane-charts .chart-stage");

    modeSel.addEventListener("change", onModeChange);
    document.getElementById("chartRefresh").addEventListener("click", refresh);

    onModeChange();
    refresh();
  }

  function onModeChange() {
    const showStock = modeSel.value === "0" || modeSel.selectedIndex === 0;
    stockLabel.style.display = showStock ? "" : "none";
    refresh();
  }

  function refresh() {
    // لیست سهم‌ها
    const current = stockSel.value;
    stockSel.innerHTML = "";
    PortfolioDB.listStocks().forEach((name) => {
      const o = document.createElement("option");
      o.value = name;
      o.textContent = name;
      stockSel.appendChild(o);
    });
    if (current && PortfolioDB.listStocks().includes(current)) stockSel.value = current;

    // پاکسازی مرحله
    stage.innerHTML = "";
    const mode = modeSel.selectedIndex;
    if (mode === 0) drawStockTimeline(stockSel.value);
    else if (mode === 1) drawPlComparison();
    else drawCumulativePl();
  }

  /* ---------------- shared canvas helpers ---------------- */
  function makeCanvas(h) {
    const cv = document.createElement("canvas");
    cv.className = "chart-canvas";
    cv.style.height = h + "px";
    stage.appendChild(cv);
    const ctx = cv.getContext("2d");
    const render = () => {
      const w = stage.clientWidth || 800;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.max(50, Math.round(w * dpr));
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return w;
    };
    return { cv, ctx, render };
  }

  function emptyText(msg, h) {
    W.emptyChart(stage, msg, h);
  }

  // تبدیل timestamp به پوزیشن محور x (جدیدتر در چپ — مثل invert_xaxis)
  function timeScale(dates, padL, padR, w) {
    const min = Math.min(...dates), max = Math.max(...dates);
    const span = (max - min) || 1;
    return (t) => w - padR - (w - padL - padR) * ((t - min) / span);
  }

  /* ---------------- نمودار ۱: روند خرید/فروش یک سهم ---------------- */
  function drawStockTimeline(stockName) {
    const H = 460;
    if (!stockName) { emptyText("سهمی برای نمایش وجود ندارد", H); return; }
    const buys = PortfolioDB.listBuys(stockName, false);
    const sells = PortfolioDB.listSells(stockName);
    if (!buys.length) { emptyText("داده‌ای برای این سهم ثبت نشده است", H); return; }

    const pts = [];
    buys.forEach((b) => pts.push({
      t: new Date(b.buy_datetime).getTime(),
      price: b.unit_price, kind: "buy", qty: b.quantity, pl: null,
    }));
    sells.forEach((s) => {
      const pl = s.sell_price - (s.buy_unit_price * s.quantity);
      pts.push({
        t: new Date(s.sell_datetime).getTime(),
        price: s.unit_price, kind: "sell", qty: s.quantity, pl: Math.round(pl),
      });
    });

    const { ctx, render } = makeCanvas(H);
    const w = render();
    ctx.fillStyle = FA_COLORS.bg;
    ctx.fillRect(0, 0, w, H);
    const padL = 80, padR = 30, padT = 40, padB = 60;
    const X = timeScale(pts.map((p) => p.t), padL, padR, w);
    const prices = pts.map((p) => p.price);
    const pmin = Math.min(...prices), pmax = Math.max(...prices);
    const pspan = (pmax - pmin) || 1;
    const Y = (v) => H - padB - (H - padT - padB) * ((v - pmin) / pspan);

    // grid + y labels
    ctx.strokeStyle = FA_COLORS.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "left";
    for (let k = 0; k <= 4; k++) {
      const v = pmin + pspan * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(moneyLabel(Math.round(v)), 4, y - 3);
    }
    // خط چینکده بین نقاط مرتب‌شده بر اساس تاریخ
    const sorted = pts.slice().sort((a, b) => a.t - b.t);
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = FA_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    sorted.forEach((p, i) => {
      const x = X(p.t), y = Y(p.price);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // markerها + برچسب‌ها
    pts.forEach((p) => {
      const x = X(p.t), y = Y(p.price);
      const color = p.kind === "buy" ? FA_COLORS.green : FA_COLORS.red;
      ctx.fillStyle = color;
      ctx.strokeStyle = FA_COLORS.bg;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      if (p.kind === "buy") { // مثلث رو به بالا ^
        ctx.moveTo(x, y - 7); ctx.lineTo(x - 6, y + 5); ctx.lineTo(x + 6, y + 5);
      } else { // مثلث رو به پایین v
        ctx.moveTo(x, y + 7); ctx.lineTo(x - 6, y - 5); ctx.lineTo(x + 6, y - 5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.font = "8px Vazirmatn, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(`${TextFmt.faDigits(p.qty)} سهم`, x, p.kind === "buy" ? y - 12 : y + 18);
      if (p.pl !== null) {
        ctx.fillText(TextFmt.faMoney(p.pl), x, y + 30);
      }
    });

    // x labels (تاریخ شمسی، چرخیده)
    ctx.fillStyle = "#8A6A71";
    ctx.font = "10px Vazirmatn, sans-serif";
    ctx.textAlign = "center";
    const step = Math.max(1, Math.ceil(pts.length / 6));
    pts.slice().sort((a, b) => a.t - b.t).forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) {
        const x = X(p.t);
        ctx.save();
        ctx.translate(x, H - padB + 12);
        ctx.rotate(30 * Math.PI / 180);
        ctx.fillText(jalaliLabel(localIso(p.t)), 0, 0);
        ctx.restore();
      }
    });

    // legend
    ctx.textAlign = "left";
    ctx.font = "12px Vazirmatn, sans-serif";
    ctx.fillStyle = FA_COLORS.green;
    ctx.fillText("▲ خرید", padL, 22);
    ctx.fillStyle = FA_COLORS.red;
    ctx.fillText("▼ فروش", padL + 70, 22);

    // عنوان و برچسب محور
    ctx.textAlign = "center";
    ctx.fillStyle = FA_COLORS.gold;
    ctx.font = "bold 14px Vazirmatn, sans-serif";
    ctx.fillText(`روند خرید و فروش سهم «${stockName}»`, w / 2, H - 8);
  }

  /* ---------------- نمودار ۲: مقایسه سود و زیان سهم‌ها ---------------- */
  function drawPlComparison() {
    const H = 460;
    let summary = PortfolioDB.portfolioSummary()
      .filter((s) => s.sells_count > 0 || s.dividend_income);
    if (!summary.length) { emptyText("هنوز معامله فروش یا سود نقدی ثبت نشده است", H); return; }
    summary = summary.slice().reverse(); // مثل reversed(summary)

    const { ctx, render } = makeCanvas(H);
    const w = render();
    ctx.fillStyle = FA_COLORS.bg;
    ctx.fillRect(0, 0, w, H);
    const padL = 90, padR = 20, padT = 40, padB = 60;

    const allVals = summary.flatMap((s) => [s.realized_pl, s.dividend_income]);
    const vmax = niceCeil(Math.max(0, ...allVals));
    const vmin = Math.min(0, ...allVals);
    const span = (vmax - vmin) || 1;
    const Y = (v) => H - padB - (H - padT - padB) * ((v - vmin) / span);

    // grid
    ctx.strokeStyle = FA_COLORS.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "right";
    for (let k = 0; k <= 4; k++) {
      const v = vmin + span * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(moneyLabel(Math.round(v)), w - 4, y - 3);
    }
    // خط صفر
    ctx.strokeStyle = FA_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke();

    const n = summary.length;
    const slotW = (w - padL - padR) / n;
    const barW = Math.min(36, slotW * 0.36);
    const y0 = Y(0);
    summary.forEach((s, i) => {
      const cx = w - padR - slotW * (i + 0.5); // از راست به چپ مثل چیدمان RTL
      // نوار اول: سود/زیان معاملاتی
      drawBar(ctx, cx - barW / 2 - 3, y0, barW, Y(s.realized_pl),
        s.realized_pl >= 0 ? FA_COLORS.green : FA_COLORS.red);
      // نوار دوم: سود نقدی
      drawBar(ctx, cx + barW / 2 + 3, y0, barW, Y(s.dividend_income), FA_COLORS.blue);
      // برچسب نام
      ctx.fillStyle = "#3B0A15";
      ctx.font = "11px Vazirmatn, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.stock_name, cx, H - padB + 20);
    });

    // legend
    ctx.textAlign = "right";
    ctx.font = "12px Vazirmatn, sans-serif";
    ctx.fillStyle = FA_COLORS.green;
    ctx.fillRect(w - 200, 14, 14, 14);
    ctx.fillStyle = "#3B0A15";
    ctx.fillText("سود/زیان معاملاتی", w - 210, 26);
    ctx.fillStyle = FA_COLORS.blue;
    ctx.fillRect(w - 90, 14, 14, 14);
    ctx.fillStyle = "#3B0A15";
    ctx.fillText("سود نقدی", w - 100, 26);

    ctx.textAlign = "center";
    ctx.fillStyle = FA_COLORS.gold;
    ctx.font = "bold 14px Vazirmatn, sans-serif";
    ctx.fillText("مقایسه سود و زیان سهم‌ها", w / 2, H - 10);
  }

  function drawBar(ctx, x, y0, bw, y, color) {
    const top = Math.min(y, y0);
    const h = Math.max(1, Math.abs(y0 - y));
    ctx.fillStyle = color;
    ctx.fillRect(x - bw / 2, top, bw, h);
  }

  function niceCeil(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return Math.ceil(v / p) * p;
  }

  /* ---------------- نمودار ۳: روند تجمعی سود/زیان ---------------- */
  function drawCumulativePl() {
    const H = 460;
    const sells = PortfolioDB.listSells();
    if (!sells.length) { emptyText("هنوز معامله فروشی ثبت نشده است", H); return; }
    sells.sort((a, b) => (a.sell_datetime < b.sell_datetime ? -1 : a.sell_datetime > b.sell_datetime ? 1 : 0));

    let running = 0;
    const pts = sells.map((s) => {
      running += (s.sell_price - (s.buy_unit_price * s.quantity));
      return { t: new Date(s.sell_datetime).getTime(), v: Math.round(running) };
    });

    const { ctx, render } = makeCanvas(H);
    const w = render();
    ctx.fillStyle = FA_COLORS.bg;
    ctx.fillRect(0, 0, w, H);
    const padL = 90, padR = 40, padT = 30, padB = 60;
    const X = timeScale(pts.map((p) => p.t), padL, padR, w);
    const vmax = niceCeil(Math.max(0, ...pts.map((p) => p.v)));
    const vmin = Math.min(0, ...pts.map((p) => p.v));
    const span = (vmax - vmin) || 1;
    const Y = (v) => H - padB - (H - padT - padB) * ((v - vmin) / span);

    ctx.strokeStyle = FA_COLORS.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "right";
    for (let k = 0; k <= 4; k++) {
      const v = vmin + span * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(moneyLabel(Math.round(v)), w - 4, y - 3);
    }
    // خط صفر
    ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(w - padR, Y(0)); ctx.stroke();

    const lineColor = pts[pts.length - 1].v >= 0 ? FA_COLORS.green : FA_COLORS.red;
    // fill between
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = X(p.t), y = Y(p.v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(X(pts[pts.length - 1].t), Y(0));
    ctx.lineTo(X(pts[0].t), Y(0));
    ctx.closePath();
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = lineColor;
    ctx.fill();
    ctx.globalAlpha = 1;

    // خط + مارکرها
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = X(p.t), y = Y(p.v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = lineColor;
    pts.forEach((p) => {
      ctx.beginPath(); ctx.arc(X(p.t), Y(p.v), 4, 0, Math.PI * 2); ctx.fill();
    });

    // برچسب آخرین مقدار
    const last = pts[pts.length - 1];
    ctx.fillStyle = lineColor;
    ctx.font = "9px Vazirmatn, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(TextFmt.faMoney(last.v), X(last.t) - 14, Y(last.v) - 12);

    // x labels
    ctx.fillStyle = "#8A6A71";
    ctx.font = "10px Vazirmatn, sans-serif";
    const step = Math.max(1, Math.ceil(pts.length / 6));
    pts.forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) {
        const x = X(p.t);
        ctx.save();
        ctx.translate(x, H - padB + 12);
        ctx.rotate(30 * Math.PI / 180);
        ctx.fillText(jalaliLabel(localIso(p.t)), 0, 0);
        ctx.restore();
      }
    });

    ctx.textAlign = "center";
    ctx.fillStyle = FA_COLORS.gold;
    ctx.font = "bold 14px Vazirmatn, sans-serif";
    ctx.fillText("روند تجمعی سود/زیان تحقق‌یافته پرتفوی", w / 2, H - 10);
  }

  return { init, refresh };
})();
