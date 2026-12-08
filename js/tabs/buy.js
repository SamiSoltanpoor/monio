/* تب خرید — mirrors ui/buy_tab.py */
"use strict";

const TabBuy = (() => {
  let stock, sharesOut, qty, mv, unitPrice, buyPrice, dateEdit, note, table;
  let onChange = null;

  function init(container, onDataChanged) {
    onChange = onDataChanged;
    stock = W.stockCombo(() => PortfolioDB.listStocks());
    document.getElementById("buyStock").appendChild(stock);

    sharesOut = W.bigNumber({ onchange: autoCalc });
    document.getElementById("buyShares").appendChild(sharesOut);

    qty = W.bigNumber({ onchange: autoCalc });
    document.getElementById("buyQty").appendChild(qty);

    mv = W.bigNumber({ onchange: autoCalc });
    document.getElementById("buyMv").appendChild(mv);

    unitPrice = W.readonlyMoney();
    document.getElementById("buyUnit").appendChild(unitPrice);

    buyPrice = W.readonlyMoney();
    document.getElementById("buyTotal").appendChild(buyPrice);

    dateEdit = W.jalaliDate({ withTime: false });
    document.getElementById("buyDate").appendChild(dateEdit);

    note = document.getElementById("buyNote");

    table = W.table([
      "سهم", "تعداد", "قیمت هر سهم", "ارزش بازار", "قیمت کل", "تاریخ خرید",
      "باقیمانده", "",
    ], { emptyText: "هنوز خریدی ثبت نشده است." });
    document.getElementById("buyTable").appendChild(table);

    document.getElementById("buySubmit").addEventListener("click", submit);
    document.getElementById("buyClear").addEventListener("click", clearForm);

    clearForm();
    refresh();
  }

  function autoCalc() {
    const valueRial = (mv.getValue() || 0) * 1_000_000_000;
    const shares = sharesOut.getValue() || 0;
    const q = qty.getValue() || 0;
    const unit = shares > 0 ? valueRial / shares : 0.0;
    unitPrice.setValue(Math.round(unit));
    buyPrice.setValue(Math.round(unit * q));
  }

  function clearForm() {
    stock.clear();
    sharesOut.setValue(0);
    qty.setValue(0);
    mv.setValue(0);
    note.value = "";
    dateEdit.setValue(new Date());
    autoCalc();
  }

  function submit() {
    const name = stock.getValue();
    if (!name) { Dlg.warn("لطفاً نام سهم را وارد کنید."); return; }
    if ((qty.getValue() || 0) <= 0) { Dlg.warn("تعداد سهام خریداری‌شده باید بزرگ‌تر از صفر باشد."); return; }
    if ((sharesOut.getValue() || 0) <= 0) { Dlg.warn("تعداد کل سهام شرکت باید بزرگ‌تر از صفر باشد."); return; }
    if ((mv.getValue() || 0) <= 0) { Dlg.warn("ارزش بازار باید بزرگ‌تر از صفر باشد."); return; }

    const q = qty.getValue();
    const shares = sharesOut.getValue();
    const unit = Math.round((mv.getValue() || 0) * 1_000_000_000 / shares);

    PortfolioDB.addBuy(
      name, unit, q, 0,
      dateEdit.toIso() || Jalali.jalaliTodayIso(),
      note.value.trim(),
      null,
      Math.round((mv.getValue() || 0) * 1_000_000_000)
    );
    clearForm();
    refresh();
    if (onChange) onChange();
  }

  async function deleteRow(buyId) {
    const ok = await Dlg.confirm(
      "آیا از حذف این رکورد خرید مطمئن هستید؟\nدر صورت وجود فروش مرتبط، امکان حذف نخواهد بود."
    );
    if (!ok) return;
    try {
      PortfolioDB.deleteBuy(buyId);
    } catch (e) {
      Dlg.warn(`حذف این رکورد ممکن نیست زیرا فروشی به آن مرتبط است.\n${e.message || e}`);
      return;
    }
    refresh();
    if (onChange) onChange();
  }

  function refresh() {
    const rows = PortfolioDB.listBuys().map((r) => ([
      r.stock_name,
      String(r.quantity),
      TextFmt.fmtMoney(r.unit_price),
      r.market_value ? TextFmt.fmtMoney(r.market_value) : "—",
      TextFmt.fmtMoney(r.buy_price),
      Jalali.formatJalali(r.buy_datetime, false),
      String(r.remaining_qty),
      makeDelBtn(r.id),
    ]));
    table.setRows(rows);
  }

  function makeDelBtn(id) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-danger btn-sm";
    b.textContent = "🗑 حذف";
    b.addEventListener("click", (e) => { e.stopPropagation(); deleteRow(id); });
    return b;
  }

  return { init, refresh };
})();
