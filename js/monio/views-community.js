/* -*- coding: utf-8 -*-
 * monio/views-community.js — مونیو | نمای تحلیل هوشمند، دستاوردها و گواهی‌ها
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ ANALYSIS ============ */
async function renderAnalysis(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }

  /* ---------- ۱) گفت‌وگو با مربی مونیو (مدل زبانی جدا از دستیار مالی بخش سرمایه) ---------- */
  const hasMonioKey = typeof AiCore !== 'undefined' && AiCore.hasKey('monio');
  const coachCard = el('div', { class:'card coach-card mb-3 anim-fade-up' }, [
    el('div', { class:'coach-head' }, [
      el('div', { class:'coach-who' }, [
        el('div', { class:'coach-ava', 'aria-hidden':'true', text:'🤖' }),
        el('div', { class:'coach-id' }, [
          el('div', { class:'coach-name', text:'گفت‌وگو با مربی مونیو' }),
          el('div', { class:'coach-state' }, [
            el('span', { class:'coach-dot' + (hasMonioKey ? ' is-live' : '') }),
            el('span', { text: hasMonioKey ? 'آنلاین و آمادهٔ پاسخ' : 'کلید هوش مصنوعی تنظیم نشده' })
          ])
        ])
      ]),
      el('button', { class:'coach-reset', type:'button', dataset: { ai: 'clear' },
        title:'شروع یک گفت‌وگوی تازه', 'aria-label':'شروع یک گفت‌وگوی تازه' }, [
        el('span', { class:'coach-reset-ico', 'aria-hidden':'true', text:'↺' }),
        el('span', { class:'coach-reset-txt', text:'گفت‌وگوی تازه' })
      ])
    ]),
    el('p', { class:'coach-note',
      text:'مربی مونیو فقط داده‌های خودت را می‌بیند؛ گفت‌وگوی او از دستیار مالی بخش سرمایه کاملاً جداست.' })
  ]);
  const coachBody = el('div', { class:'coach-body' });
  const chatWrap = el('div', { class:'coach-chat-wrap' }, [
    el('div', { class:'ai-chat', dataset: { ai: 'chat' }, role:'log', 'aria-live':'polite',
      'aria-label':'گفت‌وگو با مربی مونیو' }),
    el('button', { class:'coach-jump', type:'button', dataset: { ai: 'jump' },
      title:'برو به آخرین پیام', 'aria-label':'برو به آخرین پیام', text:'↓' })
  ]);
  coachBody.appendChild(chatWrap);
  coachBody.appendChild(el('div', { class:'coach-composer' }, [
    el('textarea', { class:'coach-input', dataset: { ai: 'input' }, rows: '1',
      'aria-label':'پیام به مربی مونیو',
      placeholder: 'از مربی مونیو بپرس…' }),
    el('div', { class:'coach-foot' }, [
      el('div', { class:'status-row' }, [
        el('span', { class:'spinner-dot', dataset: { ai: 'spinner' } }),
        el('span', { class:'status-note', dataset: { ai: 'status' }, text:'آماده' })
      ]),
      el('button', { class:'coach-send', type:'button', dataset: { ai: 'send' }, title:'ارسال پیام' }, [
        el('span', { class:'coach-send-ico', 'aria-hidden':'true', text:'➤' }),
        el('span', { class:'coach-send-txt', text:'ارسال' })
      ])
    ]),
    el('div', { class:'coach-hint', text:'Enter ارسال • Shift + Enter خط تازه' })
  ]));
  coachCard.appendChild(coachBody);
  root.appendChild(coachCard);
  if (typeof MonioCoach !== 'undefined') MonioCoach.init(coachCard);

  /* ---------- ۲) تحلیل محلی و قانون‌محور (بدون اینترنت) ---------- */
  const result = AIAdapter.analyze(p.id);
  const statusMap = {
    good: ['badge-success','✅ وضعیت خوب'],
    warning: ['badge-warn','⚠️ نیازمند توجه'],
    overspending: ['badge-primary','🔴 خرج بیش از درآمد']
  };
  const [cls, label] = statusMap[result.status] || ['badge-info','نامشخص'];
  root.appendChild(el('div', { class:'card mb-3 anim-fade-up' }, [
    el('div', { class:'flex-between flex-gap mb-2' }, [
      el('div', { class:'card-title', style:'margin:0' }, [
        el('div', { class:'card-title-icon', text:'🧠' }),
        el('span', { text:'تحلیل هوشمند مالی' })
      ]),
      el('span', { class:'badge ' + cls, text: label })
    ]),
    el('p', { style:'font-size:14px;line-height:1.9', text: result.summary })
  ]));
  if (result.insights.length) {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'💡' }), el('span', { text:'بینش‌ها' })]),
      el('div', { class:'flex-col' }, result.insights.map(i => el('div', { class:'flex-gap', style:'align-items:flex-start' }, [
        el('span', { text:'•' }),
        el('span', { text:i })
      ])))
    ]));
  }
  if (result.suggestions.length) {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'🎯' }), el('span', { text:'پیشنهادها' })]),
      el('div', { class:'flex-col' }, result.suggestions.map(i => el('div', { class:'flex-gap', style:'align-items:flex-start' }, [
        el('span', { text:'→' }),
        el('span', { text:i })
      ])))
    ]));
  }
  if (result.savingTip) {
    root.appendChild(el('div', { class:'card mb-3 card-grad card-grad-warm', style:'background:var(--grad-warm);color:#fff' }, [
      el('div', { class:'card-title', style:'color:#fff' }, [el('div', { class:'card-title-icon', style:'background:rgba(255,255,255,.2);color:#fff', text:'💰' }), el('span', { text:'نکته پس‌انداز' })]),
      el('p', { text: result.savingTip })
    ]));
  }
  root.appendChild(el('div', { class:'card text-center' }, [
    el('div', { style:'font-size:48px;margin-bottom:8px', text:'🌟' }),
    el('p', { style:'font-weight:700', text: result.encouragement })
  ]));
  }

