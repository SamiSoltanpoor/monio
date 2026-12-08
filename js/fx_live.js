/* -*- coding: utf-8 -*-
 * fx_live.js — دریافت خودکار نرخ ارز و طلا از tgju برای بخش «خرج و درآمد»
 *
 * کاربر هیچ نرخی را دستی وارد نمی‌کند. این ماژول:
 *   ۱) هنگام باز شدن بخش مالی و سپس هر چند دقیقه نرخ‌ها را از tgju می‌گیرد؛
 *   ۲) نرخ‌ها را در FinanceCore ذخیره می‌کند؛
 *   ۳) ارزش دارایی‌های وابسته به نرخ بازار (طلا، ارز، سکه) را خودکار بالا و پایین می‌برد؛
 *   ۴) اگر اینترنت قطع بود، آخرین نرخ ذخیره‌شده را نگه می‌دارد و وضعیت «قدیمی» را نشان می‌دهد.
 */
(function (global) {
  "use strict";

  var REFRESH_MS = 2 * 60 * 1000;   // به‌روزرسانی دوره‌ای
  var STALE_MS = 10 * 60 * 1000;    // بعد از این مدت، نرخ «قدیمی» حساب می‌شود
  var MIN_GAP_MS = 20 * 1000;       // فاصلهٔ حداقل بین دو دریافت پشت‌سرهم

  var status = { state: "idle", at: null, error: "", count: 0 };
  var listeners = [];
  var timer = null;
  var running = null;
  var started = false;

  function core() { return global.FinanceCore; }

  function notify() {
    listeners.slice().forEach(function (fn) {
      try { fn(getStatus()); } catch (e) { /* شنونده نباید جریان را خراب کند */ }
    });
  }

  function getStatus() {
    var c = core();
    var persisted = null;
    try { persisted = c && c.getFx().live; } catch (e) { persisted = null; }
    var at = status.at || (persisted && persisted.at) || null;
    var age = at ? Date.now() - new Date(at).getTime() : Infinity;
    var state = status.state;
    if (state !== "loading") {
      if (!at) state = status.state === "error" ? "error" : "idle";
      else if (status.state === "error" || age > STALE_MS) state = "stale";
      else state = "ok";
    }
    return { state: state, at: at, error: status.error, count: status.count || (persisted && persisted.count) || 0, ageMs: age };
  }

  function hasRates() {
    var c = core();
    if (!c) return false;
    return c.FX_CATALOG.some(function (it) { return c.liveRate(it.code) > 0; });
  }

  /** نرخ‌ها را از tgju می‌گیرد و ذخیره می‌کند. force=true کش کوتاه‌مدت را نادیده می‌گیرد. */
  function refresh(force) {
    if (!core() || typeof Net === "undefined") return Promise.resolve(getStatus());
    if (running) return running;
    var last = status.at ? Date.now() - new Date(status.at).getTime() : Infinity;
    if (!force && last < MIN_GAP_MS && status.state === "ok") return Promise.resolve(getStatus());

    status.state = "loading";
    status.error = "";
    notify();

    running = Net.fetchTgjuRows(force ? 0 : undefined).then(function (rows) {
      var res = core().applyLiveRates(rows);
      if (!res.count) throw new Error("نرخی در پاسخ tgju پیدا نشد.");
      status.state = "ok";
      status.at = new Date().toISOString();
      status.count = res.count;
      status.error = "";
      status.revalued = res.revalued;
    }).catch(function (e) {
      status.state = "error";
      status.error = (e && e.message) ? e.message : String(e);
    }).then(function () {
      running = null;
      notify();
      return getStatus();
    });
    return running;
  }

  function schedule() {
    if (timer) clearInterval(timer);
    timer = setInterval(function () {
      if (document.hidden) return;
      refresh(false);
    }, REFRESH_MS);
  }

  /** شروع کار؛ چند بار صدا زدنش مشکلی ندارد. */
  function start() {
    if (started) { refresh(false); return; }
    started = true;
    schedule();
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) refresh(false);
    });
    global.addEventListener("online", function () { refresh(true); });
    refresh(true);
  }

  function onChange(fn) {
    if (typeof fn === "function") listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  global.FxLive = {
    start: start, refresh: refresh, getStatus: getStatus, onChange: onChange, hasRates: hasRates,
    REFRESH_MS: REFRESH_MS,
  };
})(window);
