/* -*- coding: utf-8 -*-
 * monio/views-dashboard.js — مونیو | نمای داشبورد، فهرست درس‌ها و صفحهٔ درس
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ DASHBOARD ============ */
async function renderDashboard(root) {
  if (!State.activeProfile) return renderWelcome(root);
  const p = State.activeProfile;
  const xp = Gamification.totalFor(p.id);
  const level = XP.levelFor(xp);
  const streak = Gamification.streak(p.id);
  const completion = Progress.completionPercent(p.id);
  const lastLessonId = Progress.lastLesson(p.id);
  const lastLesson = lastLessonId ? Curriculum.getLesson(lastLessonId) : null;
  const totals = Finance.totals(p.id);
  const catExpense = Finance.byCategory(p.id, 'expense');
  const goals = Goals.forProfile(p.id);
  const recent = Finance.forProfile(p.id).slice().sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  const levelProgress = XP.progressInLevel(xp);
  const nextXp = XP.nextLevelXp(xp);

  root.appendChild(renderHubHero(p, { xp, level, streak, levelProgress, nextXp }));
  root.appendChild(renderQuickTiles(p));
  const schoolBoard = await Gamification.schoolBoard('all');
  if (schoolBoard && schoolBoard.length) root.appendChild(renderSchoolBoardCard(schoolBoard));
  root.appendChild(renderMissions(p));

  const stats = el('div', { class:'grid grid-4 mb-3 stagger' });
  [
    { icon:'📈', v: toPersianDigits(completion) + '٪', l:'پیشرفت دوره' },
    { icon:'🔥', v: toPersianDigits(streak) + ' روز', l:'استریک روزانه' },
    { icon:'💵', v: formatMoney(totals.balance), l:'مانده حساب' },
    { icon:'🎯', v: toPersianDigits(goals.length), l:'اهداف فعال' }
  ].forEach(s => stats.appendChild(el('div', { class:'card stat-card card-hover' }, [
    el('div', { class:'stat-icon', text:s.icon }),
    el('div', { class:'stat-value', text:s.v }),
    el('div', { class:'stat-label', text:s.l })
  ])));
  root.appendChild(stats);

  root.appendChild(renderLearningPath(p, lastLesson));

  const finCard = el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [
      el('div', { class:'card-title-icon', text:'💵' }),
      el('span', { text:'خلاصه مالی' })
    ]),
    el('div', { class:'grid grid-3' }, [
      el('div', { class:'stat-card' }, [
        el('div', { class:'stat-value', style:'color:var(--success)', text: formatMoney(totals.income) }),
        el('div', { class:'stat-label', text:'درآمد' })
      ]),
      el('div', { class:'stat-card' }, [
        el('div', { class:'stat-value', text: formatMoney(totals.expense) }),
        el('div', { class:'stat-label', text:'هزینه' })
      ]),
      el('div', { class:'stat-card' }, [
        el('div', { class:'stat-value', style:'color:var(--info)', text: formatMoney(totals.balance) }),
        el('div', { class:'stat-label', text:'مانده' })
      ])
    ])
  ]);
  root.appendChild(finCard);

  if (Object.keys(catExpense).length) {
    const chartsRow = el('div', { class:'grid grid-2 mb-3' });
    chartsRow.appendChild(el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [
        el('div', { class:'card-title-icon', text:'🥧' }),
        el('span', { text:'سهم دسته‌های هزینه' })
      ]),
      donutChart(catExpense)
    ]));
    chartsRow.appendChild(el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [
        el('div', { class:'card-title-icon', text:'📊' }),
        el('span', { text:'درآمد در برابر هزینه' })
      ]),
      barChart({ 'درآمد': totals.income, 'هزینه': totals.expense }, ['#2B6A0F','#A20222'])
    ]));
    root.appendChild(chartsRow);
  }

  if (goals.length) {
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'card-title' }, [
        el('div', { class:'card-title-icon', text:'🎯' }),
        el('span', { text:'اهداف پس‌انداز فعال' })
      ]),
      el('div', { class:'grid grid-auto' }, goals.slice(0, 3).map(g => {
        const pct = g.target ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
        return el('div', { class:'card goal-card', style:'background:var(--bg-alt)' }, [
          el('div', { class:'goal-icon', text:g.icon }),
          el('div', { style:'font-weight:800;font-size:14px', text:g.title }),
          el('div', { class:'progress mt-2' }, [el('div', { class:'progress-fill' + (g.completed ? ' success' : ''), style:`width:${pct}%` })]),
          el('div', { class:'goal-amounts' }, [
            el('span', { text: formatMoney(g.current) }),
            el('span', { text: 'از ' + formatMoney(g.target) })
          ])
        ]);
      }))
    ]));
  }

  if (recent.length) {
    root.appendChild(el('div', { class:'card' }, [
      el('div', { class:'card-title' }, [
        el('div', { class:'card-title-icon', text:'🕒' }),
        el('span', { text:'فعالیت‌های اخیر' })
      ]),
      el('div', {}, recent.map(t => el('div', { class:'flex-between', style:'padding:10px 0;border-bottom:1px solid var(--border)' }, [
        el('div', {}, [
          el('div', { style:'font-weight:600;font-size:13px', text: t.category + (t.note ? ' — ' + t.note : '') }),
          el('div', { class:'text-sm text-muted', text: formatJalali(t.date) })
        ]),
        el('span', {
          style: `font-weight:800;font-size:14px;color:${t.type==='income'?'var(--success)':'var(--primary)'}`,
          text: (t.type==='income'?'+ ':'- ') + formatMoney(t.amount)
        })
      ])))
    ]));
  }
}

/* ============ HUB — بالای داشبورد: ماسکوت، سطح، استریک و میان‌برها ============ */

/* جمله‌های مونیو: هر روز دقیقاً یکی، و روز بعد جملهٔ دیگری */
const MONI_TIPS = [
  'هر روز یک قدم کوچک، یک ماه بعد یک مهارت تازه می‌شود!',
  'پول جیبی‌ات را اول تقسیم کن: خرج، پس‌انداز و هدیه.',
  'قبل از خریدن چیزی، یک روز صبر کن؛ بیشتر خریدها از روی ذوق است!',
  'سهم خریدن یعنی شریک شدن در یک شرکت؛ بدون تحقیق شریک نشو.',
  '۱۰٪ از هر پول تازه را اول برای خودت پس‌انداز کن.',
  'خرید ارزان هم اگر لازم نباشد، هدر دادن پول است.',
  'برای هر آرزویی یک عدد و تاریخ بنویس؛ آرزوی بی‌عدد فقط آرزوست.',
  'اگر امروز اشتباه خرج کردی، نگران نباش؛ فردا جبرانش کن.',
  'پول فقط برای خرج کردن نیست؛ برای ساختن آینده هم هست!'
];

/** شمارهٔ روز (به وقت محلی) برای گردش روزانهٔ جمله‌ها */
function moniDayNumber(d) {
  const day = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day - Date.UTC(2000, 0, 1)) / 86400000);
}

