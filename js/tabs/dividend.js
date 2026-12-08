/* تب سود نقدی — mirrors ui/dividend_tab.py */
"use strict";

const TabDividend = (() => {
  const STATUS_LABELS = { paid: "پرداخت شده", accrued: "تعلق یافته" };
  const PAYOUT_UNIT = 10_000_000_000_000; // هزار میلیارد تومان → ریال

  let stock, dateEdit, totalPayout, dpsOut, qtyOut, preview, note, table, submitBtn;
  let editingId = null;
  let onChange = null;

  function init(container, onDataChanged) {
    onChange = onDataChanged;

    stock = W.stockCombo(() => PortfolioDB.listStocks());
    document.getElementById("divStock").appendChild(stock);

    dateEdit = W.jalaliDate({ withTime: false });
    document.getElementById("divDate").appendChild(dateEdit);

    totalPayout = W.thousandBillion();
    document.getElementById("divPayout").appendChild(totalPayout);

    dpsOut = W.readonlyMoney();
    document.getElementById("divDps").appendChild(dpsOut);

    qtyOut = W.readonlyMoney();
    document.getElementById("divQty").appendChild(qtyOut);

    preview = document.getElementById("divPreview");
    note = document.getElementById("divNote");

    table = W.table([
      "سهم", "تاریخ مجمع", "وضعیت", "سود هر سهم",
      "تعداد سهام", "مبلغ کل", "یادداشت", "",
    ], { emptyText: "هنوز سود نقدی ثبت نشده است." });
    document.getElementById("divTable").appendChild(table);

    submitBtn = document.getElementById("divSubmit");
    submitBtn.addEventListener("click", submit);
    document.getElementById("divClear").addEventListener("click", clearForm);

    // تغییر در ورودی‌ها → محاسبه خودکار
    totalPayout.input.addEventListener("input", updateAuto);
    stock.input.addEventListener("input", updateAuto);
    stock.input.addEventListener("change", updateAuto);
    dateEdit.onChange(updateAuto);

    clearForm();
    refresh();
  }

  function currentQty() {
    const name = stock.getValue();
    if (!name) return 0;
    const p = dateEdit.parts();
    return PortfolioDB.holdingsAtDate(name, p.jy, p.jm, p.jd);
  }

  function updateAuto() {
    const qty = currentQty();
    qtyOut.setValue(qty);
    const payoutRial = (totalPayout.getValue() || 0) * PAYOUT_UNIT;
    const dps = qty > 0 ? payoutRial / qty : 0.0;
    dpsOut.setValue(Math.round(dps));
    if (qty <= 0) {
      preview.textContent = "⚠️ در تاریخ مجمع سهامی در اختیار نبود؛ ابتدا خرید ثبت کنید.";
      preview.className = "div-preview muted";
    } else {
      preview.textContent = `${TextFmt.fmtMoney(payoutRial)} ریال`;
      preview.className = "div-preview";
    }
  }

  function clearForm() {
    totalPayout.setValue(0);
    note.value = "";
    dateEdit.setValue(new Date());
    const accrued = document.querySelector('input[name="divStatus"][value="accrued"]');
    if (accrued) accrued.checked = true;
    editingId = null;
    stock.input.disabled = false;
    submitBtn.textContent = "✅ ثبت سود نقدی";
    updateAuto();
  }

  function submit() {
    const name = stock.getValue();
    if (!name) { Dlg.warn("لطفاً نام سهم را وارد کنید."); return; }
    if ((totalPayout.getValue() || 0) <= 0) {
      Dlg.warn("مبلغ کل سود نقدی باید بزرگ‌تر از صفر باشد.");
      return;
    }
    const qty = currentQty();
    if (qty <= 0) {
      Dlg.warn("در تاریخ مجمع سهامی در اختیار نبود؛ سود نقدی قابل ثبت نیست.");
      return;
    }
    const dps = Math.round((totalPayout.getValue() || 0) * PAYOUT_UNIT / qty);
    const status = document.querySelector('input[name="divStatus"]:checked')?.value || "accrued";
    const p = dateEdit.parts();

    try {
      if (editingId === null) {
        PortfolioDB.addDividend(name, p.jy, p.jm, p.jd, dps, status, note.value.trim());
      } else {
        PortfolioDB.updateDividend(editingId, p.jy, p.jm, p.jd, dps, status, note.value.trim());
      }
    } catch (e) {
      Dlg.warn(e.message || String(e));
      return;
    }
    clearForm();
    refresh();
    if (onChange) onChange();
  }

  function editRow(divId) {
    const row = PortfolioDB.getDividend(divId);
    if (!row) return;
    editingId = divId;
    stock.setValue(row.stock_name);
    stock.input.disabled = true;
    dateEdit.setParts(row.jalali_year, row.jalali_month, row.jalali_day);
    const qty = row.quantity_at_record || 0;
    const payoutRial = (row.amount_per_share || 0) * qty;
    totalPayout.setValue(payoutRial / PAYOUT_UNIT);
    note.value = row.note || "";
    const radio = document.querySelector(`input[name="divStatus"][value="${row.status}"]`);
    if (radio) radio.checked = true;
    submitBtn.textContent = "💾 ذخیره تغییرات";
    updateAuto();
  }

  async function deleteRow(divId) {
    const ok = await Dlg.confirm("آیا از حذف این رکورد سود نقدی مطمئن هستید؟");
    if (!ok) return;
    PortfolioDB.deleteDividend(divId);
    if (editingId === divId) clearForm();
    refresh();
    if (onChange) onChange();
  }

  function refresh() {
    stock.refresh();
    const rows = PortfolioDB.listDividends().map((r) => ([
      r.stock_name,
      `${r.jalali_year}/${String(r.jalali_month).padStart(2, "0")}/${String(r.jalali_day).padStart(2, "0")}`,
      STATUS_LABELS[r.status] || r.status,
      TextFmt.fmtMoney(r.amount_per_share),
      String(r.quantity_at_record),
      TextFmt.fmtMoney(r.total_amount),
      r.note || "—",
      makeBtns(r.id),
    ]));
    table.setRows(rows);
    updateAuto();
  }

  function makeBtns(id) {
    const box = document.createElement("div");
    box.className = "btn-cell";
    const eb = document.createElement("button");
    eb.type = "button";
    eb.className = "btn btn-secondary btn-sm";
    eb.textContent = "✏️ ویرایش";
    eb.addEventListener("click", (e) => { e.stopPropagation(); editRow(id); });
    const db = document.createElement("button");
    db.type = "button";
    db.className = "btn btn-danger btn-sm";
    db.textContent = "🗑 حذف";
    db.addEventListener("click", (e) => { e.stopPropagation(); deleteRow(id); });
    box.append(eb, db);
    return box;
  }

  return { init, refresh };
})();
