/* تب فروش — mirrors ui/sell_tab.py */
"use strict";

const TabSell = (() => {
  let stock, lotSel, sharesOut, qty, mv, unitPrice, sellPrice, divLabel, dateEdit, note, table;
  let openLots = [];
  let onChange = null;

  function init(container, onDataChanged) {
    onChange = onDataChanged;

    // سهم: فقط از لیست موجود (editable=False مثل کمبوباکس پایتون)
    stock = document.createElement("select");
    stock.className = "combo-select";
    stock.addEventListener("change", reloadLots);
    document.getElementById("sellStock").appendChild(stock);

    lotSel = document.createElement("select");
    lotSel.className = "combo-select";
    document.getElementById("sellLot").appendChild(lotSel);

    sharesOut = W.bigNumber({ onchange: autoCalc });
    document.getElementById("sellShares").appendChild(sharesOut);

    qty = W.bigNumber({ onchange: autoCalc });
    document.getElementById("sellQty").appendChild(qty);

    mv = W.bigNumber({ onchange: autoCalc });
    document.getElementById("sellMv").appendChild(mv);

    unitPrice = W.readonlyMoney();
    document.getElementById("sellUnit").appendChild(unitPrice);

    sellPrice = W.readonlyMoney();
    document.getElementById("sellTotal").appendChild(sellPrice);

    divLabel = document.getElementById("sellDiv");

    dateEdit = W.jalaliDate({ withTime: false });
    document.getElementById("sellDate").appendChild(dateEdit);

    note = document.getElementById("sellNote");

    table = W.table([
      "سهم", "تعداد", "قیمت هر سهم فروش", "ارزش بازار", "قیمت کل فروش",
      "تاریخ فروش", "سود/زیان", "",
    ], { emptyText: "هنوز فروشی ثبت نشده است." });
    document.getElementById("sellTable").appendChild(table);

    document.getElementById("sellSubmit").addEventListener("click", submit);
    document.getElementById("sellClear").addEventListener("click", clearForm);

    clearForm();
    refresh();
  }

  function autoCalc() {
    const valueRial = (mv.getValue() || 0) * 1_000_000_000;
    const shares = sharesOut.getValue() || 0;
    const q = qty.getValue() || 0;
    const unit = shares > 0 ? valueRial / shares : 0.0;
    unitPrice.setValue(Math.round(unit));
    sellPrice.setValue(Math.round(unit * q));
  }

  function fillStockList() {
    stock.innerHTML = "";
    PortfolioDB.listStocks().forEach((name) => {
      const o = document.createElement("option");
      o.value = name;
      o.textContent = name;
      stock.appendChild(o);
    });
  }

  function updateDivLabel() {
    const name = stock.value;
    if (!name) { divLabel.textContent = "—"; return; }
    const div = PortfolioDB.stockPaidDividend(name);
    divLabel.textContent = `${TextFmt.fmtMoney(div)} ریال`;
  }

  function reloadLots() {
    lotSel.innerHTML = "";
    const name = stock.value;
    openLots = PortfolioDB.listBuys(name, true);
    openLots.forEach((lot) => {
      const label =
        `${Jalali.formatJalali(lot.buy_datetime, false)} | ` +
        `باقیمانده: ${lot.remaining_qty} از ${lot.quantity} | ` +
        `قیمت خرید: ${TextFmt.fmtMoney(lot.unit_price)}`;
      const o = document.createElement("option");
      o.value = String(lot.id);
      o.textContent = label;
      lotSel.appendChild(o);
    });
    updateDivLabel();
  }

  function clearForm() {
    mv.setValue(0);
    qty.setValue(0);
    sharesOut.setValue(0);
    note.value = "";
    dateEdit.setValue(new Date());
    reloadLots();
    autoCalc();
  }

  function currentLot() {
    const id = parseInt(lotSel.value, 10);
    return openLots.find((l) => l.id === id) || null;
  }

  function submit() {
    if (openLots.length === 0) {
      Dlg.warn("برای این سهم هیچ خرید بازی (فروش‌نشده) وجود ندارد.");
      return;
    }
    const buyId = parseInt(lotSel.value, 10);
    if ((qty.getValue() || 0) <= 0) { Dlg.warn("تعداد سهم فروخته‌شده باید بزرگ‌تر از صفر باشد."); return; }
    if ((sharesOut.getValue() || 0) <= 0) { Dlg.warn("تعداد کل سهام شرکت باید بزرگ‌تر از صفر باشد."); return; }
    if ((mv.getValue() || 0) <= 0) { Dlg.warn("ارزش بازار باید بزرگ‌تر از صفر باشد."); return; }
    const q = qty.getValue();
    const lot = currentLot();
    if (lot && q > lot.remaining_qty) {
      Dlg.warn(`فقط ${lot.remaining_qty} سهم از این خرید باقی‌مانده است.`);
      return;
    }
    const shares = sharesOut.getValue();
    const unit = Math.round((mv.getValue() || 0) * 1_000_000_000 / shares);
    try {
      PortfolioDB.addSell(
        buyId, unit, q, 0,
        dateEdit.toIso() || Jalali.jalaliTodayIso(),
        note.value.trim(),
        null,
        Math.round((mv.getValue() || 0) * 1_000_000_000)
      );
    } catch (e) {
      Dlg.warn(e.message || String(e));
      return;
    }
    clearForm();
    refresh();
    if (onChange) onChange();
  }

  async function deleteRow(sellId) {
    const ok = await Dlg.confirm(
      "آیا از حذف این رکورد فروش مطمئن هستید؟\nتعداد سهام به رکورد خرید بازگردانده می‌شود."
    );
    if (!ok) return;
    PortfolioDB.deleteSell(sellId);
    refresh();
    if (onChange) onChange();
  }

  function refresh() {
    // مثل پایتون: اگر سهمی هست ولی چیزی انتخاب نشده، اولی را انتخاب کن
    const prev = stock.value;
    fillStockList();
    if (prev) stock.value = prev;
    if (!stock.value && stock.options.length) stock.selectedIndex = 0;
    reloadLots();

    const rows = PortfolioDB.listSells().map((r) => {
      const costBasis = r.buy_unit_price * r.quantity;
      const proceeds = r.sell_price;
      const divPaid = PortfolioDB.stockPaidDividend(r.stock_name);
      const pl = (proceeds + divPaid) - costBasis;
      return [
        r.stock_name,
        String(r.quantity),
        TextFmt.fmtMoney(r.unit_price),
        r.market_value ? TextFmt.fmtMoney(r.market_value) : "—",
        TextFmt.fmtMoney(r.sell_price),
        Jalali.formatJalali(r.sell_datetime, false),
        (() => {
          const td = document.createElement("span");
          td.className = "num";
          td.style.color = pl >= 0 ? "#2B6A0F" : "#A20222";
          td.textContent = (pl >= 0 ? "+" : "") + TextFmt.fmtMoney(pl);
          return td;
        })(),
        makeDelBtn(r.id),
      ];
    });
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