/** جملهٔ امروز؛ با ۷ (که با ۹ اول نیست) هر روز جملهٔ تازه می‌دهد */
function moniTipForToday() {
  const n = moniDayNumber(new Date());
  return MONI_TIPS[((n * 7) % MONI_TIPS.length + MONI_TIPS.length) % MONI_TIPS.length];
}

/* چهره‌های مونیو — تصویرهای اصلی در assets/mascot/ */
const MONI_FACES = {
  happy: 'assets/mascot/monio-happy.png',
  love: 'assets/mascot/monio-love.png'
};

/** چهرهٔ مونیو؛ face = 'happy' یا 'love' */
function moniMascot(face) {
  const key = face === 'love' ? 'love' : 'happy';
  const img = document.createElement('img');
  img.className = 'moni-face';
  img.src = MONI_FACES[key];
  img.alt = '';
  img.decoding = 'async';
  img.draggable = false;
  return el('div', { class:'moni-figure' + (key === 'love' ? ' is-love' : ''), 'aria-hidden':'true' }, [img]);
}

function renderHubHero(p, info) {
  const { xp, level, streak, levelProgress, nextXp } = info;
  const week = Gamification.weekActivity(p.id);
  /* چهرهٔ شاد و چهرهٔ عاشق مونیو: وقتی همهٔ ماموریت‌های امروز انجام شده
     (یا زنجیرهٔ یک‌هفته‌ای داری) مونیو عاشق می‌شود. */
  const loveFace = !!p && (streak >= 7 || dailyMissionList(p).every(m => m.done));
  return el('section', { class:'hub-hero mb-3 anim-scale-in' }, [
    el('div', { class:'hub-top' }, [
      el('div', { class:'hub-id' }, [
        avatarNode(p.avatar, 'hub-ava'),
        el('div', { class:'hub-id-text' }, [
          el('div', { class:'hub-hi' }, ['سلام ', el('b', { text:p.name }), '! 👋']),
          el('div', { class:'hub-sub', text:`${toPersianDigits(p.age)} ساله • سطح ${toPersianDigits(level)}` })
        ])
      ]),
      el('div', { class:'hub-coin', title:'سطح تو' }, [
        el('span', { class:'hub-coin-star', text:'⭐' }),
        el('span', { class:'hub-coin-num', text: toPersianDigits(level) }),
        el('span', { class:'hub-coin-cap', text:'سطح' })
      ])
    ]),

    el('div', { class:'hub-moni' }, [
      moniMascot(loveFace ? 'love' : 'happy'),
      el('div', { class:'moni-bubble' }, [
        el('div', { class:'moni-name' }, ['مونیو ', el('span', { class:'moni-wave', text:'👋' })]),
        el('div', { class:'moni-line', text: moniTipForToday() })
      ])
    ]),

    el('div', { class:'hub-xp' }, [
      el('div', { class:'hub-xp-top' }, [
        el('span', { class:'hub-xp-num', text: formatNum(xp) + ' XP' }),
        el('span', { class:'hub-xp-note', text: `${formatNum(Math.max(0, nextXp - xp))} XP تا سطح بعدی` })
      ]),
      el('div', { class:'hub-xp-bar' }, [ el('i', { style:`width:${Math.max(2, levelProgress)}%` }) ])
    ]),

    el('div', { class:'hub-streak' }, [
      el('div', { class:'hub-streak-head' }, [
        el('span', { class:'hub-flame', text:'🔥' }),
        el('b', { text: streak > 0 ? toPersianDigits(streak) + ' روز پشت سر هم' : 'امروز بهترین روز برای شروع است!' })
      ]),
      el('div', { class:'hub-week' }, week.map(d => el('div', {
        class: 'hub-day' + (d.active ? ' on' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : ''),
        title: d.key
      }, [
        el('span', { class:'hub-day-dot', text: d.active ? '✓' : '' }),
        el('span', { class:'hub-day-lb', text:d.label })
      ])))
    ])
  ]);
}

function renderQuickTiles(p) {
  const next = findNextLesson(p.id);
  const tiles = [
    { ic:'📖', t:'درس بعدی', d: next ? next.lesson.title : 'همهٔ درس‌ها تمام شد', g:'linear-gradient(135deg,#C41E3A,#65081A)', go: () => next ? openLesson(next.lesson.id) : navigate('learn') },
    { ic:'💰', t:'ثبت پول', d:'خرج یا درآمد', g:'linear-gradient(135deg,#7BB76D,#2B6A0F)', go: () => navigate('finance') },
    { ic:'🎮', t:'یک بازی', d:'چند دقیقه سرگرمی', g:'linear-gradient(135deg,#38C6DD,#024BB1)', go: () => navigate('games') },
    { ic:'🎯', t:'هدف تازه', d:'برای آرزوهایت', g:'linear-gradient(135deg,#EEB05D,#D26707)', go: () => navigate('goals') }
  ];
  return el('div', { class:'quick-tiles mb-3 stagger' }, tiles.map(t => el('button', {
    class:'quick-tile', type:'button', onclick: t.go, title: t.t
  }, [
    el('span', { class:'quick-tile-ico', style:`background:${t.g}`, text:t.ic }),
    el('span', { class:'quick-tile-body' }, [
      el('b', { text:t.t }),
      el('small', { text:t.d })
    ])
  ])));
}

/* ============ جدول امتیاز مدرسه (در خانه) ============ */

function renderSchoolBoardCard(rows) {
  const meRow = rows.filter(r => r.isMe)[0];
  const myRank = meRow ? rows.indexOf(meRow) + 1 : 0;
  const top = rows.slice(0, 5);
  const medal = i => i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : toPersianDigits(i + 1);

  return el('section', { class:'card school-board mb-3 anim-fade-up' }, [
    el('div', { class:'sb-head' }, [
      el('div', { class:'sb-head-text' }, [
        el('div', { class:'card-title', style:'margin:0' }, [
          el('div', { class:'card-title-icon', text:'🏆' }),
          el('span', { text:'جدول امتیاز مدرسه' })
        ]),
        el('div', { class:'sb-sub', text:'فقط دانش‌آموزان مدرسهٔ خودت — با درس و آزمون بالاتر برو.' })
      ]),
      meRow ? el('div', { class:'sb-me', title:'رتبهٔ تو در مدرسه' }, [
        el('span', { text:'رتبهٔ تو' }),
        el('b', { text: toPersianDigits(myRank) })
      ]) : null
    ]),
    el('div', { class:'sb-list' }, top.map((r, i) => el('div', { class:'sb-row' + (r.isMe ? ' is-me' : '') }, [
      el('span', { class:'sb-rank' + (i < 3 ? ' top' : ''), text: medal(i) }),
      avatarNode(r.avatar, 'avatar-sm'),
      el('span', { class:'sb-name' }, [
        el('b', { text: r.name }),
        r.isMe ? el('span', { class:'sb-you', text:'تو' }) : null
      ]),
      el('span', { class:'sb-xp', text: formatNum(r.xp) + ' XP' })
    ]))),
    el('div', { class:'sb-foot' }, [
      el('span', { class:'sb-note', text: meRow && myRank > 5 ? 'تو در رتبهٔ ' + toPersianDigits(myRank) + ' از ' + toPersianDigits(rows.length) + ' هستی.' : 'با هر درس و آزمون، بالاتر برو!' }),
      el('button', { class:'btn btn-outline btn-sm', type:'button', onclick: () => navigate('achievements'), text:'جدول کامل ←' })
    ])
  ]);
}

