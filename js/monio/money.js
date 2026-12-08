/* -*- coding: utf-8 -*-
 * monio/money.js — مونیو | منطق ثبت تراکنش‌ها و اهداف پس‌انداز
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ 10. FINANCE TRACKER ============ */
const Finance = {
  CATEGORIES_INCOME: ['پول توجیبی','عیدی','درآمد کار','هدیه','جایزه','سایر'],
  CATEGORIES_EXPENSE: ['خرج روزانه','تنقلات','بازی','لباس','آموزش','پس‌انداز','بخشش','حمل‌ونقل','سایر'],
  async addTransaction(pid, { type, amount, category, date, note }) {
    if (!amount || amount <= 0) throw new Error('مبلغ باید مثبت باشد');
    const tx = {
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      profileId: pid, type, amount: Number(amount),
      category: category || 'سایر',
      date: date || new Date().toISOString().slice(0,10),
      note: (note || '').replace(/[<>]/g, '').slice(0, 100),
      createdAt: new Date().toISOString()
    };
    await Storage.put('transactions', tx);
    State.transactions.push(tx);
    return tx;
  },
  async removeTransaction(id) {
    await Storage.del('transactions', id);
    State.transactions = State.transactions.filter(t => t.id !== id);
  },
  forProfile(pid) { return State.transactions.filter(t => t.profileId === pid); },
  totals(pid) {
    const txs = this.forProfile(pid);
    const income = txs.filter(t => t.type === 'income').reduce((s,t) => s + t.amount, 0);
    const expense = txs.filter(t => t.type === 'expense').reduce((s,t) => s + t.amount, 0);
    return { income, expense, balance: income - expense };
  },
  byCategory(pid, type) {
    const map = {};
    this.forProfile(pid).filter(t => t.type === type).forEach(t => {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    return map;
  },
  toCSV(pid) {
    const rows = [['تاریخ','نوع','دسته','مبلغ','یادداشت']];
    this.forProfile(pid).forEach(t => rows.push([t.date, t.type === 'income' ? 'درآمد' : 'هزینه', t.category, t.amount, t.note || '']));
    return '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  }
};

/* ============ 11. SAVINGS GOALS ============ */
const Goals = {
  async add(pid, { title, target, icon, deadline }) {
    if (!title || title.trim().length < 2) throw new Error('عنوان هدف الزامی است');
    if (!target || target <= 0) throw new Error('مبلغ هدف باید مثبت باشد');
    const g = {
      id: 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      profileId: pid, title: title.trim().replace(/[<>]/g, '').slice(0, 50),
      target: Number(target), current: 0, icon: icon || '🎯',
      deadline: deadline || null, createdAt: new Date().toISOString(), completed: false
    };
    await Storage.put('goals', g);
    State.goals.push(g);
    return g;
  },
  async update(goal) { await Storage.put('goals', goal); },
  async remove(id) {
    await Storage.del('goals', id);
    State.goals = State.goals.filter(g => g.id !== id);
  },
  forProfile(pid) { return State.goals.filter(g => g.profileId === pid); },
  async contribute(goalId, amount) {
    const g = State.goals.find(x => x.id === goalId);
    if (!g) throw new Error('هدف یافت نشد');
    g.current = Math.min(g.target, g.current + Number(amount));
    if (g.current >= g.target) g.completed = true;
    await this.update(g);
    return g;
  },
  async withdraw(goalId, amount) {
    const g = State.goals.find(x => x.id === goalId);
    if (!g) throw new Error('هدف یافت نشد');
    g.current = Math.max(0, g.current - Number(amount));
    if (g.current < g.target) g.completed = false;
    await this.update(g);
    return g;
  }
};
