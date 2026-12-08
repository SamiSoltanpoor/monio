/* -*- coding: utf-8 -*-
 * finance_ui.js — پوسته و ابزارهای مشترک رابط «خرج و درآمد» مونیو
 *
 * tab/finance.js و tab/finance_more.js هر دو از این لایه استفاده می‌کنند:
 *   FinanceUI.mount(pane, onChange)  → ساخت پوسته و شروع رندر
 *   FinanceUI.register({view: fn})   → معرفی نمای هر بخش
 *   FinanceUI.actions                → دکمه‌های سربرگ (ثبت سریع، انتقال، …)
 */
(function (global) {
  "use strict";

  var C = null; // FinanceCore
  var charts = [];      // توابع بازترسیم نمودارهای نمای جاری
  var state = {
    view: "dashboard",
    rangeKey: "month",
    customStart: null,
    customEnd: null,
    filters: {},
    limit: 60,
    notes: [],
  };
  var paneEl = null;
  var onChangeCb = null;
  var renderers = {};
  var actions = {};

  /* --------------------------------------------------------- ابزار DOM ---- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function btn(label, cls, fn, title) {
    var b = el("button", "fp-btn " + (cls || ""), label);
    b.type = "button";
    if (title) b.title = title;
    if (fn) b.addEventListener("click", fn);
    return b;
  }

  function iconBtn(icon, title, fn) {
    var b = el("button", "fp-ico-btn", icon);
    b.type = "button";
    if (title) b.title = title;
    if (fn) b.addEventListener("click", fn);
    return b;
  }

  function emptyBox(text) { return el("div", "fp-empty", text); }

  function badge(text, cls) { return el("span", "fp-badge " + (cls || ""), text); }

  function tagChip(t) { return el("span", "fp-tag", t); }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  /* ---------------------------------------------------------- قالب‌بندی ---- */

  function unit() {
    var s = C ? C.getSettings() : { unit: "toman" };
    return s.unit === "rial" ? "ریال" : "تومان";
  }
  function divisor() { return unit() === "ریال" ? 1 : 10; }

  function money(rial) {
    var v = Math.round(Number(rial) || 0) / divisor();
    return TextFmt.faDigits(TextFmt.fmtMoney(v)) + " " + unit();
  }
  function moneyPlain(rial) {
    var v = Math.round(Number(rial) || 0) / divisor();
    return TextFmt.faDigits(TextFmt.fmtMoney(v));
  }
  /** مبلغ به ارز اصلی (در صورت تعیین ارز غیر از ریال) */
  function moneyBase(rial) {
    var c = C ? C.baseCurrency() : "IRR";
    if (c === "IRR") return money(rial);
    var rate = (C.getFx().rates || {})[c] || 0;
    if (!rate) return money(rial); // نرخ ثبت نشده → نمایش به ریال
    var v = C.toBaseCurrency(rial);
    return TextFmt.faDigits(TextFmt.fmtMoney(v)) + " " + c;
  }
  function num(v) { return TextFmt.faDigits(TextFmt.fmtMoney(Math.round(Number(v) || 0))); }
  function pctText(v) {
    var n = Number(v) || 0;
    return (n > 0 ? "+" : "") + TextFmt.faDigits(n.toFixed(0)) + "٪";
  }
  function shortMoney(rial) {
    var t = (Number(rial) || 0) / divisor();
    var a = Math.abs(t);
    if (a >= 1e9) return TextFmt.faDigits((t / 1e9).toFixed(1)) + " میلیارد";
    if (a >= 1e6) return TextFmt.faDigits((t / 1e6).toFixed(1)) + " میلیون";
    if (a >= 1e3) return TextFmt.faDigits((t / 1e3).toFixed(0)) + " هزار";
    return TextFmt.faDigits(Math.round(t));
  }
  function jalali(iso, withTime) {
    if (!iso) return "—";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "—";
      var s = Jalali.formatJalali(iso, withTime !== false);
      return TextFmt.faDigits(s);
    } catch (e) { return "—"; }
  }
  function jDate(day) {
    if (!day) return "—";
    return jalali(day + "T00:00:00", false);
  }

  /* ------------------------------------------------------------- فرم‌ها ---- */

  function field(label, control, hint) {
    var row = el("div", "fp-row");
    var l = el("label", "fp-label", label);
    row.appendChild(l);
    row.appendChild(control);
    if (hint) row.appendChild(el("div", "fp-help", hint));
    return row;
  }

  function input(opts) {
    opts = opts || {};
    var i = el("input", "fp-input");
    i.type = opts.type || "text";
    if (opts.value !== undefined && opts.value !== null) i.value = opts.value;
    if (opts.placeholder) i.placeholder = opts.placeholder;
    if (opts.dir) i.dir = opts.dir;
    if (opts.inputMode) i.inputMode = opts.inputMode;
    if (opts.list) i.setAttribute("list", opts.list);
    return i;
  }

  function textarea(opts) {
    opts = opts || {};
    var t = el("textarea", "fp-textarea");
    if (opts.value) t.value = opts.value;
    if (opts.placeholder) t.placeholder = opts.placeholder;
    return t;
  }

  function selectFrom(options, selected) {
    var s = el("select", "fp-select");
    (options || []).forEach(function (o) {
      var op = document.createElement("option");
      op.value = String(o.value);
      op.textContent = o.label;
      if (selected !== undefined && selected !== null && String(selected) === String(o.value)) op.selected = true;
      s.appendChild(op);
    });
    return s;
  }

  function accountOptions(includeAll) {
    var opts = includeAll ? [{ value: "", label: "همهٔ حساب‌ها" }] : [];
    if (!includeAll) opts.push({ value: "", label: "— انتخاب حساب —" });
    (C.listAccounts(true) || []).forEach(function (a) {
      opts.push({
        value: a.id,
        label: a.name + (a.closed_at ? " (بسته)" : "") + " • " + (C.ACCOUNT_FA[a.type] || a.type),
      });
    });
    return opts;
  }

  function categoryOptions(kind, includeAll) {
    var opts = [{ value: "", label: includeAll ? "همهٔ دسته‌ها" : "— بدون دسته —" }];
    var list = C.listCategories(kind) || [];
    var parents = list.filter(function (c) { return !c.parent_id; });
    parents.forEach(function (p) {
      opts.push({ value: p.id, label: p.icon + " " + p.name });
      list.filter(function (c) { return c.parent_id === p.id; }).forEach(function (ch) {
        opts.push({ value: ch.id, label: "   ↳ " + ch.icon + " " + ch.name });
      });
    });
    return opts;
  }

  /** فهرست ارزهای قابل انتخاب در فرم‌ها (ریال همیشه اول است؛ ارزها از فهرست tgju می‌آیند) */
  function currencyOptions() {
    var fx = C.getFx();
    var opts = [{ value: "IRR", label: "ریال ایران (IRR)" }];
    var seen = { IRR: 1 };
    (C.FX_CATALOG || []).forEach(function (it) {
      if (it.group !== "currency") return;
      seen[it.code] = 1;
      opts.push({ value: it.code, label: it.code + " — " + it.label });
    });
    // ارزهای قدیمی که پیش‌تر ثبت شده‌اند و در فهرست نیستند
    Object.keys(fx.rates || {}).forEach(function (c) {
      if (seen[c] || (C.fxItem && C.fxItem(c))) return;
      opts.push({ value: c, label: c });
    });
    return opts;
  }

  function amountInput(initialRial) {
    var bn = W.bigNumber({ placeholder: "مثلاً ۵۰۰٬۰۰۰" });
    if (initialRial) bn.setValue(Math.round(initialRial / 10));
    return {
      node: bn,
      toman: function () { return bn.getValue() || 0; },
      rial: function () { return Math.round((bn.getValue() || 0) * 10); },
      setRial: function (r) { bn.setValue(r ? Math.round(r / 10) : null); },
    };
  }

  function dateInput(initialIso) {
    var d = W.jalaliDate({ withTime: true });
    if (initialIso) d.setIso(initialIso);
    else d.setValue(new Date());
    return d;
  }

  function check(label, checked) {
    var w = el("label", "fp-check");
    var i = el("input");
    i.type = "checkbox";
    i.checked = !!checked;
    w.appendChild(i);
    w.appendChild(document.createTextNode(" " + label));
    return { node: w, input: i };
  }

  /* -------------------------------------------------------------- مودال ---- */

  function modal(opts) {
    opts = opts || {};
    var overlay = el("div", "fp-overlay");
    var box = el("div", "fp-modal" + (opts.wide ? " wide" : ""));
    var head = el("div", "fp-modal-head");
    var h = el("h3", "", opts.title || "");
    var x = el("button", "fp-ico-btn", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "بستن");
    head.appendChild(h);
    head.appendChild(x);
    var body = el("div", "fp-modal-body");
    var foot = el("div", "fp-modal-foot");
    box.appendChild(head);
    box.appendChild(body);
    if (opts.body) body.appendChild(opts.body);
    if (opts.foot) foot.appendChild(opts.foot);
    else foot.style.display = "none";
    box.appendChild(foot);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("on"); });

    function close() {
      overlay.classList.remove("on");
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 170);
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); close(); } }
    document.addEventListener("keydown", onKey);
    x.addEventListener("click", close);
    overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) close(); });

    setTimeout(function () {
      var first = body.querySelector("input, select, textarea");
      if (first && window.matchMedia("(hover: hover)").matches) first.focus();
    }, 60);

    return { root: box, body: body, foot: foot, close: close, overlay: overlay };
  }

  /* ------------------------------------------------------------- نمودار ----
   * نسخهٔ شیشه‌ای: میله‌های گرد با گرادیان، خطوط نرم، دونات با راهنمای HTML،
   * و tooltip با حرکت ماوس/لمس. رنگ‌ها همان پالت مونیو هستند.
   * -------------------------------------------------------------------------- */

  var PAL = {
    inc: ["#7BB76D", "#2B6A0F"], exp: ["#D69376", "#A20222"],
    line: "#D26707", amber: "#EEB05D", ink: "#3B0A15", muted: "#7A4A55",
    grid: "rgba(101,8,26,.10)", axis: "rgba(101,8,26,.28)"
  };
  var FONT = "Vazirmatn, Tahoma, sans-serif";

  function makeCanvas(host, height) {
    var cv = el("canvas", "fp-canvas");
    cv.style.height = height + "px";
    host.appendChild(cv);
    var ctx = cv.getContext("2d");
    function fit() {
      var w = host.clientWidth || 320;
      var dpr = window.devicePixelRatio || 1;
      cv.width = Math.max(60, Math.round(w * dpr));
      cv.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return w;
    }
    return { cv: cv, ctx: ctx, fit: fit };
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    var n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  function roundTop(ctx, x, y, w, h, r, down) {
    r = Math.min(r, w / 2, Math.abs(h));
    ctx.beginPath();
    if (!down) {
      ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h);
    } else {
      ctx.moveTo(x, y); ctx.lineTo(x, y + h - r); ctx.quadraticCurveTo(x, y + h, x + r, y + h);
      ctx.lineTo(x + w - r, y + h); ctx.quadraticCurveTo(x + w, y + h, x + w, y + h - r); ctx.lineTo(x + w, y);
    }
    ctx.closePath();
  }

  function vGrad(ctx, y0, y1, pair) {
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]);
    return g;
  }

  /** شبکهٔ پس‌زمینه با ۴ بازه؛ برچسب‌ها سمت چپ و کاملاً داخل کادر */
  function drawGrid(ctx, w, h, pad, maxV, minV) {
    var span = (maxV - minV) || 1;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = "10.5px " + FONT;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (var k = 0; k <= 4; k++) {
      var v = minV + span * k / 4;
      var y = Math.round(h - pad.b - (h - pad.t - pad.b) * (k / 4)) + .5;
      ctx.strokeStyle = k === 0 ? PAL.axis : PAL.grid;
      ctx.setLineDash(k === 0 ? [] : [4, 5]);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = PAL.muted;
      ctx.fillText(shortMoney(v), pad.l - 8, y);
    }
    ctx.restore();
  }

  function legend(box, items) {
    var row = el("div", "fp-legend");
    items.forEach(function (it) {
      var s = el("span", "fp-legend-item");
      var d = el("i", "fp-legend-dot");
      d.style.background = it.color;
      s.appendChild(d);
      s.appendChild(document.createTextNode(it.label));
      row.appendChild(s);
    });
    box.appendChild(row);
  }

  /** tooltip مشترک: hits = {list:[{x0,x1,html}]} که draw هر بار پر می‌کند */
  function wireTip(box, cv, draw, hits) {
    var tip = el("div", "fp-tip");
    box.appendChild(tip);
    var cur = -1;
    function leave() { tip.classList.remove("on"); if (cur !== -1) { cur = -1; draw(-1); } }
    function move(e) {
      var r = cv.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var idx = -1, list = hits.list || [];
      for (var i = 0; i < list.length; i++) {
        var hh = list[i];
        if (hh.test ? hh.test(x, y) : (x >= hh.x0 && x <= hh.x1)) { idx = i; break; }
      }
      if (idx < 0) { leave(); return; }
      if (idx !== cur) { cur = idx; draw(idx); tip.innerHTML = list[idx].html; }
      tip.classList.add("on");
      var bw = box.clientWidth, tw = tip.offsetWidth;
      var bx = r.left - box.getBoundingClientRect().left + x;
      var left = Math.max(6, Math.min(bw - tw - 6, bx - tw / 2));
      tip.style.left = left + "px";
      tip.style.top = (cv.offsetTop + y - tip.offsetHeight - 14) + "px";
    }
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerdown", move);
    cv.addEventListener("pointerleave", leave);
    // اندازهٔ نهایی بعد از چیدمان مشخص می‌شود؛ با هر تغییر عرض دوباره بکش
    if (window.ResizeObserver) {
      var lastW = 0;
      new ResizeObserver(function () {
        var bw = box.clientWidth;
        if (bw && bw !== lastW) { lastW = bw; try { draw(-1); } catch (e) { /* نمودار حذف شد */ } }
      }).observe(box);
    }
  }

  function tipRow(color, label, value) {
    return "<div class=\"fp-tip-row\"><i style=\"background:" + color + "\"></i><span>" + esc(label) + "</span><b>" + value + "</b></div>";
  }

  function barGrouped(host, rows, opts) {
    opts = opts || {};
    var height = opts.height || 250;
    var box = el("div", "fp-chartbox");
    box.appendChild(el("h4", "", opts.title || "درآمد و هزینه"));
    host.appendChild(box);
    if (!rows.length) { box.appendChild(emptyBox("داده‌ای برای نمایش نیست.")); return; }
    legend(box, [{ color: PAL.inc[1], label: "درآمد" }, { color: PAL.exp[1], label: "هزینه" }]);
    var m = makeCanvas(box, height), hits = { list: [] };
    function draw(hi) {
      var w = m.fit(), ctx = m.ctx, h = height;
      ctx.clearRect(0, 0, w, h);
      var pad = { l: 76, r: 10, t: 14, b: 28 };
      var maxV = 0;
      rows.forEach(function (r) { maxV = Math.max(maxV, r.a || 0, r.b || 0); });
      maxV = niceMax(maxV);
      drawGrid(ctx, w, h, pad, maxV, 0);
      var slot = (w - pad.l - pad.r) / rows.length;
      var bw = Math.max(5, Math.min(26, slot * 0.3)), gap = Math.max(2, bw * 0.22);
      hits.list = [];
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      rows.forEach(function (r, i) {
        var cx = w - pad.r - slot * (i + 0.5);
        if (i === hi) { ctx.fillStyle = "rgba(238,176,93,.20)"; ctx.fillRect(cx - slot / 2 + 2, pad.t, slot - 4, h - pad.t - pad.b); }
        [["a", PAL.inc, -1], ["b", PAL.exp, 1]].forEach(function (c) {
          var v = r[c[0]] || 0;
          var bh = (h - pad.t - pad.b) * (v / maxV);
          var x = cx + c[2] * (bw / 2 + gap / 2) - bw / 2;
          var y = h - pad.b - bh;
          if (bh > 0) { ctx.fillStyle = vGrad(ctx, y, h - pad.b, c[1]); roundTop(ctx, x, y, bw, bh, Math.min(7, bw / 2)); ctx.fill(); }
        });
        ctx.fillStyle = i === hi ? PAL.ink : PAL.muted;
        ctx.font = (i === hi ? "bold " : "") + "10.5px " + FONT;
        ctx.fillText(r.label, cx, h - 8);
        hits.list.push({
          x0: cx - slot / 2, x1: cx + slot / 2,
          html: "<b class=\"fp-tip-h\">" + esc(r.label) + "</b>" + tipRow(PAL.inc[1], "درآمد", money(r.a || 0)) + tipRow(PAL.exp[1], "هزینه", money(r.b || 0))
        });
      });
    }
    draw(-1);
    wireTip(box, m.cv, draw, hits);
    charts.push(function () { draw(-1); });
  }

  function lineChart(host, points, opts) {
    opts = opts || {};
    var height = opts.height || 250;
    var box = el("div", "fp-chartbox");
    box.appendChild(el("h4", "", opts.title || "روند موجودی"));
    host.appendChild(box);
    if (!points.length) { box.appendChild(emptyBox("داده‌ای برای نمایش نیست.")); return; }
    var m = makeCanvas(box, height), hits = { list: [] };
    function draw(hi) {
      var w = m.fit(), ctx = m.ctx, h = height;
      ctx.clearRect(0, 0, w, h);
      var pad = { l: 76, r: 16, t: 16, b: 28 };
      var vals = points.map(function (p) { return p.value; });
      var maxV = Math.max.apply(null, vals), minV = Math.min.apply(null, vals);
      if (maxV === minV) { var dv = Math.max(1, Math.abs(maxV) * 0.1); maxV += dv; minV -= dv; }
      var padV = (maxV - minV) * 0.12;
      maxV += padV; minV = minV >= 0 && minV - padV < 0 ? 0 : minV - padV;
      var span = maxV - minV;
      drawGrid(ctx, w, h, pad, maxV, minV);
      var n = points.length;
      var X = function (i) { return n === 1 ? (w - pad.r - (w - pad.l - pad.r) / 2) : (w - pad.r - (w - pad.l - pad.r) * (i / (n - 1))); };
      var Y = function (v) { return h - pad.b - (h - pad.t - pad.b) * ((v - minV) / span); };
      // مسیر نرم
      function path() {
        ctx.beginPath();
        points.forEach(function (p, i) {
          var x = X(i), y = Y(p.value);
          if (i === 0) ctx.moveTo(x, y);
          else { var px = X(i - 1), py = Y(points[i - 1].value), mx = (px + x) / 2; ctx.bezierCurveTo(mx, py, mx, y, x, y); }
        });
      }
      path();
      ctx.lineTo(X(n - 1), h - pad.b); ctx.lineTo(X(0), h - pad.b); ctx.closePath();
      var g = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
      g.addColorStop(0, "rgba(238,176,93,.55)"); g.addColorStop(1, "rgba(238,176,93,0)");
      ctx.fillStyle = g; ctx.fill();
      path();
      ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.lineCap = "round";
      var sg = ctx.createLinearGradient(w, 0, 0, 0);
      sg.addColorStop(0, "#EEB05D"); sg.addColorStop(1, "#A20222");
      ctx.strokeStyle = sg; ctx.stroke();
      hits.list = [];
      var every = Math.max(1, Math.ceil(n / 7));
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      var slot = n > 1 ? (w - pad.l - pad.r) / (n - 1) : (w - pad.l - pad.r);
      points.forEach(function (p, i) {
        var x = X(i), y = Y(p.value);
        if (n <= 40 || i === hi) {
          ctx.beginPath(); ctx.arc(x, y, i === hi ? 6 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#FFFDFB"; ctx.fill();
          ctx.lineWidth = i === hi ? 3 : 2; ctx.strokeStyle = PAL.line; ctx.stroke();
        }
        if (i % every === 0 || i === n - 1) {
          ctx.fillStyle = i === hi ? PAL.ink : PAL.muted; ctx.font = "10.5px " + FONT;
          ctx.fillText(p.label, x, h - 8);
        }
        hits.list.push({ x0: x - slot / 2, x1: x + slot / 2, html: "<b class=\"fp-tip-h\">" + esc(p.label) + "</b>" + tipRow(PAL.line, "موجودی", money(p.value)) });
      });
    }
    draw(-1);
    wireTip(box, m.cv, draw, hits);
    charts.push(function () { draw(-1); });
  }

  function pieChart(host, rows, opts) {
    opts = opts || {};
    var height = opts.height || 220;
    var box = el("div", "fp-chartbox");
    box.appendChild(el("h4", "", opts.title || "سهم دسته‌ها"));
    host.appendChild(box);
    var total = rows.reduce(function (a, r) { return a + r.value; }, 0);
    if (!rows.length || total <= 0) { box.appendChild(emptyBox("داده‌ای برای نمایش نیست.")); return; }
    var wrap = el("div", "fp-pie");
    var holder = el("div", "fp-pie-holder");
    var ul = el("ul", "fp-pie-legend");
    wrap.appendChild(holder); wrap.appendChild(ul);
    box.appendChild(wrap);
    rows.slice(0, 10).forEach(function (r) {
      var li = el("li");
      var d = el("i", "fp-legend-dot"); d.style.background = r.color || "#D69376";
      li.appendChild(d);
      li.appendChild(el("span", "fp-pie-name", (r.icon ? r.icon + " " : "") + r.name));
      li.appendChild(el("b", "", TextFmt.faDigits(Math.round((r.value / total) * 100)) + "٪"));
      ul.appendChild(li);
    });
    var size = Math.min(height, 240);
    holder.style.width = size + "px";
    var m = makeCanvas(holder, size), hits = { list: [] };
    function draw(hi) {
      var w = m.fit(), ctx = m.ctx, h = size;
      ctx.clearRect(0, 0, w, h);
      var cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10, r0 = R * 0.62;
      var ang = -Math.PI / 2;
      hits.list = [];
      rows.forEach(function (r, i) {
        var sweep = (r.value / total) * Math.PI * 2;
        var a0 = ang, a1 = ang + sweep;
        var rr = i === hi ? R + 5 : R;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath();
        ctx.fillStyle = r.color || "#D69376"; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.stroke();
        (function (s, e, row) {
          hits.list.push({
            test: function (x, y) {
              var dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
              if (d < r0 - 2 || d > R + 6) return false;
              var a = Math.atan2(dy, dx); if (a < -Math.PI / 2) a += Math.PI * 2;
              return a >= s && a < e;
            },
            html: "<b class=\"fp-tip-h\">" + esc((row.icon ? row.icon + " " : "") + row.name) + "</b>" + tipRow(row.color || "#D69376", TextFmt.faDigits(Math.round((row.value / total) * 100)) + "٪", money(row.value))
          });
        })(a0, a1, r);
        ang = a1;
      });
      ctx.fillStyle = PAL.muted; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "11px " + FONT; ctx.fillText("جمع کل", cx, cy - 11);
      ctx.fillStyle = PAL.ink; ctx.font = "bold 14px " + FONT; ctx.fillText(shortMoney(total), cx, cy + 9);
    }
    draw(-1);
    wireTip(box, m.cv, draw, hits);
    charts.push(function () { draw(-1); });
  }

  function cashBars(host, rows, opts) {
    opts = opts || {};
    var height = opts.height || 230;
    var box = el("div", "fp-chartbox");
    box.appendChild(el("h4", "", opts.title || "جریان نقدینگی"));
    host.appendChild(box);
    if (!rows.length) { box.appendChild(emptyBox("داده‌ای برای نمایش نیست.")); return; }
    legend(box, [{ color: PAL.inc[1], label: "مثبت" }, { color: PAL.exp[1], label: "منفی" }]);
    var m = makeCanvas(box, height), hits = { list: [] };
    function draw(hi) {
      var w = m.fit(), ctx = m.ctx, h = height;
      ctx.clearRect(0, 0, w, h);
      var pad = { l: 76, r: 10, t: 14, b: 26 };
      var nets = rows.map(function (r) { return r.net; });
      var maxV = niceMax(Math.max(1, Math.max.apply(null, nets)));
      var rawMin = Math.min(0, Math.min.apply(null, nets));
      var minV = rawMin < 0 ? -niceMax(-rawMin) : 0;
      drawGrid(ctx, w, h, pad, maxV, minV);
      var span = (maxV - minV) || 1;
      var slot = (w - pad.l - pad.r) / rows.length;
      var bw = Math.max(3, Math.min(22, slot * 0.62));
      var y0 = h - pad.b - (h - pad.t - pad.b) * ((0 - minV) / span);
      hits.list = [];
      var every = Math.max(1, Math.ceil(rows.length / 8));
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      rows.forEach(function (r, i) {
        var cx = w - pad.r - slot * (i + 0.5);
        var y = h - pad.b - (h - pad.t - pad.b) * ((r.net - minV) / span);
        if (i === hi) { ctx.fillStyle = "rgba(238,176,93,.20)"; ctx.fillRect(cx - slot / 2, pad.t, slot, h - pad.t - pad.b); }
        var up = r.net >= 0, bh = Math.max(2, Math.abs(y0 - y));
        ctx.fillStyle = vGrad(ctx, Math.min(y, y0), Math.max(y, y0), up ? PAL.inc : PAL.exp.slice().reverse());
        roundTop(ctx, cx - bw / 2, up ? y0 - bh : y0, bw, bh, Math.min(6, bw / 2), !up);
        ctx.fill();
        if (r.label && (i % every === 0)) { ctx.fillStyle = PAL.muted; ctx.font = "10px " + FONT; ctx.fillText(r.label, cx, h - 8); }
        hits.list.push({ x0: cx - slot / 2, x1: cx + slot / 2, html: "<b class=\"fp-tip-h\">" + esc(r.label || "") + "</b>" + tipRow(up ? PAL.inc[1] : PAL.exp[1], "خالص", money(r.net)) });
      });
    }
    draw(-1);
    wireTip(box, m.cv, draw, hits);
    charts.push(function () { draw(-1); });
  }

  /* ---------------------------------------------------------- جدول‌ها ---- */

  function table(headers, rows, opts) {
    opts = opts || {};
    var wrap = el("div", "fp-table-wrap");
    var t = el("table", "fp-table");
    var thead = el("thead");
    var trh = el("tr");
    headers.forEach(function (h) { trh.appendChild(el("th", "", h)); });
    thead.appendChild(trh);
    var tbody = el("tbody");
    if (!rows || !rows.length) {
      var tr0 = el("tr");
      var td0 = el("td", "fp-empty", opts.emptyText || "موردی ثبت نشده است.");
      td0.colSpan = headers.length;
      tr0.appendChild(td0);
      tbody.appendChild(tr0);
    } else {
      rows.forEach(function (cells) {
        var tr = el("tr");
        (cells || []).forEach(function (c) {
          var td = el("td");
          if (c instanceof Node) td.appendChild(c);
          else td.textContent = (c === null || c === undefined) ? "—" : String(c);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }
    t.appendChild(thead);
    t.appendChild(tbody);
    wrap.appendChild(t);
    return wrap;
  }

  function kpi(label, value, sub, accent, icon) {
    var box = el("div", "fp-kpi");
    if (accent) box.style.setProperty("--fp-accent", accent);
    var head = el("div", "fp-kpi-head");
    if (icon) head.appendChild(el("span", "fp-kpi-ico", icon));
    head.appendChild(el("div", "fp-kpi-label", label));
    box.appendChild(head);
    box.appendChild(el("div", "fp-kpi-value num", value));
    if (sub) {
      var s = el("div", "fp-kpi-sub");
      if (sub.node) s.appendChild(sub.node);
      else s.textContent = sub;
      box.appendChild(s);
    }
    return box;
  }

  function changeSub(v, goodWhenUp) {
    var cls = v > 0 ? (goodWhenUp ? "fp-up" : "fp-down") : (v < 0 ? (goodWhenUp ? "fp-down" : "fp-up") : "fp-neutral");
    var arrow = v > 0 ? "▲" : (v < 0 ? "▼" : "•");
    var s = el("span", cls, arrow + " " + pctText(Math.abs(v)).replace("+", "") + " نسبت به دورهٔ قبل");
    return { node: s };
  }

  function card(title, tools) {
    var c = el("div", "fp-card");
    if (title || tools) {
      var head = el("div", "fp-card-head");
      if (title) head.appendChild(el("div", "fp-card-title", title));
      var t = el("div", "fp-card-tools");
      (tools || []).forEach(function (x) { if (x) t.appendChild(x); });
      head.appendChild(t);
      c.appendChild(head);
    }
    return c;
  }

  /* ------------------------------------------------------------- پوسته ---- */

  var NAV = [
    { key: "dashboard", icon: "🏠", label: "داشبورد" },
    { key: "transactions", icon: "🧾", label: "تراکنش‌ها" },
    { key: "accounts", icon: "🏦", label: "حساب‌ها" },
    { key: "categories", icon: "🏷️", label: "دسته‌بندی" },
    { key: "budgets", icon: "🎯", label: "بودجه" },
    { key: "goals", icon: "🐷", label: "اهداف" },
    { key: "debts", icon: "🤝", label: "بدهی/طلب" },
    { key: "recurring", icon: "🔁", label: "تکرارشونده" },
    { key: "assets", icon: "💎", label: "دارایی‌ها" },
    { key: "fx", icon: "💱", label: "ارز" },
    { key: "reports", icon: "📊", label: "گزارش‌ها" },
    { key: "notifications", icon: "🔔", label: "اعلان‌ها" },
    { key: "settings", icon: "⚙️", label: "تنظیمات" },
  ];

  // بخش‌هایی که فیلتر بازهٔ زمانی برایشان معنا دارد؛ در بقیه، نوار بازه
  // پنهان می‌شود تا صفحه شلوغ و گمراه‌کننده نباشد.
  var RANGE_VIEWS = {
    dashboard: 1, transactions: 1, categories: 1, budgets: 1, goals: 1,
    debts: 1, reports: 1, notifications: 1,
  };

  var RANGES = [
    { key: "today", label: "امروز" },
    { key: "week", label: "این هفته" },
    { key: "month", label: "این ماه" },
    { key: "last_month", label: "ماه گذشته" },
    { key: "quarter", label: "۳ ماه" },
    { key: "year", label: "امسال" },
    { key: "all", label: "همه" },
  ];

  function buildShell() {
    clear(paneEl);
    var shell = el("div", "fp-shell");

    var top = el("div", "fp-top");
    var heading = el("div", "fp-heading");
    var eyebrow = el("div", "fp-eyebrow");
    eyebrow.appendChild(el("b", "", "💰"));
    eyebrow.appendChild(el("span", "", "پنل مالی شخصی • " + jDate(C.dayOf(C.nowIso()))));
    heading.appendChild(eyebrow);
    heading.appendChild(el("div", "fp-h1", "مدیریت خرج و درآمد"));
    heading.appendChild(el("div", "fp-sub", "ثبت، بودجه‌بندی، پس‌انداز و تحلیل مالی در یک پنل."));
    top.appendChild(heading);

    var btns = el("div", "fp-topbtns");
    btns.appendChild(btn("⚡ ثبت سریع", "primary", function () { if (actions.quickAdd) actions.quickAdd(); }, "ثبت سریع تراکنش (Ctrl+I)"));
    btns.appendChild(btn("🔄 انتقال", "", function () { if (actions.transfer) actions.transfer(); }, "انتقال وجه بین حساب‌ها"));
    btns.appendChild(btn("🧾 گروهی", "", function () { if (actions.group) actions.group(); }, "ثبت چند تراکنش با هم"));
    btns.appendChild(btn("🎙️ صوتی", "", function () { if (actions.voice) actions.voice(); }, "ثبت با ورودی صوتی"));
    top.appendChild(btns);
    shell.appendChild(top);

    var nav = el("div", "fp-nav");
    nav.id = "fpNav";
    NAV.forEach(function (n) {
      var b = el("button", "fp-navbtn");
      b.type = "button";
      b.dataset.view = n.key;
      b.appendChild(el("span", "", n.icon));
      b.appendChild(el("span", "", n.label));
      if (n.key === "notifications") {
        var nb = el("span", "fp-nbadge", "۰");
        nb.id = "fpNavBadge";
        nb.style.display = "none";
        b.appendChild(nb);
      }
      b.addEventListener("click", function () { go(n.key); });
      nav.appendChild(b);
    });
    shell.appendChild(nav);

    var rb = el("div", "fp-rangebar");
    var chips = el("div", "fp-chips");
    RANGES.forEach(function (r) {
      var c = el("button", "fp-chip", r.label);
      c.type = "button";
      c.dataset.range = r.key;
      c.addEventListener("click", function () { setRange(r.key); });
      chips.appendChild(c);
    });
    rb.appendChild(chips);

    var rangeToggle = el("button", "fp-range-toggle", "📅 بازهٔ دلخواه");
    rangeToggle.type = "button";
    rangeToggle.setAttribute("aria-expanded", "false");
    rangeToggle.addEventListener("click", function () {
      var open = rb.classList.toggle("custom-open");
      rangeToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    rb.appendChild(rangeToggle);

    var custom = el("div", "fp-customrange");
    var inA = input({ placeholder: "۱۴۰۴/۰۸/۰۱", dir: "ltr" });
    var inB = input({ placeholder: "۱۴۰۴/۰۸/۳۰", dir: "ltr" });
    inA.style.width = "96px"; inB.style.width = "96px";
    custom.appendChild(el("span", "fp-help", "از"));
    custom.appendChild(inA);
    custom.appendChild(el("span", "fp-help", "تا"));
    custom.appendChild(inB);
    custom.appendChild(btn("اعمال", "small", function () {
      var a = Jalali.parseJalaliInput(inA.value);
      var b = Jalali.parseJalaliInput(inB.value);
      if (!a || !b) { Dlg.warn("تاریخ‌ها را به شکل ۱۴۰۴/۰۸/۰۱ وارد کنید."); return; }
      var start = Jalali.toGregorianIso(a.jy, a.jm, a.jd, 0, 0).slice(0, 10);
      var end = Jalali.toGregorianIso(b.jy, b.jm, b.jd, 23, 59).slice(0, 10);
      if (start > end) { Dlg.warn("تاریخ شروع بعد از تاریخ پایان است."); return; }
      state.customStart = start;
      state.customEnd = end;
      state.rangeKey = "custom";
      C.setSettings({ range: "custom", customStart: start, customEnd: end });
      markRange();
      render();
    }));
    rb.appendChild(custom);

    var sum = el("div", "fp-rangesum");
    sum.id = "fpRangeSum";
    rb.appendChild(sum);
    shell.appendChild(rb);
    rb.id = "fpRangeBar";

    var body = el("div", "fp-body");
    body.id = "fpBody";
    shell.appendChild(body);

    paneEl.appendChild(shell);
    markRange();
    markNav();
  }

  function markNav() {
    var shellEl = document.querySelector(".fp-shell");
    if (shellEl) {
      shellEl.classList.toggle("is-home", state.view === "dashboard");
      shellEl.classList.toggle("no-range", !RANGE_VIEWS[state.view]);
    }
    // تیتر هدر با بخش فعال هماهنگ می‌شود تا در نماهای دیگر هم معلوم باشد کجاییم
    var h1El = document.querySelector(".fp-h1");
    if (h1El) {
      var navItem = NAV.filter(function (n) { return n.key === state.view; })[0];
      h1El.textContent = state.view === "dashboard" ? "مدیریت خرج و درآمد" : (navItem ? navItem.label : "خرج و درآمد");
    }
    var nav = document.getElementById("fpNav");
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll(".fp-navbtn"), function (b) {
      b.classList.toggle("active", b.dataset.view === state.view);
    });
    // بخش فعال همیشه در دید باشد (نوار افقی گوشی)
    var active = nav.querySelector(".fp-navbtn.active");
    if (active && nav.scrollWidth > nav.clientWidth + 4) {
      try { active.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); } catch (e) {}
    }
    var nb = document.getElementById("fpNavBadge");
    if (nb) {
      var n = (state.notes || []).length;
      nb.textContent = TextFmt.faDigits(n);
      nb.style.display = n ? "inline-flex" : "none";
    }
  }

  function markRange() {
    var bar = document.querySelector(".fp-rangebar");
    if (!bar) return;
    Array.prototype.forEach.call(bar.querySelectorAll(".fp-chip"), function (c) {
      c.classList.toggle("active", c.dataset.range === state.rangeKey);
    });
    if (state.rangeKey === "custom") bar.classList.add("custom-open");
    var sum = document.getElementById("fpRangeSum");
    if (!sum) return;
    var r = currentRange();
    sum.textContent = r.label + " • " + jDate(r.start) + " تا " + jDate(r.end);
  }

  function currentRange() {
    if (state.rangeKey === "custom" && state.customStart && state.customEnd) {
      return { start: state.customStart, end: state.customEnd, key: "custom", label: "بازهٔ دلخواه" };
    }
    return C.rangePreset(state.rangeKey === "custom" ? "month" : state.rangeKey);
  }

  /* ------------------------------------------------------------- رندر ---- */

  function render(silent) {
    var body = document.getElementById("fpBody");
    if (!body) return;
    charts = [];
    clear(body);
    state.notes = C.notifications();
    markNav();
    var fn = renderers[state.view] || renderers.dashboard;
    if (!fn) { body.appendChild(emptyBox("این بخش در دسترس نیست.")); return; }
    try {
      fn(body);
    } catch (e) {
      body.appendChild(emptyBox("خطا در نمایش این بخش: " + (e && e.message ? e.message : e)));
    }
    // انیمیشن کوتاه ورود برای محتوای تازه (در به‌روزرسانی خودکار نرخ‌ها پرش و چشمک نمی‌زنیم)
    if (!silent) {
      body.classList.remove("fp-enter");
      void body.offsetWidth;
      body.classList.add("fp-enter");
    }
  }

  function refresh() { if (paneEl) render(); }

  /* به‌روزرسانی بی‌صدای صفحه پس از رسیدن نرخ‌های تازه: اگر پنجره‌ای باز است یا
     کاربر مشغول نوشتن است صبر می‌کند و اسکرول را سر جایش نگه می‌دارد. */
  var LIVE_VIEWS = { dashboard: 1, accounts: 1, assets: 1, fx: 1, goals: 1 };
  function liveRefresh() {
    var body = document.getElementById("fpBody");
    if (!body || !paneEl || !LIVE_VIEWS[state.view]) return;
    if (document.querySelector(".fp-overlay")) return;
    var ae = document.activeElement;
    if (ae && body.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return;
    var scroller = body.closest ? body.closest(".tab-pane") : null;
    var top = scroller ? scroller.scrollTop : 0;
    state.notes = C.notifications();
    render(true);
    if (scroller) scroller.scrollTop = top;
  }

  function go(view) {
    state.view = view;
    state.limit = 60;
    C.setSettings({ view: view });
    markNav();
    render();
    // با عوض‌شدن بخش، از بالای همان بخش شروع کن تا هدر و فیلترها زیر
    // نوار چسبان پنهان نمانند.
    var body = document.getElementById("fpBody");
    var scroller = body && body.closest ? body.closest(".tab-pane") : null;
    if (scroller && scroller.scrollTo) {
      try { scroller.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { scroller.scrollTop = 0; }
    }
  }

  function setRange(key) {
    state.rangeKey = key;
    if (key !== "custom") { state.customStart = null; state.customEnd = null; }
    C.setSettings({ range: key });
    markRange();
    render();
  }

  function afterChange() {
    state.notes = C.notifications();
    render();
    if (typeof onChangeCb === "function") {
      try { onChangeCb(); } catch (e) { /* جلوی حلقهٔ رفرش را نگیر */ }
    }
  }

  function mount(pane, onChange) {
    C = global.FinanceCore;
    if (!C) return;
    paneEl = pane;
    onChangeCb = onChange;
    C.init();
    var s = C.getSettings();
    state.view = s.view && NAV.some(function (n) { return n.key === s.view; }) ? s.view : "dashboard";
    state.rangeKey = s.range || "month";
    state.customStart = s.customStart || null;
    state.customEnd = s.customEnd || null;
    buildShell();
    render();
    // نرخ ارز و طلا را خودکار از tgju بگیر و با رسیدن نرخ تازه، صفحه را به‌روز کن
    if (global.FxLive) {
      if (!fxHooked) {
        fxHooked = true;
        global.FxLive.onChange(function (st) { if (st.state === "ok") liveRefresh(); });
      }
      global.FxLive.start();
    }
  }
  var fxHooked = false;

  /* ---------------------------------------------------- چاپ و دانلود ---- */

  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function prTable(headers, rows) {
    return '<table class="pr-tbl"><thead><tr>' + headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) {
        return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table>";
  }

  function printReport(title, bodyHtml) {
    var area = document.getElementById("printArea");
    if (!area) {
      area = el("div");
      area.id = "printArea";
      document.body.appendChild(area);
    }
    area.innerHTML =
      '<div class="pr-band">' + esc(title) + "</div>" +
      '<div class="pr-meta">تاریخ گزارش: ' + TextFmt.faDigits(Jalali.formatJalali(new Date().toISOString(), false)) + "</div>" +
      '<div class="pr-body">' + bodyHtml + "</div>" +
      '<div class="pr-foot">مونیو — گزارش مالی</div>';
    window.print();
  }

  function downloadJson(name, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1200);
  }

  function toast(icon, title, msg, color) {
    if (global.Toast) Toast.show(icon || "✅", title || "", msg || "", color || "#2E7D32");
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 200);
    };
  }

  function register(map) {
    Object.keys(map || {}).forEach(function (k) { renderers[k] = map[k]; });
  }

  global.FinanceUI = {
    get state() { return state; },
    set state(v) { state = v; },
    get actions() { return actions; },
    set actions(v) { actions = v; },
    get core() { return C; },
    register: register,
    mount: mount,
    render: render,
    refresh: refresh,
    liveRefresh: liveRefresh,
    go: go,
    setRange: setRange,
    currentRange: currentRange,
    afterChange: afterChange,
    markNav: markNav,
    markRange: markRange,
    // ابزارها
    el: el, btn: btn, iconBtn: iconBtn, badge: badge, tagChip: tagChip,
    empty: emptyBox, table: table, kpi: kpi, changeSub: changeSub, card: card,
    field: field, input: input, textarea: textarea, selectFrom: selectFrom,
    accountOptions: accountOptions, categoryOptions: categoryOptions, currencyOptions: currencyOptions,
    amountInput: amountInput, dateInput: dateInput, check: check,
    modal: modal, charts: { barGrouped: barGrouped, line: lineChart, pie: pieChart, cashBars: cashBars },
    money: money, moneyPlain: moneyPlain, moneyBase: moneyBase, num: num, pctText: pctText, shortMoney: shortMoney,
    jalali: jalali, jDate: jDate, unit: unit,
    printReport: printReport, prTable: prTable, esc: esc, downloadJson: downloadJson,
    toast: toast, debounce: debounce,
    NAV: NAV, RANGES: RANGES,
  };

  window.addEventListener("resize", debounce(function () {
    charts.forEach(function (fn) {
      try { fn(); } catch (e) { /* نمودار حذف‌شده */ }
    });
  }, 180));
})(window);
