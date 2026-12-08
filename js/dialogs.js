/* -*- coding: utf-8 -*-
 * dialogs.js — معادل ui/common.py (confirm / info / warn با ظاهر QMessageBox)
 */
(function (global) {
  "use strict";

  var pendingResolve = null;

  function build(title, text, buttons, tone) {
    return new Promise(function (resolve) {
      var overlay = document.createElement("div");
      overlay.className = "dlg-overlay";
      var box = document.createElement("div");
      box.className = "dlg-box" + (tone ? " dlg-" + tone : "");
      box.innerHTML =
        '<div class="dlg-title"></div>' +
        '<div class="dlg-text"></div>' +
        '<div class="dlg-buttons"></div>';
      box.querySelector(".dlg-title").textContent = title;
      box.querySelector(".dlg-text").textContent = text;

      var btnRow = box.querySelector(".dlg-buttons");
      buttons.forEach(function (b) {
        var btn = document.createElement("button");
        btn.className = "dlg-btn " + (b.cls || "primary");
        btn.textContent = b.label;
        btn.onclick = function () { close(b.value); };
        btnRow.appendChild(btn);
      });

      overlay.appendChild(box);
      document.body.appendChild(overlay);
      requestAnimationFrame(function () { overlay.classList.add("dlg-in"); });

      // کلید Escape معادل پاسخ منفی/بستن
      function onKey(e) {
        if (e.key === "Escape") {
          e.preventDefault();
          var fallback = buttons[buttons.length - 1];
          close(fallback ? fallback.value : false);
        }
      }
      document.addEventListener("keydown", onKey);

      function close(value) {
        document.removeEventListener("keydown", onKey);
        overlay.classList.remove("dlg-in");
        overlay.classList.add("dlg-out");
        setTimeout(function () { overlay.remove(); }, 160);
        resolve(value);
      }
      // دکمهٔ اصلی را فوکوس می‌کنیم
      var first = btnRow.querySelector(".primary, .danger");
      if (first) first.focus();
      pendingResolve = close;
    });
  }

  /** معادل QMessageBox.question — Yes/No، پیش‌فرض No */
  function confirm(text, title) {
    return build(
      title || "تایید عملیات",
      text,
      [{ label: "بله", value: true, cls: "primary" }, { label: "خیر", value: false, cls: "secondary" }],
      null
    );
  }

  /** معادل QMessageBox.information */
  function info(text, title) {
    return build(title || "پیام", text, [{ label: "تأیید", value: true, cls: "primary" }], null);
  }

  /** معادل QMessageBox.warning */
  function warn(text, title) {
    return build(title || "خطا", text, [{ label: "تأیید", value: true, cls: "danger" }], "warn");
  }

  global.Dlg = { confirm: confirm, info: info, warn: warn };
})(window);
