/* -*- coding: utf-8 -*-
 * monio/store.js — مونیو | لایهٔ ذخیره‌سازی: IndexedDB و تنظیمات محلی
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ 3. STORAGE LAYER ============ */
const Storage = (() => {
  const DB_NAME = 'monio_db';
  const DB_VERSION = 4;
  const STORES = ['profiles','progress','transactions','goals','quizHistory','xpLog','notifications','certificates','contentOverrides','gameSaves'];
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const d = e.target.result;
        STORES.forEach(s => {
          if (!d.objectStoreNames.contains(s)) {
            d.createObjectStore(s, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        db.onversionchange = () => { try { db.close(); } catch(_){} dbPromise = null; };
        resolve(db);
      };
      req.onerror = (e) => { dbPromise = null; reject(e.target.error); };
      req.onblocked = () => {};
    });
    return dbPromise;
  }

  async function get(store, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, 'readonly');
      const req = t.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function getAll(store) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, 'readonly');
      const req = t.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }
  async function put(store, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).put(value);
      t.oncomplete = () => resolve(value);
      t.onerror = (e) => reject(e.target.error);
    });
  }
  async function del(store, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).delete(key);
      t.oncomplete = () => resolve();
      t.onerror = (e) => reject(e.target.error);
    });
  }
  async function clearStore(store) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).clear();
      t.oncomplete = () => resolve();
      t.onerror = (e) => reject(e.target.error);
    });
  }

  async function openDBSafe() {
    try {
      const db = await openDB();
      const missing = STORES.filter(s => !db.objectStoreNames.contains(s));
      if (missing.length) {
        db.close();
        dbPromise = null;
        await new Promise((resolve) => {
          const delReq = indexedDB.deleteDatabase(DB_NAME);
          delReq.onsuccess = () => resolve();
          delReq.onerror = () => resolve();
          delReq.onblocked = () => resolve();
        });
        await openDB();
      }
    } catch (e) {
      try {
        dbPromise = null;
        await new Promise((resolve) => {
          const delReq = indexedDB.deleteDatabase(DB_NAME);
          delReq.onsuccess = () => resolve();
          delReq.onerror = () => resolve();
          delReq.onblocked = () => resolve();
        });
        await openDB();
      } catch (_) {}
    }
  }

  return { openDB: openDBSafe, get, getAll, put, del, clearStore, STORES };
})();

const Settings = {
  get(key, def) {
    try { const v = localStorage.getItem('monio_' + key); return v === null ? def : JSON.parse(v); }
    catch { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('monio_' + key, JSON.stringify(val)); }
    catch(e) { console.warn('localStorage error', e); }
  }
};