/* ============ ماموریت‌های روزانه ============ */

function missionGo(id) {
  const p = State.activeProfile;
  if (id === 'lesson') {
    const next = findNextLesson(p.id);
    if (next) openLesson(next.lesson.id);
    else navigate('learn');
    return;
  }
  if (id === 'money') { navigate('finance'); return; }
  if (id === 'game') { navigate('games'); return; }
  navigate('learn');
}

function dailyMissionList(p) {
  const today = Gamification.todayKey();
  const loggedMoneyToday = Finance.forProfile(p.id)
    .some(t => Gamification.dayKeyOf(t.createdAt || t.date) === today);
  return [
    { id:'lesson', icon:'📚', title:'یک درس را کامل کن', hint:'هر درس چند دقیقه بیشتر نیست.', xp:20,
      done: Gamification.didToday(p.id, 'lesson_complete_') },
    { id:'quiz', icon:'🧠', title:'یک آزمون بده', hint:'با ۷۰٪ یا بیشتر قبول می‌شوی.', xp:15,
      done: Gamification.didToday(p.id, 'lesson_pass_') },
    { id:'money', icon:'💰', title:'یک خرج یا درآمد ثبت کن', hint:'همین یک ثبت کوچک کافی است.', xp:10,
      done: loggedMoneyToday },
    { id:'game', icon:'🎮', title:'یک بازی انجام بده', hint:'دنیای بازی مونیو؛ شش شبیه‌سازی مالی.', xp:15,
      done: Gamification.didToday(p.id, 'game_') }
  ].map(m => Object.assign(m, {
    claimed: State.xpLog.some(x => x.eventKey === 'mission_' + m.id + '_' + today)
  }));
}

function renderMissions(p) {
  const card = el('div', { class:'card missions mb-3' });

  const build = () => {
    clear(card);
    const list = dailyMissionList(p);
    const doneCount = list.filter(m => m.done).length;
    const allDone = doneCount === list.length;
    const today = Gamification.todayKey();
    const bonusKey = 'mission_all_' + today;
    const bonusClaimed = State.xpLog.some(x => x.eventKey === bonusKey);

    card.appendChild(el('div', { class:'missions-head' }, [
      el('div', { class:'missions-head-text' }, [
        el('div', { class:'card-title', style:'margin:0' }, [
          el('div', { class:'card-title-icon', text:'🎯' }),
          el('span', { text:'ماموریت‌های امروز' })
        ]),
        el('div', { class:'missions-note', text:'هر روز تازه می‌شوند؛ همین امروز انجامشان بده!' })
      ]),
      el('div', { class:'missions-count' + (allDone ? ' all' : '') }, [
        el('b', { text: toPersianDigits(doneCount) }),
        el('span', { text:' از ' + toPersianDigits(list.length) })
      ])
    ]));

    const wrap = el('div', { class:'mission-list' });
    list.forEach(m => {
      let action;
      if (m.done && !m.claimed) {
        action = el('button', { class:'mission-btn claim', type:'button', onclick: async () => {
          const ok = await Gamification.award(p.id, 'mission_' + m.id + '_' + today, m.xp, 'ماموریت روزانه: ' + m.title);
          if (ok) { toast('🎁 +' + toPersianDigits(m.xp) + ' XP گرفتی!', 'success'); confetti(); }
          build();
        } }, [ el('span', { text:'دریافت ' + toPersianDigits(m.xp) + ' XP' }) ]);
      } else if (m.done) {
        action = el('span', { class:'mission-done', text:'✓ دریافت شد' });
      } else {
        action = el('button', { class:'mission-btn go', type:'button', onclick: () => missionGo(m.id) }, [
          el('span', { text:'انجام بده' }),
          el('span', { class:'mission-go-arrow', text:'←' })
        ]);
      }
      wrap.appendChild(el('div', {
        class:'mission-row' + (m.done ? ' is-done' : '') + (m.done && !m.claimed ? ' is-ready' : '')
      }, [
        el('span', { class:'mission-ico', text:m.icon }),
        el('span', { class:'mission-txt' }, [
          el('b', { text:m.title }),
          el('small', { text: m.done ? 'آفرین! انجام شد.' : m.hint })
        ]),
        action
      ]));
    });
    card.appendChild(wrap);

    if (allDone) {
      const bonus = el('div', { class:'mission-bonus' + (bonusClaimed ? ' claimed' : '') }, [
        el('span', { class:'mission-bonus-ico', text:'🎁' }),
        el('span', { class:'mission-bonus-txt' }, [
          el('b', { text: bonusClaimed ? 'جایزهٔ امروز را گرفتی!' : 'همهٔ ماموریت‌های امروز انجام شد!' }),
          el('small', { text: bonusClaimed ? 'فردا برگرد و زنجیره‌ات را نگه دار 🔥' : 'جایزهٔ روز کامل: +۲۵ XP' })
        ])
      ]);
      if (!bonusClaimed) {
        bonus.appendChild(el('button', { class:'mission-btn claim', type:'button', onclick: async () => {
          const ok = await Gamification.award(p.id, bonusKey, 25, 'جایزهٔ ماموریت‌های کامل روز');
          if (ok) { toast('🏆 عالی بود! +۲۵ XP جایزه گرفتی', 'success'); confetti(); }
          build();
        } }, [ el('span', { text:'دریافت جایزه' }) ]));
      }
      card.appendChild(bonus);
    }
  };

  build();
  return card;
}

/* ============ مسیر یادگیری (ادغام «ادامه» و «پیشنهاد بعدی») ============ */

function renderLearningPath(p, lastLesson) {
  const completion = Progress.completionPercent(p.id);
  const done = Progress.completedLessons(p.id);
  const total = CURRICULUM.reduce((s, c) => s + c.lessons.length, 0);
  const next = findNextLesson(p.id);

  const nextBox = next
    ? el('div', { class:'path-next' }, [
        el('span', { class:'path-next-ico', text: next.chapter.icon || '📘' }),
        el('div', { class:'path-next-txt' }, [
          el('div', { class:'path-next-kicker', text: next.chapter.title }),
          el('b', { text: next.lesson.title })
        ]),
        el('button', { class:'btn btn-primary btn-sm', onclick: () => openLesson(next.lesson.id), text:'ادامه ▶' })
      ])
    : el('div', { class:'path-next path-finish' }, [
        el('span', { class:'path-next-ico', text:'🏆' }),
        el('div', { class:'path-next-txt' }, [
          el('b', { text:'همهٔ درس‌ها را تمام کردی!' }),
          el('small', { text:'برو سراغ بازی‌ها و آزمون‌های تازه.' })
        ])
      ]);

  return el('div', { class:'card path-card mb-3' }, [
    el('div', { class:'card-title' }, [
      el('div', { class:'card-title-icon', text:'🗺️' }),
      el('span', { text:'مسیر یادگیری من' })
    ]),
    nextBox,
    el('div', { class:'path-progress' }, [
      el('div', { class:'path-progress-top' }, [
        el('span', { text:'پیشرفت دوره' }),
        el('b', { text: toPersianDigits(completion) + '٪ • ' + toPersianDigits(done) + ' از ' + toPersianDigits(total) + ' درس' })
      ]),
      el('div', { class:'progress' }, [ el('div', { class:'progress-fill', style:`width:${completion}%` }) ])
    ]),
    lastLesson ? el('button', { class:'btn btn-outline btn-sm path-review', onclick: () => openLesson(lastLesson.lesson.id), text:'🔁 مرور آخرین درس' }) : null
  ]);
}

