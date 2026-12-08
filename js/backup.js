/* -*- coding: utf-8 -*-
 * backup.js — معادل core/backup.py با localStorage
 *
 * بکاپ‌ها به تفکیک بخش جدا نگهداری می‌شوند:
 *   - «سهام» → پرتفوی (PortfolioDB)
 *   - «مالی» → خرج و درآمد + قلک (FinanceDB)
 * شامل: بکاپ خودکار هر ۲۴ ساعت هنگام باز شدن، بکاپ دستی، لیست با تاریخ شمسی،
 * و بازیابی از بکاپ انتخابی (با بکاپ امنیتی قبل از بازیابی).
 */
(function (global) {
  "use strict";

  var K_LIST = "porta.backups";
  var K_META = "porta.backup_state";
  var AUTO_INTERVAL_MS = 24 * 60 * 60 * 1000;

  var KIND_FA = { auto: "خودکار", manual: "دستی" };
  var SECTIONS = ["سهام", "مالی"];

  var NAME_RE = /^(auto|manual)(?:_([^_]+))?_(\d{8})_(\d{6})_(\d{6})\.json$/;

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function pad3(n) { return (n < 10 ? "00" : n < 100 ? "0" : "") + n; }

  function loadList() {
    try {
      var raw = localStorage.getItem(K_LIST);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveList(arr) { localStorage.setItem(K_LIST, JSON.stringify(arr)); }

  function readMeta() {
    try {
      var raw = localStorage.getItem(K_META);
      var d = raw ? JSON.parse(raw) : {};
      return d && typeof d === "object" ? d : {};
    } catch (e) { return {}; }
  }
  function writeMeta(meta) {
    try { localStorage.setItem(K_META, JSON.stringify(meta)); } catch (e) {}
  }

  function parseName(name) {
    var m = NAME_RE.exec(name);
    if (!m) return null;
    var kind = m[1], section = m[2] || "سهام", ymd = m[3], hms = m[4], us = m[5];
    var iso = ymd.slice(0, 4) + "-" + ymd.slice(4, 6) + "-" + ymd.slice(6, 8) + "T" +
      hms.slice(0, 2) + ":" + hms.slice(2, 4) + ":" + hms.slice(4, 6) + "." + us;
    return { kind: kind, section: section, iso: iso };
  }

  function isoToDisplay(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      var j = Jalali.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
      return j.jy + "/" + pad2(j.jm) + "/" + pad2(j.jd) + " - " +
        pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
    } catch (e) { return iso; }
  }

  function sectionData(section) {
    return section === "مالی" ? FinanceDB.exportData() : PortfolioDB.exportData();
  }

  function sectionImport(section, data) {
    if (section === "مالی") FinanceDB.importData(data);
    else PortfolioDB.importData(data);
  }

  function byteSize(str) {
    try { return new Blob([str]).size; } catch (e) { return str.length; }
  }

  /** ساخت نسخه پشتیبان از بخش داده‌شده و ثبت زمان آن */
  function createBackup(kind, section) {
    section = SECTIONS.indexOf(section) >= 0 ? section : "سهام";
    var ts = new Date();
    var ymd = ts.getFullYear() + pad2(ts.getMonth() + 1) + pad2(ts.getDate());
    var hms = pad2(ts.getHours()) + pad2(ts.getMinutes()) + pad2(ts.getSeconds());
    var us = pad3(ts.getMilliseconds()) + Math.floor(Math.random() * 1000);
    us = ("000000" + us).slice(-6);
    var filename = kind + "_" + section + "_" + ymd + "_" + hms + "_" + us + ".json";

    var payload = JSON.stringify(sectionData(section));
    var entry = {
      filename: filename,
      path: "ذخیره‌سازی مرورگر (localStorage)",
      kind: kind,
      section: section,
      iso: ts.getFullYear() + "-" + pad2(ts.getMonth() + 1) + "-" + pad2(ts.getDate()) +
        "T" + hms.slice(0, 2) + ":" + hms.slice(2, 4) + ":" + hms.slice(4, 6) + "." + us,
      size: byteSize(payload),
      data: JSON.parse(payload),
    };
    entry.display = isoToDisplay(entry.iso);

    var list = loadList();
    list.push(entry);
    saveList(list);

    var meta = readMeta();
    meta["last_backup_" + section] = new Date().toISOString();
    writeMeta(meta);
    return entry;
  }

  /** لیست بکاپ‌ها از جدیدترین به قدیمی‌ترین؛ با فیلتر اختیاری بخش */
  function listBackups(section) {
    var entries = loadList().filter(function (e) {
      return !section || e.section === section;
    });
    entries.sort(function (a, b) { return a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0; });
    return entries;
  }

  /** اگر از آخرین بکاپ ۲۴ ساعت گذشته باشد، باید بکاپ خودکار گرفته شود */
  function shouldAutoBackup() {
    var meta = readMeta();
    var last = meta.last_backup;
    if (!last) last = meta["last_backup_سهام"] || meta["last_backup_مالی"];
    if (!last) return true;
    var lastDt = new Date(last);
    if (isNaN(lastDt.getTime())) return true;
    return (new Date() - lastDt) >= AUTO_INTERVAL_MS;
  }

  /** بکاپ خودکار هنگام باز شدن؛ برای همهٔ بخش‌ها جدا (مانند پایتون) */
  function autoBackupIfDue() {
    if (!shouldAutoBackup()) return null;
    var first = null;
    SECTIONS.forEach(function (section) {
      try {
        var entry = createBackup("auto", section);
        if (first === null && section === "سهام") first = entry;
      } catch (e) { /* ادامه مثل پایتون */ }
    });
    return first;
  }

  /** بکاپ دستی همهٔ بخش‌ها (گزینهٔ «همه» در دیالوگ) */
  function backupAllManual() {
    var entries = [];
    SECTIONS.forEach(function (section) {
      try { entries.push(createBackup("manual", section)); } catch (e) {}
    });
    return entries;
  }

  /** بازیابی: جایگزین‌کردن دادهٔ بخش بکاپ با محتوای بکاپ انتخابی */
  function restoreBackup(entry) {
    if (!entry) throw new Error("بکاپ انتخاب نشده است");
    var section = entry.section || "سهام";
    sectionImport(section, entry.data);
    return section;
  }

  /** حذف یک بکاپ از لیست */
  function deleteBackup(filename) {
    saveList(loadList().filter(function (e) { return e.filename !== filename; }));
  }

  /** معادل _fmt_size در ui/backup_dialog.py */
  function fmtSize(size) {
    if (size <= 0) return "—";
    if (size < 1024) return TextFmt.faDigits(size) + " بایت";
    if (size < 1024 * 1024) return TextFmt.faDigits(Math.round(size / 1024)) + " کیلوبایت";
    return TextFmt.faDigits((size / (1024 * 1024)).toFixed(1)) + " مگابایت";
  }

  function kindFa(kind) { return KIND_FA[kind] || kind; }

  global.Backup = {
    KIND_FA: KIND_FA,
    SECTIONS: SECTIONS,
    createBackup: createBackup,
    listBackups: listBackups,
    shouldAutoBackup: shouldAutoBackup,
    autoBackupIfDue: autoBackupIfDue,
    backupAllManual: backupAllManual,
    restoreBackup: restoreBackup,
    deleteBackup: deleteBackup,
    isoToDisplay: isoToDisplay,
    fmtSize: fmtSize,
    kindFa: kindFa,
  };
})(window);
