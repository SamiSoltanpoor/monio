/* Reusable widgets: BigNumberEdit, money label, Jalali date edit, stock combo,
   chart canvas helpers, and the .xlsx writer (store-only zip). */
"use strict";

const W = {};

W.toLatinDigits = (s) => String(s ?? "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
  .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
const stripGroups = (s) => W.toLatinDigits(s).replace(/[,٬\s]/g, "");

W.groupDigits = (n) => {
  if (n === null || n === undefined || n === "") return "0";
  let num = Number(n);
  if (!isFinite(num)) num = 0;
  return Math.round(num).toLocaleString("en-US");
};

/* Money label with automatic unit suffix (ریال / میلیارد ریال / …) */
W.money = (el, rial, opts = {}) => {
  if (!el) return;
  const { label = "موجودی کل", showBadge = true } = opts;
  const raw = Number(rial) || 0;
  let unit = "ریال", value = raw;
  if (Math.abs(raw) >= 1e12) { unit = "میلیارد ریال"; value = raw / 1e12; }
  else if (Math.abs(raw) >= 1e9) { unit = "میلیون ریال"; value = raw / 1e9; }
  const txt = W.groupDigits(value) + " " + unit;
  el.innerHTML = "";
  if (showBadge) {
    const b = document.createElement("span");
    b.className = "money-label";
    b.textContent = label;
    el.appendChild(b);
  }
  const v = document.createElement("span");
  v.className = "money-value";
  v.textContent = txt;
  el.appendChild(v);
  el.classList.add("num");
};

/* Big number edit — mirrors BigNumberEdit (ui/widgets.py) */
W.bigNumber = (opts = {}) => {
  const { initial = null, placeholder = "", onchange = null } = opts;
  const wrap = document.createElement("div");
  wrap.className = "num-edit";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "num-input";
  inp.dir = "ltr";
  inp.placeholder = placeholder;
  inp.inputMode = "numeric";
  wrap.appendChild(inp);

  const normalized = () => {
    const n = stripGroups(inp.value.replace(/٫/g, "."));
    if (n === "" || n === "-") return null;
    const v = Number(n);
    return isNaN(v) ? null : v;
  };
  const reformat = () => {
    const v = normalized();
    if (v === null) { inp.value = ""; return; }
    inp.value = W.groupDigits(v);
  };
  const notify = () => { if (onchange) onchange(normalized()); };

  inp.addEventListener("input", () => {
    inp.value = W.toLatinDigits(inp.value).replace(/٬/g, ",");
    notify();
  });
  inp.addEventListener("blur", () => { reformat(); notify(); });
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const v = normalized();
      if (v !== null) {
        inp.value = W.groupDigits(v);
        e.preventDefault();
        notify();
      }
    }
  });
  if (initial !== null && initial !== undefined && initial !== "") {
    inp.value = W.groupDigits(initial);
  }
  wrap.getValue = () => normalized();
  wrap.setValue = (v) => {
    if (v === null || v === undefined || v === "") inp.value = "";
    else inp.value = W.groupDigits(v);
  };
  wrap.input = inp;
  return wrap;
};

