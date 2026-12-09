/* -*- coding: utf-8 -*-
 * monio/store.js — مونیو | لایهٔ ذخیره‌سازی روی سرور
 * همهٔ داده‌ها (پروفایل، پیشرفت، تراکنش، قلک و …) روی سرور نگه‌داری
 * می‌شوند. این فایل همان رابط قدیمی Storage را می‌دهد تا بقیهٔ کد
 * تغییر نکند، اما هیچ چیزی در IndexedDB مرورگر ذخیره نمی‌شود.
 */
/* ============ 3. STORAGE LAYER (server) ============ */
const Storage = (() => {
  const STORES = ['profiles','progress','transactions','goals','quizHistory','xpLog','notifications','certificates','contentOverrides','gameSaves'];

  function api() {
    if (!window.ServerApi) throw new Error('سرور در دسترس نیست.');
    return window.ServerApi;
  }

  async function openDB() {
    if (window.ServerApi) { try { await window.ServerApi.ready; } catch (e) {} }
  }

  async function get(store, key) {
    await openDB();
    const rows = api().cache(store);
    for (const row of rows) if (row && row.id === key) return row;
    return undefined;
  }

  async function getAll(store) {
    await openDB();
    return api().cache(store).slice();
  }

  async function put(store, value) {
    await openDB();
    if (!value || value.id === undefined || value.id === null) throw new Error('رکورد شناسه ندارد');
    await api().putRecord(store, String(value.id), value);
    return value;
  }

  async function del(store, key) {
    await openDB();
    await api().deleteRecord(store, String(key));
  }

  async function clearStore(store) {
    await openDB();
    await api().clearRecords(store);
  }

  return { openDB, get, getAll, put, del, clearStore, STORES };
})();

/* تنظیمات کوچک رابط (مثل پروفایل فعال) هم روی سرور می‌رود، چون
   localStorage این صفحه با نسخهٔ سروری جایگزین شده است. */
const Settings = {
  get(key, def) {
    try { const v = localStorage.getItem('monio_' + key); return v === null ? def : JSON.parse(v); }
    catch { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('monio_' + key, JSON.stringify(val)); }
    catch(e) { console.warn('storage error', e); }
  }
};
