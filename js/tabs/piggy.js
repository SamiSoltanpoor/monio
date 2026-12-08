/* تب قلک پس‌انداز — mirrors ui/piggy_tab.py */
"use strict";

const TabPiggy = (() => {
  const TOMAN_TO_RIAL = 10;
  let titleInput, target, goalSel, addAmount, depositBtn, table;
  let onChange = null;

  function init(container, onDataChanged) {
    onChange = onDataChanged;

    titleInput = document.getElementById("pigTitle");
    target = W.bigNumber({ placeholder: "مثلاً ۲٬۰۰۰٬۰۰۰" });
    document.getElementById("pigTarget").appendChild(target);

    goalSel = document.getElementById("pigGoal");

    addAmount = W.bigNumber({ placeholder: "مثلاً ۱۰۰٬۰۰۰" });
    document.getElementById("pigAmount").appendChild(addAmount);

    depositBtn = document.getElementById("pigDeposit");
    table = W.table(
      ["هدف", "پس‌انداز شده", "مبلغ هدف", "درصد", "وضعیت", "عملیات"],
      { emptyText: "هنوز هدفی ساخته نشده است." }
    );
    document.getElementById("pigTable").appendChild(table);

    document.getElementById("pigAdd").addEventListener("click", addGoal);
    depositBtn.addEventListener("click", deposit);

    refresh();
  }

  function addGoal() {
    const title = titleInput.value.trim();
    const targetToman = target.getValue() || 0;
    if (!title) { Dlg.warn("عنوان هدف را وارد کنید."); return; }
    if (targetToman <= 0) { Dlg.warn("مبلغ هدف باید بزرگ‌تر از صفر باشد."); return; }
    try {
      FinanceDB.addGoal(title, Math.round(targetToman * TOMAN_TO_RIAL));
    } catch (e) {
      Dlg.warn(e.message || String(e));
      return;
    }
    titleInput.value = "";
    target.setValue(0);
    refresh();
    if (onChange) onChange();
  }

  async function deposit() {
    const goalId = goalSel.value ? parseInt(goalSel.value, 10) : null;
    if (goalId === null) { Dlg.warn("یک هدف را از فهرست انتخاب کنید."); return; }
    const amountToman = addAmount.getValue() || 0;
    if (amountToman <= 0) { Dlg.warn("مبلغ باید بزرگ‌تر از صفر باشد."); return; }
    // عنوان هدف را قبل از refresh نگه می‌داریم؛ چون پس از تکمیل از فهرست حذف می‌شود
    const goalTitle = goalSel.options[goalSel.selectedIndex]?.textContent || "";
    let result;
    try {
      result = FinanceDB.addToGoal(goalId, Math.round(amountToman * TOMAN_TO_RIAL));
    } catch (e) {
      Dlg.warn(e.message || String(e));
      return;
    }
    addAmount.setValue(0);
    refresh();
    if (result.completed) {
      Toast.show("🎉", "تبریک! هدفت تکمیل شد!",
        `هدف «${goalTitle}» کاملاً جمع شد. آفرین! همین حالا جشن بگیر! 🥳`,
        "#2E7D37", 12000);
    }
    if (onChange) onChange();
  }

  async function deleteGoal(goalId) {
    const ok = await Dlg.confirm("آیا از حذف این هدف مطمئن هستید؟");
    if (!ok) return;
    FinanceDB.deleteGoal(goalId);
    refresh();
    if (onChange) onChange();
  }

  function refresh() {
    const goals = FinanceDB.listGoals();
    const rows = goals.map((g) => {
      const pct = `${TextFmt.faDigits(Math.round(g.pct))}٪`;
      const status = g.completed ? "✅ تکمیل شد" : "در جریان";
      return [
        g.title,
        TextFmt.fmtMoney(g.saved_rial),
        TextFmt.fmtMoney(g.target_rial),
        pct,
        status,
        makeDelBtn(g.id),
      ];
    });
    table.setRows(rows);

    // لیست اهداف برای افزودن (فقط تکمیل‌نشده‌ها)
    goalSel.innerHTML = "";
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = "— انتخاب کنید —";
    goalSel.appendChild(ph);
    goals.filter((g) => !g.completed).forEach((g) => {
      const o = document.createElement("option");
      o.value = String(g.id);
      o.textContent = g.title;
      goalSel.appendChild(o);
    });
    depositBtn.disabled = goalSel.options.length <= 1;
  }

  function makeDelBtn(id) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-danger btn-sm";
    b.textContent = "🗑 حذف";
    b.addEventListener("click", (e) => { e.stopPropagation(); deleteGoal(id); });
    return b;
  }

  return { init, refresh };
})();
