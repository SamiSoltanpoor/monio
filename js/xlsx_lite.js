/* Minimal in-browser .xlsx writer (store-only zip, inline strings).
   API:
     const wb = XLSX_Lite.createWorkbook();
     XLSX_Lite.addSheet(wb, "نام", { rtl:true, freezeRow:n, colWidths:[...] });
     XLSX_Lite.appendRow(sheet, [ {v: value, t:'inlineStr'|'n'|'s', merge: colSpan, bold:bool}, ... ]);
     XLSX_Lite.addMergedTitle(sheet, text, span);   // merges the next appended row
     XLSX_Lite.download(wb, "file.xlsx");           // triggers download
*/
"use strict";

const XLSX_Lite = (() => {

  /* ------------------------- CRC32 + zip writer ------------------------- */
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function makeZip(files) {
    // files: [{name: string, data: Uint8Array}] — STORE method (no compression)
    const enc = new TextEncoder();
    const locals = [];
    const centrals = [];
    let offset = 0;
    files.forEach((f) => {
      const nameBytes = enc.encode(f.name);
      const crc = crc32(f.data);
      const size = f.data.length;
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);      // version needed
      lv.setUint16(6, 0x0800, true);  // UTF-8 flag
      lv.setUint16(8, 0, true);       // method: store
      lv.setUint16(10, 0, true);      // mod time
      lv.setUint16(12, 0x21, true);   // mod date (1980-01-01)
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      locals.push(local, f.data);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      // rest zeros
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centrals.push(central);
      offset += local.length + size;
    });
    const centralSize = centrals.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    const all = [...locals, ...centrals, end];
    const total = all.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    all.forEach((p) => { out.set(p, pos); pos += p.length; });
    return out;
  }

  /* ----------------------------- workbook ------------------------------ */
  const esc = (s) => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function colName(idx) {
    let s = "";
    idx += 1;
    while (idx > 0) {
      const m = (idx - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      idx = Math.floor((idx - 1) / 26);
    }
    return s;
  }

  function createWorkbook() {
    return { sheets: [] };
  }

  function addSheet(wb, name, opts = {}) {
    const sheet = {
      name,
      rtl: opts.rtl !== false,
      freezeRow: opts.freezeRow || 0,
      freezeCol: opts.freezeCol || 0,
      colWidths: opts.colWidths || [],
      rows: [],      // each: {cells:[...], mergeTitle:false}
      merges: [],    // "A1:C1"
    };
    wb.sheets.push(sheet);
    return sheet;
  }

  function appendRow(sheet, cells) {
    sheet.rows.push({ cells, mergeTitle: false });
    return sheet.rows.length - 1; // 0-based row index
  }

  function addMergedTitle(sheet, text, span) {
    const r = appendRow(sheet, [
      { v: text, t: "inlineStr", bold: true, merge: span },
    ]);
    const lastCol = colName(span - 1);
    sheet.merges.push(`A${r + 1}:${lastCol}${r + 1}`);
    return r;
  }

  function sheetXml(sheet) {
    const rowsXml = [];
    sheet.rows.forEach((row, ri) => {
      const cellsXml = [];
      let ci = 0;
      row.cells.forEach((cell) => {
        const ref = colName(ci) + (ri + 1);
        const span = cell.merge || 1;
        const style = cell.bold ? 2 : 1;
        if (cell.t === "n" || typeof cell.v === "number") {
          cellsXml.push(`<c r="${ref}" s="${style}"><v>${Number(cell.v) || 0}</v></c>`);
        } else {
          cellsXml.push(`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(cell.v ?? "")}</t></is></c>`);
        }
        ci += span;
      });
      rowsXml.push(`<row r="${ri + 1}">${cellsXml.join("")}</row>`);
    });

    const colsXml = sheet.colWidths.length
      ? `<cols>${sheet.colWidths.map((w, i) =>
          `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";

    const pane = sheet.freezeRow > 0
      ? `<pane ySplit="${sheet.freezeRow}" topLeftCell="A${sheet.freezeRow + 1}" activePane="bottomLeft" state="frozen"/>`
      : "";

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"${sheet.rtl ? ' rightToLeft="1"' : ""}>${pane}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
${colsXml}
<sheetData>${rowsXml.join("")}</sheetData>
${sheet.merges.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}
</worksheet>`;
  }

  const CONTENT_TYPES = (wb) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${wb.sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
</Types>`;

  const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const WORKBOOK = (wb) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${wb.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;

  const WORKBOOK_RELS = (wb) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${wb.sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}
<Relationship Id="rId${wb.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3">
<font><sz val="11"/><name val="Vazirmatn"/></font>
<font><sz val="11"/><name val="Vazirmatn"/></font>
<font><b/><sz val="12"/><name val="Vazirmatn"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF001D49"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function build(wb) {
    const enc = new TextEncoder();
    const files = [
      { name: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES(wb)) },
      { name: "_rels/.rels", data: enc.encode(ROOT_RELS) },
      { name: "xl/workbook.xml", data: enc.encode(WORKBOOK(wb)) },
      { name: "xl/_rels/workbook.xml.rels", data: enc.encode(WORKBOOK_RELS(wb)) },
      { name: "xl/styles.xml", data: enc.encode(STYLES) },
    ];
    wb.sheets.forEach((s, i) => {
      files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc.encode(sheetXml(s)) });
    });
    return makeZip(files);
  }

  function download(wb, filename) {
    const bytes = build(wb);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  return { createWorkbook, addSheet, appendRow, addMergedTitle, build, download };
})();
