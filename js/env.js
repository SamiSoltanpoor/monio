/* -*- coding: utf-8 -*-
 * env.js — پیکربندی محیط (Environment)
 *
 * تنها جایی که کلیدهای API در کد نوشته می‌شوند همین فایل است؛ هیچ کلیدی
 * نباید در جای دیگری تکرار شود. معادلِ .env در ریشهٔ پروژه همین مقادیر را
 * دارد (چون مرورگر فایل .env را نمی‌خواند).
 *
 * دو کلید جداگانه وجود دارد تا هوش مصنوعی بخش سرمایه و هوش مصنوعی «مونیو»
 * کاملاً از هم جدا باشند (داده و لحن گفت‌وگوی متفاوت):
 *   - GAPGPT_KEY_PORTA : بخش مدیریت پرتفوی + خرج و درآمد (نام کلید قدیمی است
 *     و تغییر نکرده تا کلیدهایی که از قبل تنظیم شده‌اند از کار نیفتند)
 *   - GAPGPT_KEY_MONIO : بخش آموزش مالی (مونیو)
 */
window.ENV = {
  GAPGPT_BASE_URL: "https://api.gapgpt.app/v1",
  GAPGPT_MODEL: "gapgpt-qwen-3.6",

  GAPGPT_KEY_PORTA: "sk-8ua4UQ2wxlDCzRu7LqVAUdMGRy7ciAuSXoj058c6wliKmeMV",
  GAPGPT_KEY_MONIO: "sk-mtwsl88tGZiF2thhDBwWOuXpcmq2clJwJBu47EE2cR3x32Vv",

  /* ---- دادهٔ رسمی بورس (BrsApi / TSETMC) ----
   * کلید رایگان از brsapi.ir؛ همین کلید در .env ریشهٔ پروژه هم آمده است.
   * هوش مصنوعی صف خرید/فروش، قیمت نماد، شاخص و رتبه‌بندی‌های بازار را
   * مستقیم از همین وب‌سرویس می‌خواند. برای خاموش کردن: BRSAPI: false */
  BRSAPI_URL: "https://Api.BrsApi.ir",
  BRSAPI_KEY: "BpLesqV9SLGLqxUu4wuKZVy6yUcwDLhk",
  /* اگر مرورگر نتواند مستقیم به API وصل شود (فایروال سایت)، برنامه خودش
   * از این پل محلی استفاده می‌کند؛ آن را با tools/brsapi-on.bat اجرا کنید. */
  BRSAPI_PROXY_URL: "http://127.0.0.1:8010",
  BRSAPI: true,

  /* ---- پل دادهٔ بورس (iran-bourse-mcp) ----
   * آدرس پیش‌فرض، پل CORS محلی است (tools/mcp-proxy.py) که درخواست‌ها را به
   * سرور MCP روی پورت ۸۰۰۰ می‌رساند. ترتیب راه‌اندازی در README آمده است.
   * اگر پل در دسترس نباشد، هوش مصنوعی بی‌صدا به tgju و شاخص‌بان برمی‌گردد.
   * برای خاموش کردن این پل: MCP_BOURSE: false */
  MCP_BOURSE_URL: "http://127.0.0.1:8001/mcp",
  MCP_BOURSE: true
};
