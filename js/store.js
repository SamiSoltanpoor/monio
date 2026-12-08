/* -*- coding: utf-8 -*-
 * store.js — معادل core/database.py با localStorage به جای SQLite
 * ساختار رکوردها و قواعد محاسبه دقیقاً مطابق پایتون است.
 */
(function (global) {
  "use strict";

  var K_STOCKS = "porta.stocks";
  var K_BUYS = "porta.buys";
  var K_SELLS = "porta.sells";
  var K_DIVS = "porta.dividends";
  var K_SEQ = "porta.seq";

  function load(key, def) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return def;
      return JSON.parse(raw);
    } catch (e) {
      return def;
    }
  }

  function save(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  function nextId() {
    var seq = load(K_SEQ, { stocks: 0, buys: 0, sells: 0, divs: 0 });
    return seq;
  }

  function bump(kind) {
    var seq = load(K_SEQ, { stocks: 0, buys: 0, sells: 0, divs: 0 });
    seq[kind] = (seq[kind] || 0) + 1;
    save(K_SEQ, seq);
    return seq[kind];
  }

  // ------------------------------------------------------------- سهم‌ها ----

  function getOrCreateStock(name) {
    name = String(name).trim();
    var stocks = load(K_STOCKS, []);
    for (var i = 0; i < stocks.length; i++) {
      if (stocks[i].name === name) return stocks[i].id;
    }
    var id = bump("stocks");
    stocks.push({ id: id, name: name });
    save(K_STOCKS, stocks);
    return id;
  }

  function listStocks() {
    return load(K_STOCKS, [])
      .slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, "fa"); })
      .map(function (s) { return s.name; });
  }

  function stockIdByName(name) {
    var stocks = load(K_STOCKS, []);
    name = String(name).trim();
    for (var i = 0; i < stocks.length; i++) {
      if (stocks[i].name === name) return stocks[i].id;
    }
    return null;
  }

  function stockNameById(id) {
    var stocks = load(K_STOCKS, []);
    for (var i = 0; i < stocks.length; i++) {
      if (stocks[i].id === id) return stocks[i].name;
    }
    return null;
  }

  function cleanupOrphanStock(stockId) {
    var buys = load(K_BUYS, []);
    var remaining = buys.filter(function (b) { return b.stock_id === stockId; }).length;
    if (remaining === 0) {
      save(K_STOCKS, load(K_STOCKS, []).filter(function (s) { return s.id !== stockId; }));
      save(K_DIVS, load(K_DIVS, []).filter(function (d) { return d.stock_id !== stockId; }));
      save(K_SELLS, load(K_SELLS, []).filter(function (s) { return s.stock_id !== stockId; }));
    }
  }

  function cleanupOrphanStocks() {
    var buys = load(K_BUYS, []);
    var withBuys = {};
    buys.forEach(function (b) { withBuys[b.stock_id] = true; });
    save(K_STOCKS, load(K_STOCKS, []).filter(function (s) { return withBuys[s.id]; }));
  }

  // ---------------------------------------------------------------- خرید ----

  /** قیمت کل = (قیمت هر سهم × تعداد) + کارمزد؛ پارامتر buyPrice نادیده گرفته می‌شود */
  function addBuy(stockName, unitPrice, quantity, fee, buyDatetimeIso, note, buyPrice, marketValue) {
    var stockId = getOrCreateStock(stockName);
    var total = unitPrice * quantity + fee;
    var buys = load(K_BUYS, []);
    var id = bump("buys");
    buys.push({
      id: id,
      stock_id: stockId,
      buy_price: total,
      unit_price: unitPrice,
      market_value: marketValue || 0,
      quantity: quantity,
      fee: fee,
      buy_datetime: buyDatetimeIso,
      remaining_qty: quantity,
      note: note || "",
    });
    save(K_BUYS, buys);
    return id;
  }

  function listBuys(stockName, onlyOpen) {
    var buys = load(K_BUYS, []);
    var out = buys
      .filter(function (b) {
        if (onlyOpen && !(b.remaining_qty > 0)) return false;
        if (stockName && stockNameById(b.stock_id) !== stockName) return false;
        return true;
      })
      .map(function (b) {
        var r = Object.assign({}, b);
        r.stock_name = stockNameById(b.stock_id);
        return r;
      });
    out.sort(function (a, b) { return a.buy_datetime < b.buy_datetime ? -1 : a.buy_datetime > b.buy_datetime ? 1 : a.id - b.id; });
    return out;
  }

  function deleteBuy(buyId) {
    var buys = load(K_BUYS, []);
    var row = null;
    for (var i = 0; i < buys.length; i++) if (buys[i].id === buyId) row = buys[i];
    save(K_BUYS, buys.filter(function (b) { return b.id !== buyId; }));
    // فروش‌های وابسته نیز حذف می‌شوند (ON DELETE CASCADE)
    save(K_SELLS, load(K_SELLS, []).filter(function (s) { return s.buy_id !== buyId; }));
    if (row) cleanupOrphanStock(row.stock_id);
  }

  // ---------------------------------------------------------------- فروش ----

  /** قیمت کل فروش = (قیمت هر سهم × تعداد) − کارمزد؛ اعتبارسنجی باقیمانده */
  function addSell(buyId, unitPrice, quantity, fee, sellDatetimeIso, note, sellPrice, marketValue) {
    var buys = load(K_BUYS, []);
    var row = null;
    for (var i = 0; i < buys.length; i++) if (buys[i].id === buyId) row = buys[i];
    if (!row) throw new Error("رکورد خرید یافت نشد");
    if (quantity > row.remaining_qty) {
      throw new Error("تعداد فروش از باقیمانده سهام این خرید بیشتر است");
    }
    var total = Math.max(unitPrice * quantity - fee, 0);
    var sells = load(K_SELLS, []);
    var id = bump("sells");
    sells.push({
      id: id,
      buy_id: buyId,
      stock_id: row.stock_id,
      sell_price: total,
      unit_price: unitPrice,
      market_value: marketValue || 0,
      quantity: quantity,
      fee: fee,
      sell_datetime: sellDatetimeIso,
      note: note || "",
    });
    save(K_SELLS, sells);
    row.remaining_qty -= quantity;
    save(K_BUYS, buys);
    return id;
  }

  function listSells(stockName) {
    var sells = load(K_SELLS, []);
    return sells
      .filter(function (s) { return !stockName || stockNameById(s.stock_id) === stockName; })
      .map(function (s) {
        var r = Object.assign({}, s);
        r.stock_name = stockNameById(s.stock_id);
        var buy = listBuys().filter(function (b) { return b.id === s.buy_id; })[0];
        if (buy) {
          r.buy_unit_price = buy.unit_price;
          r.buy_datetime = buy.buy_datetime;
          r.buy_fee = buy.fee;
          r.buy_quantity = buy.quantity;
        } else {
          // خرید حذف شده — مقدار پیش‌فرض برای سازگاری
          r.buy_unit_price = 0;
          r.buy_datetime = s.sell_datetime;
          r.buy_fee = 0;
          r.buy_quantity = 0;
        }
        return r;
      })
      .sort(function (a, b) { return a.sell_datetime < b.sell_datetime ? -1 : a.sell_datetime > b.sell_datetime ? 1 : a.id - b.id; });
  }

  function deleteSell(sellId) {
    var sells = load(K_SELLS, []);
    var row = null;
    for (var i = 0; i < sells.length; i++) if (sells[i].id === sellId) row = sells[i];
    if (row) {
      var buys = load(K_BUYS, []);
      for (var j = 0; j < buys.length; j++) {
        if (buys[j].id === row.buy_id) buys[j].remaining_qty += row.quantity;
      }
      save(K_BUYS, buys);
    }
    save(K_SELLS, sells.filter(function (s) { return s.id !== sellId; }));
  }

  // ----------------------------------------------------------- سود نقدی ----

  /** تعداد سهام خالی تا و شامل یک تاریخ */
  function holdingsAt(stockId, isoDate) {
    var bought = load(K_BUYS, [])
      .filter(function (b) { return b.stock_id === stockId && b.buy_datetime <= isoDate; })
      .reduce(function (a, b) { return a + b.quantity; }, 0);
    var sold = load(K_SELLS, [])
      .filter(function (s) { return s.stock_id === stockId && s.sell_datetime <= isoDate; })
      .reduce(function (a, s) { return a + s.quantity; }, 0);
    return bought - sold;
  }

  function dividendQuantityAndTotal(stockId, dividendIso, amountPerShare) {
    var qty = Math.max(holdingsAt(stockId, dividendIso), 0);
    var total = Math.round(amountPerShare * qty);
    return { qty: qty, total: total };
  }

  function holdingsAtDate(stockName, jy, jm, jd) {
    var stockId = stockIdByName(stockName);
    if (!stockId) return 0;
    var iso = Jalali.toGregorianIso(jy, jm, jd, 0, 0);
    return Math.max(holdingsAt(stockId, iso), 0);
  }

  function stockPaidDividend(stockName) {
    var stockId = stockIdByName(stockName);
    if (!stockId) return 0;
    var total = 0;
    load(K_DIVS, [])
      .filter(function (d) { return d.stock_id === stockId && d.status === "paid"; })
      .forEach(function (d) {
        total += dividendQuantityAndTotal(stockId, d.dividend_datetime, d.amount_per_share).total;
      });
    return Math.round(total);
  }

  function addDividend(stockName, jy, jm, jd, amountPerShare, status, note) {
    var stockId = getOrCreateStock(stockName);
    var iso = Jalali.toGregorianIso(jy, jm, jd, 0, 0);
    var qt = dividendQuantityAndTotal(stockId, iso, amountPerShare);
    var divs = load(K_DIVS, []);
    var id = bump("divs");
    divs.push({
      id: id,
      stock_id: stockId,
      jalali_year: jy,
      jalali_month: jm,
      jalali_day: jd,
      dividend_datetime: iso,
      amount_per_share: amountPerShare,
      status: status || "accrued",
      quantity_at_record: qt.qty,
      total_amount: qt.total,
      note: note || "",
    });
    save(K_DIVS, divs);
    return id;
  }

  function updateDividend(dividendId, jy, jm, jd, amountPerShare, status, note) {
    var divs = load(K_DIVS, []);
    var row = null;
    for (var i = 0; i < divs.length; i++) if (divs[i].id === dividendId) row = divs[i];
    if (!row) throw new Error("رکورد سود نقدی یافت نشد");
    var iso = Jalali.toGregorianIso(jy, jm, jd, 0, 0);
    var qt = dividendQuantityAndTotal(row.stock_id, iso, amountPerShare);
    row.jalali_year = jy;
    row.jalali_month = jm;
    row.jalali_day = jd;
    row.dividend_datetime = iso;
    row.amount_per_share = amountPerShare;
    row.status = status || "accrued";
    row.quantity_at_record = qt.qty;
    row.total_amount = qt.total;
    row.note = note || "";
    save(K_DIVS, divs);
  }

  function getDividend(dividendId) {
    var divs = load(K_DIVS, []);
    for (var i = 0; i < divs.length; i++) {
      if (divs[i].id === dividendId) {
        var r = Object.assign({}, divs[i]);
        r.stock_name = stockNameById(r.stock_id);
        return r;
      }
    }
    return null;
  }

  function listDividends(stockName) {
    var divs = load(K_DIVS, []);
    var out = divs
      .filter(function (d) { return !stockName || stockNameById(d.stock_id) === stockName; })
      .map(function (d) {
        var r = Object.assign({}, d);
        r.stock_name = stockNameById(r.stock_id);
        // همیشه زنده محاسبه می‌شود، مثل پایتون
        var qt = dividendQuantityAndTotal(r.stock_id, r.dividend_datetime, r.amount_per_share);
        r.quantity_at_record = qt.qty;
        r.total_amount = qt.total;
        return r;
      });
    out.sort(function (a, b) { return a.dividend_datetime < b.dividend_datetime ? 1 : a.dividend_datetime > b.dividend_datetime ? -1 : b.id - a.id; });
    return out;
  }

  function deleteDividend(dividendId) {
    var divs = load(K_DIVS, []);
    var row = null;
    for (var i = 0; i < divs.length; i++) if (divs[i].id === dividendId) row = divs[i];
    save(K_DIVS, divs.filter(function (d) { return d.id !== dividendId; }));
    if (row) cleanupOrphanStock(row.stock_id);
  }

  // ------------------------------------------------------------ خلاصه‌ها ----

  /** خلاصه سود/زیان به تفکیک سهم — معادل portfolio_summary() */
  function portfolioSummary() {
    var stocks = load(K_STOCKS, []).slice().sort(function (a, b) { return a.name.localeCompare(b.name, "fa"); });
    var allBuys = load(K_BUYS, []);
    var allSells = load(K_SELLS, []);
    var allDivs = load(K_DIVS, []);
    var result = [];

    stocks.forEach(function (s) {
      var buys = allBuys.filter(function (b) { return b.stock_id === s.id; });
      if (!buys.length) return;
      var sells = allSells.filter(function (sl) { return sl.stock_id === s.id; });
      var divs = allDivs.filter(function (d) { return d.stock_id === s.id; });

      var totalBoughtQty = buys.reduce(function (a, b) { return a + b.quantity; }, 0);
      var openQty = buys.reduce(function (a, b) { return a + b.remaining_qty; }, 0);
      var totalBuyCost = buys.reduce(function (a, b) { return a + b.buy_price; }, 0);

      var realizedPl = 0;
      sells.forEach(function (sl) {
        var buy = buys.filter(function (b) { return b.id === sl.buy_id; })[0];
        var costBasis = (buy ? buy.unit_price : 0) * sl.quantity;
        realizedPl += sl.sell_price - costBasis;
      });

      var dividendIncome = 0;
      divs.forEach(function (d) {
        if (d.status !== "paid") return;
        dividendIncome += dividendQuantityAndTotal(s.id, d.dividend_datetime, d.amount_per_share).total;
      });

      var totalInvested = totalBuyCost - dividendIncome;

      result.push({
        stock_name: s.name,
        total_bought_qty: totalBoughtQty,
        open_qty: openQty,
        total_invested: totalInvested,
        total_buy_cost: totalBuyCost,
        realized_pl: realizedPl,
        dividend_income: Math.round(dividendIncome),
        total_pl_with_dividend: realizedPl + dividendIncome,
        sells_count: sells.length,
        buys_count: buys.length,
      });
    });
    return result;
  }

  // ------------------------------------------------- پاک‌سازی/مهاجرت ----

  function initDb() {
    ["stocks", "buys", "sells", "dividends"].forEach(function (k, i) {
      var keys = [K_STOCKS, K_BUYS, K_SELLS, K_DIVS];
      if (localStorage.getItem(keys[i]) === null) save(keys[i], []);
    });
    // مهاجرت رکوردهای قدیمی بدون dividend_datetime
    var divs = load(K_DIVS, []);
    var changed = false;
    divs.forEach(function (d) {
      if (!d.dividend_datetime) {
        d.dividend_datetime = Jalali.toGregorianIso(d.jalali_year, d.jalali_month || 1, d.jalali_day || 1, 0, 0);
        changed = true;
      }
      if (d.status === undefined) { d.status = "accrued"; changed = true; }
      if (d.market_value === undefined) d.market_value = 0;
    });
    if (changed) save(K_DIVS, divs);
    var seq = load(K_SEQ, null);
    if (!seq) {
      // شمارنده‌ها را از داده‌های موجود بازسازی می‌کنیم
      function maxId(arr) { return arr.reduce(function (a, x) { return Math.max(a, x.id || 0); }, 0); }
      save(K_SEQ, {
        stocks: maxId(load(K_STOCKS, [])),
        buys: maxId(load(K_BUYS, [])),
        sells: maxId(load(K_SELLS, [])),
        divs: maxId(load(K_DIVS, [])),
      });
    }
    cleanupOrphanStocks();
  }

  // -------------------------------------------- دسترسی مستقیم ذخیره‌سازی ----
  // (برای بکاپ/بازیابی JSON)

  function exportData() {
    return {
      version: 1,
      stocks: load(K_STOCKS, []),
      buys: load(K_BUYS, []),
      sells: load(K_SELLS, []),
      dividends: load(K_DIVS, []),
      seq: load(K_SEQ, { stocks: 0, buys: 0, sells: 0, divs: 0 }),
    };
  }

  function importData(data) {
    if (!data || typeof data !== "object") throw new Error("فایل بکاپ نامعتبر است");
    save(K_STOCKS, data.stocks || []);
    save(K_BUYS, data.buys || []);
    save(K_SELLS, data.sells || []);
    save(K_DIVS, data.dividends || []);
    save(K_SEQ, data.seq || {
      stocks: (data.stocks || []).reduce(function (a, x) { return Math.max(a, x.id || 0); }, 0),
      buys: (data.buys || []).reduce(function (a, x) { return Math.max(a, x.id || 0); }, 0),
      sells: (data.sells || []).reduce(function (a, x) { return Math.max(a, x.id || 0); }, 0),
      divs: (data.dividends || []).reduce(function (a, x) { return Math.max(a, x.id || 0); }, 0),
    });
  }

  function clearData() {
    save(K_STOCKS, []);
    save(K_BUYS, []);
    save(K_SELLS, []);
    save(K_DIVS, []);
    save(K_SEQ, { stocks: 0, buys: 0, sells: 0, divs: 0 });
  }

  global.PortfolioDB = {
    initDb: initDb,
    getOrCreateStock: getOrCreateStock,
    listStocks: listStocks,
    stockIdByName: stockIdByName,
    stockNameById: stockNameById,
    cleanupOrphanStocks: cleanupOrphanStocks,
    addBuy: addBuy,
    listBuys: listBuys,
    deleteBuy: deleteBuy,
    addSell: addSell,
    listSells: listSells,
    deleteSell: deleteSell,
    holdingsAtDate: holdingsAtDate,
    stockPaidDividend: stockPaidDividend,
    addDividend: addDividend,
    updateDividend: updateDividend,
    getDividend: getDividend,
    listDividends: listDividends,
    deleteDividend: deleteDividend,
    portfolioSummary: portfolioSummary,
    exportData: exportData,
    importData: importData,
    clearData: clearData,
  };
})(window);
