/* -*- coding: utf-8 -*-
 * monio/views-settings.js — مونیو | نمای پنل والد، پروفایل و اعلان‌ها
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ PARENT ============ */
async function renderParent(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'👪' }), el('span', { text:'گزارش والدین' })]),
    el('p', { class:'text-sm text-muted', text:'👨‍👩‍👧 این بخش برای والدین است و گزارش پیشرفت فرزند را نشان می‌دهد.' })
  ]));

  const completion = Progress.completionPercent(p.id);
  const xp = Gamification.totalFor(p.id);
  const level = XP.levelFor(xp);
  const streak = Gamification.streak(p.id);
  const quizzes = State.quizHistory.filter(q => q.profileId === p.id);
  const avgScore = quizzes.length ? Math.round(quizzes.reduce((s,q) => s + q.percent, 0) / quizzes.length) : 0;

  root.appendChild(el('div', { class:'grid grid-4 mb-3' }, [
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-value', text: toPersianDigits(completion) + '٪' }), el('div', { class:'stat-label', text:'پیشرفت دوره' })]),
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-value', text: toPersianDigits(level) }), el('div', { class:'stat-label', text:'سطح' })]),
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-value', text: toPersianDigits(streak) + ' روز' }), el('div', { class:'stat-label', text:'استریک' })]),
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-value', text: toPersianDigits(avgScore) + '٪' }), el('div', { class:'stat-label', text:'میانگین نمرات' })])
  ]));

  root.appendChild(el('div', { class:'grid grid-2 mb-3' }, [
    el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'📊' }), el('span', { text:'آخرین نمرات آزمون' })]),
      quizzes.length
        ? el('div', {}, quizzes.slice(-6).reverse().map(q => {
            const lesson = Curriculum.getLesson(q.lessonId);
            return el('div', { class:'flex-between', style:'padding:8px 0;border-bottom:1px solid var(--border)' }, [
              el('span', { class:'text-sm', text: lesson ? lesson.lesson.title : q.lessonId }),
              el('span', { class:'badge ' + (q.passed ? 'badge-success' : 'badge-warn'), text: toPersianDigits(q.percent) + '٪' })
            ]);
          }))
        : el('div', { class:'text-muted text-sm', text:'هنوز آزمونی شرکت نکرده است.' })
    ]),
    el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'🏅' }), el('span', { text:'نشان‌ها' })]),
      (() => {
        const badges = State.xpLog.filter(x => x.profileId === p.id && x.eventKey.startsWith('badge_'));
        return badges.length
          ? el('div', { class:'flex-gap' }, badges.slice(0, 8).map(b => el('span', { class:'badge badge-achievement', text:'🏆 ' + b.reason })))
          : el('div', { class:'text-muted text-sm', text:'هنوز نشانی کسب نشده.' });
      })()
    ])
  ]));

  const totals = Finance.totals(p.id);
  if (totals.income || totals.expense) {
    root.appendChild(el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'💰' }), el('span', { text:'خلاصه مالی' })]),
      el('div', { class:'grid grid-3' }, [
        el('div', {}, [el('div', { class:'text-sm text-muted', text:'درآمد' }), el('div', { style:'font-weight:800;color:var(--success);font-size:16px', text: formatMoney(totals.income) })]),
        el('div', {}, [el('div', { class:'text-sm text-muted', text:'هزینه' }), el('div', { style:'font-weight:800;color:var(--primary);font-size:16px', text: formatMoney(totals.expense) })]),
        el('div', {}, [el('div', { class:'text-sm text-muted', text:'مانده' }), el('div', { style:'font-weight:800;color:var(--info);font-size:16px', text: formatMoney(totals.balance) })])
      ])
    ]));
  }
}