/* Jalali date + time edit — mirrors JalaliDateEdit */
W.jalaliDate = (opts = {}) => {
  const { withTime = true, onchange = null, initial = null } = opts;
  const wrap = document.createElement("div");
  wrap.className = "jalali-edit";
  const parts = [];
  const mkSpin = (min, max, len, ph) => {
    const i = document.createElement("input");
    i.type = "text";
    i.className = "jalali-input";
    i.inputMode = "numeric";
    i.maxLength = len;
    i.placeholder = ph;
    i.dir = "ltr";
    i.addEventListener("input", () => {
      i.value = W.toLatinDigits(i.value).replace(/\D/g, "").slice(0, len);
      if (i.value.length === len) {
        const idx = parts.indexOf(i);
        if (idx + 1 < parts.length) parts[idx + 1].focus();
      }
      notify();
    });
    i.addEventListener("blur", () => {
      let v = parseInt(i.value || "0", 10);
      if (isNaN(v) || i.value === "") v = min;
      v = Math.max(min, Math.min(max, v));
      i.value = String(v).padStart(len, "0");
      notify();
    });
    parts.push(i);
    return i;
  };
  const y = mkSpin(1200, 1600, 4, "سال");
  const sep1 = document.createElement("span"); sep1.textContent = "/";
  const m = mkSpin(1, 12, 2, "ماه");
  const sep2 = document.createElement("span"); sep2.textContent = "/";
  const d = mkSpin(1, 31, 2, "روز");
  wrap.append(y, sep1, m, sep2, d);

  const hm = { h: null, mi: null };
  if (withTime) {
    const sepT = document.createElement("span"); sepT.className = "jalali-sep"; sepT.textContent = "—";
    const h = mkSpin(0, 23, 2, "ساعت");
    const sep3 = document.createElement("span"); sep3.textContent = ":";
    const mi = mkSpin(0, 59, 2, "دقیقه");
    hm.h = h; hm.mi = mi;
    wrap.append(sepT, h, sep3, mi);
    const ampm = document.createElement("span");
    ampm.className = "jalali-ampm";
    wrap.appendChild(ampm);
    const upd = () => { ampm.textContent = (parseInt(h.value || "0", 10) < 12) ? "ق.ظ" : "ب.ظ"; };
    h.addEventListener("input", upd); h.addEventListener("blur", upd); upd();
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-today";
  btn.textContent = "امروز";
  wrap.appendChild(btn);
  btn.addEventListener("click", () => {
    const now = new Date();
    const jd = Jalali.toJalaali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    y.value = String(jd.jy); m.value = String(jd.jm).padStart(2, "0"); d.value = String(jd.jd).padStart(2, "0");
    if (withTime) {
      hm.h.value = String(now.getHours()).padStart(2, "0");
      hm.mi.value = String(now.getMinutes()).padStart(2, "0");
      hm.h.dispatchEvent(new Event("input"));
    }
    notify();
  });

  let cb = null;
  const notify = () => { if (cb && onchange) onchange(wrap.getValue()); };

  wrap.setValue = (jsDate) => {
    if (!jsDate) return;
    const jd = Jalali.toJalaali(jsDate.getFullYear(), jsDate.getMonth() + 1, jsDate.getDate());
    y.value = String(jd.jy); m.value = String(jd.jm).padStart(2, "0"); d.value = String(jd.jd).padStart(2, "0");
    if (withTime) {
      hm.h.value = String(jsDate.getHours()).padStart(2, "0");
      hm.mi.value = String(jsDate.getMinutes()).padStart(2, "0");
      hm.h.dispatchEvent(new Event("input"));
    }
  };
  wrap.getValue = () => {
    const yy = parseInt(y.value || "0", 10);
    const mm = parseInt(m.value || "0", 10);
    const dd = parseInt(d.value || "0", 10);
    if (!yy || !mm || !dd) return null;
    let hours = 0, minutes = 0;
    if (withTime) {
      hours = parseInt(hm.h.value || "0", 10) || 0;
      minutes = parseInt(hm.mi.value || "0", 10) || 0;
    }
    const g = Jalali.toGregorian(yy, mm, dd);
    const dt = new Date(g.gy, g.gm - 1, g.gd, hours, minutes, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  };
  /** رشتهٔ ISO محلی مثل to_iso پایتون — برای ذخیره در دیتابیس */
  wrap.toIso = () => {
    const yy = parseInt(y.value || "0", 10);
    const mm = parseInt(m.value || "0", 10);
    const dd = parseInt(d.value || "0", 10);
    if (!yy || !mm || !dd) return null;
    let hours = 0, minutes = 0;
    if (withTime) {
      hours = parseInt(hm.h.value || "0", 10) || 0;
      minutes = parseInt(hm.mi.value || "0", 10) || 0;
    }
    return Jalali.toGregorianIso(yy, mm, dd, hours, minutes);
  };
  wrap.setIso = (isoStr) => {
    if (!isoStr) return;
    wrap.setValue(new Date(isoStr));
  };
  wrap.parts = () => ({
    jy: parseInt(y.value || "0", 10) || 0,
    jm: parseInt(m.value || "0", 10) || 0,
    jd: parseInt(d.value || "0", 10) || 0,
  });
  wrap.setParts = (jy, jm, jd) => {
    y.value = String(jy); m.value = String(jm).padStart(2, "0"); d.value = String(jd).padStart(2, "0");
  };
  wrap.isValid = () => {
    const p = wrap.parts();
    if (!p.jy || !p.jm || !p.jd) return false;
    if (p.jm < 1 || p.jm > 12) return false;
    return p.jd >= 1 && p.jd <= Jalali.daysInJalaliMonth(p.jy, p.jm);
  };
  wrap.onChange = (fn) => { cb = fn; };
  return wrap;
};

/* Table builder — mirrors build_table(ui/common.py) */
W.table = (head, opts = {}) => {
  const { rowClick = null, emptyText = "—", rowClass = null } = opts;
  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const tbl = document.createElement("table");
  tbl.className = "data-table";
  const thead = document.createElement("thead");
  const trh = document.createElement("tr");
  head.forEach((h) => {
    const th = document.createElement("th");
    th.textContent = h;
    trh.appendChild(th);
  });
  thead.appendChild(trh);
  const tbody = document.createElement("tbody");
  tbl.append(thead, tbody);
  wrap.appendChild(tbl);

  wrap.setRows = (rows) => {
    tbody.innerHTML = "";
    if (!rows || rows.length === 0) {
      const tr0 = document.createElement("tr");
      tr0.className = "empty";
      const td0 = document.createElement("td");
      td0.colSpan = head.length;
      td0.className = "table-empty";
      td0.textContent = emptyText;
      tr0.appendChild(td0);
      tbody.appendChild(tr0);
      return;
    }
    rows.forEach((cells, ri) => {
      const tr = document.createElement("tr");
      if (rowClass) tr.className = rowClass(cells, ri);
      cells.forEach((c, ci) => {
        const td = document.createElement("td");
        if (c instanceof Node) td.appendChild(c);
        else td.textContent = (c === null || c === undefined) ? "" : String(c);
        if (ci === 0) td.classList.add("num");
        tr.appendChild(td);
      });
      if (rowClick) {
        tr.addEventListener("click", (e) => {
          if (e.target.closest("button")) return;
          rowClick(cells, ri);
        });
      }
      tbody.appendChild(tr);
    });
  };
  wrap.setRows([]);
  return wrap;
};

/* Stock combobox — mirrors StockCombo */
W.stockCombo = (listFn) => {
  const wrap = document.createElement("div");
  wrap.className = "combo-wrap";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "combo-input";
  inp.placeholder = "نام سهام را وارد کنید";
  const dlId = "stocklist-" + Math.random().toString(36).slice(2, 8);
  inp.setAttribute("list", dlId);
  const dl = document.createElement("datalist");
  dl.id = dlId;
  wrap.append(inp, dl);
  const refresh = () => {
    dl.innerHTML = "";
    (listFn() || []).forEach((s) => {
      const o = document.createElement("option");
      o.value = (s && s.name !== undefined) ? s.name : String(s);
      dl.appendChild(o);
    });
  };
  refresh();
  inp.addEventListener("focus", refresh);
  wrap.refresh = refresh;
  wrap.getValue = () => inp.value.trim();
  wrap.setValue = (v) => { inp.value = v || ""; };
  wrap.clear = () => { inp.value = ""; refresh(); };
  wrap.input = inp;
  return wrap;
};

/* کارت آماری — mirrors StatCard (ui/widgets.py) */
W.statCard = (label, value, id) => {
  const c = document.createElement("div");
  c.className = "stat-card";
  const l = document.createElement("div");
  l.className = "stat-label";
  l.textContent = label;
  const v = document.createElement("div");
  v.className = "stat-value num";
  v.textContent = value;
  if (id) v.id = id;
  c.append(l, v);
  return c;
};

/* عنوان بخش — mirrors section_title */
W.sectionTitle = (text) => {
  const d = document.createElement("div");
  d.className = "section-title";
  d.textContent = text;
  return d;
};

/* فیلد پول فقط-خواندنی — mirrors readonly_money_spinbox */
W.readonlyMoney = (id) => {
  const wrap = document.createElement("div");
  wrap.className = "readonly-money";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.readOnly = true;
  inp.className = "readonly-field";
  inp.dir = "ltr";
  if (id) inp.id = id;
  wrap.appendChild(inp);
  wrap.setValue = (v) => { inp.value = (v === null || v === undefined || v === 0) ? "0" : W.groupDigits(v); };
  wrap.getValue = () => {
    const n = parseInt(inp.value.replace(/,/g, ""), 10);
    return isNaN(n) ? 0 : n;
  };
  wrap.input = inp;
  return wrap;
};

/* فیلد عددی «هزار میلیارد تومان» — mirrors thousand_billion_spinbox */
W.thousandBillion = () => {
  const wrap = document.createElement("div");
  wrap.className = "num-wrap has-suffix";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "num-input";
  inp.dir = "ltr";
  inp.placeholder = "0";
  inp.addEventListener("input", () => { inp.value = W.toLatinDigits(inp.value); });
  wrap.appendChild(inp);
  const suf = document.createElement("span");
  suf.className = "num-suffix";
  suf.textContent = "هزار میلیارد تومان";
  wrap.appendChild(suf);
  wrap.getValue = () => {
    const n = parseFloat(inp.value.replace(/٬/g, "").replace(/,/g, ""));
    return isNaN(n) ? 0 : n;
  };
  wrap.setValue = (v) => { inp.value = (v || v === 0) ? String(v) : ""; };
  wrap.input = inp;
  return wrap;
};

/* گروه‌بندی عددی فارسی برای جدول‌ها (مثل fmt_money پایتون با ارقام لاتین) */
W.cellMoney = (v) => TextFmt.fmtMoney(v);

/* ============================ Chart helpers ============================ */
const ChartStyle = {
  bg: "#FFFDFB", grid: "rgba(101,8,26,.13)", gold: "#D26707", green: "#2B6A0F",
  red: "#A20222", blue: "#039FB8", text: "#3B0A15",
  pieColors: ["#A20222", "#EEB05D", "#039FB8", "#2B6A0F", "#401A87",
    "#D26707", "#7BB76D", "#024BB1", "#D69376", "#65081A",
    "#38C6DD", "#7B54C9", "#F6CD93", "#C31F3C", "#0E7C8F"],
};

W.chartCanvas = (parent, h) => {
  const cv = document.createElement("canvas");
  cv.className = "chart-canvas";
  cv.style.height = h + "px";
  parent.appendChild(cv);
  const ctx = cv.getContext("2d");
  const render = () => {
    const w = parent.clientWidth || 600;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(50, Math.round(w * dpr));
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return w;
  };
  return { cv, ctx, render };
};

W.emptyChart = (parent, msg, h) => {
  const box = document.createElement("div");
  box.className = "chart-empty";
  box.style.height = h + "px";
  box.textContent = msg;
  parent.appendChild(box);
  return box;
};

/* Money axis labels in English digits, mirroring _money() in pie_chart.py */
const moneyAxis = (rial) => {
  const v = Math.round(rial / 1e12);
  if (v === 0) return "0";
  let s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (v < 0 ? "-" : "") + s;
};

const niceCeil = (v) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / p) * p;
};