function findNextLesson(pid) {
  for (const ch of CURRICULUM) {
    if (Curriculum.isChapterLocked(ch, State.activeProfile?.age || 0)) continue;
    for (const l of ch.lessons) {
      if (!State.progress[pid + '_' + l.id + '_completed'] && Curriculum.isLessonUnlocked(l.id, pid)) {
        return { chapter: ch, lesson: l };
      }
    }
  }
  return null;
}

function renderWelcome(root) {
  /* تعداد فصل و درس از خود برنامهٔ درسی خوانده می‌شود تا با فصل‌های تازهٔ پنل مدیریت هم‌خوان بماند. */
  const chCount = CURRICULUM.length;
  const lsCount = CURRICULUM.reduce((s, c) => s + c.lessons.length, 0);
  const countLabel = toPersianDigits(chCount) + ' فصل، ' + toPersianDigits(lsCount) + ' درس';
  const features = [
    { icon:'📚', grad:'var(--grad-primary)', t:countLabel, d:'از «پول از کجا اومده؟» تا ساخت پرتفوی؛ درس‌های کوتاه و دوستانه با ویدیو و آزمون پایان هر درس.' },
    { icon:'🎮', grad:'var(--grad-warm)', t:'دنیای بازی مونیو', d:'شش شبیه‌سازی مالی: خرید هوشمندانه، کسب‌وکار، هدف پس‌انداز، زندگی مستقل، سرمایه‌گذاری و مدیریت شهر.' },
    { icon:'💰', grad:'var(--grad-success)', t:'مدیریت پول من', d:'درآمد و هزینه‌ات را ثبت کن و با نمودارهای رنگی ببین پولت کجا می‌رود.' },
    { icon:'🎯', grad:'var(--grad-info)', t:'اهداف پس‌انداز', d:'برای آرزوهایت هدف بگذار و قدم‌به‌قدم به آن‌ها برس.' },
    { icon:'🏆', grad:'var(--grad-achievement)', t:'امتیاز و گواهی', d:'XP جمع کن، نشان بگیر و در پایان هر فصل گواهی دریافت کن.' },
    { icon:'🔒', grad:'var(--grad-primary)', t:'یادگیری ایمن', d:'محتوای مناسب سن ۸ تا ۱۸ سال، همراه با مربی و نشان‌ها.' }
  ];
  const landing = el('div', { class:'landing anim-scale-in' }, [
    el('section', { class:'landing-hero' }, [
      logoImg(el('div', { class:'landing-logo' }), '💰'),
      el('h1', { class:'landing-title' }, [ 'سواد مالی را با ', el('span', { text:'مونیو' }), ' یاد بگیر!' ]),
      el('p', { class:'landing-sub', text:'پلتفرم آموزش سواد مالی برای کودکان و نوجوانان ۸ تا ۱۸ سال. با درس‌های جذاب، بازی‌های تعاملی و ابزارهای مدیریت پول، یاد بگیرید چگونه هوشمندانه خرج کنید و پس‌انداز کنید.' }),
      el('div', { class:'landing-cta' }, [
        el('button', { class:'btn btn-light btn-lg', onclick: showAuthModal, text:'🚀 شروع کن؛ ساخت پروفایل' })
      ]),
      el('div', { class:'landing-pills' }, [
        el('span', { class:'pill', text:'📚 ' + toPersianDigits(chCount) + ' فصل • ' + toPersianDigits(lsCount) + ' درس' }),
        el('span', { class:'pill', text:'🎮 ۶ بازی' }),
        el('span', { class:'pill', text:'🏅 نشان و گواهی' }),
        el('span', { class:'pill', text:'🧒 مناسب ۸ تا ۱۸ سال' })
      ])
    ]),
    el('div', { class:'feature-grid stagger' }, features.map(f => el('div', { class:'feature' }, [
      el('div', { class:'feature-icon', style:'background:' + f.grad, text:f.icon }),
      el('h3', { text:f.t }),
      el('p', { text:f.d })
    ])))
  ]);
  root.appendChild(landing);
}

