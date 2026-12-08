/* -*- coding: utf-8 -*-
 * report_xlsx.js — نویسندهٔ فایل اکسل (.xlsx) با ظاهر زیبا، بدون هیچ کتابخانهٔ بیرونی
 *
 * امکانات: راست‌به‌چپ، رنگ و فونت و حاشیه، ردیف‌های راه‌راه، ردیف جمع با فرمول،
 *          نوار داده‌ای (Data Bar)، ادغام سلول، فریز، فیلتر، تنظیم چاپ A4.
 *
 * نمونه:
 *   var wb = ReportXlsx.workbook({ title: "گزارش", creator: "مونیو" });
 *   var sh = wb.sheet("خلاصه", { cols: [20, 16, 16], tab: "A20222" });
 *   sh.banner("مونیو", "گزارش مالی", 3);
 *   sh.table(["نام", "مبلغ"], [["الف", 1000]], { formats: ["text", "money"] });
 *   wb.download("report.xlsx");
 */
(function (global) {
  "use strict";

  var FONT = "Tahoma";
  var C = {
    maroon: "65081A", red: "A20222", orange: "D26707", amber: "EEB05D", cream: "FBF3EA", cream2: "F6EBDD",
    ink: "3B0A15", ink2: "7A4A55", line: "E6D5C6", green: "2B6A0F", greenBg: "E6F2E1",
    redBg: "FBE4E4", redText: "C62828", teal: "039FB8", blue: "024BB1", white: "FFFFFF", gray: "9A8A8E"
  };

  /* ------------------------------------------------------------- ZIP ---- */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(str) { return new TextEncoder().encode(str); }

  function makeZip(files) {
    var chunks = [], central = [], offset = 0;
    var d = new Date();
    var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var name = utf8(f.name), data = typeof f.data === "string" ? utf8(f.data) : f.data;
      var crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    var all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    var total = all.reduce(function (a, b) { return a + b.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    all.forEach(function (b) { out.set(b, pos); pos += b.length; });
    return out;
  }

  /* ------------------------------------------------------------ ابزار ---- */
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      // نویسه‌های کنترلی که در XML مجاز نیستند
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  }
  function colName(idx) {
    var s = "";
    idx += 1;
    while (idx > 0) { var m = (idx - 1) % 26; s = String.fromCharCode(65 + m) + s; idx = Math.floor((idx - 1) / 26); }
    return s;
  }
  function ref(r, c) { return colName(c) + (r + 1); }

  /* ---------------------------------------------------- ثبت سبک‌ها ---- */
  function Styles() {
    this.fonts = []; this.fills = []; this.borders = []; this.numFmts = []; this.xfs = [];
    this.index = {};
    this.fonts.push('<font><sz val="10"/><name val="' + FONT + '"/></font>');
    this.fills.push('<fill><patternFill patternType="none"/></fill>');
    this.fills.push('<fill><patternFill patternType="gray125"/></fill>');
    this.borders.push('<border><left/><right/><top/><bottom/><diagonal/></border>');
    this.xfs.push('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
  }
  Styles.prototype._pick = function (list, xml) {
    var i = list.indexOf(xml);
    if (i < 0) { list.push(xml); i = list.length - 1; }
    return i;
  };
  /** spec: { b, i, sz, color, fill, border:'all'|'bottom'|'top'|'none', bcolor, h, v, wrap, fmt, indent } */
  Styles.prototype.get = function (spec) {
    spec = spec || {};
    var key = JSON.stringify(spec);
    if (this.index[key] !== undefined) return this.index[key];
    var font = '<font>' + (spec.b ? "<b/>" : "") + (spec.i ? "<i/>" : "") +
      '<sz val="' + (spec.sz || 10) + '"/><color rgb="FF' + (spec.color || C.ink) + '"/><name val="' + FONT + '"/></font>';
    var fontId = this._pick(this.fonts, font);
    var fillId = 0;
    if (spec.fill) fillId = this._pick(this.fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + spec.fill + '"/><bgColor indexed="64"/></patternFill></fill>');
    var bc = '<color rgb="FF' + (spec.bcolor || C.line) + '"/>';
    var side = function (name, on, style) { return on ? '<' + name + ' style="' + (style || "thin") + '">' + bc + '</' + name + '>' : '<' + name + '/>'; };
    var bd = spec.border || "none";
    var all = bd === "all";
    var border = '<border>' + side("left", all) + side("right", all) + side("top", all || bd === "top") +
      side("bottom", all || bd === "bottom" || bd === "thick", bd === "thick" ? "medium" : "thin") + '<diagonal/></border>';
    var borderId = this._pick(this.borders, border);
    var numId = 0;
    if (spec.fmt) {
      var builtin = { "0": 1, "0.00": 2, "#,##0": 3, "#,##0.00": 4, "0%": 9, "0.00%": 10 };
      if (builtin[spec.fmt] !== undefined) numId = builtin[spec.fmt];
      else {
        var fi = this.numFmts.indexOf(spec.fmt);
        if (fi < 0) { this.numFmts.push(spec.fmt); fi = this.numFmts.length - 1; }
        numId = 164 + fi;
      }
    }
    var al = '<alignment horizontal="' + (spec.h || "right") + '" vertical="' + (spec.v || "center") + '"' +
      (spec.wrap ? ' wrapText="1"' : "") + (spec.indent ? ' indent="' + spec.indent + '"' : "") + ' readingOrder="2"/>';
    var xf = '<xf numFmtId="' + numId + '" fontId="' + fontId + '" fillId="' + fillId + '" borderId="' + borderId +
      '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' + al + '</xf>';
    this.xfs.push(xf);
    this.index[key] = this.xfs.length - 1;
    return this.index[key];
  };
  Styles.prototype.xml = function () {
    var nf = this.numFmts.map(function (f, i) { return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + esc(f) + '"/>'; }).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (nf ? '<numFmts count="' + this.numFmts.length + '">' + nf + '</numFmts>' : "") +
      '<fonts count="' + this.fonts.length + '">' + this.fonts.join("") + '</fonts>' +
      '<fills count="' + this.fills.length + '">' + this.fills.join("") + '</fills>' +
      '<borders count="' + this.borders.length + '">' + this.borders.join("") + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + this.xfs.length + '">' + this.xfs.join("") + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  };

  /* -------------------------------------------------------- برگه ---- */
  var FMT = {
    text: { h: "right" },
    center: { h: "center" },
    num: { fmt: "#,##0", h: "center" },
    money: { fmt: "#,##0", h: "center" },
    dec: { fmt: "#,##0.00", h: "center" },
    pct: { fmt: '0.0"٪"', h: "center" },
    date: { h: "center" }
  };

  function Sheet(wb, name, opts) {
    this.wb = wb; this.name = String(name).replace(/[\[\]:*?\/\\]/g, " ").slice(0, 31);
    opts = opts || {};
    this.opts = opts;
    this.cols = opts.cols || [];
    this.rows = {};       // r -> { cells: {c: xml}, ht }
    this.merges = [];
    this.cond = [];
    this.cursor = 0;
    this.span = opts.span || this.cols.length || 8;
    this.freeze = null;
    this.filter = null;
    this.prio = 1;
  }
  Sheet.prototype._row = function (r) {
    if (!this.rows[r]) this.rows[r] = { cells: {}, ht: null };
    return this.rows[r];
  };
  Sheet.prototype.put = function (r, c, value, style, extra) {
    var s = this.wb.styles.get(style);
    var xml;
    extra = extra || {};
    if (extra.f) {
      var cv = (typeof value === "number" && isFinite(value)) ? '<v>' + value + '</v>' : "";
      xml = '<c r="' + ref(r, c) + '" s="' + s + '"><f>' + esc(extra.f) + '</f>' + cv + '</c>';
    } else if (typeof value === "number" && isFinite(value)) {
      xml = '<c r="' + ref(r, c) + '" s="' + s + '"><v>' + value + '</v></c>';
    } else if (value === null || value === undefined || value === "") {
      xml = '<c r="' + ref(r, c) + '" s="' + s + '"/>';
    } else {
      xml = '<c r="' + ref(r, c) + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + esc(value) + '</t></is></c>';
    }
    this._row(r).cells[c] = xml;
  };
  Sheet.prototype.height = function (r, ht) { this._row(r).ht = ht; };
  Sheet.prototype.merge = function (r1, c1, r2, c2) { this.merges.push(ref(r1, c1) + ":" + ref(r2, c2)); };
  Sheet.prototype.gap = function (n) { this.cursor += (n || 1); return this; };

  /** ردیف تمام‌عرض (ادغام‌شده) با یک سبک؛ سلول‌های ادغام‌شده هم همان سبک را می‌گیرند */
  Sheet.prototype._wide = function (text, style, span, ht) {
    var r = this.cursor++;
    span = span || this.span;
    this.put(r, 0, text, style);
    for (var c = 1; c < span; c++) this.put(r, c, "", style);
    if (span > 1) this.merge(r, 0, r, span - 1);
    if (ht) this.height(r, ht);
    return r;
  };

  /** سربرگ برند: نوار تیره با عنوان بزرگ و زیرعنوان */
  Sheet.prototype.banner = function (title, subtitle, span) {
    span = span || this.span;
    this._wide(title, { b: 1, sz: 20, color: C.white, fill: C.maroon, h: "right", indent: 1 }, span, 40);
    if (subtitle) this._wide(subtitle, { sz: 11, color: "FBE9D0", fill: C.red, h: "right", indent: 1 }, span, 24);
    this._wide("", { fill: C.orange }, span, 4);
    return this;
  };
  /** خط اطلاعات ریز (تاریخ، بازه …) */
  Sheet.prototype.meta = function (text, span) {
    this._wide(text, { sz: 9, color: C.ink2, fill: C.cream, h: "right", indent: 1 }, span, 20);
    return this;
  };
  /** عنوان بخش */
  Sheet.prototype.section = function (text, span, color) {
    this.gap(1);
    this._wide("◼  " + text, { b: 1, sz: 12, color: color || C.red, border: "thick", bcolor: color || C.red, h: "right", indent: 1 }, span, 26);
    return this;
  };
  Sheet.prototype.note = function (text, span) {
    this._wide(text, { sz: 9, i: 1, color: C.gray, h: "right", indent: 1, wrap: 1 }, span, 18);
    return this;
  };

  /**
   * کارت‌های شاخص (KPI): هر آیتم یک کارت رنگی با برچسب و عدد بزرگ.
   * items: [{ label, value, fmt:'money'|'text'|'pct', tone:'good'|'bad'|'brand'|'info'|'warn', note }]
   */
  Sheet.prototype.kpis = function (items, span) {
    span = span || this.span;
    var n = items.length;
    var base = Math.max(1, Math.floor(span / n)), extra = Math.max(0, span - base * n);
    var tones = {
      brand: { bg: "FCEDEA", fg: C.red }, good: { bg: C.greenBg, fg: C.green }, bad: { bg: C.redBg, fg: C.redText },
      info: { bg: "E3F3F7", fg: "05758A" }, warn: { bg: "FFF2DC", fg: "B45309" }
    };
    var r1 = this.cursor++, r2 = this.cursor++, r3 = this.cursor++;
    this.height(r1, 22); this.height(r2, 34); this.height(r3, 18);
    var self = this;
    items.forEach(function (it, i) {
      var t = tones[it.tone || "brand"];
      var w = base + (i < extra ? 1 : 0);
      var c0 = i * base + Math.min(i, extra), c1 = c0 + w - 1;
      var fmt = it.fmt === "money" || it.fmt === undefined && typeof it.value === "number" ? "#,##0" : (it.fmt === "pct" ? '0.0"٪"' : null);
      for (var c = c0; c <= c1; c++) {
        self.put(r1, c, c === c0 ? it.label : "", { b: 1, sz: 9, color: C.ink2, fill: t.bg, h: "center", border: "none" });
        self.put(r2, c, c === c0 ? it.value : "", { b: 1, sz: 16, color: t.fg, fill: t.bg, h: "center", fmt: fmt });
        self.put(r3, c, c === c0 ? (it.note || "") : "", { sz: 8, color: C.gray, fill: t.bg, h: "center" });
      }
      if (c1 > c0) { self.merge(r1, c0, r1, c1); self.merge(r2, c0, r2, c1); self.merge(r3, c0, r3, c1); }
    });
    return this;
  };

  /**
   * جدول: سرستون رنگی، ردیف‌های راه‌راه، ردیف جمع، نوار داده‌ای.
   * rows: آرایه‌ای از آرایه‌ها؛ هر سلول می‌تواند ساده یا { v, tone:'pos'|'neg'|'muted', f }
   * opts: { formats:[...], totals:[colIdx...], totalLabel, bars:{col:'RRGGBB'}, filter:true, startCol:0, wrapCols:[...] }
   */
  Sheet.prototype.table = function (headers, rows, opts) {
    opts = opts || {};
    var formats = opts.formats || [];
    var c0 = opts.startCol || 0;
    var hr = this.cursor++;
    var self = this;
    this.height(hr, 26);
    headers.forEach(function (h, i) {
      self.put(hr, c0 + i, h, { b: 1, sz: 10, color: C.white, fill: C.red, h: "center", border: "all", bcolor: C.maroon, wrap: 1 });
    });
    var first = this.cursor;
    rows.forEach(function (row, ri) {
      var r = self.cursor++;
      var zebra = ri % 2 === 1;
      row.forEach(function (cell, i) {
        var f = FMT[formats[i] || (typeof (cell && cell.v !== undefined ? cell.v : cell) === "number" ? "num" : "text")] || FMT.text;
        var v = cell && typeof cell === "object" && cell.v !== undefined ? cell.v : cell;
        var tone = cell && typeof cell === "object" ? cell.tone : null;
        var st = { sz: 10, fill: zebra ? C.cream : C.white, border: "all", bcolor: C.line, h: f.h, fmt: f.fmt, v: "center" };
        if ((opts.wrapCols || []).indexOf(i) >= 0) st.wrap = 1;
        if (tone === "pos") { st.color = C.green; st.b = 1; }
        else if (tone === "neg") { st.color = C.redText; st.b = 1; }
        else if (tone === "muted") st.color = C.gray;
        else if (tone === "strong") st.b = 1;
        self.put(r, c0 + i, v, st, cell && cell.f ? { f: cell.f } : null);
      });
    });
    var last = this.cursor - 1;
    if (opts.totals && rows.length) {
      var tr = this.cursor++;
      this.height(tr, 24);
      headers.forEach(function (h, i) {
        var isSum = opts.totals.indexOf(i) >= 0;
        var f = FMT[formats[i] || "num"] || FMT.num;
        var sum = 0;
        if (isSum) rows.forEach(function (row) { var x = row[i]; x = x && typeof x === "object" ? x.v : x; if (typeof x === "number") sum += x; });
        var st = { b: 1, sz: 10, color: C.maroon, fill: "F8DCC0", border: "all", bcolor: C.orange, h: f.h, fmt: isSum ? f.fmt : null };
        if (i === 0) self.put(tr, c0, opts.totalLabel || "جمع کل", Object.assign({}, st, { h: "right" }));
        else if (isSum) self.put(tr, c0 + i, sum, st, { f: "SUM(" + ref(first, c0 + i) + ":" + ref(last, c0 + i) + ")" });
        else self.put(tr, c0 + i, "", st);
      });
    }
    if (opts.bars) {
      Object.keys(opts.bars).forEach(function (col) {
        var cc = c0 + Number(col);
        self.cond.push('<conditionalFormatting sqref="' + ref(first, cc) + ':' + ref(last, cc) + '"><cfRule type="dataBar" priority="' + (self.prio++) +
          '"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF' + opts.bars[col] + '"/></dataBar></cfRule></conditionalFormatting>');
      });
    }
    if (opts.filter) this.filter = ref(hr, c0) + ":" + ref(last, c0 + headers.length - 1);
    if (opts.freezeBelowHeader) this.freeze = { row: first };
    return { header: hr, first: first, last: last };
  };

  Sheet.prototype.xml = function () {
    var o = this.opts;
    var rowKeys = Object.keys(this.rows).map(Number).sort(function (a, b) { return a - b; });
    var maxC = 0;
    rowKeys.forEach(function (r) { Object.keys(this.rows[r].cells).forEach(function (c) { if (+c > maxC) maxC = +c; }); }, this);
    var colsXml = this.cols.length ? '<cols>' + this.cols.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join("") + '</cols>' : "";
    var data = rowKeys.map(function (r) {
      var row = this.rows[r];
      var cells = Object.keys(row.cells).map(Number).sort(function (a, b) { return a - b; }).map(function (c) { return row.cells[c]; }).join("");
      return '<row r="' + (r + 1) + '"' + (row.ht ? ' ht="' + row.ht + '" customHeight="1"' : "") + '>' + cells + '</row>';
    }, this).join("");
    var pane = "";
    if (this.freeze) {
      pane = '<pane ySplit="' + this.freeze.row + '" topLeftCell="A' + (this.freeze.row + 1) + '" activePane="bottomRight" state="frozen"/>';
    }
    var lastRow = rowKeys.length ? rowKeys[rowKeys.length - 1] : 0;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetPr>' + (o.tab ? '<tabColor rgb="FF' + o.tab + '"/>' : "") + '<pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<dimension ref="A1:' + ref(lastRow, maxC) + '"/>' +
      '<sheetViews><sheetView rightToLeft="1" showGridLines="0" workbookViewId="0"' + (o.active ? ' tabSelected="1"' : "") + '>' + pane + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="18" customHeight="1"/>' + colsXml +
      '<sheetData>' + data + '</sheetData>' +
      (this.filter ? '<autoFilter ref="' + this.filter + '"/>' : "") +
      (this.merges.length ? '<mergeCells count="' + this.merges.length + '">' + this.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join("") + '</mergeCells>' : "") +
      this.cond.join("") +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="' + (o.landscape ? "landscape" : "portrait") + '" fitToWidth="1" fitToHeight="0"/>' +
      '<headerFooter><oddFooter>&amp;C' + esc(o.footer || "مونیو") + ' — &amp;P / &amp;N</oddFooter></headerFooter>' +
      '</worksheet>';
  };

  /* --------------------------------------------------- کتاب کار ---- */
  function Workbook(meta) {
    this.meta = meta || {};
    this.styles = new Styles();
    this.sheets = [];
  }
  Workbook.prototype.sheet = function (name, opts) {
    opts = opts || {};
    if (!this.sheets.length) opts.active = true;
    var s = new Sheet(this, name, opts);
    this.sheets.push(s);
    return s;
  };
  Workbook.prototype.build = function () {
    var n = this.sheets.length;
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      this.sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("") +
      '</Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
    var wbXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
      this.sheets.map(function (s, i) { return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join("") +
      '</sheets></workbook>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      this.sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join("") +
      '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
    var now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(this.meta.title || "گزارش مونیو") + '</dc:title><dc:creator>' + esc(this.meta.creator || "مونیو") + '</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>';
    var app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Monio</Application></Properties>';

    var files = [
      { name: "[Content_Types].xml", data: ct }, { name: "_rels/.rels", data: rels },
      { name: "docProps/core.xml", data: core }, { name: "docProps/app.xml", data: app },
      { name: "xl/workbook.xml", data: wbXml }, { name: "xl/_rels/workbook.xml.rels", data: wbRels }
    ];
    var sheetXml = this.sheets.map(function (s) { return s.xml(); });   // سبک‌ها هنگام ساخت برگه‌ها ثبت می‌شوند
    files.push({ name: "xl/styles.xml", data: this.styles.xml() });
    sheetXml.forEach(function (x, i) { files.push({ name: "xl/worksheets/sheet" + (i + 1) + ".xml", data: x }); });
    return makeZip(files);
  };
  Workbook.prototype.blob = function () {
    return new Blob([this.build()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  };
  Workbook.prototype.download = function (filename) {
    var blob = this.blob();
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename || "report.xlsx";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };

  global.ReportXlsx = { workbook: function (meta) { return new Workbook(meta); }, COLORS: C, makeZip: makeZip };
})(typeof window !== "undefined" ? window : globalThis);
