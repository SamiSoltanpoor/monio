/* -*- coding: utf-8 -*-
 * monio/views-money.js — مونیو | نمای مالی من و اهداف
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ FINANCE ============ */
async function renderFinance(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  const totals = Finance.totals(p.id);

  root.appendChild(el('div', { class:'grid grid-3 mb-3 stagger' }, [
    el('div', { class:'card stat-card card-hover' }, [
      el('div', { class:'stat-icon', text:'💵' }),
      el('div', { class:'stat-value', style:'color:var(--success)', text: formatMoney(totals.income) }),
      el('div', { class:'stat-label', text:'درآمد کل' })
    ]),
    el('div', { class:'card stat-card card-hover' }, [
      el('div', { class:'stat-icon', text:'💸' }),
      el('div', { class:'stat-value', text: formatMoney(totals.expense) }),
      el('div', { class:'stat-label', text:'هزینه کل' })
    ]),
    el('div', { class:'card stat-card card-hover' }, [
      el('div', { class:'stat-icon', text:'💰' }),
      el('div', { class:'stat-value', style:'color:var(--info)', text: formatMoney(totals.balance) }),
      el('div', { class:'stat-label', text:'مانده' })
    ])
  ]));

  root.appendChild(el('button', { class:'btn btn-primary btn-block mb-3', onclick: () => showTxModal(), text:'➕ ثبت تراکنش جدید' }));

  const txs = Finance.forProfile(p.id).slice().sort((a,b) => new Date(b.date) - new Date(a.date));
  if (!txs.length) {
    root.appendChild(el('div', { class:'card empty' }, [
      el('div', { class:'empty-icon', text:'💸' }),
      el('div', { class:'empty-title', text:'هنوز تراکنشی ثبت نکرده‌اید' }),
      el('div', { class:'empty-text', text:'اولین تراکنش خود را با دکمه بالا ثبت کنید.' })
    ]));
    return;
  }

  const chartsRow = el('div', { class:'grid grid-2 mb-3' });
  chartsRow.appendChild(el('div', { class:'card' }, [
    el('div', { class:'card-title' }, [
      el('div', { class:'card-title-icon', text:'📊' }),
      el('span', { text:'درآمد و هزینه' })
    ]),
    barChart({ 'درآمد': totals.income, 'هزینه': totals.expense }, ['#2B6A0F','#A20222'])
  ]));
  const cat = Finance.byCategory(p.id, 'expense');
  if (Object.keys(cat).length) {
    chartsRow.appendChild(el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [
        el('div', { class:'card-title-icon', text:'🥧' }),
        el('span', { text:'سهم دسته‌ها' })
      ]),
      donutChart(cat)
    ]));
  }
  root.appendChild(chartsRow);

  const tableWrap = el('div', { class:'card' }, [
    el('div', { class:'flex-between mb-2' }, [
      el('div', { class:'card-title', style:'margin:0' }, [
        el('div', { class:'card-title-icon', text:'📋' }),
        el('span', { text:'لیست تراکنش‌ها' })
      ]),
      el('button', { class:'btn btn-outline btn-sm', onclick: () => exportCSV(p.id), text:'⬇️ CSV' })
    ])
  ]);
  const tableBox = el('div', { class:'table-wrap' });
  const tbl = el('table');
  tbl.appendChild(el('thead', {}, el('tr', {}, [
    el('th', { text:'تاریخ' }), el('th', { text:'نوع' }), el('th', { text:'دسته' }),
    el('th', { text:'مبلغ' }), el('th', { text:'یادداشت' }), el('th', { text:'عملیات' })
  ])));
  const tbody = el('tbody');
  txs.forEach(t => {
    tbody.appendChild(el('tr', {}, [
      el('td', { text: formatJalali(t.date) }),
      el('td', {}, el('span', { class: 'badge ' + (t.type==='income'?'badge-success':'badge-primary'), text: t.type==='income'?'درآمد':'هزینه' })),
      el('td', { text: t.category }),
      el('td', { style:`font-weight:700;color:${t.type==='income'?'var(--success)':'var(--primary)'}`, text: formatMoney(t.amount) }),
      el('td', { text: t.note || '—' }),
      el('td', {}, el('button', { class:'btn btn-danger btn-sm', onclick: async () => {
        const ok = await confirmDanger('مطمئنی می‌خوای این تراکنش رو حذف کنی؟', '⚠️ حذف تراکنش', 'بله، حذف کن');
        if (!ok) return;
        await Finance.removeTransaction(t.id);
        toast('تراکنش حذف شد', 'success');
        navigate('finance');
      }, text:'حذف' }))
    ]));
  });
  tbl.appendChild(tbody);
  tableBox.appendChild(tbl);
  tableWrap.appendChild(tableBox);
  root.appendChild(tableWrap);
}