/* ============ LEARN ============ */
async function renderLearn(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }

  const completion = Progress.completionPercent(p.id);
  const completedLessons = Progress.completedLessons(p.id);
  const totalLessons = CURRICULUM.reduce((s,c) => s + c.lessons.length, 0);

  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'flex-between flex-gap' }, [
      el('div', {}, [
        el('div', { class:'card-title', style:'margin-bottom:8px' }, [
          el('div', { class:'card-title-icon', text:'📚' }),
          el('span', { text:'دوره سواد مالی' })
        ]),
        el('div', { class:'text-sm text-muted', text:`${toPersianDigits(completedLessons)} از ${toPersianDigits(totalLessons)} درس تکمیل شده` })
      ]),
      el('div', { style:'text-align:center' }, [
        el('div', { style:'font-size:32px;font-weight:900;background:var(--grad-primary);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent', text: toPersianDigits(completion) + '٪' })
      ])
    ]),
    el('div', { class:'progress progress-lg mt-2' }, [
      el('div', { class:'progress-fill', style:`width:${completion}%` })
    ])
  ]));

  /* محدودیت فصل‌ها از طرف مدیر مدرسه، اگر برای کلاس دانش‌آموز تعیین شده باشد */
  const allowed = Curriculum.classChapters();
  if (allowed) {
    const titles = allowed.map(id => {
      const ch = CURRICULUM.filter(c => c.id === id)[0];
      return ch ? ch.title : id;
    });
    root.appendChild(el('div', { class:'card mb-3' }, [
      el('div', { class:'text-sm text-muted', text:'🏫 دسترسی کلاس شما از طرف مدرسه: ' + (titles.length ? titles.join('، ') : '—') })
    ]));
  }

  CURRICULUM.forEach((ch, ci) => {
    const locked = Curriculum.isChapterLocked(ch, p.age);
    const color = THEME_COLORS[ch.color] || THEME_COLORS.primary;
    const block = el('div', { class:'chapter-block' + (locked ? ' locked' : '') });
    const head = el('div', { class:'chapter-head' }, [
      el('div', { class:'chapter-title' }, [
        el('div', { class:'chapter-num', style: locked ? '' : `background:linear-gradient(135deg, ${color}, ${color}dd)`, text: toPersianDigits(ci + 1) }),
        el('div', { style:'min-width:0;flex:1' }, [
          el('div', { text: ch.icon + ' ' + ch.title }),
          el('div', { class:'text-sm text-muted', text: `${toPersianDigits(ch.lessons.length)} درس • ${Curriculum.ageRangeLabel(ch)}` })
        ])
      ]),
      el('div', { class:'chapter-meta' }, [
        locked ? el('span', { class:'badge badge-lock', text:'🔒 قفل' }) : null,
        el('span', { class:'chapter-chevron', text:'▼' })
      ])
    ]);
    const body = el('div', { class:'chapter-body' });
    head.onclick = () => { body.classList.toggle('open'); block.classList.toggle('open'); };
    if (locked) {
      body.appendChild(el('div', { class:'empty' }, [
        el('div', { class:'empty-icon', text:'🔒' }),
        el('div', { class:'empty-title', text:'این فصل قفل است' }),
        el('div', { class:'empty-text', text: Curriculum.chapterLockText(ch) })
      ]));
    } else {
      ch.lessons.forEach((l, li) => {
        const completed = State.progress[p.id + '_' + l.id + '_completed'];
        const passed = State.progress[p.id + '_' + l.id + '_passed'];
        const unlocked = Curriculum.isLessonUnlocked(l.id, p.id);
        body.appendChild(el('div', { class:'lesson-row' + (unlocked ? '' : ' locked') + (passed ? ' passed' : completed ? ' completed' : '') }, [
          el('div', { class:'lesson-num', text: toPersianDigits(li + 1) }),
          el('div', { class:'lesson-name' }, [
            el('div', { class:'lesson-name-text', text: l.title })
          ]),
          el('div', { class:'lesson-actions' }, [
            passed ? el('span', { class:'badge badge-success', text:'✅ قبول' }) : null,
            completed && !passed ? el('span', { class:'badge badge-info', text:'📖' }) : null,
            unlocked
              ? el('button', { class:'btn btn-outline btn-sm', onclick: () => openLesson(l.id), text: completed ? 'مرور' : 'شروع' })
              : el('span', { class:'badge badge-lock', text:'🔒' })
          ])
        ]));
      });
    }
    block.appendChild(head);
    block.appendChild(body);
    root.appendChild(block);
  });
}

function needLoginCard() {
  return el('div', { class:'card empty' }, [
    el('div', { class:'empty-icon', text:'👤' }),
    el('div', { class:'empty-title', text:'ورود لازم است' }),
    el('div', { class:'empty-text', text:'برای دسترسی به این بخش ابتدا پروفایل بسازید.' }),
    el('button', { class:'btn btn-primary mt-2', onclick: showAuthModal, text:'ایجاد پروفایل' })
  ]);
}

function openLesson(lessonId) {
  State.activeLessonId = lessonId;
  navigate('lesson');
}

/* ============ VIDEO ============ */
// ویدیوی هر درس از پوشهٔ videos/«فصل»/«قسمت»/video.mp4 خوانده می‌شود (مثلاً درس l2-3 ← videos/2/3/video.mp4)
const VIDEO_ROOT = 'videos';
const VIDEO_EXTS = ['mp4', 'webm', 'm4v'];

const VIDEO_FILE_RE = /\.(mp4|m4v|webm|ogv|ogg|mov)$/i;
let _videoManifest; // کش فایل videos/manifest.json (اختیاری)

function lessonVideoDir(lesson) {
  const m = /^l(\d+)-(\d+)$/.exec(lesson.id || '');
  return m ? `${VIDEO_ROOT}/${Number(m[1])}/${Number(m[2])}/` : null;
}

function naturalSort(a, b) { return a.localeCompare(b, 'fa', { numeric: true, sensitivity: 'base' }); }

/** فهرست فایل‌های ویدیوی پوشهٔ درس را از صفحهٔ فهرست پوشهٔ سرور (autoindex) می‌خواند */
async function listVideosFromDirectory(dir) {
  try {
    const res = await fetch(dir, { cache: 'no-store' });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (type && type.indexOf('html') < 0 && type.indexOf('text') < 0) return null;
    const html = await res.text();
    const base = new URL(dir, document.baseURI);
    const found = [];
    const re = /href\s*=\s*["']([^"'#?]+)["']/gi;
    let m;
    while ((m = re.exec(html))) {
      let url;
      try { url = new URL(m[1], base); } catch (e) { continue; }
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) continue;   // فقط فایل‌های همین پوشه
      const rest = url.pathname.slice(base.pathname.length);
      if (!rest || rest.indexOf('/') >= 0) continue;
      let name = rest;
      try { name = decodeURIComponent(rest); } catch (e) { /* بدون تغییر */ }
      if (VIDEO_FILE_RE.test(name)) found.push({ name, href: url.pathname });
    }
    return found.sort((x, y) => naturalSort(x.name, y.name)).map(x => x.href);
  } catch (e) { return null; }
}

/** بارگذاری videos/manifest.js با تگ script (روی file:// هم کار می‌کند) و در نبودش manifest.json */
function loadVideoManifest() {
  if (_videoManifest !== undefined) return Promise.resolve(_videoManifest);
  return new Promise(resolve => {
    if (window.MONIO_VIDEOS) { _videoManifest = window.MONIO_VIDEOS; return resolve(_videoManifest); }
    const sc = document.createElement('script');
    sc.src = `${VIDEO_ROOT}/manifest.js?ts=${Date.now()}`;
    sc.onload = () => { _videoManifest = window.MONIO_VIDEOS || null; resolve(_videoManifest); };
    sc.onerror = async () => {
      sc.remove();
      try {
        const res = await fetch(`${VIDEO_ROOT}/manifest.json`, { cache: 'no-store' });
        _videoManifest = res.ok ? await res.json() : null;
      } catch (e) { _videoManifest = null; }
      resolve(_videoManifest);
    };
    document.head.appendChild(sc);
  });
}

/** راه دوم: فایل فهرست videos/manifest.js (با ابزار tools/update-videos ساخته می‌شود) */
async function listVideosFromManifest(lesson) {
  const man = await loadVideoManifest();
  if (!man) return [];
  const m = /^l(\d+)-(\d+)$/.exec(lesson.id || '');
  if (!m) return [];
  const key = `${Number(m[1])}/${Number(m[2])}`;
  let list = man[key];
  if (!list) return [];
  if (!Array.isArray(list)) list = [list];
  return list.filter(n => typeof n === 'string' && VIDEO_FILE_RE.test(n))
    .map(n => `${VIDEO_ROOT}/${key}/${encodeURIComponent(n)}`);
}