/* ============ ACHIEVEMENTS ============ */
async function renderAchievements(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  const xp = Gamification.totalFor(p.id);
  const level = XP.levelFor(xp);
  const streak = Gamification.streak(p.id);
  const nextXp = XP.nextLevelXp(xp);
  const levelProgress = XP.progressInLevel(xp);

  root.appendChild(el('div', { class:'card mb-3 card-grad card-grad-ach', style:'background:var(--grad-achievement);color:#fff' }, [
    el('div', { class:'flex-between flex-gap' }, [
      el('div', {}, [
        el('div', { style:'font-size:11px;opacity:.85;font-weight:700;text-transform:uppercase', text:'سطح فعلی' }),
        el('div', { style:'font-size:42px;font-weight:900;line-height:1.1', text: toPersianDigits(level) })
      ]),
      el('div', { style:'text-align:left' }, [
        el('div', { style:'font-size:26px;font-weight:900', text: formatNum(xp) + ' XP' }),
        el('div', { style:'font-size:11px;opacity:.85', text: `${formatNum(nextXp - xp)} XP تا سطح ${toPersianDigits(level + 1)}` })
      ])
    ]),
    el('div', { class:'progress progress-lg mt-3', style:'background:rgba(255,255,255,.2);border-color:rgba(255,255,255,.3)' }, [
      el('div', { class:'progress-fill', style:`width:${levelProgress}%;background:linear-gradient(90deg,#EEB05D,#D69376)` })
    ])
  ]));

  root.appendChild(el('div', { class:'grid grid-3 mb-3' }, [
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-icon', text:'⚡' }), el('div', { class:'stat-value', text: formatNum(xp) }), el('div', { class:'stat-label', text:'امتیاز کل' })]),
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-icon', text:'🔥' }), el('div', { class:'stat-value', text: toPersianDigits(streak) }), el('div', { class:'stat-label', text:'استریک روزانه' })]),
    el('div', { class:'card stat-card' }, [el('div', { class:'stat-icon', text:'📚' }), el('div', { class:'stat-value', text: toPersianDigits(Progress.completedLessons(p.id)) }), el('div', { class:'stat-label', text:'درس تکمیل‌شده' })])
  ]));

  const badges = State.xpLog.filter(x => x.profileId === p.id && x.eventKey.startsWith('badge_'));
  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'🏅' }), el('span', { text:'نشان‌های کسب‌شده' })]),
    badges.length ? el('div', { class:'grid grid-auto-sm' }, badges.map(b => el('div', { class:'card text-center', style:'background:var(--bg-alt)' }, [
      el('div', { style:'font-size:36px;margin-bottom:6px', text:'🏆' }),
      el('div', { class:'text-sm text-bold', text: b.reason })
    ]))) : el('div', { class:'empty' }, [el('div', { class:'empty-icon', text:'🏅' }), el('div', { class:'empty-text', text:'هنوز نشانی کسب نکرده‌اید.' })])
  ]));

  /* دانش‌آموز فقط هم‌مدرسه‌ای‌های خودش را می‌بیند، نه همهٔ کاربران برنامه */
  const schoolLb = await Gamification.schoolBoard('all');
  const isSchool = !!(schoolLb && schoolLb.length);
  const lb = isSchool ? schoolLb : await Gamification.leaderboard(p.id, 'all');
  const rank = lb.findIndex(x => (isSchool ? x.isMe : x.profileId === p.id)) + 1;
  root.appendChild(el('div', { class:'card' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'🏆' }), el('span', { text: isSchool ? 'جدول امتیاز مدرسه' : 'جدول امتیازات' })]),
    el('div', { class:'text-sm text-muted mb-2', text:`رتبه شما: ${toPersianDigits(rank)} از ${toPersianDigits(lb.length)}` + (isSchool ? ' — فقط هم‌کلاسی‌های مدرسهٔ خودت' : '') }),
    el('div', {}, lb.map((row, i) => el('div', { class:'flex-between', style:'padding:10px 0;border-bottom:1px solid var(--border)' + ((isSchool ? row.isMe : row.profileId === p.id) ? ';background:var(--bg-alt);padding-right:8px;padding-left:8px;border-radius:8px' : '') }, [
      el('span', { style:'display:inline-flex;align-items:center;gap:7px;font-weight:700;font-size:13px' }, [
        el('span', { text: i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : toPersianDigits(i+1) + '.' }),
        avatarNode(row.avatar, 'avatar-sm'),
        el('span', { text: row.name })
      ]),
      el('span', { style:'font-weight:800;color:var(--primary)', text: formatNum(row.xp) + ' XP' })
    ]))),
    el('p', { class:'text-sm text-muted mt-2', text: isSchool ? '🏆 این جدول فقط دانش‌آموزان مدرسهٔ تو را نشان می‌دهد.' : '🏆 با درس خواندن و بازی کردن امتیاز بگیر و در جدول بالا برو.' })
  ]));
}