/* Pie chart of holdings — mirrors make_pie_chart */
W.pieChart = (parent, items, opts = {}) => {
  const { height = 460, emptyText = "برای مشاهده نمودار، ابتدا سهامی خریداری کنید." } = opts;
  const total = items.reduce((a, b) => a + b.value, 0);
  if (!items.length || total <= 0) {
    W.emptyChart(parent, emptyText, height);
    return null;
  }
  const { cv, ctx, render } = W.chartCanvas(parent, height);
  const draw = () => {
    const w = render();
    ctx.fillStyle = ChartStyle.bg;
    ctx.fillRect(0, 0, w, height);
    const cx = w * 0.32, cy = height / 2;
    const R = Math.max(60, Math.min(w * 0.28, height / 2 - 24));
    let angle = 90; // startangle=90
    items.forEach((it, i) => {
      const frac = it.value / total;
      const sweep = frac * 360;
      const a0 = angle * Math.PI / 180;
      const a1 = (angle - sweep) * Math.PI / 180; // clockwise
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1, true);
      ctx.closePath();
      ctx.fillStyle = ChartStyle.pieColors[i % ChartStyle.pieColors.length];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = ChartStyle.bg;
      ctx.stroke();
      angle -= sweep;
    });
    // right-side labels, ordered top→bottom by value (largest first)
    const lx = w * 0.62;
    let ly = Math.max(24, cy - (items.length * 26) / 2);
    const maxVal = items[0].value;
    items.forEach((it, i) => {
      const pct = 100 * it.value / total;
      const isMax = it.value === maxVal;
      ctx.textAlign = "left";
      ctx.direction = "rtl";
      ctx.font = `${isMax ? "bold " : ""}13px Vazirmatn, sans-serif`;
      ctx.fillStyle = isMax ? ChartStyle.gold : "#3B0A15";
      ctx.fillText(`${it.name} — ${pct.toFixed(1)}٪`, lx, ly + 4);
      // bar
      const bw = (w - lx - 24) * (it.value / maxVal);
      ctx.fillStyle = ChartStyle.pieColors[i % ChartStyle.pieColors.length];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(lx, ly + 10, Math.max(2, bw), 6);
      ctx.globalAlpha = 1;
      ly += 30;
    });
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    ctx.fillStyle = "#8A6A71";
    ctx.font = "12px Vazirmatn, sans-serif";
    ctx.fillText("مجموع ارزش: " + moneyAxis(total) + " میلیارد ریال", cx, height - 12);
  };
  draw();
  return { redraw: draw };
};