/** آدرس‌های ممکن ویدیوی درس + توضیح وضعیت برای عیب‌یابی */
async function resolveLessonVideo(lesson) {
  const info = { sources: [], via: 'none', dir: lessonVideoDir(lesson), listingOk: false, names: [] };
  const nameOf = u => { try { return decodeURIComponent(u.split('/').pop()); } catch (e) { return u.split('/').pop(); } };
  if (lesson.video) { info.sources = [lesson.video]; info.via = 'manual'; info.names = [nameOf(lesson.video)]; return info; }   // آدرس دستی پنل ادمین
  const dir = info.dir;
  if (!dir) return info;
  const add = u => { if (u && info.sources.indexOf(u) < 0) info.sources.push(u); };
  const listed = await listVideosFromDirectory(dir);              // ۱) هر نامی که در پوشه باشد
  if (listed) {
    info.listingOk = true;
    listed.forEach(add);
    if (info.sources.length) { info.via = 'listing'; info.names = info.sources.map(nameOf); return info; }
  }
  (await listVideosFromManifest(lesson)).forEach(add);           // ۲) فهرست دستی (manifest.js)
  if (info.sources.length) { info.via = 'manifest'; info.names = info.sources.map(nameOf); return info; }
  if (!info.listingOk) VIDEO_EXTS.forEach(ext => add(`${dir}video.${ext}`));   // ۳) نام پیش‌فرض (مثلاً روی file://)
  return info;
}

/* ============ کنترل‌های سفارشی پخش‌کنندهٔ درس ============ */
const VP_ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.7v12.6L19.9 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.4" y="4.6" width="4.1" height="14.8" rx="1.4"/><rect x="13.5" y="4.6" width="4.1" height="14.8" rx="1.4"/></svg>',
  volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.4h3.4L12 5.6v12.8L7.4 14.6H4z"/><path d="M15.6 9.3a4.1 4.1 0 0 1 0 5.4M18.1 6.9a7.6 7.6 0 0 1 0 10.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.4h3.4L12 5.6v12.8L7.4 14.6H4z"/><path d="M16.2 9.7l4.3 4.6M20.5 9.7l-4.3 4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  expand: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
  shrink: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/></svg>'
};

/** ۲:۳۶ به شکل ۲:۳۶ با رقم فارسی */
function vpClock(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return toPersianDigits(m) + ':' + toPersianDigits(s < 10 ? '0' + s : s);
}

/** نوار پخش هم‌خانه با سایت: پلی وسط، نوار پایین با زمان/نوار پیشرفت/صدا/تمام‌صفحه */
function attachVideoControls(video, frame) {
  const mkBtn = (cls, label, html) => el('button', { class: 'vp-btn ' + cls, type: 'button', 'aria-label': label, html: html });
  const playBtn = mkBtn('vp-play', 'پخش', VP_ICONS.play);
  const muteBtn = mkBtn('vp-mute', 'صدا', VP_ICONS.volume);
  const fsBtn = mkBtn('vp-fs', 'تمام‌صفحه', VP_ICONS.expand);
  const time = el('span', { class: 'vp-time', text: vpClock(0) + ' / ' + vpClock(0) });
  const seek = el('input', { class: 'vp-seek', type: 'range', min: '0', max: '100', step: '0.01', value: '0', 'aria-label': 'زمان پخش' });
  const big = el('button', { class: 'vp-big', type: 'button', 'aria-label': 'پخش ویدیو', html: VP_ICONS.play });
  const bar = el('div', { class: 'vp-bar' }, [playBtn, time, seek, muteBtn, fsBtn]);
  const ui = el('div', { class: 'vp-ui' }, [big, bar]);

  const sync = () => {
    const dur = isFinite(video.duration) ? video.duration : 0;
    const pct = dur ? Math.min(100, (video.currentTime / dur) * 100) : 0;
    seek.value = String(pct);
    seek.style.setProperty('--p', pct.toFixed(2) + '%');
    time.textContent = vpClock(video.currentTime) + ' / ' + vpClock(dur);
    const playing = !video.paused && !video.ended;
    frame.classList.toggle('vp-playing', playing);
    playBtn.innerHTML = playing ? VP_ICONS.pause : VP_ICONS.play;
    playBtn.setAttribute('aria-label', playing ? 'توقف' : 'پخش');
    muteBtn.innerHTML = (video.muted || video.volume === 0) ? VP_ICONS.muted : VP_ICONS.volume;
    muteBtn.setAttribute('aria-label', (video.muted || video.volume === 0) ? 'باصدا کن' : 'بی‌صدا کن');
    fsBtn.innerHTML = document.fullscreenElement ? VP_ICONS.shrink : VP_ICONS.expand;
  };

  const toggle = () => {
    if (video.paused || video.ended) {
      const pr = video.play();
      if (pr && pr.catch) pr.catch(() => {});
    } else { video.pause(); }
  };

  /* با فوکوس روی دکمه‌ها: چپ/راست = ۵ ثانیه جابه‌جایی (فاصله و اینتر خود دکمه را می‌زنند) */
  ui.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const dur = isFinite(video.duration) ? video.duration : 0;
    const next = video.currentTime + (e.key === 'ArrowRight' ? 5 : -5);
    video.currentTime = Math.max(0, dur ? Math.min(dur, next) : next);
    sync();
  });

  video.addEventListener('click', toggle);
  video.addEventListener('dblclick', () => fsBtn.click());
  big.addEventListener('click', toggle);
  playBtn.addEventListener('click', toggle);
  seek.addEventListener('input', () => {
    const dur = isFinite(video.duration) ? video.duration : 0;
    if (dur) video.currentTime = (Number(seek.value) / 100) * dur;
  });
  muteBtn.addEventListener('click', () => { video.muted = !video.muted; sync(); });
  fsBtn.addEventListener('click', () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (frame.requestFullscreen) frame.requestFullscreen();
    } catch (e) {}
  });
  ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange', 'volumechange', 'waiting', 'playing', 'seeked', 'emptied'].forEach(ev => video.addEventListener(ev, sync));
  document.addEventListener('fullscreenchange', sync);
  sync();
  return ui;
}

/** پخش‌کنندهٔ بدون دکمهٔ دانلود، منوی راست‌کلیک، تصویر در تصویر و ارسال به صفحهٔ دیگر */
function createProtectedVideo(sources, onReady, onFail) {
  const v = document.createElement('video');
  v.controls = false;
  v.preload = 'metadata';
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('controlsList', 'nodownload noremoteplayback');
  v.setAttribute('disablePictureInPicture', '');
  v.setAttribute('disableRemotePlayback', '');
  v.disablePictureInPicture = true;
  v.draggable = false;
  v.addEventListener('contextmenu', e => e.preventDefault());
  v.addEventListener('dragstart', e => e.preventDefault());
  sources.forEach((src, i) => {
    const s = document.createElement('source');
    s.src = src;
    const clean = decodeURIComponent(src.split('?')[0]);
    if (/\.(mp4|m4v)$/i.test(clean)) s.type = 'video/mp4';
    else if (/\.webm$/i.test(clean)) s.type = 'video/webm';
    else if (/\.(ogv|ogg)$/i.test(clean)) s.type = 'video/ogg';
    if (i === sources.length - 1) s.addEventListener('error', () => onFail && onFail());
    v.appendChild(s);
  });
  v.addEventListener('loadedmetadata', () => onReady && onReady());
  return v;
}

