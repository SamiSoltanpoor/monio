/* -*- coding: utf-8 -*-
 * report_pdf.js — ساخت گزارش PDF زیبا (A4، راست‌به‌چپ) با نمودار و جدول
 *
 * گزارش به‌صورت یک صفحهٔ HTML طراحی‌شده ساخته می‌شود و با پنجرهٔ چاپ مرورگر
 * (گزینهٔ «Save as PDF / ذخیره به‌صورت PDF») به فایل PDF تبدیل می‌شود.
 * چاپ در یک iframe جدا انجام می‌شود تا ظاهر خود برنامه به‌هم نخورد.
 */
(function (global) {
  "use strict";

  var TONES = {
    brand: ["#FCEDEA", "#A20222"], good: ["#E6F2E1", "#2B6A0F"], bad: ["#FBE4E4", "#C62828"],
    info: ["#E3F3F7", "#05758A"], warn: ["#FFF2DC", "#B45309"], plain: ["#F6EFE6", "#3B0A15"]
  };
  var PALETTE = ["#A20222", "#D26707", "#EEB05D", "#039FB8", "#2B6A0F", "#7BB76D", "#024BB1", "#401A87", "#D69376", "#9E9E9E"];

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* --------------------------------------------------------- نمودارها ---- */

  /** نمودار حلقه‌ای: items [{label, value, color}] */
  function donut(items, opts) {
    opts = opts || {};
    var total = items.reduce(function (a, x) { return a + Math.max(0, x.value); }, 0);
    var R = 54, W = 24, CIRC = 2 * Math.PI * R;
    var segs = "", acc = 0;
    if (total > 0) {
      items.forEach(function (it, i) {
        var frac = Math.max(0, it.value) / total;
        if (frac <= 0) return;
        var len = frac * CIRC;
        var col = it.color || PALETTE[i % PALETTE.length];
        segs += '<circle cx="80" cy="80" r="' + R + '" fill="none" stroke="' + col + '" stroke-width="' + W +
          '" stroke-dasharray="' + Math.max(0, len - 1.2).toFixed(2) + " " + (CIRC - Math.max(0, len - 1.2)).toFixed(2) +
          '" stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 80 80)"/>';
        acc += len;
      });
    } else {
      segs = '<circle cx="80" cy="80" r="' + R + '" fill="none" stroke="#EADBCB" stroke-width="' + W + '"/>';
    }
    var svg = '<svg class="donut" viewBox="0 0 160 160" width="150" height="150">' + segs +
      '<text x="80" y="76" text-anchor="middle" class="dn-v">' + esc(opts.centerValue || "") + '</text>' +
      '<text x="80" y="95" text-anchor="middle" class="dn-l">' + esc(opts.centerLabel || "") + '</text></svg>';
    var legend = '<div class="legend">' + items.map(function (it, i) {
      var col = it.color || PALETTE[i % PALETTE.length];
      var pct = total > 0 ? (Math.max(0, it.value) / total * 100) : 0;
      return '<div class="lg-row"><span class="lg-dot" style="background:' + col + '"></span>' +
        '<span class="lg-name">' + esc(it.label) + '</span>' +
        '<span class="lg-val">' + esc(it.text !== undefined ? it.text : it.value) + '</span>' +
        '<span class="lg-pct">' + esc(opts.pct ? opts.pct(pct) : pct.toFixed(0) + "%") + '</span></div>';
    }).join("") + '</div>';
    return '<div class="donut-wrap">' + svg + legend + '</div>';
  }

  /** نوارهای افقی: items [{label, value, max, text, color, sub}] */
  function bars(items) {
    return '<div class="bars">' + items.map(function (it) {
      var max = it.max || 100;
      var pct = Math.max(0, Math.min(100, max > 0 ? (it.value / max) * 100 : 0));
      var col = it.color || "#D26707";
      return '<div class="bar-row"><div class="bar-head"><span class="bar-name">' + esc(it.label) + '</span>' +
        '<span class="bar-text">' + esc(it.text || "") + '</span></div>' +
        '<div class="bar-track"><i style="width:' + pct.toFixed(1) + '%;background:' + col + '"></i></div>' +
        (it.sub ? '<div class="bar-sub">' + esc(it.sub) + '</div>' : "") + '</div>';
    }).join("") + '</div>';
  }

  /** نمودار ستونی درآمد/هزینه: series [{label, a, b}] */
  function groupedBars(series, opts) {
    opts = opts || {};
    var W = 700, H = 170, padB = 22, padT = 8, n = series.length;
    if (!n) return '<div class="empty">دادهای برای نمودار نیست.</div>';
    var max = 0;
    series.forEach(function (s) { max = Math.max(max, s.a || 0, s.b || 0); });
    if (max <= 0) max = 1;
    var slot = W / n, bw = Math.min(18, slot * 0.34);
    var out = '<svg class="gbars" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">';
    for (var g = 0; g <= 3; g++) {
      var y = padT + (H - padB - padT) * (g / 3);
      out += '<line x1="0" x2="' + W + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#EFE3D6" stroke-width="1"/>';
    }
    var step = Math.ceil(n / 14);
    series.forEach(function (s, i) {
      var cx = slot * i + slot / 2;
      var hA = (H - padB - padT) * ((s.a || 0) / max), hB = (H - padB - padT) * ((s.b || 0) / max);
      var base = H - padB;
      out += '<rect x="' + (cx - bw - 1).toFixed(1) + '" y="' + (base - hA).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hA.toFixed(1) + '" rx="3" fill="' + (opts.colorA || "#2B6A0F") + '"/>';
      out += '<rect x="' + (cx + 1).toFixed(1) + '" y="' + (base - hB).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hB.toFixed(1) + '" rx="3" fill="' + (opts.colorB || "#C62828") + '"/>';
      if (i % step === 0) out += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="ax">' + esc(s.label) + '</text>';
    });
    out += '</svg>';
    var lg = '<div class="gb-legend"><span><i style="background:' + (opts.colorA || "#2B6A0F") + '"></i>' + esc(opts.labelA || "درآمد") +
      '</span><span><i style="background:' + (opts.colorB || "#C62828") + '"></i>' + esc(opts.labelB || "هزینه") + '</span></div>';
    return lg + out;
  }

  /** نوار دوطرفه برای سود/زیان: items [{label, value, text}] */
  function diverging(items) {
    var max = 0;
    items.forEach(function (it) { max = Math.max(max, Math.abs(it.value)); });
    if (max <= 0) max = 1;
    return '<div class="div-chart">' + items.map(function (it) {
      var w = Math.abs(it.value) / max * 50;
      var pos = it.value >= 0;
      return '<div class="dv-row"><span class="dv-name">' + esc(it.label) + '</span>' +
        '<div class="dv-track"><i class="dv-mid"></i>' +
        '<b class="' + (pos ? "pos" : "neg") + '" style="width:' + w.toFixed(1) + '%;' + (pos ? "right:50%" : "left:50%") + '"></b></div>' +
        '<span class="dv-val ' + (pos ? "pos" : "neg") + '">' + esc(it.text) + '</span></div>';
    }).join("") + '</div>';
  }

  /* ----------------------------------------------------------- جدول ---- */
  function table(b) {
    var align = b.align || [];
    var head = '<thead><tr>' + b.headers.map(function (h, i) { return '<th class="' + (align[i] || "") + '">' + esc(h) + '</th>'; }).join("") + '</tr></thead>';
    var body = '<tbody>' + b.rows.map(function (row) {
      return '<tr>' + row.map(function (cell, i) {
        var v = cell, cls = align[i] || "";
        if (cell && typeof cell === "object") { v = cell.v; if (cell.tone) cls += " t-" + cell.tone; }
        return '<td class="' + cls + '">' + esc(v) + '</td>';
      }).join("") + '</tr>';
    }).join("") + '</tbody>';
    var foot = "";
    if (b.total) {
      foot = '<tfoot><tr>' + b.total.map(function (c, i) {
        var v = c, cls = align[i] || "";
        if (c && typeof c === "object") { v = c.v; if (c.tone) cls += " t-" + c.tone; }
        return '<td class="' + cls + '">' + esc(v) + '</td>';
      }).join("") + '</tr></tfoot>';
    }
    return '<table class="tbl">' + head + body + foot + '</table>' +
      (b.more ? '<div class="more">' + esc(b.more) + '</div>' : "");
  }

  /* ---------------------------------------------------------- بلوک‌ها ---- */
  function kpis(items) {
    return '<div class="kpis">' + items.map(function (k) {
      var t = TONES[k.tone || "plain"] || TONES.plain;
      return '<div class="kpi" style="background:' + t[0] + ';border-color:' + t[1] + '">' +
        '<div class="kpi-l">' + esc(k.label) + '</div>' +
        '<div class="kpi-v" style="color:' + t[1] + '">' + esc(k.value) + '</div>' +
        (k.sub ? '<div class="kpi-s">' + esc(k.sub) + '</div>' : '<div class="kpi-s">&nbsp;</div>') + '</div>';
    }).join("") + '</div>';
  }

  function block(b) {
    switch (b.type) {
      case "section": return '<h2 class="sec"><span style="background:' + (b.color || "#A20222") + '"></span>' + esc(b.title) + '</h2>';
      case "kpis": return kpis(b.items);
      case "donut": return '<div class="card">' + donut(b.items, b) + '</div>';
      case "bars": return '<div class="card">' + bars(b.items) + '</div>';
      case "grouped": return '<div class="card">' + groupedBars(b.series, b) + '</div>';
      case "diverging": return '<div class="card">' + diverging(b.items) + '</div>';
      case "table": return table(b);
      case "note": return '<p class="note">' + esc(b.text) + '</p>';
      case "empty": return '<div class="empty">' + esc(b.text) + '</div>';
      case "pair": return '<div class="pair"><div>' + block(b.left) + '</div><div>' + block(b.right) + '</div></div>';
      case "pagebreak": return '<div class="pb"></div>';
      default: return "";
    }
  }

  var CSS = [
    "@page{size:A4;margin:12mm 11mm 16mm}",
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0}",
    "body{font-family:'Vazirmatn','Tahoma',sans-serif;direction:rtl;color:#3B0A15;font-size:10.5px;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}",
    ".hero{position:relative;border-radius:16px;padding:18px 22px;color:#fff;background:linear-gradient(120deg,#65081A 0%,#A20222 52%,#D26707 100%);overflow:hidden;break-inside:avoid}",
    ".hero:before{content:'';position:absolute;left:-40px;top:-60px;width:220px;height:220px;border-radius:50%;background:rgba(255,255,255,.09)}",
    ".hero:after{content:'';position:absolute;left:90px;bottom:-90px;width:200px;height:200px;border-radius:50%;background:rgba(238,176,93,.22)}",
    ".hero-in{position:relative;z-index:1;display:flex;align-items:center;gap:16px}",
    ".logo{width:58px;height:58px;border-radius:15px;background:#fff;padding:4px;flex:none;box-shadow:0 6px 16px rgba(0,0,0,.25)}",
    ".logo img{width:100%;height:100%;border-radius:11px;object-fit:cover;display:block}",
    ".hero-t{flex:1;min-width:0}",
    ".brand{font-size:10px;letter-spacing:.3px;opacity:.85;font-weight:700}",
    ".hero h1{margin:2px 0 3px;font-size:22px;font-weight:900;line-height:1.35}",
    ".hero p{margin:0;font-size:11.5px;opacity:.92}",
    ".chips{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}",
    ".chip{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:2px 11px;font-size:9.5px;font-weight:700}",
    ".kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:13px 0 4px}",
    ".kpi{border-radius:13px;padding:10px 12px;border-top:3px solid;break-inside:avoid}",
    ".kpi-l{font-size:9.5px;color:#7A4A55;font-weight:800}",
    ".kpi-v{font-size:16.5px;font-weight:900;line-height:1.5;margin-top:1px;word-break:break-word}",
    ".kpi-s{font-size:8.8px;color:#8d7378;margin-top:1px}",
    ".sec{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:900;color:#65081A;margin:17px 0 8px;break-after:avoid}",
    ".sec span{width:5px;height:17px;border-radius:3px;display:inline-block}",
    ".card{border:1px solid #EBD9C7;border-radius:13px;padding:12px 14px;background:#FFFCF8;break-inside:avoid}",
    ".pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}",
    ".donut-wrap{display:flex;align-items:center;gap:14px}",
    ".donut{flex:none}",
    ".dn-v{font-size:13px;font-weight:900;fill:#3B0A15}",
    ".dn-l{font-size:8.5px;fill:#8d7378}",
    ".legend{flex:1;min-width:0}",
    ".lg-row{display:flex;align-items:center;gap:6px;padding:2.5px 0;border-bottom:1px dashed #EBD9C7;font-size:9.8px}",
    ".lg-row:last-child{border-bottom:0}",
    ".lg-dot{width:9px;height:9px;border-radius:3px;flex:none}",
    ".lg-name{flex:1;min-width:0;font-weight:700}",
    ".lg-val{color:#3B0A15;font-weight:800}",
    ".lg-pct{width:34px;text-align:left;color:#8d7378;font-weight:700}",
    ".bar-row{margin-bottom:9px}.bar-row:last-child{margin-bottom:0}",
    ".bar-head{display:flex;justify-content:space-between;gap:8px;font-size:10px;font-weight:800;margin-bottom:3px}",
    ".bar-text{color:#7A4A55;font-weight:700}",
    ".bar-track{height:9px;border-radius:99px;background:#F1E4D6;overflow:hidden}",
    ".bar-track i{display:block;height:100%;border-radius:99px}",
    ".bar-sub{font-size:8.8px;color:#8d7378;margin-top:2px}",
    ".gbars{width:100%;height:auto;display:block}",
    ".gbars .ax{font-size:9px;fill:#8d7378}",
    ".gb-legend{display:flex;gap:14px;font-size:9.5px;font-weight:800;margin-bottom:4px}",
    ".gb-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-left:5px;vertical-align:middle}",
    ".dv-row{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:9.8px}",
    ".dv-name{width:26%;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".dv-track{position:relative;flex:1;height:11px;background:#F6EFE6;border-radius:99px}",
    ".dv-mid{position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:#C9B5A2}",
    ".dv-track b{position:absolute;top:0;bottom:0;border-radius:99px}",
    ".dv-track b.pos{background:#2B6A0F}.dv-track b.neg{background:#C62828}",
    ".dv-val{width:24%;text-align:left;font-weight:900}",
    ".pos{color:#2B6A0F}.neg{color:#C62828}",
    ".tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:9.6px;border:1px solid #EBD9C7;border-radius:11px;overflow:hidden}",
    ".tbl thead{display:table-header-group}.tbl tfoot{display:table-row-group}",
    ".tbl th{background:linear-gradient(90deg,#A20222,#C0390F);color:#fff;font-weight:800;padding:6px 8px;text-align:right;font-size:9.4px}",
    ".tbl td{padding:5px 8px;border-top:1px solid #F1E4D6}",
    ".tbl tbody tr:nth-child(even) td{background:#FBF3EA}",
    ".tbl tr{break-inside:avoid}",
    ".tbl .c{text-align:center}.tbl .l{text-align:left}",
    ".tbl .n{text-align:center;font-variant-numeric:tabular-nums}",
    ".tbl tfoot td{background:#F8DCC0;color:#65081A;font-weight:900;border-top:2px solid #D26707}",
    ".t-pos{color:#2B6A0F;font-weight:800}.t-neg{color:#C62828;font-weight:800}.t-muted{color:#9A8A8E}.t-strong{font-weight:900}",
    ".more,.note{font-size:9px;color:#8d7378;margin:6px 2px 0}",
    ".empty{border:1px dashed #D9C4AE;border-radius:12px;padding:14px;text-align:center;color:#8d7378;font-size:10px}",
    ".pb{break-after:page;height:0}",
    ".foot{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:space-between;font-size:8.5px;color:#9A8A8E;border-top:1px solid #EBD9C7;padding-top:4px}"
  ].join("\n");

  /** spec → سند کامل HTML */
  function buildHtml(spec) {
    var base = "";
    try { base = '<base href="' + esc(document.baseURI) + '">'; } catch (e) { /* بیرون از مرورگر */ }
    var logo = spec.logo === false ? "" : '<div class="logo"><img src="assets/mon.jpg?v=2" alt=""></div>';
    var chips = (spec.meta || []).map(function (m) { return '<span class="chip">' + esc(m) + '</span>'; }).join("");
    var body = (spec.blocks || []).map(block).join("\n");
    return '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">' + base +
      '<title>' + esc(spec.docTitle || spec.title || "گزارش مونیو") + '</title>' +
      '<link rel="stylesheet" href="css/fonts.css"><style>' + CSS + '</style></head><body>' +
      '<header class="hero"><div class="hero-in">' + logo +
      '<div class="hero-t"><div class="brand">مونیو • ' + esc(spec.brand || "گزارش مالی") + '</div><h1>' + esc(spec.title || "") + '</h1>' +
      (spec.subtitle ? '<p>' + esc(spec.subtitle) + '</p>' : "") + '</div></div>' +
      (chips ? '<div class="chips">' + chips + '</div>' : "") + '</header>' +
      body +
      '<div class="foot"><span>مونیو — ' + esc(spec.brand || "گزارش مالی") + '</span><span>' + esc(spec.footer || "") + '</span></div>' +
      '</body></html>';
  }

  /** چاپ / ذخیرهٔ PDF در یک iframe جدا */
  function print(spec) {
    return new Promise(function (resolve, reject) {
      var old = document.getElementById("reportPrintFrame");
      if (old) old.remove();
      var fr = document.createElement("iframe");
      fr.id = "reportPrintFrame";
      fr.setAttribute("aria-hidden", "true");
      fr.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
      var done = false;
      function cleanup() { setTimeout(function () { try { fr.remove(); } catch (e) {} }, 1500); }
      fr.onload = function () {
        if (done) return;
        done = true;
        var w = fr.contentWindow, d = fr.contentDocument;
        var ready = (d.fonts && d.fonts.ready) ? d.fonts.ready : Promise.resolve();
        var imgs = Array.prototype.map.call(d.images || [], function (im) {
          return im.complete ? Promise.resolve() : new Promise(function (r) { im.onload = im.onerror = r; });
        });
        Promise.race([Promise.all([ready].concat(imgs)), new Promise(function (r) { setTimeout(r, 2500); })]).then(function () {
          try {
            w.addEventListener("afterprint", cleanup);
            w.focus();
            w.print();
            resolve(true);
          } catch (e) { cleanup(); reject(e); }
          setTimeout(cleanup, 60000);
        });
      };
      fr.srcdoc = buildHtml(spec);
      document.body.appendChild(fr);
    });
  }

  global.ReportPdf = { buildHtml: buildHtml, print: print, donut: donut, bars: bars, PALETTE: PALETTE };
})(typeof window !== "undefined" ? window : globalThis);