/* Timeline of portfolio value — mirrors make_timeline_chart (inverted x axis) */
W.timelineChart = (parent, data, opts = {}) => {
  const { height = 420, emptyText = "برای مشاهده روند ارزش پرتفوی، ابتدا سهامی خریداری کنید.", fillUnder = true } = opts;
  if (!data.length) { W.emptyChart(parent, emptyText, height); return null; }
  const { cv, ctx, render } = W.chartCanvas(parent, height);
  const draw = () => {
    const w = render();
    ctx.fillStyle = ChartStyle.bg;
    ctx.fillRect(0, 0, w, height);
    const padL = 70, padR = 16, padT = 20, padB = 26;
    const pts = data; // oldest..newest; drawn newest at LEFT (invert_xaxis)
    const maxV = niceCeil(Math.max(...pts.map(p => p.value)));
    const X = (i) => w - padR - (w - padL - padR) * (i / Math.max(1, pts.length - 1));
    const Y = (v) => height - padB - (height - padT - padB) * (v / maxV);
    // grid + y labels
    ctx.strokeStyle = ChartStyle.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "left";
    for (let k = 0; k <= 4; k++) {
      const v = maxV * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(moneyAxis(v), 4, y - 3);
    }
    // line
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = X(i), y = Y(p.value);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = ChartStyle.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (fillUnder) {
      ctx.lineTo(X(pts.length - 1), height - padB);
      ctx.lineTo(X(0), height - padB);
      ctx.closePath();
      ctx.fillStyle = "rgba(210,103,7,0.12)";
      ctx.fill();
    }
    // markers + x date labels (newest at left)
    ctx.fillStyle = ChartStyle.gold;
    const labelEvery = Math.max(1, Math.ceil(pts.length / 6));
    ctx.textAlign = "center";
    pts.forEach((p, i) => {
      const x = X(i), y = Y(p.value);
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      if (i % labelEvery === 0 || i === pts.length - 1) {
        ctx.fillStyle = "#8A6A71";
        ctx.fillText(p.label, x, height - 8);
        ctx.fillStyle = ChartStyle.gold;
      }
    });
  };
  draw();
  return { redraw: draw };
};