function createVideoPlaceholder(lesson) {
  // دکمهٔ پلی دقیقاً وسط قاب؛ مثلث با SVG ترسیم می‌شود تا هیچ انحراف فونتی نداشته باشد
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const tri = document.createElementNS(ns, 'path');
  tri.setAttribute('d', 'M8 5.7v12.6L19.9 12z');
  svg.appendChild(tri);
  const playBtn = el('button', {
    class:'video-play', type:'button', 'aria-label':'پخش ویدیوی درس',
    onclick: () => toast('ویدیو درس به زودی')
  });
  playBtn.appendChild(svg);
  return el('div', { class:'video-frame is-empty' }, [
    el('img', { class:'video-mascot', src:'assets/mascot/monio-happy.png', alt:'', 'aria-hidden':'true', loading:'lazy' }),
    el('span', { class:'video-badge', text:'🎬 ویدیو آموزشی' }),
    playBtn,
    el('div', { class:'video-caption' }, [
      el('div', { class:'video-caption-title', text: lesson.title }),
      el('div', { class:'video-caption-sub', text:'ویدیو درس به زودی' }),
      el('div', { class:'video-diag', hidden:'' })
    ])
  ]);
}

/** قاب ویدیو: اول قاب «به‌زودی»؛ اگر فایل ویدیو پیدا و بارگذاری شد، جایگزین می‌شود */
function createLessonVideoBlock(lesson) {
  const holder = el('div', { class:'video-holder' });
  const placeholder = createVideoPlaceholder(lesson);
  holder.appendChild(placeholder);
  const diag = placeholder.querySelector('.video-diag');
  const sub = placeholder.querySelector('.video-caption-sub');
  const say = (msg, hideSub) => { if (!diag) return; diag.textContent = msg; diag.hidden = false; if (hideSub && sub) sub.style.display = 'none'; };

  resolveLessonVideo(lesson).then(info => {
    if (!holder.isConnected) return;
    const dirTxt = info.dir || '';
    if (!info.sources.length) {
      if (info.listingOk) say('ویدیو درس به زودی', true);
      return;
    }
    const frame = el('div', { class:'video-frame has-video', style:'display:none' });
    const player = createProtectedVideo(info.sources, () => {
      // قاب دقیقاً هم‌اندازهٔ نسبت واقعی ویدیو می‌شود (بدون نوار مشکی اضافه)
      if (player.videoWidth && player.videoHeight) {
        frame.style.setProperty('--vr', (player.videoWidth / player.videoHeight).toFixed(4));
      }
      placeholder.style.display = 'none';
      frame.style.display = '';
    }, () => {
      frame.remove();
      if (info.names.length) {
        say(`فایل «${info.names[0]}» پیدا شد، ولی مرورگر نمی‌تواند آن را پخش کند. ویدیو را با فرمت MP4 (کدک H.264 و صدای AAC) دوباره ذخیره کنید.`, true);
      } else if (!info.listingOk) {
        say('ویدیو درس به زودی', true);
      }
    });
    const stage = el('div', { class: 'vp-stage' }, [player, attachVideoControls(player, frame)]);
    frame.appendChild(stage);
    holder.appendChild(frame);
  });
  return holder;
}

/* ============ LESSON ============ */
async function renderLesson(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  const data = Curriculum.getLesson(State.activeLessonId);
  if (!data) { root.appendChild(el('div', { class:'empty', text:'درس یافت نشد' })); return; }
  const { chapter, lesson } = data;
  /* فصل‌های بالاتر از سن کاربر در دسترس نیستند */
  if (Curriculum.isChapterLocked(chapter, p.age)) {
    root.appendChild(el('button', { class:'btn btn-outline btn-sm mb-2', onclick: () => navigate('learn'), text:'→ بازگشت به فهرست' }));
    root.appendChild(el('div', { class:'card empty' }, [
      el('div', { class:'empty-icon', text:'🔒' }),
      el('div', { class:'empty-title', text:'این فصل برای شما باز نیست' }),
      el('div', { class:'empty-text', text:`${chapter.icon} ${chapter.title} — ${Curriculum.chapterLockText(chapter)}` })
    ]));
    return;
  }
  const completed = State.progress[p.id + '_' + lesson.id + '_completed'];
  const passed = State.progress[p.id + '_' + lesson.id + '_passed'];

  root.appendChild(el('button', { class:'btn btn-outline btn-sm mb-2', onclick: () => navigate('learn'), text:'→ بازگشت به فهرست' }));

  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'flex-between flex-gap' }, [
      el('div', {}, [
        el('div', { class:'text-sm text-muted', text: chapter.icon + ' ' + chapter.title }),
        el('h2', { style:'margin:8px 0;font-size:20px', text: lesson.title })
      ]),
      el('div', { class:'flex-gap' }, [
        passed ? el('span', { class:'badge badge-success', text:'✅ قبول شده' }) : null,
        completed ? el('span', { class:'badge badge-info', text:'📖 مطالعه شده' }) : null
      ])
    ])
  ]));

  /* ویدیو: اگر برای درس آدرس ویدیو (lesson.video) ثبت شده باشد نمایش داده می‌شود */
  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [
      el('div', { class:'card-title-icon', text:'🎬' }),
      el('span', { text:'ویدیو آموزشی' })
    ]),
    createLessonVideoBlock(lesson)
  ]));

  root.appendChild(el('div', { class:'card mb-3' }, [
    el('div', { class:'card-title' }, [
      el('div', { class:'card-title-icon', text:'📝' }),
      el('span', { text:'خلاصهٔ درس' })
    ]),
    el('p', { style:'line-height:2.2;font-size:14.5px;text-align:justify', text: lesson.content })
  ]));

  root.appendChild(renderQuizBlock(lesson, p));

  if (!completed) {
    root.appendChild(el('button', {
      class:'btn btn-success btn-block btn-lg mt-2',
      onclick: () => markLessonComplete(lesson.id),
      text:'✅ تکمیل درس (+۳۰ XP)'
    }));
  } else if (!passed && QuizBank.get(lesson.id).length) {
    root.appendChild(el('div', { class:'card text-center mt-2' }, [
      el('div', { text:'⚠️ برای باز شدن درس بعدی باید در آزمون قبول شوی (حداقل ۷۰٪).' })
    ]));
  }
}

