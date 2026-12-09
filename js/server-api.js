/* -*- coding: utf-8 -*-
 * server-api.js — پل مرورگر به سرور مونیو
 * ---------------------------------------------------------------
 * همهٔ داده‌ها روی سرور ذخیره می‌شوند. این فایل:
 *   • وضعیت حساب و داده‌ها را از سرور می‌گیرد
 *   • یک جایگزین حافظه‌ای برای localStorage می‌سازد که هر تغییر را
 *     به سرور می‌فرستد (هیچ چیز روی دستگاه ذخیره نمی‌شود)
 *   • توابع ورود/خروج و مدیریت حساب را به API وصل می‌کند
 *
 * باید پیش از js/comm.js بارگذاری شود.
 */
(function (global) {
  "use strict";

  var API = "/api";
  var state = {
    user: null,
    accounts: [],
    records: {},
    session: null,
    lastError: "invalid",
    online: false,
    offline: false,
  };
  var mem = {};          // همان ساختار localStorage، فقط در حافظه
  var pending = {};      // کلیدهایی که پیش از آماده شدن سرور تغییر کرده‌اند
  var timers = {};
  var readyResolve;
  var ready = new Promise(function (resolve) { readyResolve = resolve; });

  // ------------------------------------------------------------ درخواست ---- //

  function ApiError(message, code, status) {
    var e = new Error(message);
    e.code = code || "error";
    e.status = status || 0;
    return e;
  }

  function request(method, path, body) {
    var opts = {
      method: method,
      credentials: "same-origin",
      headers: {},
      cache: "no-store",
    };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(API + path, opts).catch(function () {
      state.offline = true;
      throw ApiError("سرور در دسترس نیست", "offline", 0);
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var code = (data && data.code) || "http_" + res.status;
          /* ۴۰۴ یا ۵xx یعنی سرور مونیو اجرا نشده است، نه رمز اشتباه */
          if (res.status === 404 || res.status >= 500) {
            state.offline = true;
            code = "offline";
          }
          throw ApiError((data && data.error) || "سرور در دسترس نیست", code, res.status);
        }
        return data;
      });
    });
  }

  // ------------------------------------------------- ذخیره‌سازی کلید/مقدار ---- //

  function sharedKey(key) {
    var prefixes = [
      "monio.accounts", "monio.content.", "monio.broadcasts", "monio.school.",
      "monio.support.", "monio.users", "monio.analytics", "monio.admin.seenAt",
      "monio.demo.seeded", "monio.inbox.read",
    ];
    for (var i = 0; i < prefixes.length; i++) {
      if (key === prefixes[i] || key.indexOf(prefixes[i]) === 0) return true;
    }
    return false;
  }

  function saveKey(key) {
    if (!state.user) return Promise.resolve();
    var value = mem[key];
    if (value === undefined) {
      return request("DELETE", "/kv/" + encodeURIComponent(key)).catch(logError);
    }
    return request("PUT", "/kv/" + encodeURIComponent(key), { value: value }).catch(logError);
  }

  function scheduleSave(key) {
    if (!state.user) { pending[key] = true; return; }
    if (timers[key]) clearTimeout(timers[key]);
    timers[key] = setTimeout(function () {
      delete timers[key];
      saveKey(key);
    }, 250);
  }

  function logError(err) {
    if (err && err.code === "unauthorized") {
      state.user = null;
      state.session = null;
    }
    console.warn("ServerApi:", err && err.message ? err.message : err);
  }

  function flushAll() {
    Object.keys(timers).forEach(function (k) {
      clearTimeout(timers[k]);
      delete timers[k];
      saveKey(k);
    });
  }

  // ----------------------------------------------- جایگزین localStorage ---- //

  var storage = {
    getItem: function (key) {
      key = String(key);
      return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
    },
    setItem: function (key, value) {
      key = String(key);
      mem[key] = String(value);
      scheduleSave(key);
    },
    removeItem: function (key) {
      key = String(key);
      delete mem[key];
      scheduleSave(key);
    },
    clear: function () {
      Object.keys(mem).forEach(function (k) {
        delete mem[k];
        scheduleSave(k);
      });
    },
    key: function (i) {
      var keys = Object.keys(mem);
      return i < keys.length ? keys[i] : null;
    },
  };
  Object.defineProperty(storage, "length", {
    get: function () { return Object.keys(mem).length; },
  });

  function installStorageShim() {
    try {
      Object.defineProperty(global, "localStorage", {
        configurable: true,
        get: function () { return storage; },
      });
    } catch (e) {
      /* اگر مرورگر اجازه نداد، متدهای نمونهٔ اصلی جایگزین می‌شوند */
      try {
        var proto = Object.getPrototypeOf(global.localStorage);
        proto.getItem = storage.getItem;
        proto.setItem = storage.setItem;
        proto.removeItem = storage.removeItem;
        proto.clear = storage.clear;
        proto.key = storage.key;
      } catch (_) { /* ignore */ }
    }
  }

  installStorageShim();

  // ------------------------------------------------------------- داده ---- //

  function hydrate(payload) {
    state.user = payload.user || null;
    state.accounts = payload.accounts || [];
    state.records = payload.records || {};
    state.online = true;
    mem = {};
    var docs = payload.docs || {};
    Object.keys(docs).forEach(function (key) {
      var v = docs[key];
      mem[key] = typeof v === "string" ? v : JSON.stringify(v);
    });
    if (state.user) {
      mem["monio.accounts"] = JSON.stringify(state.accounts);
      state.session = { user: state.user.username, role: state.user.type, at: new Date().toISOString() };
    } else {
      state.session = null;
    }
    pending = {};
  }

  function refresh() {
    return request("GET", "/state").then(function (payload) {
      hydrate(payload);
      return state.user;
    });
  }

  function boot() {
    refresh().catch(function (err) {
      if (err && err.status === 401) {
        state.user = null;
        state.session = null;
        state.online = true;
      } else if (err && (err.code === "offline" || err.status === 404 || err.status >= 500)) {
        state.offline = true;
        console.warn("ServerApi: server is not reachable", err.message || err);
      } else {
        console.warn("ServerApi boot:", err && err.message ? err.message : err);
      }
    }).then(function () {
      readyResolve();
    });
  }

  // ------------------------------------------------------------ حساب‌ها ---- //

  function publicAccounts() { return state.accounts.slice(); }

  function setAccounts(list) {
    state.accounts = list || [];
    mem["monio.accounts"] = JSON.stringify(state.accounts);
  }

  function login(username, password) {
    return request("POST", "/auth/login", { username: username, password: password })
      .then(function (data) {
        state.user = data.user;
        state.session = { user: data.user.username, role: data.user.type, at: new Date().toISOString() };
        state.lastError = null;
        return data.user;
      })
      .catch(function (err) {
        state.lastError = err.code || "invalid";
        if (err.code === "offline" || err.status === 404 || err.status >= 500) state.offline = true;
        throw err;
      });
  }

  function logout() {
    flushAll();
    return request("POST", "/auth/logout", {}).catch(function () {}).then(function () {
      state.user = null;
      state.session = null;
      state.accounts = [];
      state.records = {};
      mem = {};
    });
  }

  function accountOp(method, path, body) {
    return request(method, path, body).then(function (data) {
      return refresh().then(function () { return data; });
    });
  }

  var ServerApi = {
    ready: ready,
    user: function () { return state.user; },
    session: function () { return state.session; },
    setSession: function (user, role) {
      state.session = { user: String(user), role: role || "student", at: new Date().toISOString() };
    },
    accounts: publicAccounts,
    setAccounts: setAccounts,
    lastError: function () { return state.lastError; },
    refresh: refresh,
    online: function () { return !state.offline && state.online; },
    offline: function () { return state.offline; },

    kvGetRaw: function (key) {
      if (key === "monio.accounts") return JSON.stringify(state.accounts);
      return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : undefined;
    },
    kvSet: function (key, value) {
      if (key === "monio.accounts") return;
      mem[key] = String(value);
      scheduleSave(key);
    },
    kvDel: function (key) {
      if (key === "monio.accounts") return;
      delete mem[key];
      scheduleSave(key);
    },

    login: login,
    logout: logout,
    loginError: function () { return state.lastError; },

    createAccount: function (payload) {
      return accountOp("POST", "/accounts", payload).then(function (d) { return d.account; });
    },
    updateAccount: function (username, patch) {
      return accountOp("PATCH", "/accounts/" + encodeURIComponent(username), patch).then(function (d) { return d.account; });
    },
    setPassword: function (username, password) {
      return request("POST", "/accounts/" + encodeURIComponent(username) + "/password", { password: password });
    },
    renewAccount: function (username, plan) {
      return accountOp("POST", "/accounts/" + encodeURIComponent(username) + "/renew", { plan: plan }).then(function (d) { return d.account; });
    },
    deleteAccount: function (username) {
      return accountOp("DELETE", "/accounts/" + encodeURIComponent(username));
    },
    exportAccounts: function () {
      return { app: "monio", kind: "accounts", version: 1, exportedAt: new Date().toISOString(), accounts: publicAccounts() };
    },
    importAccounts: function (obj) {
      var list = (obj && Array.isArray(obj.accounts)) ? obj.accounts : [];
      return request("POST", "/accounts/import", { accounts: list }).then(function (res) {
        return refresh().then(function () { return res; });
      });
    },

    /* رکوردهای برنامه: profiles, progress, transactions, … */
    cache: function (collection) {
      return state.records[collection] || [];
    },
    putRecord: function (collection, id, data) {
      var list = state.records[collection] || (state.records[collection] = []);
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) idx = i;
      if (idx >= 0) list[idx] = data; else list.push(data);
      return request("PUT", "/data/" + encodeURIComponent(collection) + "/" + encodeURIComponent(id), { data: data });
    },
    deleteRecord: function (collection, id) {
      var list = state.records[collection] || [];
      state.records[collection] = list.filter(function (row) { return !row || row.id !== id; });
      return request("DELETE", "/data/" + encodeURIComponent(collection) + "/" + encodeURIComponent(id));
    },
    clearRecords: function (collection) {
      state.records[collection] = [];
      return request("DELETE", "/data/" + encodeURIComponent(collection));
    },
  };

  global.ServerApi = ServerApi;
  global.addEventListener("pagehide", flushAll);
  global.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flushAll();
  });

  boot();
})(window);