/** آیا حساب کاربر را ادمین یا مدیر مدرسه ساخته است؟ (پروفایلش را آن‌ها تعیین می‌کنند) */
function isManagedStudentSession() {
  try {
    const a = window.Comm && Comm.sessionAccount && Comm.sessionAccount();
    if (a && a.type !== 'admin') {
      const key = String(a.username || '').toLowerCase();
      const by = String(a.createdBy || '').toLowerCase();
      if (key && by && by !== key) return true;
    }
  } catch (e) {}
  return !!(State.activeProfile && State.activeProfile.managed);
}

/** تغییر عکس پروفایلِ حسابِ مدیریت‌شده؛ نام و حذف در اختیار مدیر است */
async function showAvatarModal(profile) {
  if (!profile) return;
  let selected = profile.avatar;
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text:'تغییر عکس پروفایل' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  const avRow = el('div', { class:'avatar-picker' });
  AVATARS.forEach(a => {
    const img = document.createElement('img');
    img.src = a;
    img.alt = 'آواتار';
    img.loading = 'lazy';
    img.decoding = 'async';
    const btn = el('button', {
      class: 'avatar-opt' + (a === selected ? ' selected' : ''),
      type: 'button',
      title: 'انتخاب این عکس'
    }, [img]);
    btn.onclick = () => {
      selected = a;
      [...avRow.children].forEach(c => c.classList.remove('selected'));
      btn.classList.add('selected');
    };
    avRow.appendChild(btn);
  });
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'عکس پروفایل' }), avRow]));
  form.appendChild(el('div', { class:'modal-actions' }, [
    el('button', { class:'btn btn-primary', onclick: async () => {
      try {
        const p = Object.assign({}, profile, { avatar: selected });
        await Auth.update(p);
        if (State.activeProfile && State.activeProfile.id === p.id) State.activeProfile = p;
        closeModal();
        renderTopbar();
        toast('عکس پروفایل عوض شد', 'success');
        navigate('profile');
      } catch (e) { toast((e && e.message) || 'ذخیره نشد', 'error'); }
    }, text:'ذخیره' }),
    el('button', { class:'btn btn-outline', onclick: closeModal, text:'انصراف' })
  ]));
  openModal(form);
}

