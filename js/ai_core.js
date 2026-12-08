/* -*- coding: utf-8 -*-
 * ai_core.js — لایهٔ مشترک ارتباط با GapGPT
 *
 * کلیدها از js/env.js خوانده می‌شوند. دو «هویت» جدا وجود دارد:
 *   which = "porta"  →  دستیار مالی بخش سرمایه (پرتفوی و خرج و درآمد)
 *   which = "monio"  →  مربی مالی مونیو (کودکان و نوجوانان)
 *
 * نکته: این فایل به هیچ داده‌ای دست نمی‌زند؛ فقط درخواست/پاسخ را مدیریت می‌کند
 * تا هر بخش بتواند «دادهٔ خودش» و «لحن خودش» را جدا بفرستد.
 */
"use strict";

const AiCore = (() => {
  const env = (typeof window !== "undefined" && window.ENV) || {};
  const BASE_URL = env.GAPGPT_BASE_URL || "https://api.gapgpt.app/v1";
  const MODEL = env.GAPGPT_MODEL || "gapgpt-qwen-3.6";

  /** کلید مربوط به هر بخش (بدون کلید در localStorage — همه‌چیز در env) */
  function keyFor(which) {
    const k = which === "monio" ? env.GAPGPT_KEY_MONIO : env.GAPGPT_KEY_PORTA;
    return String(k || "").trim();
  }

  function hasKey(which) {
    return keyFor(which).length > 0;
  }

  /** پاسخ متن مدل را از ساختار پاسخ‌های OpenAI/GapGPT بیرون می‌کشد */
  function extractText(data) {
    if (!data) return "";
    let text = data.output_text || "";
    if (!text && Array.isArray(data.output)) {
      text = data.output
        .flatMap((item) => (item && item.content) || [])
        .map((c) => (c && c.text) || "")
        .join("\n");
    }
    return String(text || "").trim();
  }

  /**
   * فراخوانی مدل.
   * @param {object} opts
   * @param {"porta"|"monio"} opts.which بخش صاحب درخواست ("porta" = بخش سرمایه)
   * @param {string} opts.instructions دستور سیستمی (لحن + قواعد)
   * @param {Array<{role:string,content:string}>} opts.messages تاریخچه + پرسش
   * @param {number} [opts.timeoutMs]
   */
  async function ask(opts) {
    const which = opts.which || "porta";
    const key = keyFor(which);
    if (!key) throw new Error("کلید API هوش مصنوعی برای این بخش تنظیم نشده است.");

    const messages = (opts.messages || []).filter((m) => m && m.content);
    if (!messages.length) throw new Error("پرسشی برای ارسال وجود ندارد.");

    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 45000);
    try {
      const res = await fetch(BASE_URL + "/responses", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + key,
        },
        body: JSON.stringify({
          model: MODEL,
          instructions: opts.instructions || "",
          input: messages,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error("HTTP " + res.status + (body ? " — " + body.slice(0, 180) : ""));
      }
      const data = await res.json();
      return extractText(data);
    } catch (e) {
      if (e && e.name === "AbortError") throw new Error("پاسخی از سرور نیامد (مهلت تمام شد).");
      throw e;
    } finally {
      clearTimeout(t);
    }
  }

  return { BASE_URL, MODEL, keyFor, hasKey, ask };
})();