/* ============ CERTIFICATES ============ */
async function renderCertificates(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }

  const chapterComplete = (ch) => ch.lessons.every(l => State.progress[p.id + '_' + l.id + '_passed']);
  const completedChapters = CURRICULUM.filter(ch => chapterComplete(ch));
  const eligibleChapters = CURRICULUM.filter(c => c.ageMin <= p.age);
  const allComplete = completedChapters.length === eligibleChapters.length && eligibleChapters.length > 0;

  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [el('div', { class:'card-title-icon', text:'📜' }), el('span', { text:'گواهی‌های شما' })]),
    el('p', { class:'text-sm text-muted', text:'با تکمیل هر فصل (قبولی در همه آزمون‌ها)، گواهی پایان فصل دریافت می‌کنید.' })
  ]));

  if (!completedChapters.length) {
    root.appendChild(el('div', { class:'card empty' }, [
      el('div', { class:'empty-icon', text:'📜' }),
      el('div', { class:'empty-title', text:'هنوز گواهی نگرفته‌اید' }),
      el('div', { class:'empty-text', text:'برای گرفتن گواهی، همه درس‌های یک فصل را با قبولی در آزمون تکمیل کنید.' })
    ]));
    return;
  }

  completedChapters.forEach(ch => {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'certificate', id:'cert_' + ch.id }, [
        el('div', { style:'font-size:52px;margin-bottom:10px', text:'🎓' }),
        el('div', { style:'font-size:12px;letter-spacing:2px;text-transform:uppercase;color:var(--warm-3);font-weight:800', text:'گواهی پایان فصل' }),
        el('div', { style:'font-size:22px;font-weight:900;margin:14px 0 8px', text: ch.title }),
        el('div', { style:'font-size:13px;line-height:1.9', text:'این گواهی به' }),
        el('div', { style:'font-size:20px;font-weight:900;margin:8px 0;color:var(--primary)', text: p.name }),
        el('div', { style:'font-size:13px;line-height:1.9', text:'به پاس تکمیل موفقیت‌آمیز تمام درس‌ها و قبولی در آزمون‌های فصل اعطا می‌شود.' }),
        el('div', { style:'font-size:11px;margin-top:16px;color:var(--text-muted)', text:'تاریخ: ' + formatJalali(new Date().toISOString()) }),
        el('div', { class:'cert-code', text:'کد گواهی: MONIO-' + ch.id.toUpperCase() + '-' + p.id.slice(-6).toUpperCase() })
      ]),
      el('button', { class:'btn btn-outline btn-block mt-2', onclick: () => window.print(), text:'🖨 چاپ / PDF' })
    ]));
  });

  if (allComplete) {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'certificate', style:'border-color:var(--primary);background:linear-gradient(135deg,#fff,#fff5f0)' }, [
        el('div', { style:'font-size:64px;margin-bottom:10px', text:'🏆' }),
        el('div', { style:'font-size:12px;letter-spacing:2px;text-transform:uppercase;color:var(--primary);font-weight:800', text:'گواهی پایان دوره' }),
        el('div', { style:'font-size:26px;font-weight:900;margin:14px 0 8px', text:'دوره سواد مالی مونیو' }),
        el('div', { style:'font-size:13px;line-height:1.9', text:'این گواهی به' }),
        el('div', { style:'font-size:22px;font-weight:900;margin:8px 0;color:var(--primary)', text: p.name }),
        el('div', { style:'font-size:13px;line-height:1.9', text:'به پاس تکمیل تمام فصل‌های دوره سواد مالی و قبولی در همه آزمون‌ها اعطا می‌شود.' }),
        el('div', { style:'font-size:11px;margin-top:16px;color:var(--text-muted)', text:'تاریخ: ' + formatJalali(new Date().toISOString()) }),
        el('div', { class:'cert-code', text:'کد گواهی: MONIO-FINAL-' + p.id.slice(-6).toUpperCase() })
      ]),
      el('button', { class:'btn btn-primary btn-block mt-2', onclick: () => window.print(), text:'🖨 چاپ / PDF' })
    ]));
  }
}