/* ============ PROFILE ============ */
async function renderProfile(root) {
  const profiles = await Auth.getAll();
  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'👥' }), el('span', { text:'پروفایل‌ها' })]),
    el('p', { class:'text-sm text-muted', text: isManagedStudentSession()
      ? 'پروفایل شما را ادمین یا مدیر مدرسه ساخته است؛ نام نمایشی را آن‌ها تعیین می‌کنند و شما فقط عکس پروفایل را می‌توانید عوض کنید.'
      : 'هر نفر فقط یک پروفایل دارد. اگر بخواهید پروفایل جدید بسازید، اول باید همین پروفایل را حذف کنید.' }),
    profiles.length ? el('div', { class:'grid grid-auto mt-2 stagger' }, profiles.map(p => {
      const xp = Gamification.totalFor(p.id);
      const active = State.activeProfileId === p.id;
      return el('div', { class:'card card-hover', style: active ? 'border:2px solid var(--primary)' : '' }, [
        el('div', { class:'text-center' }, [
          (() => { const av = avatarNode(p.avatar, 'avatar-lg'); av.style.margin = '0 auto 10px'; return av; })(),
          el('div', { style:'font-weight:800;font-size:15px', text:p.name }),
          el('div', { class:'text-sm text-muted', text:(p.managed ? '' : toPersianDigits(p.age) + ' ساله • ') + 'سطح ' + toPersianDigits(XP.levelFor(xp)) }),
          active ? el('span', { class:'badge badge-success mt-1', text:'✅ فعال' }) : null
        ]),
        p.managed ? el('div', { class:'text-sm text-muted mt-1', text:'🏫 نام نمایشی را مدیر تعیین کرده است. فقط عکس پروفایل را می‌توانید عوض کنید.' }) : null,
        el('div', { class:'flex-gap mt-2', style:'justify-content:center' }, [
          !active ? el('button', { class:'btn btn-primary btn-sm', onclick: () => switchProfile(p.id), text:'انتخاب' }) : null,
          p.managed ? el('button', { class:'btn btn-outline btn-sm', onclick: () => showAvatarModal(p), text:'🖼 تغییر عکس' }) : null,
          p.managed ? null : el('button', { class:'btn btn-danger btn-sm', onclick: async () => {
            const ok = await confirmDanger(
              `مطمئنی می‌خوای «${p.name}» رو حذف کنی؟ کل اطلاعاتش (تراکنش‌ها، اهداف، امتیازها) پاک می‌شه و قابل برگشت نیست.`,
              '⚠️ حذف پروفایل', 'بله، حذف کن');
            if (!ok) return;
            await Auth.remove(p.id);
            if (State.activeProfileId === p.id) { State.activeProfileId = null; State.activeProfile = null; Settings.set('activeProfileId', null); }
            toast('پروفایل حذف شد', 'success');
            navigate('profile');
          }, text:'🗑 حذف' })
        ])
      ]);
    })) : el('div', { class:'empty' }, [el('div', { class:'empty-icon', text:'👤' }), el('div', { class:'empty-text', text:'هنوز پروفایلی نساخته‌اید.' })])
  ]));

  if (profiles.length && !isManagedStudentSession()) {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'flex-gap', style:'align-items:flex-start' }, [
        el('span', { text:'🔒' }),
        el('div', { class:'text-sm text-muted', text:'فقط یک پروفایل می‌توانید داشته باشید. اگر بخواهید پروفایل جدیدی بسازید، ابتدا همین پروفایل را حذف کنید تا امکان ساخت پروفایل جدید باز شود.' })
      ])
    ]));
  } else if (!isManagedStudentSession()) {
    root.appendChild(el('button', { class:'btn btn-primary btn-block mb-3', onclick: showAuthModal, text:'➕ ساخت پروفایل جدید' }));
  }

  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'⚙️' }), el('span', { text:'تنظیمات' })]),
    el('div', { class:'flex-between', style:'padding:12px 0;border-bottom:1px solid var(--border)' }, [
      el('div', {}, [
        el('div', { style:'font-weight:700;font-size:13.5px', text:'اعلان‌ها' }),
        el('div', { class:'text-sm text-muted', text:'یادآور روزانه' })
      ]),
      el('button', { class:'btn btn-outline btn-sm', onclick: async () => {
        if (!('Notification' in window)) { toast('مرورگر شما از اعلان پشتیبانی نمی‌کند', 'warn'); return; }
        const perm = await Notification.requestPermission();
        if (perm === 'granted') toast('اعلان‌ها فعال شد', 'success');
        else toast('اجازه اعلان داده نشد', 'warn');
      }, text:'فعال‌سازی' })
    ])
  ]));

  root.appendChild(el('div', { class:'card', style:'background:var(--bg-alt)' }, [
    el('div', { class:'text-sm text-muted', text:'🔒 همهٔ اطلاعات روی سرور مونیو و در پایگاه‌داده ذخیره می‌شود و با بالاترین سطح امنیت نگه‌داری می‌شود. با پاک کردن داده‌های مرورگر چیزی از بین نمی‌رود و با همان حساب از هر دستگاهی وارد می‌شوید.' })
  ]));
}

async function switchProfile(id) {
  const p = await Auth.get(id);
  if (!p) return;
  State.activeProfileId = id;
  State.activeProfile = p;
  Settings.set('activeProfileId', id);
  State.transactions = await Storage.getAll('transactions');
  State.goals = await Storage.getAll('goals');
  State.xpLog = await Storage.getAll('xpLog');
  State.quizHistory = await Storage.getAll('quizHistory');
  State.progress = await Progress.getProfileProgress(id);
  renderTopbar();
  toast('پروفایل فعال: ' + p.name, 'success');
  navigate('dashboard');
}

