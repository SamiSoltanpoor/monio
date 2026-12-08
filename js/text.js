/* -*- coding: utf-8 -*-
 * text.js — معادل core/text_utils.py (فرمت اعداد و پول)
 * تابع fa() در پایتون برای matplotlib/reportlab لازم بود؛ در مرورگر bidi
 * ذاتی است (dir="rtl") پس فقط فرمت عدد/پول را پورت می‌کنیم.
 */
(function (global) {
  "use strict";

  var FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  var FA_THOUSAND_SEP = "٬"; // ، هزارگان فارسی

  /** تبدیل ارقام لاتین به فارسی و جداکننده‌ی هزارگان به «٬» */
  function faDigits(value) {
    var s = String(value);
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch >= "0" && ch <= "9") out += FA_DIGITS[ch.charCodeAt(0) - 48];
      else if (ch === ",") out += FA_THOUSAND_SEP;
      else out += ch;
    }
    return out;
  }

  /** جداکننده‌ی هزارگان، مناسب نمایش قیمت به ریال */
  function fmtMoney(value) {
    var v = Number(value);
    if (!isFinite(v)) return String(value);
    if (v === Math.trunc(v)) return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var fixed = v.toFixed(2);
    var parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  /** مبلغ با ارقام فارسی و جداکننده‌ی هزارگان فارسی */
  function faMoney(value) {
    return faDigits(fmtMoney(value));
  }

  /** گرد کردن مثل round(x, 2) پایتون (هواشناسی دور از صفر) */
  function pyRound(value, digits) {
    if (digits === undefined) digits = 0;
    var f = Math.pow(10, digits);
    var v = value * f;
    var r = Math.abs(v) >= 0.5 ? Math.sign(v) * Math.round(Math.abs(v)) : Math.sign(v) * Math.abs(v) * 0;
    // پایتون: round نیم‌رقم به سمت زوج — ساده‌سازی با toFixed
    r = Math.round(Math.abs(v)) * (v < 0 ? -1 : 1);
    if (Math.abs(v - Math.trunc(v)) === 0.5) {
      // banker's rounding پایتون
      var t = Math.trunc(v);
      r = (t % 2 === 0) ? t : t + (v > 0 ? 1 : -1);
    }
    return r / f;
  }

  function fmtPercent(value, digits) {
    if (digits === undefined) digits = 2;
    var v = Number(value);
    if (!isFinite(v)) return "—";
    return (v >= 0 ? "+" : "") + faDigits(v.toFixed(digits)) + "٪";
  }

  global.TextFmt = {
    faDigits: faDigits,
    fmtMoney: fmtMoney,
    faMoney: faMoney,
    pyRound: pyRound,
    fmtPercent: fmtPercent,
  };
})(window);