function showTxModal() {
  const p = State.activeProfile;
  if (!p) return;
  let type = 'expense';
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text:'ثبت تراکنش جدید' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  const typeRow = el('div', { class:'choice-row mb-2' });
  function renderType() {
    clear(typeRow);
    [{v:'expense', l:'💸 هزینه'}, {v:'income', l:'💵 درآمد'}].forEach(t => {
      typeRow.appendChild(el('button', {
        class: 'choice' + (type === t.v ? ' selected' : ''),
        onclick: () => { type = t.v; renderType(); renderCat(); },
        text: t.l
      }));
    });
  }
  renderType();
  const catSel = el('select', { class:'select' });
  function renderCat() {
    clear(catSel);
    const cats = type === 'income' ? Finance.CATEGORIES_INCOME : Finance.CATEGORIES_EXPENSE;
    cats.forEach(c => catSel.appendChild(el('option', { value:c, text:c })));
  }
  renderCat();
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'نوع تراکنش' }), typeRow]));
  form.appendChild(el('div', { class:'field' }, [
    el('label', { text:'مبلغ (تومان)' }),
    el('div', { class:'input-group' }, [
      el('span', { class:'input-group-icon', text:'💰' }),
      el('input', { class:'input', type:'number', id:'txAmount', min:'1', placeholder:'مثلاً ۵۰۰۰۰' })
    ])
  ]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'دسته‌بندی' }), catSel]));
  const txDate = W.jalaliDate({ withTime: false });
  txDate.setValue(new Date());
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'تاریخ (شمسی)' }), txDate]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'یادداشت (اختیاری)' }), el('input', { class:'input', id:'txNote', placeholder:'مثلاً خرید کتاب', maxlength:'100' })]));
  form.appendChild(el('div', { class:'modal-actions' }, [
    el('button', { class:'btn btn-primary', onclick: async () => {
      try {
        const amount = Number(document.getElementById('txAmount').value);
        await Finance.addTransaction(p.id, {
          type, amount,
          category: catSel.value,
          date: txDate.toIso(),
          note: document.getElementById('txNote').value
        });
        closeModal();
        toast('تراکنش ثبت شد ✅', 'success');
        navigate('finance');
      } catch(e) { toast(e.message, 'error'); }
    }, text:'ثبت تراکنش' }),
    el('button', { class:'btn btn-outline', onclick: closeModal, text:'انصراف' })
  ]));
  openModal(form);
}