/* Bar chart (cumulative profit — values may be negative) */
W.barChart = (parent, data, opts = {}) => {
  const { height = 420, emptyText = "برای مشاهده سود تجمعی، ابتدا سهامی خریداری کنید." } = opts;
  if (!data.length) { W.emptyChart(parent, emptyText, height); return null; }
  const { cv, ctx, render } = W.chartCanvas(parent, height);
  const draw = () => {
    const w = render();
    ctx.fillStyle = ChartStyle.bg;
    ctx.fillRect(0, 0, w, height);
    const padL = 70, padR = 16, padT = 20, padB = 26;
    const maxV = niceCeil(Math.max(0, ...data.map(p => p.value)));
    const minV = Math.min(0, ...data.map(p => p.value));
    const span = (maxV - minV) || 1;
    const X = (i) => w - padR - (w - padL - padR) * (i / Math.max(1, data.length - 1)); // newest at left
    const Y = (v) => height - padB - (height - padT - padB) * ((v - minV) / span);
    ctx.strokeStyle = ChartStyle.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "left";
    for (let k = 0; k <= 4; k++) {
      const v = minV + span * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(moneyAxis(v), 4, y - 3);
    }
    const y0 = Y(0);
    ctx.strokeStyle = "rgba(101,8,26,.18)";
    ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(w - padR, y0); ctx.stroke();
    const bw = Math.max(3, (w - padL - padR) / Math.max(1, data.length) * 0.55);
    ctx.textAlign = "center";
    const labelEvery = Math.max(1, Math.ceil(data.length / 6));
    data.forEach((p, i) => {
      const x = X(i);
      const y = Y(p.value);
      ctx.fillStyle = p.value >= 0 ? ChartStyle.green : ChartStyle.red;
      ctx.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.max(1, Math.abs(y0 - y)));
      if (i % labelEvery === 0 || i === data.length - 1) {
        ctx.fillStyle = "#8A6A71";
        ctx.fillText(p.label, x, height - 8);
      }
    });
  };
  draw();
  return { redraw: draw };
};

