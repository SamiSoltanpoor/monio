/* -*- coding: utf-8 -*-
 * jalali.js — معادل core/jalali_utils.py (تبدیل تاریخ شمسی)
 * الگوریتم تبدیل بر پایه jalaali-js (همان هسته‌ی jdatetime)
 */
(function (global) {
  "use strict";

  var WEEKDAY_FA = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
  var MONTH_FA = [
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
  ];

  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  function jalCal(jy) {
    var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
      1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    var bl = breaks.length, gy = jy + 621, leapJ = -14, jp = breaks[0];
    var jm, jump, leap, leapG, march, n, i;
    if (jy < jp || jy >= breaks[bl - 1]) throw new Error("Invalid Jalaali year " + jy);
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }

  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
      + div(153 * mod(gm + 9, 12) + 2, 5)
      + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div(mod(j, 1461), 4) * 5 + 308;
    var gd = div(mod(i, 153), 5) + 1;
    var gm = mod(div(i, 153), 12) + 1;
    var gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }

  function j2d(jy, jm, jd) {
    var r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    var gy = d2g(jdn).gy, jy = gy - 621, r = jalCal(jy);
    var jdn1f = g2d(gy, 3, r.march), k = jdn - jdn1f, jd, jm;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + div(k, 31);
        jd = mod(k, 31) + 1;
        return { jy: jy, jm: jm, jd: jd };
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }

  function toJalaali(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function toGregorian(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }

  function isLeapJalaaliYear(jy) { return jalCal(jy).leap === 0; }

  function daysInJalaliMonth(year, month) {
    if (month <= 6) return 31;
    if (month <= 11) return 30;
    return isLeapJalaaliYear(year) ? 30 : 29;
  }

  function clampDay(year, month, day) {
    var maxDay = daysInJalaliMonth(year, month);
    return Math.min(Math.max(day, 1), maxDay);
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /** تبدیل تاریخ/زمان شمسی به رشته‌ی ISO میلادی برای ذخیره‌سازی (مثل to_gregorian_iso) */
  function toGregorianIso(jYear, jMonth, jDay, hour, minute) {
    hour = hour || 0; minute = minute || 0;
    var g = toGregorian(jYear, jMonth, jDay);
    return g.gy + "-" + pad2(g.gm) + "-" + pad2(g.gd) + "T" + pad2(hour) + ":" + pad2(minute) + ":00";
  }

  /** تبدیل رشته ISO میلادی ذخیره‌شده به آبجکت {jy, jm, jd, hour, minute, weekday} */
  function isoToJalali(isoStr) {
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) d = new Date(String(isoStr).replace(" ", "T"));
    var j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return {
      jy: j.jy, jm: j.jm, jd: j.jd,
      hour: d.getHours(), minute: d.getMinutes(),
      weekday: WEEKDAY_FA[d.getDay()],
    };
  }

  function formatJalaliParts(p, withTime) {
    var base = p.jy + "/" + pad2(p.jm) + "/" + pad2(p.jd);
    if (withTime === false) return base;
    return base + " - " + pad2(p.hour) + ":" + pad2(p.minute);
  }

  function formatJalali(isoStr, withTime) {
    if (withTime === undefined) withTime = true;
    return formatJalaliParts(isoToJalali(isoStr), withTime);
  }

  /** تاریخ فعلی شمسی */
  function jalaliNow() {
    var d = new Date();
    return toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function jalaliTodayIso() {
    var j = jalaliNow();
    var d = new Date();
    return toGregorianIso(j.jy, j.jm, j.jd, d.getHours(), d.getMinutes());
  }

  /** اعتبارسنجی ورودی «۱۴۰۴/۰۷/۱۹» → {jy, jm, jd} یا null */
  function parseJalaliInput(str) {
    if (!str) return null;
    var s = String(str).trim().replace(/[-.]/g, "/");
    s = s.replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
    var m = s.match(/^(\d{1,4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return null;
    var jy = parseInt(m[1], 10), jm = parseInt(m[2], 10), jd = parseInt(m[3], 10);
    if (jm < 1 || jm > 12) return null;
    var maxDay = daysInJalaliMonth(jy, jm);
    if (jd < 1 || jd > maxDay) return null;
    return { jy: jy, jm: jm, jd: jd };
  }

  global.Jalali = {
    WEEKDAY_FA: WEEKDAY_FA,
    MONTH_FA: MONTH_FA,
    toJalaali: toJalaali,
    toGregorian: toGregorian,
    toGregorianIso: toGregorianIso,
    isoToJalali: isoToJalali,
    formatJalali: formatJalali,
    formatJalaliParts: formatJalaliParts,
    jalaliNow: jalaliNow,
    jalaliTodayIso: jalaliTodayIso,
    daysInJalaliMonth: daysInJalaliMonth,
    clampDay: clampDay,
    parseJalaliInput: parseJalaliInput,
    isLeapJalaaliYear: isLeapJalaaliYear,
  };
})(window);
