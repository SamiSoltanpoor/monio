/* -*- coding: utf-8 -*-
 * finance_store.js — لایهٔ سازگاری FinanceDB روی هستهٔ جدید FinanceCore
 *
 * کدهای قدیمی (تب قلک، دستیار هوشمند، بکاپ/بازیابی و خروجی‌ها) همین API را
 * صدا می‌زنند؛ دادهٔ واقعی حالا در FinanceCore نگهداری می‌شود. داده‌های قبلی
 * در اولین اجرا به‌صورت خودکار مهاجرت می‌شوند و چیزی از بین نمی‌رود.
 */
(function (global) {
  "use strict";

  var TYPE_FA = { income: "درآمد", expense: "خرج", investment: "سرمایه‌گذاری" };

  function core() {
    if (!global.FinanceCore) throw new Error("هستهٔ مالی بارگذاری نشده است.");
    return global.FinanceCore;
  }

  function initDb() { return core().init(); }

  function defaultAccountId() {
    var accs = core().listAccounts();
    return accs.length ? accs[0].id : null;
  }

  function addMoney(moveType, amountRial, note, moveDatetimeIso) {
    if (!(moveType in TYPE_FA)) throw new Error("نوع تراکنش نامعتبر است: " + moveType);
    if (!(amountRial > 0)) throw new Error("مبلغ باید بزرگ‌تر از صفر باشد.");
    return core().addTransaction({
      type: moveType,
      amount_rial: Math.round(amountRial),
      note: note || "",
      title: note ? String(note).slice(0, 80) : TYPE_FA[moveType],
      datetime: moveDatetimeIso || core().nowIso(),
      account_id: defaultAccountId(),
    });
  }

  function listMoves() {
    var rows = core().listTransactions({ sort: "datetime", dir: "desc" });
    return rows.map(function (t) {
      return {
        id: t.id,
        move_type: t.type,
        amount_rial: t.amount_rial,
        note: t.note || "",
        move_datetime: t.datetime,
        type_fa: TYPE_FA[t.type] || t.type,
        account_id: t.account_id,
        category_id: t.category_id,
        tags: t.tags || [],
        receipt: t.receipt || null,
        title: t.title || "",
      };
    });
  }

  function deleteMove(moveId) { return core().deleteTransaction(moveId); }

  /** مجموع کل (همهٔ زمان‌ها) — سازگار با نسخهٔ قبلی */
  function moveTotals() {
    var all = core().summarize({ start: "0000-01-01", end: "9999-12-31" });
    return {
      income: all.income,
      expense: all.expense,
      investment: all.investment,
      savings: Math.max(all.income - all.expense, 0),
      net: all.income - all.expense - all.investment,
    };
  }

  function addGoal(title, targetRial) {
    return core().addGoal({ title: title, target_rial: targetRial });
  }

  function listGoals() {
    return core().listGoals().map(function (g) {
      return {
        id: g.id,
        title: g.title,
        target_rial: g.target_rial,
        saved_rial: g.saved_rial,
        pct: g.pct,
        completed: g.completed,
        created_at: g.created_at,
        completed_at: g.completed_at,
        deadline: g.deadline || null,
      };
    });
  }

  function addToGoal(goalId, amountRial) {
    var g = core().goalDeposit(goalId, amountRial, null);
    if (!g) throw new Error("هدف یافت نشد.");
    return { saved: g.saved_rial, target: g.target_rial, completed: g.completed };
  }

  function deleteGoal(goalId) { return core().deleteGoal(goalId); }

  function exportData() { return core().exportData(); }
  function importData(data) { return core().importData(data); }
  function clearData() { return core().clearData(); }

  global.FinanceDB = {
    TYPE_FA: TYPE_FA,
    initDb: initDb,
    addMoney: addMoney,
    listMoves: listMoves,
    deleteMove: deleteMove,
    moveTotals: moveTotals,
    addGoal: addGoal,
    listGoals: listGoals,
    addToGoal: addToGoal,
    deleteGoal: deleteGoal,
    exportData: exportData,
    importData: importData,
    clearData: clearData,
  };
})(window);