/* Simple 2-series line chart (currency/gold) — no fixed y range */
W.lineChart = (parent, labels, series, opts = {}) => {
  const { height = 360, emptyText = "برای مشاهده نمودار، ابتدا قیمت‌ها را دریافت کنید." } = opts;
  if (!labels.length || !series.length) { W.emptyChart(parent, emptyText, height); return null; }
  const { cv, ctx, render } = W.chartCanvas(parent, height);
  const draw = () => {
    const w = render();
    ctx.fillStyle = ChartStyle.bg;
    ctx.fillRect(0, 0, w, height);
    const padL = 70, padR = 16, padT = 20, padB = 26;
    const all = series.flatMap(s => s.values.filter(v => v !== null));
    if (!all.length) { W.emptyChart(parent, emptyText, height); return; }
    const maxV = Math.max(...all), minV = Math.min(...all);
    const span = (maxV - minV) || 1;
    const X = (i) => w - padR - (w - padL - padR) * (i / Math.max(1, labels.length - 1)); // newest at left
    const Y = (v) => height - padB - (height - padT - padB) * ((v - minV) / span);
    ctx.strokeStyle = ChartStyle.grid;
    ctx.fillStyle = "#8A6A71";
    ctx.font = "11px Vazirmatn, sans-serif";
    ctx.textAlign = "left";
    for (let k = 0; k <= 4; k++) {
      const v = minV + span * k / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillText(W.groupDigits(Math.round(v)), 4, y - 3);
    }
    const labelEvery = Math.max(1, Math.ceil(labels.length / 6));
    ctx.textAlign = "center";
    series.forEach((s) => {
      ctx.beginPath();
      let started = false;
      s.values.forEach((v, i) => {
        if (v === null) { started = false; return; }
        const x = X(i), y = Y(v);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      s.values.forEach((v, i) => {
        if (v === null) return;
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(X(i), Y(v), 3, 0, Math.PI * 2); ctx.fill();
      });
    });
    ctx.fillStyle = "#8A6A71";
    labels.forEach((l, i) => {
      if (i % labelEvery === 0 || i === labels.length - 1) ctx.fillText(l, X(i), height - 8);
    });
  };
  draw();
  return { redraw: draw };
};

W.redrawCharts = (holder) => {
  if (holder && holder.__chart) holder.__chart.redraw();
};
