/* -*- coding: utf-8 -*-
 * بخش‌های تکمیلی «خرج و درآمد»: حساب‌ها، دسته‌بندی، بودجه، اهداف،
 * بدهی/طلب، تراکنش‌های تکرارشونده، دارایی‌ها، ارز، گزارش‌ها، اعلان‌ها و تنظیمات.
 */
(function () {
  "use strict";

  if (!window.FinanceUI) return;
  var UI = window.FinanceUI;
  var C = null;
  function core() { C = UI.core || window.FinanceCore; return C; }

  function pbar(pct) {
    if (UI.progressBar) return UI.progressBar(pct);
    var p = UI.el("div", "fp-progress");
    var i = UI.el("i");
    i.style.width = Math.max(0, Math.min(100, pct)) + "%";
    p.appendChild(i);
    return p;
  }

  function dateOnly(initialIso) {
    var d = W.jalaliDate({ withTime: false });
    if (initialIso) d.setIso(initialIso + (String(initialIso).length === 10 ? "T00:00:00" : ""));
    else d.setValue(new Date());
    return d;
  }
  function dayOf(edit) {
    var s = edit.toIso();
    return s ? s.slice(0, 10) : null;
  }

  function sectionKpis(items) {
    var g = UI.el("div", "fp-grid kpi");
    items.forEach(function (it) { g.appendChild(UI.kpi(it[0], it[1], it[2], it[3])); });
    return g;
  }

  function modalFoot(saveLabel, onSave, close) {
    var foot = UI.el("div", "fp-inline");
    var b = UI.btn(saveLabel, "primary", onSave);
    foot.appendChild(b);
    foot.appendChild(UI.btn("انصراف", "ghost", close));
    return foot;
  }

  /* ============================== حساب‌ها ============================== */

  function renderAccounts(body) {
    var accs = core().listAccounts(true);
    var cash = core().totalCash();
    body.appendChild(sectionKpis([
      ["موجودی کل (حساب‌های باز)", UI.money(cash), core().listAccounts().length + " حساب فعال", "#039FB8"],
      ["تعداد حساب‌ها", UI.num(accs.length), accs.filter(function (a) { return a.closed_at; }).length + " بسته", "#0B4F8A"],
      ["پس‌انداز در اهداف", UI.money(core().goalSavedTotal()), "جدا از حساب‌ها", "#6A1B9A"],
      ["خالص دارایی", UI.money(core().netWorth()), "شامل دارایی و بدهی", "#D26707"],
    ]));

    var card = UI.card("🏦 حساب‌ها و کیف پول‌ها", [
      UI.btn("➕ حساب جدید", "primary small", function () { accountModal(null); }),
    ]);
    if (!accs.length) card.appendChild(UI.empty("هنوز حسابی ساخته نشده است."));
    else {
      var grid = UI.el("div", "fp-grid auto");
      accs.forEach(function (a) {
        var box = UI.el("div", "fp-card fp-acct" + (a.closed_at ? " closed" : ""));
        box.style.margin = "0";
        var top = UI.el("div", "fp-acct-top");
        top.appendChild(UI.el("span", "fp-acct-name", a.name));
        top.appendChild(UI.badge(core().ACCOUNT_FA[a.type] || a.type, "muted"));
        if (a.closed_at) top.appendChild(UI.badge("بسته", "warn"));
        box.appendChild(top);
        var bal = core().accountBalance(a.id);
        box.appendChild(UI.el("div", "fp-acct-bal num", UI.money(bal)));
        if (core().baseCurrency() !== "IRR") {
          box.appendChild(UI.el("div", "fp-help", "≈ " + UI.moneyBase(bal)));
        }
        box.appendChild(UI.el("div", "fp-help", "موجودی اولیه: " + UI.money(a.initial_rial) + (a.currency && a.currency !== "IRR" ? " • " + a.currency : "")));
        if (a.note) box.appendChild(UI.el("div", "fp-help", a.note));
        var tools = UI.el("div", "fp-acct-tools");
        tools.appendChild(UI.btn("✏️ ویرایش", "small", function () { accountModal(a); }));
        tools.appendChild(UI.btn("⚖️ تطبیق", "small", function () { reconcileModal(a); }));
        tools.appendChild(UI.btn(a.closed_at ? "بازگشایی" : "بستن", "small", function () {
          core().closeAccount(a.id, !a.closed_at);
          UI.toast("🏦", a.closed_at ? "حساب باز شد" : "حساب بسته شد", "تاریخچه حفظ می‌شود.", "#039FB8");
          UI.afterChange();
        }));
        if (!a.closed_at) {
          tools.appendChild(UI.btn("🗑", "danger small", async function () {
            var ok = await Dlg.confirm("حساب «" + a.name + "» حذف شود؟\nاگر تراکنش داشته باشد، حذف انجام نمی‌شود.", "حذف حساب");
            if (!ok) return;
            try {
              core().deleteAccount(a.id);
              UI.toast("🗑", "حذف شد", "حساب حذف شد.");
              UI.afterChange();
            } catch (e) { Dlg.warn(e.message || String(e)); }
          }));
        }
        box.appendChild(tools);
        grid.appendChild(box);
      });
      card.appendChild(grid);
    }
    body.appendChild(card);

    var tr = UI.card("🔄 انتقال وجه بین حساب‌ها", [
      UI.btn("➕ انتقال جدید", "primary small", function () { if (UI.openTransferModal) UI.openTransferModal(null); }),
    ]);
    var rows = core().listTransactions({ type: "transfer", limit: 20 });
    tr.appendChild(UI.table(
      ["تاریخ", "از حساب", "به حساب", "مبلغ", "یادداشت", "عملیات"],
      rows.map(function (t) {
        var del = UI.iconBtn("🗑", "حذف انتقال", async function () {
          var ok = await Dlg.confirm("این انتقال حذف شود؟ موجودی دو حساب اصلاح می‌شود.", "حذف انتقال");
          if (!ok) return;
          core().deleteTransaction(t.id);
          UI.toast("🗑", "حذف شد", "موجودی حساب‌ها اصلاح شد.");
          UI.afterChange();
        });
        return [
          UI.jalali(t.datetime), t.account_name, t.to_account_name || "—",
          UI.money(t.amount_rial), t.note || "—", del,
        ];
      }),
      { emptyText: "انتقالی ثبت نشده است." }
    ));
    body.appendChild(tr);
  }

  function accountModal(acc) {
    var body = UI.el("div", "fp-form two");
    var name = UI.input({ value: acc ? acc.name : "", placeholder: "مثلاً: حساب بانکی ملی" });
    var type = UI.selectFrom(Object.keys(core().ACCOUNT_FA).map(function (k) {
      return { value: k, label: core().ACCOUNT_FA[k] };
    }), acc ? acc.type : "cash");
    var currency = UI.selectFrom(UI.currencyOptions(), acc ? acc.currency : "IRR");
    var init = UI.amountInput(acc ? acc.initial_rial : null);
    var note = UI.input({ value: acc ? acc.note : "", placeholder: "توضیح اختیاری" });

    body.appendChild(UI.field("نام حساب", name));
    body.appendChild(UI.field("نوع حساب", type));
    body.appendChild(UI.field("ارز", currency));
    body.appendChild(UI.field("موجودی اولیه (تومان)", init.node, "برای شروع، موجودی فعلی حساب را وارد کن."));
    var nr = UI.field("یادداشت", note); nr.classList.add("span2"); body.appendChild(nr);

    var foot = modalFoot(acc ? "💾 ذخیره" : "✅ ساخت حساب", save, function () { m.close(); });
    var m = UI.modal({ title: acc ? "ویرایش حساب" : "حساب جدید", body: body, foot: foot });

    function save() {
      try {
        var payload = {
          name: name.value, type: type.value, currency: currency.value,
          initial_rial: init.rial(), note: note.value.trim(),
        };
        if (acc) core().updateAccount(acc.id, payload);
        else core().addAccount(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🏦", acc ? "ذخیره شد" : "حساب ساخته شد", "اطلاعات حساب به‌روز شد.");
      UI.afterChange();
    }
  }

  function reconcileModal(acc) {
    var body = UI.el("div", "fp-form");
    var current = core().accountBalance(acc.id);
    body.appendChild(UI.el("div", "fp-help",
      "موجودی ثبت‌شدهٔ فعلی: " + UI.money(current) +
      "\nموجودی واقعی حساب را وارد کن؛ اختلاف به‌صورت خودکار روی موجودی اولیه تنظیم می‌شود."));
    var amt = UI.amountInput(current);
    body.appendChild(UI.field("موجودی واقعی (تومان)", amt.node));
    var diffBox = UI.el("div", "fp-help");
    body.appendChild(diffBox);
    function updateDiff() {
      var d = amt.rial() - current;
      diffBox.textContent = "اختلاف: " + UI.money(Math.abs(d)) + (d === 0 ? " (بدون تغییر)" : d > 0 ? " افزایش" : " کاهش");
    }
    amt.node.input.addEventListener("input", updateDiff);
    amt.node.input.addEventListener("blur", updateDiff);
    updateDiff();

    var m = UI.modal({
      title: "⚖️ تطبیق موجودی — " + acc.name,
      body: body,
      foot: modalFoot("✅ ثبت تطبیق", function () {
        var actual = amt.rial();
        var d = actual - current;
        if (d === 0) { m.close(); return; }
        try {
          core().updateAccount(acc.id, { initial_rial: (acc.initial_rial || 0) + d });
          core().audit("account.reconcile", acc.name + " — " + d);
        } catch (e) { Dlg.warn(e.message || String(e)); return; }
        m.close();
        UI.toast("⚖️", "تطبیق انجام شد", "موجودی حساب با مقدار واقعی هم‌تراز شد.", "#039FB8");
        UI.afterChange();
      }, function () { m.close(); }),
    });
  }

  /* ============================= دسته‌بندی ============================= */

  function renderCategories(body) {
    var r = UI.currentRange();
    var inc = core().listCategories("income");
    var exp = core().listCategories("expense");
    var brInc = core().categoryBreakdown(r, "income");
    var brExp = core().categoryBreakdown(r, "expense");
    function map(br) { var m = {}; br.rows.forEach(function (x) { m[x.id] = x; }); return m; }
    var mi = map(brInc), me = map(brExp);

    var top = UI.el("div", "fp-inline");
    top.style.marginBottom = "10px";
    top.appendChild(UI.btn("➕ دستهٔ درآمد", "primary small", function () { categoryModal("income", null); }));
    top.appendChild(UI.btn("➕ دستهٔ هزینه", "primary small", function () { categoryModal("expense", null); }));
    body.appendChild(top);

    [["income", inc, mi, brInc, "دسته‌های درآمد", "#2E7D32"],
      ["expense", exp, me, brExp, "دسته‌های هزینه", "#C62828"]].forEach(function (group) {
      var kind = group[0], list = group[1], mm = group[2], br = group[3];
      var c = UI.card("🏷️ " + group[4], [
        UI.el("span", "fp-card-sub", "جمع این بازه: " + UI.money(br.total)),
      ]);
      if (!list.length) c.appendChild(UI.empty("دسته‌ای تعریف نشده است."));
      list.forEach(function (cat) {
        var row = UI.el("div");
        row.style.cssText = "display:flex;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px solid #F6E9DE;flex-wrap:wrap;";
        var dot = UI.el("span", "fp-badge", cat.icon + " " + cat.name);
        dot.style.background = hexAlpha(cat.color, 0.14);
        dot.style.color = cat.color;
        dot.style.borderColor = hexAlpha(cat.color, 0.35);
        row.appendChild(dot);
        if (cat.parent_id) {
          var p = null;
          list.forEach(function (x) { if (x.id === cat.parent_id) p = x; });
          row.appendChild(UI.el("span", "fp-help", "زیرمجموعهٔ " + (p ? p.name : "—")));
        }
        var total = mm[cat.id] ? mm[cat.id].total : 0;
        row.appendChild(UI.el("span", "fp-help", "جمع: " + UI.money(total)));
        if (cat.budget_rial > 0) row.appendChild(UI.el("span", "fp-help", "بودجه: " + UI.money(cat.budget_rial)));
        var tools = UI.el("div", "fp-row-actions");
        tools.style.marginInlineStart = "auto";
        tools.appendChild(UI.iconBtn("✏️", "ویرایش", function () { categoryModal(kind, cat); }));
        tools.appendChild(UI.iconBtn("🗑", "حذف", async function () {
          var ok = await Dlg.confirm("دستهٔ «" + cat.name + "» حذف شود؟\nتراکنش‌های آن بدون دسته می‌مانند.", "حذف دسته");
          if (!ok) return;
          core().deleteCategory(kind, cat.id);
          UI.toast("🗑", "حذف شد", "دسته حذف شد.");
          UI.afterChange();
        }));
        row.appendChild(tools);
        c.appendChild(row);
      });
      body.appendChild(c);
    });
  }

  function hexAlpha(hex, a) {
    var h = String(hex || "#8D6E63").replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function categoryModal(kind, cat) {
    var body = UI.el("div", "fp-form two");
    var name = UI.input({ value: cat ? cat.name : "", placeholder: "مثلاً: خرید کتاب" });
    var icon = UI.input({ value: cat ? cat.icon : "🏷️", placeholder: "🏷️" });
    var color = document.createElement("input");
    color.type = "color";
    color.className = "fp-input";
    color.style.height = "40px";
    color.value = cat ? cat.color : "#8D6E63";
    var parents = core().listCategories(kind).filter(function (c) { return !cat || c.id !== cat.id; });
    var parent = UI.selectFrom([{ value: "", label: "— بدون والد —" }].concat(parents.map(function (p) {
      return { value: p.id, label: p.icon + " " + p.name };
    })), cat ? (cat.parent_id || "") : "");
    var budget = UI.amountInput(cat ? cat.budget_rial : null);

    body.appendChild(UI.field("نام دسته", name));
    body.appendChild(UI.field("آیکون", icon, "یک ایموجی مثل 🍔 یا 📚"));
    body.appendChild(UI.field("رنگ", color));
    body.appendChild(UI.field("دستهٔ والد (زیرمجموعه)", parent));
    body.appendChild(UI.field("بودجهٔ ماهانه (اختیاری، تومان)", budget.node));

    var m = UI.modal({
      title: cat ? "ویرایش دسته" : "دستهٔ جدید — " + (kind === "income" ? "درآمد" : "هزینه"),
      body: body,
      foot: modalFoot(cat ? "💾 ذخیره" : "✅ ساخت دسته", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          name: name.value, icon: icon.value || "🏷️", color: color.value,
          parent_id: parent.value ? Number(parent.value) : null,
          budget_rial: budget.rial(),
        };
        if (cat) core().updateCategory(kind, cat.id, payload);
        else core().addCategory(kind, payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🏷️", cat ? "ذخیره شد" : "دسته ساخته شد", "تغییرات اعمال شد.");
      UI.afterChange();
    }
  }

  /* =============================== بودجه =============================== */

  function renderBudgets(body) {
    var r = UI.currentRange();
    var list = core().listBudgets();
    var totalLimit = 0, totalSpent = 0;
    var statuses = list.map(function (b) {
      var st = core().budgetStatus(b);
      totalLimit += st.limit;
      totalSpent += st.spent;
      return st;
    });

    body.appendChild(sectionKpis([
      ["مجموع سقف بودجه", UI.money(totalLimit), UI.num(list.length) + " بودجه", "#D26707"],
      ["مصرف‌شده", UI.money(totalSpent), totalLimit ? Math.round((totalSpent / totalLimit) * 100) + "٪" : "—", "#C62828"],
      ["باقی‌مانده", UI.money(Math.max(0, totalLimit - totalSpent)), "قابل انتقال در صورت فعال بودن", "#2E7D32"],
      ["هشدارها", UI.num(statuses.filter(function (s) { return s.pct >= 80; }).length), "بودجهٔ نزدیک سقف", "#8A5300"],
    ]));

    var c = UI.card("🎯 بودجه‌ها", [UI.btn("➕ بودجهٔ جدید", "primary small", function () { budgetModal(null); })]);
    if (!list.length) c.appendChild(UI.empty("هنوز بودجه‌ای تعریف نشده است. با یک بودجهٔ ماهانه شروع کن."));
    statuses.forEach(function (st) {
      var b = st.budget;
      var row = UI.el("div");
      row.style.cssText = "border:1px solid #EFDCCD;border-radius:13px;padding:11px 12px;margin-bottom:9px;";
      var head = UI.el("div", "fp-goal-head");
      head.appendChild(UI.el("span", "fp-goal-name", b.title));
      head.appendChild(UI.badge(core().FREQ_FA[b.period] || b.period, "muted"));
      if (b.scope === "category" && st.category) head.appendChild(UI.badge(st.category.icon + " " + st.category.name, "info"));
      if (st.pct >= 100) head.appendChild(UI.badge("عبور از بودجه", "danger"));
      else if (st.pct >= 80) head.appendChild(UI.badge("نزدیک سقف", "warn"));
      var tools = UI.el("div", "fp-row-actions");
      tools.style.marginInlineStart = "auto";
      tools.appendChild(UI.iconBtn("✏️", "ویرایش", function () { budgetModal(b); }));
      tools.appendChild(UI.iconBtn("🗑", "حذف", async function () {
        var ok = await Dlg.confirm("بودجهٔ «" + b.title + "» حذف شود؟", "حذف بودجه");
        if (!ok) return;
        core().deleteBudget(b.id);
        UI.toast("🗑", "حذف شد", "بودجه حذف شد.");
        UI.afterChange();
      }));
      head.appendChild(tools);
      row.appendChild(head);
      row.appendChild(pbar(st.pct));
      var line = UI.el("div", "fp-goal-amounts");
      line.appendChild(UI.el("span", "fp-help", "مصرف: " + UI.money(st.spent) + " از " + UI.money(st.limit)));
      line.appendChild(UI.el("span", st.remaining >= 0 ? "fp-up" : "fp-down",
        (st.remaining >= 0 ? "باقی‌مانده: " : "اضافه: ") + UI.money(Math.abs(st.remaining))));
      row.appendChild(line);
      var meta = UI.el("div", "fp-goal-meta");
      meta.textContent = "دورهٔ جاری: " + UI.jDate(st.range.start) + " تا " + UI.jDate(st.range.end) +
        (st.carry > 0 ? " • انتقال از دورهٔ قبل: " + UI.money(st.carry) : "") +
        (b.rollover ? " • انتقال باقی‌مانده فعال" : "");
      row.appendChild(meta);
      c.appendChild(row);
    });
    body.appendChild(c);

    var rng = UI.el("div", "fp-help");
    rng.textContent = "بازهٔ انتخابی صفحه: " + r.label + " — محاسبهٔ بودجه بر اساس دورهٔ خودِ بودجه انجام می‌شود.";
    body.appendChild(rng);
  }

  function budgetModal(b) {
    var body = UI.el("div", "fp-form two");
    var title = UI.input({ value: b ? b.title : "", placeholder: "مثلاً: بودجهٔ خوراک" });
    var scope = UI.selectFrom([
      { value: "overall", label: "کل هزینه‌ها" },
      { value: "category", label: "یک دستهٔ خاص" },
    ], b ? b.scope : "overall");
    var catSel = UI.selectFrom(UI.categoryOptions("expense", false).slice(1), b ? b.category_id : "");
    var period = UI.selectFrom([
      { value: "weekly", label: "هفتگی" },
      { value: "monthly", label: "ماهانه" },
      { value: "yearly", label: "سالانه" },
    ], b ? b.period : "monthly");
    var amount = UI.amountInput(b ? b.amount_rial : null);
    var start = dateOnly(b ? b.start_date : null);
    var roll = UI.check("باقی‌ماندهٔ بودجه به دورهٔ بعد منتقل شود", b ? b.rollover : false);

    var catRow = UI.field("دسته", catSel);
    catRow.style.display = scope.value === "category" ? "" : "none";
    scope.addEventListener("change", function () {
      catRow.style.display = scope.value === "category" ? "" : "none";
    });

    body.appendChild(UI.field("عنوان بودجه", title));
    body.appendChild(UI.field("دامنه", scope));
    body.appendChild(catRow);
    body.appendChild(UI.field("دوره", period));
    body.appendChild(UI.field("سقف بودجه (تومان)", amount.node));
    body.appendChild(UI.field("تاریخ شروع دوره", start));
    var rr = UI.el("div", "fp-row"); rr.appendChild(roll.node); body.appendChild(rr);

    var m = UI.modal({
      title: b ? "ویرایش بودجه" : "بودجهٔ جدید",
      body: body,
      foot: modalFoot(b ? "💾 ذخیره" : "✅ ساخت بودجه", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          title: title.value, scope: scope.value,
          category_id: scope.value === "category" ? (catSel.value ? Number(catSel.value) : null) : null,
          period: period.value, amount_rial: amount.rial(),
          start_date: dayOf(start), rollover: roll.input.checked,
        };
        if (b) core().updateBudget(b.id, payload);
        else core().addBudget(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🎯", b ? "ذخیره شد" : "بودجه ساخته شد", "سقف و دورهٔ بودجه ثبت شد.");
      UI.afterChange();
    }
  }

  /* =============================== اهداف =============================== */

  function renderGoals(body) {
    var goals = core().listGoals();
    var totalTarget = goals.reduce(function (a, g) { return a + g.target_rial; }, 0);
    var totalSaved = goals.reduce(function (a, g) { return a + g.saved_rial; }, 0);
    body.appendChild(sectionKpis([
      ["پس‌انداز در اهداف", UI.money(totalSaved), goals.length + " هدف", "#6A1B9A"],
      ["مجموع مبلغ هدف", UI.money(totalTarget), "برای همهٔ اهداف", "#0B4F8A"],
      ["اهداف تکمیل‌شده", UI.num(goals.filter(function (g) { return g.completed; }).length), "آفرین!", "#2E7D32"],
      ["درصد پیشرفت کل", totalTarget ? Math.round((totalSaved / totalTarget) * 100) + "٪" : "—", "مجموع", "#D26707"],
    ]));

    var c = UI.card("🐷 اهداف پس‌انداز", [UI.btn("➕ هدف جدید", "primary small", function () { goalModal(null); })]);
    if (!goals.length) c.appendChild(UI.empty("هنوز هدفی تعریف نشده است. یک هدف کوچک بساز و پس‌انداز را شروع کن."));
    goals.forEach(function (g) {
      var row = UI.el("div");
      row.style.cssText = "border:1px solid #EFDCCD;border-radius:13px;padding:11px 12px;margin-bottom:9px;";
      var head = UI.el("div", "fp-goal-head");
      head.appendChild(UI.el("span", "fp-goal-name", (g.icon || "🎯") + " " + g.title));
      if (g.completed) head.appendChild(UI.badge("تکمیل شد", "ok"));
      else if (g.deadline && g.days_left !== null && g.days_left < 0) head.appendChild(UI.badge("گذشته از موعد", "danger"));
      var tools = UI.el("div", "fp-row-actions");
      tools.style.marginInlineStart = "auto";
      tools.appendChild(UI.btn("💰 واریز", "small", function () { goalMoveModal(g, "deposit"); }));
      tools.appendChild(UI.btn("🏧 برداشت", "small", function () { goalMoveModal(g, "withdraw"); }));
      tools.appendChild(UI.iconBtn("📜", "تاریخچه", function () { goalHistoryModal(g); }));
      tools.appendChild(UI.iconBtn("✏️", "ویرایش", function () { goalModal(g); }));
      tools.appendChild(UI.iconBtn("🗑", "حذف", async function () {
        var ok = await Dlg.confirm("هدف «" + g.title + "» و تاریخچهٔ آن حذف شود؟", "حذف هدف");
        if (!ok) return;
        core().deleteGoal(g.id);
        UI.toast("🗑", "حذف شد", "هدف حذف شد.");
        UI.afterChange();
      }));
      head.appendChild(tools);
      row.appendChild(head);
      row.appendChild(pbar(g.pct));
      var line = UI.el("div", "fp-goal-amounts");
      line.appendChild(UI.el("span", "fp-help", UI.money(g.saved_rial) + " از " + UI.money(g.target_rial)));
      line.appendChild(UI.el("b", "", Math.round(g.pct) + "٪"));
      row.appendChild(line);
      var meta = [];
      if (g.deadline) {
        meta.push("تا " + UI.jDate(g.deadline));
        if (!g.completed && g.days_left !== null && g.days_left >= 0) {
          meta.push(UI.num(g.days_left) + " روز مانده");
          meta.push("روزانه " + UI.money(g.daily_need));
        }
      }
      if (g.account_id) {
        var acc = core().getAccount(g.account_id);
        if (acc) meta.push("حساب: " + acc.name);
      }
      if (meta.length) row.appendChild(UI.el("div", "fp-goal-meta", meta.join(" • ")));
      c.appendChild(row);
    });
    body.appendChild(c);
  }

  function goalModal(g) {
    var body = UI.el("div", "fp-form two");
    var title = UI.input({ value: g ? g.title : "", placeholder: "مثلاً: دوچرخه" });
    var target = UI.amountInput(g ? g.target_rial : null);
    var deadline = dateOnly(g ? g.deadline : null);
    var accSel = UI.selectFrom(UI.accountOptions(false), g ? g.account_id : "");
    var icon = UI.input({ value: g ? g.icon : "🎯", placeholder: "🎯" });
    var note = UI.input({ value: g ? (g.note || "") : "", placeholder: "توضیح اختیاری" });
    var hasDeadline = UI.check("تاریخ دستیابی تعیین شود", !!(g && g.deadline));
    var dRow = UI.field("تاریخ دستیابی", deadline);
    dRow.style.display = hasDeadline.input.checked ? "" : "none";
    hasDeadline.input.addEventListener("change", function () {
      dRow.style.display = hasDeadline.input.checked ? "" : "none";
    });

    body.appendChild(UI.field("عنوان هدف", title));
    body.appendChild(UI.field("مبلغ هدف (تومان)", target.node));
    var ir = UI.field("آیکون", icon); body.appendChild(ir);
    var ar = UI.field("حساب مرتبط (اختیاری)", accSel); body.appendChild(ar);
    var dr = UI.el("div", "fp-row"); dr.appendChild(hasDeadline.node); body.appendChild(dr);
    body.appendChild(dRow);
    var nr = UI.field("یادداشت", note); nr.classList.add("span2"); body.appendChild(nr);

    var m = UI.modal({
      title: g ? "ویرایش هدف" : "هدف پس‌انداز جدید",
      body: body,
      foot: modalFoot(g ? "💾 ذخیره" : "✅ ساخت هدف", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          title: title.value, target_rial: target.rial(),
          deadline: hasDeadline.input.checked ? dayOf(deadline) : null,
          account_id: accSel.value ? Number(accSel.value) : null,
          icon: icon.value || "🎯", note: note.value.trim(),
        };
        if (g) core().updateGoal(g.id, payload);
        else core().addGoal(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🐷", g ? "ذخیره شد" : "هدف ساخته شد", "هدف پس‌انداز آماده است.");
      UI.afterChange();
    }
  }

  function goalMoveModal(goal, kind) {
    var body = UI.el("div", "fp-form");
    body.appendChild(UI.el("div", "fp-help",
      "هدف «" + goal.title + "» — پس‌انداز فعلی: " + UI.money(goal.saved_rial)));
    var amt = UI.amountInput(null);
    var accSel = UI.selectFrom(UI.accountOptions(false), goal.account_id || "");
    var date = dateOnly(null);
    var note = UI.input({ placeholder: "توضیح اختیاری" });
    body.appendChild(UI.field("مبلغ (تومان)", amt.node));
    body.appendChild(UI.field("از/به حساب (اختیاری)", accSel, "اگر حساب انتخاب شود، موجودی آن هم به‌روز می‌شود."));
    body.appendChild(UI.field("تاریخ", date));
    body.appendChild(UI.field("یادداشت", note));

    var m = UI.modal({
      title: kind === "deposit" ? "💰 واریز به هدف" : "🏧 برداشت از هدف",
      body: body,
      foot: modalFoot(kind === "deposit" ? "✅ واریز" : "✅ برداشت", save, function () { m.close(); }),
    });

    function save() {
      var amount = amt.rial();
      if (!(amount > 0)) { Dlg.warn("مبلغ را وارد کنید."); return; }
      try {
        var accId = accSel.value ? Number(accSel.value) : null;
        var dt = (dayOf(date) || core().dayOf(core().nowIso())) + "T12:00:00";
        if (kind === "deposit") core().goalDeposit(goal.id, amount, accId, dt, note.value.trim());
        else core().goalWithdraw(goal.id, amount, accId, dt, note.value.trim());
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🐷", kind === "deposit" ? "واریز شد" : "برداشت شد", "پیشرفت هدف به‌روز شد.");
      UI.afterChange();
    }
  }

  function goalHistoryModal(goal) {
    var rows = core().goalHistory(goal.id);
    var body = UI.el("div");
    if (!rows.length) body.appendChild(UI.empty("هنوز واریز یا برداشتی برای این هدف ثبت نشده است."));
    else {
      body.appendChild(UI.table(
        ["تاریخ", "نوع", "مبلغ", "حساب", "یادداشت"],
        rows.map(function (t) {
          var acc = t.account_id ? core().getAccount(t.account_id) : null;
          return [
            UI.jalali(t.datetime),
            t.kind === "deposit" ? "واریز" : "برداشت",
            UI.money(t.amount_rial),
            acc ? acc.name : "—",
            t.note || "—",
          ];
        })
      ));
    }
    UI.modal({ title: "📜 تاریخچهٔ هدف — " + goal.title, body: body, wide: true });
  }

  /* ============================ بدهی و طلب ============================ */

  var debtFilter = "open";

  function renderDebts(body) {
    var all = core().listDebts();
    var totals = core().debtTotals();
    body.appendChild(sectionKpis([
      ["بدهی من (مانده)", UI.money(totals.debt), "که باید بپردازم", "#C62828"],
      ["طلب من (مانده)", UI.money(totals.receivable), "که باید دریافت کنم", "#2E7D32"],
      ["خالص", UI.money(totals.receivable - totals.debt), totals.receivable >= totals.debt ? "به نفع تو" : "به ضرر تو", "#D26707"],
      ["تعداد موارد", UI.num(all.length), all.filter(function (d) { return !d.settled_at; }).length + " تسویه‌نشده", "#0B4F8A"],
    ]));

    var bar = UI.el("div", "fp-toolbar");
    [["open", "تسویه‌نشده"], ["debt", "بدهی من"], ["receivable", "طلب من"], ["all", "همه"], ["settled", "تسویه‌شده"]].forEach(function (f) {
      var b = UI.btn(f[1], debtFilter === f[0] ? "primary small" : "small", function () { debtFilter = f[0]; UI.render(); });
      bar.appendChild(b);
    });
    bar.appendChild(UI.btn("➕ ثبت بدهی/طلب", "primary small", function () { debtModal(null); }));
    body.appendChild(bar);

    var rows = all.filter(function (d) {
      if (debtFilter === "all") return true;
      if (debtFilter === "open") return !d.settled_at;
      if (debtFilter === "settled") return !!d.settled_at;
      return d.kind === debtFilter;
    });

    var c = UI.card("🤝 بدهی‌ها و مطالبات");
    if (!rows.length) c.appendChild(UI.empty("موردی با این فیلتر وجود ندارد."));
    rows.forEach(function (d) {
      var row = UI.el("div");
      row.style.cssText = "border:1px solid #EFDCCD;border-radius:13px;padding:11px 12px;margin-bottom:9px;";
      var head = UI.el("div", "fp-goal-head");
      head.appendChild(UI.el("span", "fp-goal-name", d.person));
      head.appendChild(UI.badge(core().DEBT_FA[d.kind], d.kind === "debt" ? "danger" : "ok"));
      if (d.settled_at) head.appendChild(UI.badge("تسویه شد", "ok"));
      else if (d.overdue) head.appendChild(UI.badge("سررسید گذشته", "danger"));
      else if (d.due_soon) head.appendChild(UI.badge("نزدیک سررسید", "warn"));
      var tools = UI.el("div", "fp-row-actions");
      tools.style.marginInlineStart = "auto";
      if (!d.settled_at) {
        tools.appendChild(UI.btn("💵 پرداخت", "small", function () { debtPaymentModal(d); }));
        tools.appendChild(UI.btn("✅ تسویه", "small", async function () {
          var ok = await Dlg.confirm("«" + d.person + "» کاملاً تسویه‌شده ثبت شود؟", "تسویه");
          if (!ok) return;
          core().settleDebt(d.id);
          UI.toast("✅", "تسویه شد", "مورد به‌عنوان تسویه‌شده ثبت شد.");
          UI.afterChange();
        }));
      }
      tools.appendChild(UI.iconBtn("📜", "پرداخت‌ها", function () { debtHistoryModal(d); }));
      tools.appendChild(UI.iconBtn("✏️", "ویرایش", function () { debtModal(d); }));
      tools.appendChild(UI.iconBtn("🗑", "حذف", async function () {
        var ok = await Dlg.confirm("این مورد حذف شود؟", "حذف بدهی/طلب");
        if (!ok) return;
        core().deleteDebt(d.id);
        UI.toast("🗑", "حذف شد", "مورد حذف شد.");
        UI.afterChange();
      }));
      head.appendChild(tools);
      row.appendChild(head);
      row.appendChild(pbar(d.amount_rial > 0 ? (d.paid_rial / d.amount_rial) * 100 : 0));
      var line = UI.el("div", "fp-goal-amounts");
      line.appendChild(UI.el("span", "fp-help", "پرداخت‌شده: " + UI.money(d.paid_rial) + " از " + UI.money(d.amount_rial)));
      line.appendChild(UI.el("b", d.kind === "debt" ? "fp-down" : "fp-up", "مانده: " + UI.money(d.balance_rial)));
      row.appendChild(line);
      var meta = ["ایجاد: " + UI.jDate(d.created_date)];
      if (d.due_date) meta.push("سررسید: " + UI.jDate(d.due_date));
      if (!d.settled_at && d.days_left !== null) meta.push(d.days_left >= 0 ? UI.num(d.days_left) + " روز مانده" : UI.num(Math.abs(d.days_left)) + " روز گذشته");
      if (d.note) meta.push(d.note);
      row.appendChild(UI.el("div", "fp-goal-meta", meta.join(" • ")));
      c.appendChild(row);
    });
    body.appendChild(c);
  }

  function debtModal(d) {
    var body = UI.el("div", "fp-form two");
    var kind = UI.selectFrom([
      { value: "debt", label: "بدهی من (باید بپردازم)" },
      { value: "receivable", label: "طلب من (باید دریافت کنم)" },
    ], d ? d.kind : "debt");
    var person = UI.input({ value: d ? d.person : "", placeholder: "نام شخص یا مجموعه" });
    var amount = UI.amountInput(d ? d.amount_rial : null);
    var accSel = UI.selectFrom(UI.accountOptions(false), d ? d.account_id : "");
    var created = dateOnly(d ? d.created_date : null);
    var hasDue = UI.check("تاریخ سررسید دارد", !!(d && d.due_date));
    var due = dateOnly(d ? d.due_date : null);
    var dueRow = UI.field("تاریخ سررسید", due);
    dueRow.style.display = hasDue.input.checked ? "" : "none";
    hasDue.input.addEventListener("change", function () { dueRow.style.display = hasDue.input.checked ? "" : "none"; });
    var note = UI.input({ value: d ? d.note : "", placeholder: "توضیح اختیاری" });

    body.appendChild(UI.field("نوع", kind));
    body.appendChild(UI.field("شخص / مجموعه", person));
    body.appendChild(UI.field("مبلغ (تومان)", amount.node));
    body.appendChild(UI.field("حساب مرتبط (اختیاری)", accSel));
    body.appendChild(UI.field("تاریخ ایجاد", created));
    var cr = UI.el("div", "fp-row"); cr.appendChild(hasDue.node); body.appendChild(cr);
    body.appendChild(dueRow);
    var nr = UI.field("یادداشت", note); nr.classList.add("span2"); body.appendChild(nr);

    var m = UI.modal({
      title: d ? "ویرایش بدهی/طلب" : "ثبت بدهی یا طلب",
      body: body,
      foot: modalFoot(d ? "💾 ذخیره" : "✅ ثبت", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          kind: kind.value, person: person.value, amount_rial: amount.rial(),
          account_id: accSel.value ? Number(accSel.value) : null,
          created_date: dayOf(created),
          due_date: hasDue.input.checked ? dayOf(due) : null,
          note: note.value.trim(),
        };
        if (d) core().updateDebt(d.id, payload);
        else core().addDebt(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🤝", d ? "ذخیره شد" : "ثبت شد", "بدهی/طلب ثبت شد.");
      UI.afterChange();
    }
  }

  function debtPaymentModal(d) {
    var body = UI.el("div", "fp-form");
    body.appendChild(UI.el("div", "fp-help",
      d.person + " — مانده: " + UI.money(d.balance_rial)));
    var amt = UI.amountInput(d.balance_rial);
    var accSel = UI.selectFrom(UI.accountOptions(false), d.account_id || "");
    var date = dateOnly(null);
    var note = UI.input({ placeholder: "توضیح اختیاری" });
    body.appendChild(UI.field("مبلغ پرداخت (تومان)", amt.node));
    body.appendChild(UI.field("حساب", accSel, "در صورت انتخاب، موجودی حساب هم به‌روز می‌شود."));
    body.appendChild(UI.field("تاریخ", date));
    body.appendChild(UI.field("یادداشت", note));

    var m = UI.modal({
      title: "💵 ثبت پرداخت",
      body: body,
      foot: modalFoot("✅ ثبت پرداخت", save, function () { m.close(); }),
    });

    function save() {
      var amount = amt.rial();
      if (!(amount > 0)) { Dlg.warn("مبلغ را وارد کنید."); return; }
      try {
        core().addDebtPayment(d.id, {
          amount_rial: amount,
          account_id: accSel.value ? Number(accSel.value) : null,
          datetime: (dayOf(date) || core().dayOf(core().nowIso())) + "T12:00:00",
          note: note.value.trim(),
        });
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("💵", "پرداخت ثبت شد", "مانده به‌روز شد.");
      UI.afterChange();
    }
  }

  function debtHistoryModal(d) {
    var rows = d.payments || [];
    var body = UI.el("div");
    if (!rows.length) body.appendChild(UI.empty("پرداختی ثبت نشده است."));
    else {
      body.appendChild(UI.table(
        ["تاریخ", "مبلغ", "حساب", "یادداشت"],
        rows.map(function (p) {
          var acc = p.account_id ? core().getAccount(p.account_id) : null;
          return [UI.jalali(p.datetime), UI.money(p.amount_rial), acc ? acc.name : "—", p.note || "—"];
        })
      ));
    }
    body.appendChild(UI.el("div", "fp-help", "جمع پرداخت‌ها: " + UI.money(rows.reduce(function (a, p) { return a + p.amount_rial; }, 0))));
    UI.modal({ title: "📜 پرداخت‌های " + d.person, body: body, wide: true });
  }

  /* ========================= تراکنش‌های تکرارشونده ========================= */

  function renderRecurring(body) {
    var pending = core().listPending();
    var rules = core().listRecurring();
    var upcoming = core().upcomingRecurring(30);

    if (pending.length) {
      var pc = UI.card("⏳ در انتظار تأیید", [
        UI.btn("✅ تأیید همه", "primary small", function () {
          pending.forEach(function (p) { core().confirmPending(p.id); });
          UI.toast("✅", "ثبت شد", UI.num(pending.length) + " تراکنش ثبت شد.");
          UI.afterChange();
        }),
      ]);
      pending.forEach(function (p) {
        var row = UI.el("div", "fp-note warn");
        row.appendChild(UI.el("div", "fp-note-ico", "🔁"));
        var mid = UI.el("div");
        mid.appendChild(UI.el("div", "fp-note-title", p.title));
        mid.appendChild(UI.el("div", "fp-note-text", UI.jDate(p.due_date) + " • " + UI.money(p.amount_rial)));
        row.appendChild(mid);
        row.appendChild(UI.btn("تأیید", "small", function () {
          core().confirmPending(p.id);
          UI.toast("✅", "ثبت شد", "تراکنش ثبت شد.");
          UI.afterChange();
        }));
        row.appendChild(UI.btn("رد", "ghost small", function () {
          core().skipPending(p.id);
          UI.render();
        }));
        pc.appendChild(row);
      });
      body.appendChild(pc);
    }

    var c = UI.card("🔁 برنامه‌های تکرارشونده", [
      UI.btn("➕ برنامهٔ جدید", "primary small", function () { recurringModal(null); }),
    ]);
    if (!rules.length) c.appendChild(UI.empty("هنوز برنامهٔ تکرارشونده‌ای تعریف نشده است."));
    else {
      c.appendChild(UI.table(
        ["عنوان", "نوع", "مبلغ", "تکرار", "شروع", "پایان", "حالت", "وضعیت", "عملیات"],
        rules.map(function (r) {
          var acts = UI.el("div", "fp-row-actions");
          acts.appendChild(UI.btn(r.active ? "⏸ توقف" : "▶️ فعال", "small", function () {
            core().updateRecurring(r.id, { active: !r.active });
            UI.toast("🔁", r.active ? "متوقف شد" : "فعال شد", "برنامه به‌روز شد.");
            UI.afterChange();
          }));
          acts.appendChild(UI.iconBtn("✏️", "ویرایش", function () { recurringModal(r); }));
          acts.appendChild(UI.iconBtn("🗑", "حذف", async function () {
            var ok = await Dlg.confirm("برنامهٔ «" + r.title + "» حذف شود؟", "حذف برنامه");
            if (!ok) return;
            core().deleteRecurring(r.id);
            UI.toast("🗑", "حذف شد", "برنامه حذف شد.");
            UI.afterChange();
          }));
          return [
            r.title,
            core().TYPE_FA[r.type] || r.type,
            UI.money(r.amount_rial),
            core().FREQ_FA[r.freq] || r.freq,
            UI.jDate(r.start_date),
            r.end_date ? UI.jDate(r.end_date) : "—",
            r.mode === "auto" ? "خودکار" : "با تأیید",
            UI.badge(r.active ? "فعال" : "متوقف", r.active ? "ok" : "muted"),
            acts,
          ];
        })
      ));
    }
    body.appendChild(c);

    var u = UI.card("📅 تراکنش‌های آیندهٔ ۳۰ روز");
    if (!upcoming.length) u.appendChild(UI.empty("موردی در ۳۰ روز آینده نیست."));
    else {
      u.appendChild(UI.table(
        ["تاریخ", "عنوان", "نوع", "مبلغ", "تکرار"],
        upcoming.slice(0, 20).map(function (x) {
          return [UI.jDate(x.due_date), x.rule.title, core().TYPE_FA[x.rule.type] || x.rule.type,
            UI.money(x.rule.amount_rial), core().FREQ_FA[x.rule.freq] || x.rule.freq];
        })
      ));
    }
    body.appendChild(u);
  }

  function recurringModal(r) {
    var body = UI.el("div", "fp-form two");
    var type = UI.selectFrom([
      { value: "expense", label: "هزینه" },
      { value: "income", label: "درآمد" },
      { value: "investment", label: "سرمایه‌گذاری" },
    ], r ? r.type : "expense");
    var title = UI.input({ value: r ? r.title : "", placeholder: "مثلاً: اجارهٔ خانه، شارژ ماهانه" });
    var amount = UI.amountInput(r ? r.amount_rial : null);
    var accSel = UI.selectFrom(UI.accountOptions(false), r ? r.account_id : "");
    var catWrap = UI.el("div");
    var catSel = null;
    function fillCats(selected) {
      catWrap.innerHTML = "";
      var kind = type.value === "income" ? "income" : "expense";
      catSel = UI.selectFrom(UI.categoryOptions(kind, false), selected || "");
      catWrap.appendChild(catSel);
    }
    fillCats(r ? r.category_id : "");
    type.addEventListener("change", function () { fillCats(""); });
    var freq = UI.selectFrom([
      { value: "daily", label: "روزانه" },
      { value: "weekly", label: "هفتگی" },
      { value: "monthly", label: "ماهانه" },
      { value: "yearly", label: "سالانه" },
    ], r ? r.freq : "monthly");
    var start = dateOnly(r ? r.start_date : null);
    var hasEnd = UI.check("تاریخ پایان دارد", !!(r && r.end_date));
    var end = dateOnly(r ? r.end_date : null);
    var endRow = UI.field("تاریخ پایان", end);
    endRow.style.display = hasEnd.input.checked ? "" : "none";
    hasEnd.input.addEventListener("change", function () { endRow.style.display = hasEnd.input.checked ? "" : "none"; });
    var mode = UI.selectFrom([
      { value: "auto", label: "ثبت خودکار" },
      { value: "manual", label: "با تأیید من" },
    ], r ? r.mode : "manual");
    var note = UI.input({ value: r ? r.note : "", placeholder: "توضیح اختیاری" });

    body.appendChild(UI.field("نوع", type));
    body.appendChild(UI.field("عنوان", title));
    body.appendChild(UI.field("مبلغ (تومان)", amount.node));
    body.appendChild(UI.field("حساب", accSel));
    body.appendChild(UI.field("دسته", catWrap));
    body.appendChild(UI.field("تکرار", freq));
    body.appendChild(UI.field("تاریخ شروع", start));
    var er = UI.el("div", "fp-row"); er.appendChild(hasEnd.node); body.appendChild(er);
    body.appendChild(endRow);
    body.appendChild(UI.field("نحوهٔ ثبت", mode));
    var nr = UI.field("یادداشت", note); nr.classList.add("span2"); body.appendChild(nr);

    var m = UI.modal({
      title: r ? "ویرایش برنامهٔ تکرارشونده" : "برنامهٔ تکرارشوندهٔ جدید",
      body: body,
      foot: modalFoot(r ? "💾 ذخیره" : "✅ ساخت برنامه", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          type: type.value, title: title.value, amount_rial: amount.rial(),
          account_id: accSel.value ? Number(accSel.value) : null,
          category_id: catSel.value ? Number(catSel.value) : null,
          freq: freq.value, start_date: dayOf(start),
          end_date: hasEnd.input.checked ? dayOf(end) : null,
          mode: mode.value, note: note.value.trim(),
        };
        if (r) core().updateRecurring(r.id, payload);
        else core().addRecurring(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("🔁", r ? "ذخیره شد" : "برنامه ساخته شد", "برنامهٔ تکرارشونده آماده است.");
      UI.afterChange();
    }
  }

  /* ============================== دارایی‌ها ============================== */

  function renderAssets(body) {
    var list = core().listAssets();
    var total = core().totalAssets();
    var purchase = list.reduce(function (a, x) { return a + x.purchase_price_rial; }, 0);
    body.appendChild(sectionKpis([
      ["ارزش کل دارایی‌ها", UI.money(total), UI.num(list.length) + " دارایی", "#0B4F8A"],
      ["قیمت خرید کل", UI.money(purchase), "بهای تمام‌شده", "#8A6A71"],
      ["سود/زیان", UI.money(total - purchase), purchase ? Math.round(((total - purchase) / purchase) * 100) + "٪" : "—", total >= purchase ? "#2E7D32" : "#C62828"],
      ["خالص دارایی", UI.money(core().netWorth()), "با احتساب نقد و بدهی", "#D26707"],
    ]));

    var c = UI.card("💎 دارایی‌ها", [UI.btn("➕ دارایی جدید", "primary small", function () { assetModal(null); })]);
    if (!list.length) c.appendChild(UI.empty("هنوز دارایی‌ای ثبت نشده است (ملک، خودرو، طلا، سهام…)."));
    else {
      var grid = UI.el("div", "fp-grid auto");
      list.forEach(function (a) {
        var box = UI.el("div", "fp-card"); box.style.margin = "0";
        var head = UI.el("div", "fp-goal-head");
        head.appendChild(UI.el("span", "fp-goal-name", a.name));
        head.appendChild(UI.badge(core().ASSET_FA[a.kind] || a.kind, "info"));
        box.appendChild(head);
        box.appendChild(UI.el("div", "fp-acct-bal num", UI.money(a.current_value_rial)));
        if (a.link) {
          var lit = core().fxItem(a.link.code) || { unit: "", label: a.link.code };
          box.appendChild(UI.el("div", "fx-linked",
            "🔗 " + TextFmt.faDigits(String(a.link.qty)) + " " + lit.unit + " " + lit.label +
            (a.live_rate ? " × " + UI.money(a.live_rate) : " — منتظر دریافت نرخ")));
        }
        box.appendChild(UI.el("div", "fp-help", "خرید: " + UI.money(a.purchase_price_rial) + " • " + UI.jDate(a.purchase_date)));
        box.appendChild(UI.el("div", a.pl_rial >= 0 ? "fp-up" : "fp-down",
          (a.pl_rial >= 0 ? "سود " : "زیان ") + UI.money(Math.abs(a.pl_rial)) + " (" + UI.num(Math.round(a.pl_pct)) + "٪)"));
        var tools = UI.el("div", "fp-acct-tools");
        if (a.link) tools.appendChild(UI.el("span", "fx-auto-chip", "⚡ خودکار با نرخ tgju"));
        else tools.appendChild(UI.btn("📈 به‌روزرسانی ارزش", "small", function () { assetValueModal(a); }));
        tools.appendChild(UI.iconBtn("📜", "تاریخچه", function () { assetHistoryModal(a); }));
        tools.appendChild(UI.iconBtn("✏️", "ویرایش", function () { assetModal(a); }));
        tools.appendChild(UI.iconBtn("🗑", "حذف", async function () {
          var ok = await Dlg.confirm("دارایی «" + a.name + "» حذف شود؟", "حذف دارایی");
          if (!ok) return;
          core().deleteAsset(a.id);
          UI.toast("🗑", "حذف شد", "دارایی حذف شد.");
          UI.afterChange();
        }));
        box.appendChild(tools);
        grid.appendChild(box);
      });
      c.appendChild(grid);
    }
    body.appendChild(c);
  }

  function assetModal(a, preset) {
    var C_ = core();
    var body = UI.el("div", "fp-form two");
    var name = UI.input({ value: a ? a.name : "", placeholder: "مثلاً: طلای ۱۸ عیار" });
    var kind = UI.selectFrom(Object.keys(C_.ASSET_FA).map(function (k) {
      return { value: k, label: C_.ASSET_FA[k] };
    }), a ? a.kind : (preset && preset.link ? "gold" : "other"));
    var purchase = UI.amountInput(a ? a.purchase_price_rial : null);
    var current = UI.amountInput(a ? a.current_value_rial : null);
    var pdate = dateOnly(a ? a.purchase_date : null);
    var note = UI.input({ value: a ? a.note : "", placeholder: "توضیح اختیاری" });

    // پیوند به نرخ زندهٔ بازار
    var linkOn = UI.check("ارزش این دارایی خودکار با نرخ بازار (tgju) بالا و پایین شود", !!(a && a.link) || !!(preset && preset.link));
    var instr = UI.selectFrom(C_.FX_CATALOG.map(function (it) {
      return { value: it.code, label: it.icon + " " + it.label };
    }), a && a.link ? a.link.code : "GOLD18");
    var qty = UI.input({ value: a && a.link ? String(a.link.qty) : "", placeholder: "مثلاً ۵", dir: "ltr", inputMode: "decimal" });
    var qtyField = UI.field("مقدار", qty, "واحد");
    var qtyHint = qtyField.querySelector(".fp-help");
    var preview = UI.el("div", "fx-preview", "");
    var linkWrap = UI.el("div", "fx-linkbox span2");
    var lg = UI.el("div", "fp-form two");
    lg.appendChild(UI.field("نوع ارز یا طلا", instr));
    lg.appendChild(qtyField);
    linkWrap.appendChild(lg);
    linkWrap.appendChild(preview);

    body.appendChild(UI.field("نام دارایی", name));
    body.appendChild(UI.field("نوع", kind));
    var lr = UI.el("div", "span2"); lr.appendChild(linkOn.node); body.appendChild(lr);
    body.appendChild(linkWrap);
    body.appendChild(UI.field("قیمت خرید (تومان)", purchase.node, "اگر خالی باشد، با نرخ امروز حساب می‌شود."));
    var curField = UI.field("ارزش روز (تومان)", current.node, "اگر خالی باشد، برابر قیمت خرید در نظر گرفته می‌شود.");
    body.appendChild(curField);
    body.appendChild(UI.field("تاریخ خرید", pdate));
    var nr = UI.field("یادداشت", note); nr.classList.add("span2"); body.appendChild(nr);

    function parseQty() {
      var n = Number(W.toLatinDigits(qty.value).replace(/[,٬\s]/g, "").replace("٫", "."));
      return n > 0 ? n : 0;
    }
    function sync() {
      var on = linkOn.input.checked;
      linkWrap.style.display = on ? "" : "none";
      curField.style.display = on ? "none" : "";
      if (!on) return;
      var it = C_.fxItem(instr.value);
      var rate = C_.liveRate(instr.value);
      if (qtyHint) qtyHint.textContent = it ? "تعداد یا مقدار به واحد «" + it.unit + "»" : "";
      var q = parseQty();
      if (!rate) preview.textContent = "⏳ نرخ هنوز از tgju دریافت نشده است…";
      else if (!q) preview.textContent = "نرخ فعلی هر " + it.unit + ": " + UI.money(rate);
      else preview.textContent = "ارزش امروز: " + UI.money(q * rate) + "  (" + TextFmt.faDigits(String(q)) + " " + it.unit + " × " + UI.money(rate) + ")";
    }
    linkOn.input.addEventListener("change", function () {
      if (linkOn.input.checked) {
        if (!name.value.trim()) { var it0 = C_.fxItem(instr.value); if (it0) name.value = it0.label; }
        if (kind.value === "other") kind.value = "gold";
      }
      sync();
    });
    instr.addEventListener("change", function () {
      var it = C_.fxItem(instr.value);
      if (it && (!name.value.trim() || (C_.FX_CATALOG.some(function (x) { return x.label === name.value.trim(); })))) name.value = it.label;
      sync();
    });
    qty.addEventListener("input", sync);
    sync();
    if (window.FxLive && !window.FxLive.hasRates()) {
      window.FxLive.refresh(false).then(function () { if (document.body.contains(body)) sync(); });
    }

    var m = UI.modal({
      title: a ? "ویرایش دارایی" : "دارایی جدید",
      body: body,
      foot: modalFoot(a ? "💾 ذخیره" : "✅ ثبت دارایی", save, function () { m.close(); }),
    });

    function save() {
      try {
        var payload = {
          name: name.value, kind: kind.value,
          purchase_price_rial: purchase.rial(),
          current_value_rial: current.rial() || purchase.rial(),
          purchase_date: dayOf(pdate), note: note.value.trim(),
        };
        if (linkOn.input.checked) {
          var q = parseQty();
          if (!q) { Dlg.warn("مقدار (تعداد یا گرم) را وارد کنید."); return; }
          var rate = C_.liveRate(instr.value);
          if (!rate) { Dlg.warn("نرخ هنوز از tgju دریافت نشده است. چند لحظه بعد دوباره تلاش کنید."); if (window.FxLive) window.FxLive.refresh(true); return; }
          payload.link = { code: instr.value, qty: q };
          if (!payload.purchase_price_rial) payload.purchase_price_rial = Math.round(q * rate);
          payload.current_value_rial = Math.round(q * rate);
        } else {
          payload.link = null;
        }
        if (a) C_.updateAsset(a.id, payload);
        else C_.addAsset(payload);
      } catch (e) { Dlg.warn(e.message || String(e)); return; }
      m.close();
      UI.toast("💎", a ? "ذخیره شد" : "ثبت شد", "دارایی ذخیره شد.");
      UI.afterChange();
    }
  }

  function assetValueModal(a) {
    var body = UI.el("div", "fp-form");
    body.appendChild(UI.el("div", "fp-help", "ارزش فعلی ثبت‌شده: " + UI.money(a.current_value_rial)));
    var amt = UI.amountInput(a.current_value_rial);
    body.appendChild(UI.field("ارزش روز جدید (تومان)", amt.node));
    var m = UI.modal({
      title: "📈 به‌روزرسانی ارزش — " + a.name,
      body: body,
      foot: modalFoot("✅ ثبت ارزش", function () {
        try { core().updateAssetValue(a.id, amt.rial()); }
        catch (e) { Dlg.warn(e.message || String(e)); return; }
        m.close();
        UI.toast("📈", "ثبت شد", "ارزش روز به‌روز شد.");
        UI.afterChange();
      }, function () { m.close(); }),
    });
  }

  function assetHistoryModal(a) {
    var rows = (a.history || []).slice().reverse();
    var body = UI.el("div");
    if (!rows.length) body.appendChild(UI.empty("تاریخچه‌ای ثبت نشده است."));
    else {
      body.appendChild(UI.table(
        ["تاریخ", "ارزش (ریال)"],
        rows.map(function (h) { return [UI.jDate(h.date), W.groupDigits(h.value_rial)]; })
      ));
    }
    UI.modal({ title: "📜 تاریخچهٔ ارزش — " + a.name, body: body });
  }

  /* ================================ ارز ================================ */
  /* نرخ‌ها را کاربر وارد نمی‌کند: همه‌چیز خودکار از tgju می‌آید (js/fx_live.js). */

  var fxConv = { amount: "", from: "USD", to: "IRR" };

  function fmtPct(p) {
    if (p === null || p === undefined || isNaN(p)) return "";
    var n = Number(p);
    return (n > 0 ? "▲ " : n < 0 ? "▼ " : "") + TextFmt.faDigits(Math.abs(n).toFixed(2)) + "٪";
  }

  function liveStatusView(st) {
    var map = {
      ok: ["ok", "به‌روز"],
      loading: ["loading", "در حال دریافت از tgju…"],
      stale: ["stale", "نرخ‌ها قدیمی است"],
      error: ["error", "دریافت نرخ ناموفق بود"],
      idle: ["loading", "در حال آماده‌سازی…"],
    };
    var m = map[st.state] || map.idle;
    var text = m[1];
    if (st.at && st.state !== "loading") text += " • آخرین دریافت: " + UI.jalali(st.at, true);
    return { cls: m[0], text: text };
  }

  function renderFx(body) {
    var core_ = core();
    var fx = core_.getFx();
    var live = window.FxLive;
    var st = live ? live.getStatus() : { state: "error", at: null, error: "ماژول نرخ زنده بارگذاری نشده است." };

    /* --- نوار وضعیت نرخ زنده --- */
    var head = UI.card("💱 نرخ‌های زندهٔ بازار", [
      UI.btn(st.state === "loading" ? "⏳ در حال دریافت…" : "🔄 به‌روزرسانی الان", "small", function () {
        if (live) live.refresh(true).then(function (s) {
          if (s.state === "ok") UI.toast("💱", "نرخ‌ها به‌روز شد", "از tgju دریافت شد.");
          else UI.toast("⚠️", "دریافت نرخ ناموفق بود", s.error || "اینترنت را بررسی کنید.", "#C62828");
        });
      }),
    ]);
    var view = liveStatusView(st);
    var bar = UI.el("div", "fx-status " + view.cls);
    bar.appendChild(UI.el("span", "fx-dot"));
    bar.appendChild(UI.el("span", "fx-status-text", view.text));
    head.appendChild(bar);
    head.appendChild(UI.el("div", "fp-help", "نرخ‌ها به‌صورت خودکار از tgju گرفته می‌شوند و هر ۲ دقیقه به‌روز می‌شوند. لازم نیست چیزی را دستی وارد کنید؛ ارزش دارایی‌های وابسته به نرخ بازار هم همراه آن بالا و پایین می‌رود."));
    if (st.state === "error" || st.state === "stale") {
      var hasAny = core_.FX_CATALOG.some(function (it) { return core_.liveRate(it.code) > 0; });
      head.appendChild(UI.el("div", "fx-warn",
        "⚠️ " + (hasAny ? "آخرین نرخ ذخیره‌شده نمایش داده می‌شود. " : "هنوز نرخی دریافت نشده است. ") +
        "اتصال اینترنت را بررسی و «به‌روزرسانی الان» را بزنید." + (st.error ? " (" + st.error + ")" : "")));
    }
    body.appendChild(head);

    /* --- کارت‌های نرخ --- */
    var groups = [
      ["currency", "💵 ارزها"],
      ["gold", "🥇 طلا"],
      ["coin", "🪙 سکه"],
    ];
    groups.forEach(function (g) {
      var items = core_.FX_CATALOG.filter(function (it) { return it.group === g[0]; });
      var c = UI.card(g[1]);
      var grid = UI.el("div", "fx-grid");
      items.forEach(function (it) {
        var rate = core_.liveRate(it.code);
        var info = (fx.info || {})[it.code] || {};
        var card = UI.el("div", "fx-card" + (rate ? "" : " empty"));
        card.appendChild(UI.el("div", "fx-card-name", it.icon + " " + it.label));
        card.appendChild(UI.el("div", "fx-card-price num", rate ? UI.money(rate) : "—"));
        var sub = UI.el("div", "fx-card-sub");
        sub.appendChild(UI.el("span", "", "هر " + it.unit));
        if (info.pct !== null && info.pct !== undefined) {
          sub.appendChild(UI.el("span", "fx-chg " + (info.pct > 0 ? "up" : info.pct < 0 ? "down" : ""), fmtPct(info.pct)));
        }
        card.appendChild(sub);
        grid.appendChild(card);
      });
      c.appendChild(grid);
      body.appendChild(c);
    });

    /* --- اثر نرخ‌ها روی دارایی‌ها --- */
    var linked = core_.listAssets().filter(function (a) { return a.link; });
    var ca = UI.card("📈 دارایی‌های وابسته به نرخ بازار", [
      UI.btn("➕ دارایی جدید", "small", function () { assetModal(null, { link: true }); }),
    ]);
    if (!linked.length) {
      ca.appendChild(UI.empty("هنوز دارایی‌ای به نرخ بازار وصل نشده است. مثلاً «۱۰۰ دلار» یا «۵ گرم طلای ۱۸ عیار» ثبت کنید تا ارزش آن همراه نرخ tgju خودکار تغییر کند."));
    } else {
      ca.appendChild(UI.table(
        ["دارایی", "مقدار", "نرخ فعلی", "ارزش روز", "سود/زیان"],
        linked.map(function (a) {
          var it = core_.fxItem(a.link.code) || { unit: "", label: a.link.code };
          return [
            a.name,
            TextFmt.faDigits(String(a.link.qty)) + " " + it.unit + " " + it.label,
            a.live_rate ? UI.money(a.live_rate) : "—",
            UI.money(a.current_value_rial),
            (a.pl_rial >= 0 ? "+" : "−") + UI.money(Math.abs(a.pl_rial)),
          ];
        })
      ));
    }
    body.appendChild(ca);

    /* --- مبدل ارز (روی نرخ‌های زنده) --- */
    var convCodes = ["IRR"].concat(core_.FX_CATALOG.filter(function (it) { return core_.liveRate(it.code) > 0; }).map(function (it) { return it.code; }));
    function convLabel(c) {
      if (c === "IRR") return "ریال ایران";
      var it = core_.fxItem(c);
      return it ? it.label : c;
    }
    var c2 = UI.card("🔁 مبدل ارز");
    if (convCodes.length < 2) {
      c2.appendChild(UI.empty("بعد از دریافت نرخ‌ها مبدل فعال می‌شود."));
    } else {
      if (convCodes.indexOf(fxConv.from) < 0) fxConv.from = convCodes[1];
      if (convCodes.indexOf(fxConv.to) < 0) fxConv.to = "IRR";
      var amtInp = UI.input({ placeholder: "مبلغ", dir: "ltr", inputMode: "decimal", value: fxConv.amount });
      var opts = convCodes.map(function (c) { return { value: c, label: convLabel(c) }; });
      var fromSel = UI.selectFrom(opts, fxConv.from);
      var toSel = UI.selectFrom(opts, fxConv.to);
      var result = UI.el("div", "fx-result", "—");
      var row = UI.el("div", "fp-inline fx-conv");
      row.appendChild(amtInp); row.appendChild(fromSel); row.appendChild(UI.el("span", "fx-arrow", "→")); row.appendChild(toSel);
      c2.appendChild(row);
      c2.appendChild(result);
      var calc = function () {
        fxConv.amount = amtInp.value; fxConv.from = fromSel.value; fxConv.to = toSel.value;
        var n = Number(W.toLatinDigits(amtInp.value).replace(/[,٬\s]/g, ""));
        if (!n) { result.textContent = "—"; return; }
        try {
          var v = core_.convert(n, fromSel.value, toSel.value);
          var out = toSel.value === "IRR" ? UI.money(v) : TextFmt.faDigits(TextFmt.fmtMoney(Math.round(v * 100) / 100)) + " " + convLabel(toSel.value);
          result.textContent = out;
        } catch (e) { result.textContent = "نرخ این ارز هنوز دریافت نشده است."; }
      };
      amtInp.addEventListener("input", calc);
      fromSel.addEventListener("change", calc);
      toSel.addEventListener("change", calc);
      calc();
    }
    body.appendChild(c2);

    /* --- تاریخچه --- */
    var hist = (fx.history || []).slice().reverse().slice(0, 30);
    var c3 = UI.card("📜 تاریخچهٔ نرخ‌ها");
    if (!hist.length) c3.appendChild(UI.empty("هنوز نرخی دریافت نشده است."));
    else {
      c3.appendChild(UI.table(
        ["تاریخ", "ارز", "نرخ"],
        hist.map(function (h) {
          var it = core_.fxItem(h.code);
          return [UI.jDate(h.date), it ? it.label : h.code, UI.money(h.rate)];
        })
      ));
    }
    body.appendChild(c3);
  }

  /* ============================== گزارش‌ها ============================== */

  function renderReports(body) {
    var r = UI.currentRange();
    var s = core().summarize(r);
    var cmp = core().compareWithPrevious(r);
    var prev = cmp.previous;

    var tools = UI.el("div", "fp-toolbar");
    tools.appendChild(UI.btn("📊 خروجی اکسل", "primary small", function () { if (UI.exportFinanceExcel) UI.exportFinanceExcel(); }));
    tools.appendChild(UI.btn("🖨 چاپ / PDF", "small", function () { if (UI.printFinance) UI.printFinance(); }));
    body.appendChild(tools);

    body.appendChild(sectionKpis([
      ["درآمد", UI.money(s.income), UI.pctText(cmp.incomePct) + " نسبت به دورهٔ قبل", "#2E7D32"],
      ["هزینه", UI.money(s.expense), UI.pctText(cmp.expensePct) + " نسبت به دورهٔ قبل", "#C62828"],
      ["سرمایه‌گذاری", UI.money(s.investment), "در این بازه", "#D26707"],
      ["تراز", UI.money(s.net), s.net >= 0 ? "مثبت" : "منفی", s.net >= 0 ? "#039FB8" : "#A20220"],
    ]));

    // مقایسه
    var compare = UI.card("⚖️ مقایسه با دورهٔ قبل");
    compare.appendChild(UI.table(
      ["شاخص", "دورهٔ جاری", "دورهٔ قبل", "تغییر"],
      [
        ["درآمد", UI.money(s.income), UI.money(prev.income), UI.pctText(cmp.incomePct)],
        ["هزینه", UI.money(s.expense), UI.money(prev.expense), UI.pctText(cmp.expensePct)],
        ["تراز", UI.money(s.net), UI.money(prev.net), UI.pctText(cmp.netPct)],
      ]
    ));
    body.appendChild(compare);

    // گزارش دوره‌ای: روزانه / هفتگی / ماهانه / سالانه
    var periodCard = UI.card("📅 گزارش دوره‌ای درآمد و هزینه");
    var periodSel = UI.selectFrom([
      { value: "daily", label: "روزانه (۳۰ روز اخیر)" },
      { value: "weekly", label: "هفتگی (۱۲ هفته اخیر)" },
      { value: "monthly", label: "ماهانه (۱۲ ماه اخیر)" },
      { value: "yearly", label: "سالانه (۵ سال اخیر)" },
    ], "monthly");
    var periodHolder = UI.el("div");
    periodCard.appendChild(periodSel);
    periodCard.appendChild(periodHolder);
    function renderPeriod() {
      periodHolder.innerHTML = "";
      var period = periodSel.value;
      var series = core().periodSeries(period);
      if (period === "daily" || period === "weekly") {
        UI.charts.barGrouped(periodHolder, series.map(function (p) {
          return { label: p.label, a: p.income, b: p.expense };
        }), { title: "درآمد و هزینه — " + periodSel.options[periodSel.selectedIndex].textContent, height: 220 });
      }
      periodHolder.appendChild(UI.table(
        ["دوره", "درآمد", "هزینه", "تراز"],
        series.map(function (p) {
          return [p.label, UI.money(p.income), UI.money(p.expense), UI.money(p.net)];
        }),
        { emptyText: "داده‌ای در این بازه ثبت نشده است." }
      ));
    }
    periodSel.addEventListener("change", renderPeriod);
    renderPeriod();
    body.appendChild(periodCard);

    // دسته‌های هزینه و مقایسه با دورهٔ قبل
    var br = core().categoryBreakdown(r, "expense");
    var brPrev = core().categoryBreakdown(prev, "expense");
    var prevMap = {};
    brPrev.rows.forEach(function (x) { prevMap[x.id] = x.total; });
    var catCard = UI.card("🏷️ هزینه بر اساس دسته", [
      UI.el("span", "fp-card-sub", "جمع: " + UI.money(br.total)),
    ]);
    if (!br.rows.length) catCard.appendChild(UI.empty("هزینه‌ای در این بازه ثبت نشده است."));
    else {
      catCard.appendChild(UI.table(
        ["دسته", "مبلغ", "سهم", "دورهٔ قبل", "تغییر"],
        br.rows.map(function (c) {
          var p = prevMap[c.id] || 0;
          var ch = p ? ((c.total - p) / p) * 100 : (c.total ? 100 : 0);
          var wrap = UI.el("div");
          wrap.appendChild(UI.el("span", "", Math.round(c.pct) + "٪ "));
          wrap.appendChild(pbar(c.pct));
          return [
            (c.icon ? c.icon + " " : "") + c.name,
            UI.money(c.total),
            wrap,
            p ? UI.money(p) : "—",
            UI.pctText(ch),
          ];
        })
      ));
    }
    body.appendChild(catCard);

    // نمودار جریان نقدینگی
    var chartsRow = UI.el("div", "fp-split");
    var left = UI.el("div");
    UI.charts.barGrouped(left, core().monthSeries(6).map(function (m) {
      return { label: m.label, a: m.income, b: m.expense };
    }), { title: "۶ ماه اخیر" });
    chartsRow.appendChild(left);
    var right = UI.el("div");
    UI.charts.cashBars(right, core().cashflowSeries(r).slice(-31), { title: "جریان نقدینگی روزانه" });
    chartsRow.appendChild(right);
    body.appendChild(chartsRow);

    // عملکرد حساب‌ها
    var accRows = core().accountPerformance(r);
    var accCard = UI.card("🏦 عملکرد حساب‌ها در این بازه");
    accCard.appendChild(UI.table(
      ["حساب", "موجودی فعلی", "درآمد", "هزینه", "انتقال ورودی", "انتقال خروجی"],
      accRows.map(function (a) {
        return [a.account.name, UI.money(a.balance), UI.money(a.income), UI.money(a.expense),
          UI.money(a.transfers_in), UI.money(a.transfers_out)];
      }),
      { emptyText: "حسابی وجود ندارد." }
    ));
    body.appendChild(accCard);

    // بیشترین هزینه‌ها
    var top = core().topExpenses(r, 10);
    var topCard = UI.card("📈 بیشترین هزینه‌ها");
    if (!top.length) topCard.appendChild(UI.empty("موردی نیست."));
    else {
      topCard.appendChild(UI.table(
        ["تاریخ", "عنوان", "دسته", "مبلغ"],
        top.map(function (t) {
          return [UI.jalali(t.datetime, false), t.title || t.type_fa,
            t.category ? t.category.name : "—", UI.money(t.amount_rial)];
        })
      ));
    }
    body.appendChild(topCard);

    // روند ماهانه
    var months = core().monthSeries(6);
    var mCard = UI.card("📅 عملکرد ۶ ماه اخیر");
    mCard.appendChild(UI.table(
      ["ماه", "درآمد", "هزینه", "تراز"],
      months.map(function (m) {
        return [m.label, UI.money(m.income), UI.money(m.expense), UI.money(m.net)];
      })
    ));
    body.appendChild(mCard);

    // پس‌انداز و اهداف
    var goals = core().listGoals();
    if (goals.length) {
      var gCard = UI.card("🐷 وضعیت پس‌انداز");
      gCard.appendChild(UI.table(
        ["هدف", "پس‌انداز", "هدف", "درصد"],
        goals.map(function (g) { return [g.title, UI.money(g.saved_rial), UI.money(g.target_rial), Math.round(g.pct) + "٪"]; })
      ));
      body.appendChild(gCard);
    }
  }

  /* ============================= اعلان‌ها ============================= */

  function renderNotifications(body) {
    var notes = core().notifications();
    var c = UI.card("🔔 اعلان‌ها و هشدارها", [
      UI.btn("⚙️ تنظیمات اعلان", "ghost small", function () { UI.go("settings"); }),
      UI.btn("✅ به‌روزرسانی", "small", function () { UI.render(); }),
    ]);
    if (!notes.length) c.appendChild(UI.empty("هیچ هشدار فعالی وجود ندارد. همه‌چیز مرتب است. 🎉"));
    notes.forEach(function (n) {
      var row = UI.el("div", "fp-note " + n.level);
      row.appendChild(UI.el("div", "fp-note-ico",
        n.level === "danger" ? "⛔" : n.level === "warn" ? "⚠️" : n.level === "success" ? "🎉" : "ℹ️"));
      var mid = UI.el("div");
      mid.appendChild(UI.el("div", "fp-note-title", n.title));
      mid.appendChild(UI.el("div", "fp-note-text", n.text));
      row.appendChild(mid);
      row.appendChild(UI.btn("بررسی", "small", function () { UI.go(n.view); }));
      c.appendChild(row);
    });
    body.appendChild(c);
  }

  /* ============================== تنظیمات ============================== */

  function renderSettings(body) {
    var s = core().getSettings();

    var c1 = UI.card("⚙️ تنظیمات نمایش و هشدارها");
    var form = UI.el("div", "fp-form two");
    var unit = UI.selectFrom([
      { value: "toman", label: "نمایش به تومان" },
      { value: "rial", label: "نمایش به ریال" },
    ], s.unit);
    unit.addEventListener("change", function () {
      core().setSettings({ unit: unit.value });
      UI.toast("⚙️", "ذخیره شد", "واحد نمایش تغییر کرد.");
      UI.render();
    });
    var warn = UI.input({ type: "number", value: String(s.alertWarning), dir: "ltr" });
    var danger = UI.input({ type: "number", value: String(s.alertDanger), dir: "ltr" });
    warn.addEventListener("change", function () {
      core().setSettings({ alertWarning: Math.max(1, Math.min(100, Number(warn.value) || 80)) });
      UI.render();
    });
    danger.addEventListener("change", function () {
      core().setSettings({ alertDanger: Math.max(1, Math.min(150, Number(danger.value) || 100)) });
      UI.render();
    });
    form.appendChild(UI.field("واحد نمایش", unit));
    var baseCur = UI.selectFrom(UI.currencyOptions(), s.baseCurrency || "IRR");
    baseCur.addEventListener("change", function () {
      core().setSettings({ baseCurrency: baseCur.value });
      UI.toast("💱", "ذخیره شد", "ارز اصلی برای نمایش مجموع‌ها تغییر کرد.");
      UI.render();
    });
    form.appendChild(UI.field("ارز اصلی (نمایش مجموع‌ها)", baseCur, "موجودی‌ها و مجموع‌ها با این ارز نمایش داده می‌شوند."));
    form.appendChild(UI.field("آستانهٔ هشدار بودجه (٪)", warn));
    form.appendChild(UI.field("آستانهٔ عبور از بودجه (٪)", danger));

    var rDebt = UI.check("یادآوری سررسید بدهی/طلب", s.remindDebt);
    var rRec = UI.check("یادآوری تراکنش‌های تکرارشونده", s.remindRecurring);
    var rLog = UI.check("یادآوری ثبت تراکنش", s.remindLog);
    var autoB = UI.check("پشتیبان‌گیری خودکار روزانه", s.autoBackup);
    [rDebt, rRec, rLog, autoB].forEach(function (r, i) {
      r.input.addEventListener("change", function () {
        var key = ["remindDebt", "remindRecurring", "remindLog", "autoBackup"][i];
        var o = {}; o[key] = r.input.checked;
        core().setSettings(o);
      });
    });
    var flags = UI.el("div", "fp-form");
    flags.appendChild(rDebt.node);
    flags.appendChild(rRec.node);
    flags.appendChild(rLog.node);
    flags.appendChild(autoB.node);
    var flagRow = UI.el("div", "fp-row"); flagRow.classList.add("span2"); flagRow.appendChild(flags);
    form.appendChild(flagRow);
    c1.appendChild(form);
    body.appendChild(c1);

    var logs = core().auditLog(40);
    var c3 = UI.card("📜 تاریخچهٔ تغییرات");
    if (!logs.length) c3.appendChild(UI.empty("تغییری ثبت نشده است."));
    else {
      c3.appendChild(UI.table(
        ["زمان", "عملیات", "جزئیات"],
        logs.map(function (l) { return [UI.jalali(l.at), l.action, l.detail]; })
      ));
    }
    body.appendChild(c3);
  }

  UI.register({
    accounts: renderAccounts,
    categories: renderCategories,
    budgets: renderBudgets,
    goals: renderGoals,
    debts: renderDebts,
    recurring: renderRecurring,
    assets: renderAssets,
    fx: renderFx,
    reports: renderReports,
    notifications: renderNotifications,
    settings: renderSettings,
  });
})();