async function showAuthModal() {
  /* دانش‌آموزِ مدرسه فرم پروفایل ندارد؛ نامش را مدیر مدرسه گذاشته است */
  if (isManagedStudentSession()) {
    toast('پروفایل شما را مدیر مدرسه ساخته است؛ برای تغییر نام با مدیر مدرسه هماهنگ کنید.', 'warn');
    return;
  }
  /* قانون یک‌پروفایلی: اگر پروفایلی از قبل وجود داشته باشد، ساختنِ یکی دوم ممکن نیست */
  try {
    const existing = await Auth.getAll();
    if (existing && existing.length >= 1) {
      toast('در این برنامه فقط یک پروفایل می‌سازید. برای ساخت پروفایل جدید، اول همین پروفایل را حذف کنید.', 'warn');
      return;
    }
  } catch (e) { /* در صورت خطا اجازهٔ ادامه داده می‌شود */ }

  let selectedAvatar = AVATARS[0];
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text:'ایجاد پروفایل جدید' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'نام مستعار' }), el('input', { class:'input', id:'pName', placeholder:'مثلاً: ستاره', maxlength:'30' })]));
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'سن (۸ تا ۱۸ سال)' }), el('input', { class:'input', type:'number', id:'pAge', min:'8', max:'18', placeholder:'مثلاً ۱۲' })]));
  const avRow = el('div', { class:'avatar-picker' });
  AVATARS.forEach(a => {
    const img = document.createElement('img');
    img.src = a;
    img.alt = 'آواتار';
    img.loading = 'lazy';
    img.decoding = 'async';
    const btn = el('button', {
      class: 'avatar-opt' + (a === selectedAvatar ? ' selected' : ''),
      type: 'button',
      title: 'انتخاب این آواتار'
    }, [img]);
    btn.onclick = () => {
      selectedAvatar = a;
      [...avRow.children].forEach(c => c.classList.remove('selected'));
      btn.classList.add('selected');
    };
    avRow.appendChild(btn);
  });
  form.appendChild(el('div', { class:'field' }, [el('label', { text:'آواتار (از پوشهٔ آواتارها انتخاب کنید)' }), avRow]));
  
  form.appendChild(el('div', { class:'modal-actions' }, [
    el('button', { class:'btn btn-primary', onclick: async () => {
      try {
        const profile = await Auth.createProfile({
          name: document.getElementById('pName').value,
          age: Number(document.getElementById('pAge').value),
          avatar: selectedAvatar
        });
        closeModal();
        await switchProfile(profile.id);
        confetti();
        toast('پروفایل ایجاد شد! 🎉', 'success');
      } catch(e) { toast(e.message, 'error'); }
    }, text:'ایجاد پروفایل' }),
    el('button', { class:'btn btn-outline', onclick: closeModal, text:'انصراف' })
  ]));
  openModal(form);
}

/* ============ NOTIFICATIONS ============ */
function showNotificationsModal() {
  const p = State.activeProfile;
  const form = el('div');
  form.appendChild(el('div', { class:'modal-header' }, [
    el('div', { class:'modal-title', text:'🔔 اعلان‌ها' }),
    el('button', { class:'modal-close', onclick: closeModal, text:'✕' })
  ]));
  const notifs = p ? State.notifications.filter(n => n.profileId === p.id) : [];
  if (!notifs.length) {
    form.appendChild(el('div', { class:'empty' }, [
      el('div', { class:'empty-icon', text:'🔕' }),
      el('div', { class:'empty-text', text:'اعلان جدیدی ندارید.' })
    ]));
  } else {
    notifs.slice().reverse().forEach(n => {
      form.appendChild(el('div', { class:'card mb-2', style:'background:var(--bg-alt)' }, [
        el('div', { style:'font-weight:700;font-size:13.5px', text: n.title }),
        el('div', { class:'text-sm text-muted mt-1', text: n.body }),
        el('div', { class:'text-sm text-muted mt-1', text: formatJalali(n.at) })
      ]));
    });
  }
  openModal(form);
}