function exportCSV(pid) {
  const csv = Finance.toCSV(pid);
  const blob = new Blob([csv], { type:'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'monio-transactions.csv'; a.click();
  URL.revokeObjectURL(url);
  toast('فایل CSV دانلود شد ✅', 'success');
}

/* ============ GOALS ============ */
async function renderGoals(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  root.appendChild(el('button', { class:'btn btn-primary btn-block mb-3', onclick: showGoalModal, text:'➕ هدف پس‌انداز جدید' }));
  const goals = Goals.forProfile(p.id);
  if (!goals.length) {
    root.appendChild(el('div', { class:'card empty' }, [
      el('div', { class:'empty-icon', text:'🎯' }),
      el('div', { class:'empty-title', text:'هنوز هدفی تعیین نکرده‌اید' }),
      el('div', { class:'empty-text', text:'برای شروع، یک هدف پس‌انداز تعیین کنید.' })
    ]));
    return;
  }
  const grid = el('div', { class:'grid grid-auto stagger' });
  goals.forEach(g => {
    const pct = g.target ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
    grid.appendChild(el('div', { class:'card goal-card card-hover' }, [
      el('div', { class:'flex-between' }, [
        el('div', { class:'goal-icon', text: g.icon }),
        g.completed ? el('span', { class:'badge badge-success', text:'✅ تکمیل' }) : null
      ]),
      el('div', { style:'font-weight:800;font-size:15px;margin-bottom:8px', text: g.title }),
      el('div', { class:'progress' }, [
        el('div', { class:'progress-fill' + (g.completed ? ' success' : ''), style:`width:${pct}%` })
      ]),
      el('div', { class:'goal-amounts' }, [
        el('span', { text: formatMoney(g.current) }),
        el('span', { text: 'از ' + formatMoney(g.target) })
      ]),
      el('div', { class:'flex-between text-sm text-muted' }, [
        el('span', { text: toPersianDigits(pct) + '٪' }),
        g.deadline ? el('span', { text:'⏰ ' + formatJalali(g.deadline) }) : null
      ]),
      el('div', { class:'flex-gap mt-2' }, [
        el('button', { class:'btn btn-success btn-sm', onclick: () => showContributeModal(g.id, 'add'), text:'➕ واریز' }),
        el('button', { class:'btn btn-outline btn-sm', onclick: () => showContributeModal(g.id, 'withdraw'), text:'➖ برداشت' }),
        el('button', { class:'btn btn-danger btn-sm', onclick: async () => {
          const ok = await confirmDanger('مطمئنی می‌خوای این هدف رو حذف کنی؟ پولی که توش پس‌انداز کردیم هم باهاش پاک می‌شه!', '⚠️ حذف هدف', 'بله، حذف کن');
          if (!ok) return;
          await Goals.remove(g.id);
          toast('هدف حذف شد', 'success');
          navigate('goals');
        }, text:'🗑' })
      ])
    ]));
  });
  root.appendChild(grid);
}

function showGoalModal() {
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text:'هدف پس‌انداز جدید' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'عنوان هدف' }), el('input', { class:'input', id:'gTitle', placeholder:'مثلاً دوچرخه جدید', maxlength:'50' })]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'مبلغ هدف (تومان)' }), el('input', { class:'input', type:'number', id:'gTarget', min:'1000', placeholder:'مثلاً ۵۰۰۰۰۰' })]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'آیکون (ایموجی)' }), el('input', { class:'input', id:'gIcon', value:'🎯', maxlength:'4' })]));
  const gDeadline = W.jalaliDate({ withTime: false });
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'مهلت (شمسی – اختیاری)' }), gDeadline]));
  form.appendChild(el('div', { class:'modal-actions' }, [
    el('button', { class:'btn btn-primary', onclick: async () => {
      try {
        await Goals.add(State.activeProfile.id, {
          title: document.getElementById('gTitle').value,
          target: Number(document.getElementById('gTarget').value),
          icon: document.getElementById('gIcon').value || '🎯',
          deadline: gDeadline.toIso()
        });
        closeModal(); toast('هدف ایجاد شد 🎯', 'success'); navigate('goals');
      } catch(e) { toast(e.message, 'error'); }
    }, text:'ایجاد هدف' }),
    el('button', { class:'btn btn-outline', onclick: closeModal, text:'انصراف' })
  ]));
  openModal(form);
}

function showContributeModal(goalId, mode) {
  const g = State.goals.find(x => x.id === goalId);
  if (!g) return;
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text: mode === 'add' ? '➕ واریز به هدف' : '➖ برداشت از هدف' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  form.appendChild(el('div', { class:'card mb-2', style:'background:var(--bg-alt)' }, [
    el('div', { style:'font-weight:700', text: g.icon + ' ' + g.title }),
    el('div', { class:'text-sm text-muted mt-1', text:`موجودی فعلی: ${formatMoney(g.current)} از ${formatMoney(g.target)}` })
  ]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'مبلغ (تومان)' }), el('input', { class:'input', type:'number', id:'cAmount', min:'1' })]));
  form.appendChild(el('div', { class:'modal-actions' }, [
    el('button', { class:'btn btn-primary', onclick: async () => {
      try {
        const amt = Number(document.getElementById('cAmount').value);
        if (!amt || amt <= 0) throw new Error('مبلغ نامعتبر');
        if (mode === 'add') {
          await Goals.contribute(goalId, amt);
          const goal = State.goals.find(x => x.id === goalId);
          if (goal.completed) {
            await Gamification.awardBadge(State.activeProfile.id, 'goal_' + goalId, 'تکمیل هدف: ' + goal.title);
            confetti();
          }
        } else {
          await Goals.withdraw(goalId, amt);
        }
        closeModal(); toast('انجام شد ✅', 'success'); navigate('goals');
      } catch(e) { toast(e.message, 'error'); }
    }, text:'تأیید' }),
    el('button', { class:'btn btn-outline', onclick: closeModal, text:'انصراف' })
  ]));
  openModal(form);
}