function renderQuizBlock(lesson, p) {
  const wrap = el('div', { class:'card mb-3' });
  wrap.appendChild(el('div', { class:'flex-between flex-gap', style:'margin-bottom:10px' }, [
    el('div', { class:'card-title', style:'margin:0' }, [
      el('div', { class:'card-title-icon', text:'📋' }),
      el('span', { text:'آزمون پایان درس' })
    ])
  ]));

  /* آزمون خالی: سؤالات فقط از طریق کد (DEFAULT_QUIZ) تعیین می‌شوند */
  if (!QuizBank.get(lesson.id).length) {
    wrap.appendChild(el('div', { class:'empty' }, [
      el('div', { class:'empty-icon', text:'📝' }),
      el('div', { class:'empty-title', text:'هنوز سؤالی برای این آزمون ثبت نشده' }),
      el('div', { class:'empty-text', text:'سؤالات این درس هنوز تعیین نشده‌اند.' })
    ]));
    return wrap;
  }

  const attempts = State.quizHistory.filter(q => q.profileId === p.id && q.lessonId === lesson.id).length;
  const maxAttempts = 10;
  if (attempts >= maxAttempts) {
    wrap.appendChild(el('div', { class:'text-muted', text:'شما به حداکثر تعداد تلاش رسیده‌اید.' }));
    return wrap;
  }

  const questions = Quiz.getQuestions(lesson.id);
  const answers = new Array(questions.length).fill(null);
  const questionBox = el('div');
  const feedbackBox = el('div');
  const progressBox = el('div', { class:'flex-gap mb-2' });
  const submitBtn = el('button', { class:'btn btn-primary btn-block mt-2', text:'ثبت پاسخ‌ها' });

  function renderProgress() {
    clear(progressBox);
    questions.forEach((_, i) => {
      progressBox.appendChild(el('div', {
        style: `width:32px;height:6px;border-radius:3px;background:${answers[i]!==null?'var(--info)':'var(--border)'};transition:background .2s`
      }));
    });
  }
  function q_(i) { return questions[i]; }

  function renderQuestion(i) {
    clear(questionBox);
    questionBox.appendChild(el('div', { style:'font-size:12px;color:var(--text-muted);margin-bottom:6px', text: `سؤال ${toPersianDigits(i+1)} از ${toPersianDigits(questions.length)}` }));
    const q = q_(i);
    questionBox.appendChild(el('div', { style:'font-weight:800;font-size:15px;margin-bottom:14px;line-height:1.8', text: q.q }));
    if (q.type === 'mcq') {
      q.options.forEach((opt, oi) => {
        questionBox.appendChild(el('div', {
          class: 'quiz-option' + (answers[i] === oi ? ' selected' : ''),
          onclick: () => { answers[i] = oi; renderQuestion(i); renderProgress(); }
        }, [
          el('div', { class:'quiz-radio' }),
          el('span', { text: opt })
        ]));
      });
    } else if (q.type === 'tf') {
      [true, false].forEach(val => {
        questionBox.appendChild(el('div', {
          class: 'quiz-option' + (answers[i] === val ? ' selected' : ''),
          onclick: () => { answers[i] = val; renderQuestion(i); renderProgress(); }
        }, [
          el('div', { class:'quiz-radio' }),
          el('span', { text: val ? '✓ درست' : '✕ غلط' })
        ]));
      });
    }
    const nav = el('div', { class:'flex-between mt-2' });
    nav.appendChild(el('button', {
      class:'btn btn-outline btn-sm',
      disabled: i === 0,
      onclick: () => renderQuestion(i - 1),
      text:'← قبلی'
    }));
    if (i < questions.length - 1) {
      nav.appendChild(el('button', {
        class:'btn btn-outline btn-sm',
        onclick: () => renderQuestion(i + 1),
        text:'بعدی →'
      }));
    }
    questionBox.appendChild(nav);
  }
  renderProgress();
  renderQuestion(0);

  submitBtn.onclick = async () => {
    if (answers.some(a => a === null)) { toast('لطفاً به همه سؤالات پاسخ دهید', 'warn'); return; }
    clear(feedbackBox);
    const result = Quiz.grade(questions, answers);
    questions.forEach((q, i) => {
      const isCorrect = answers[i] === q.correct;
      feedbackBox.appendChild(el('div', { class:'card mt-2', style:`border-right:4px solid ${isCorrect?'var(--success)':'#B91C1C'};background:var(--bg-alt)` }, [
        el('div', { style:'font-weight:700;margin-bottom:6px', text: (isCorrect ? '✅ ' : '❌ ') + q.q }),
        el('div', { class:'text-sm', text:'پاسخ صحیح: ' + (q.type === 'tf' ? (q.correct ? 'درست' : 'غلط') : q.options[q.correct]) }),
        el('div', { class:'text-sm text-muted mt-1', text:'💡 ' + q.explain })
      ]));
    });
    feedbackBox.appendChild(el('div', { class:'card mt-2 text-center', style:'background:var(--bg-alt)' }, [
      el('div', { style:'font-size:36px;font-weight:900;background:var(--grad-primary);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent', text: toPersianDigits(result.percent) + '٪' }),
      el('div', { style:'font-weight:700;margin-top:6px', text: result.passed ? '🎉 قبول شدید!' : '😔 قبول نشدید. دوباره تلاش کنید.' }),
      el('div', { class:'text-sm text-muted mt-1', text: `${toPersianDigits(result.correct)} از ${toPersianDigits(result.total)} پاسخ صحیح` })
    ]));

    await Storage.put('quizHistory', {
      id: 'q_' + Date.now(), profileId: p.id, lessonId: lesson.id,
      percent: result.percent, passed: result.passed,
      at: new Date().toISOString(), attempt: attempts + 1
    });
    State.quizHistory.push({ profileId: p.id, lessonId: lesson.id, percent: result.percent, passed: result.passed, at: new Date().toISOString(), attempt: attempts + 1 });
    if (typeof Comm !== 'undefined') {
      Comm.log('monio.quiz', { lessonId: lesson.id, percent: result.percent, passed: result.passed });
    }

    if (result.passed) {
      await Progress.markPassed(p.id, lesson.id, result.percent);
      await Progress.markCompleted(p.id, lesson.id);
      await Gamification.award(p.id, 'lesson_pass_' + lesson.id, 50, 'قبولی در آزمون ' + lesson.title);
      await Gamification.award(p.id, 'lesson_complete_' + lesson.id, 30, 'تکمیل درس ' + lesson.title);
      await Gamification.awardBadge(p.id, 'quiz_' + lesson.id, 'نشان آزمون: ' + lesson.title);
      const streak = Gamification.streak(p.id);
      if (streak >= 3) await Gamification.awardBadge(p.id, 'streak_3', 'استریک ۳ روزه');
      if (streak >= 7) await Gamification.awardBadge(p.id, 'streak_7', 'استریک ۷ روزه');
      confetti();
      toast('🎉 تبریک! قبول شدید. درس بعدی باز شد.', 'success');
      setTimeout(() => navigate('lesson'), 1800);
    } else {
      toast('نمره کافی نبود. دوباره تلاش کنید.', 'warn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'تلاش مجدد...';
      setTimeout(() => navigate('lesson'), 2000);
    }
  };

  wrap.appendChild(progressBox);
  wrap.appendChild(questionBox);
  wrap.appendChild(submitBtn);
  wrap.appendChild(feedbackBox);
  return wrap;
}

async function markLessonComplete(lessonId) {
  const p = State.activeProfile;
  if (!p) return;
  await Progress.markCompleted(p.id, lessonId);
  await Gamification.award(p.id, 'lesson_complete_' + lessonId, 30, 'تکمیل درس');
  toast('درس تکمیل شد! +۳۰ XP', 'success');
  navigate('lesson');
}
