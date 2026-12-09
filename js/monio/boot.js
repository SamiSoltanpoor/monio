/* -*- coding: utf-8 -*-
 * monio/boot.js — مونیو | راه‌اندازی و API بیرونی MonioApp برای فراخوانی از صفحهٔ انتخاب برنامه
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/**
 * حساب‌هایی که ادمین یا مدیر مدرسه برای کسی ساخته‌اند:
 * createdBy پر است و با نام خود کاربر یکی نیست.
 */
function managedAccount() {
  try {
    if (!window.Comm || !Comm.sessionAccount) return null;
    const acc = Comm.sessionAccount();
    if (!acc || acc.type === 'admin') return null;
    const key = String(acc.username || '').toLowerCase();
    const by = String(acc.createdBy || '').toLowerCase();
    if (!key || !by || by === key) return null;
    return acc;
  } catch (e) { return null; }
}

/**
 * پروفایل حسابِ مدیریت‌شده:
 * بدون فرمِ ساخت پروفایل، با همان نام نمایشی که مدیر گذاشته ساخته/به‌روز می‌شود.
 * فقط عکس پروفایل را خود کاربر می‌تواند عوض کند و اجازهٔ حذف ندارد.
 */
async function ensureManagedProfile() {
  try {
    const acc = managedAccount();
    if (!acc) return;
    const key = String(acc.username || '').toLowerCase();
    if (!key) return;
    const name = String(acc.display || acc.username || 'دانش‌آموز').trim().slice(0, 30) || 'دانش‌آموز';
    const all = await Auth.getAll();
    let p = all.filter(x => String(x.account || '').toLowerCase() === key)[0];
    if (p) {
      let changed = false;
      if (p.name !== name) { p.name = name; changed = true; }
      if (p.managed !== true) { p.managed = true; changed = true; }
      if (changed) { try { await Auth.update(p); } catch (e) {} }
    } else {
      p = {
        id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        name: name,
        /* فصل‌ها را مدیر مدرسه برای کلاس تعیین می‌کند، نه سن */
        age: 18,
        avatar: (typeof AVATARS !== 'undefined' && AVATARS.length) ? AVATARS[0] : '🧒',
        role: 'student',
        account: key,
        managed: true,
        createdAt: new Date().toISOString(),
        parentalConsent: true
      };
      await Storage.put('profiles', p);
    }
    State.activeProfileId = p.id;
    State.activeProfile = p;
    Settings.set('activeProfileId', p.id);
    State.progress = await Progress.getProfileProgress(p.id);
  } catch (e) { console.warn('managed profile', e); }
}

/* ============ INITIALIZATION ============ */
async function init() {
  try {
    document.documentElement.setAttribute('data-theme', 'light');

    /* ویرایش‌های پنل مدیریت روی متن/ویدیو/سؤال درس‌ها اعمال می‌شوند. */
    if (typeof Comm !== 'undefined') {
      try { Comm.applyContentOverrides(); } catch (e) {}
      window.addEventListener('storage', function (ev) {
        if (!ev.key || ev.key.indexOf('monio.content.') !== 0) return;
        try { Comm.applyContentOverrides(); } catch (e) {}
        if (State.currentView === 'learn' || State.currentView === 'lesson') navigate(State.currentView);
      });
    }

    await Storage.openDB();

    try { State.transactions = await Storage.getAll('transactions'); } catch(e) { State.transactions = []; }
    try { State.goals = await Storage.getAll('goals'); } catch(e) { State.goals = []; }
    try { State.xpLog = await Storage.getAll('xpLog'); } catch(e) { State.xpLog = []; }
    try { State.quizHistory = await Storage.getAll('quizHistory'); } catch(e) { State.quizHistory = []; }
    try { State.notifications = await Storage.getAll('notifications'); } catch(e) { State.notifications = []; }

    const savedId = Settings.get('activeProfileId', null);
    if (savedId) {
      try {
        const p = await Auth.get(savedId);
        if (p) {
          State.activeProfileId = savedId;
          State.activeProfile = p;
          State.progress = await Progress.getProfileProgress(savedId);
        }
      } catch(e) {}
    }

    /* دانش‌آموزِ مدرسه: پروفایل با نامِ ثبت‌شده در پنل مدیر ساخته می‌شود */
    await ensureManagedProfile();

    renderSidebar();
    renderMobileNav();
    renderTopbar();
    await navigate('dashboard');
  } catch(e) {
    console.error('Init error', e);
    var msg = String((e && e.message) || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
    document.getElementById('content').innerHTML = '<div class="card empty"><div class="empty-icon">⚠️</div><div class="empty-title">خطا در راه‌اندازی</div><div class="empty-text">' + msg + '</div></div>';
  }
}

/* راه‌اندازی تنها زمانی انجام می‌شود که کاربر «آموزش مالی» را از صفحهٔ انتخاب
   برنامه انتخاب کند (main.js → openMonio). اجرای دوباره بی‌اثر است. */
var monioStarted = false;

window.MonioApp = {
  start: function () {
    if (monioStarted) return Promise.resolve();
    monioStarted = true;
    return init().catch(function (e) {
      monioStarted = false;
      console.error("Monio start error", e);
    });
  },
  isStarted: function () { return monioStarted; },
};
