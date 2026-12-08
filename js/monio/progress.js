/* -*- coding: utf-8 -*-
 * monio/progress.js — مونیو | منطق پیشرفت درس‌ها، آزمون و سطح تجربه
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ 6. CURRICULUM HELPERS ============ */
const Curriculum = {
  getAll() { return CURRICULUM; },
  getChapter(id) { return CURRICULUM.find(c => c.id === id); },
  getLesson(lessonId) {
    for (const ch of CURRICULUM) {
      const l = ch.lessons.find(x => x.id === lessonId);
      if (l) return { chapter: ch, lesson: l };
    }
    return null;
  },
  /** برچسب بازهٔ سنی فصل: «مناسب ۸ تا ۱۰ سال» */
  ageRangeLabel(chapter) {
    return 'مناسب ' + toPersianDigits(chapter.ageMin) + ' تا ' + toPersianDigits(chapter.ageMax) + ' سال';
  },
  /** فصل‌های مجاز کلاس دانش‌آموز؛ null یعنی محدودیتی از طرف مدرسه نیست */
  classChapters() {
    try {
      if (!window.Comm || !Comm.sessionAccount) return null;
      const me = Comm.sessionAccount();
      if (!me || me.type !== 'student' || !me.classId) return null;
      const cls = (Comm.listClasses() || []).filter(c => c.id === me.classId)[0];
      if (!cls || !Array.isArray(cls.chapters) || !cls.chapters.length) return null;
      return cls.chapters;
    } catch (e) { return null; }
  },
  isClassRestricted() { return !!this.classChapters(); },
  isChapterAllowedByClass(chapter) {
    const ids = this.classChapters();
    return !ids || ids.indexOf(chapter.id) >= 0;
  },
  /** فصل برای کمتر از ageMin باز نمی‌شود؛ برای دانش‌آموزِ کلاس‌دار، تصمیم با مدیر مدرسه است */
  isAdminViewer() { return !!(window.Comm && Comm.sessionType && Comm.sessionType() === 'admin'); },
  isChapterLocked(chapter, age) {
    if (this.isAdminViewer()) return false;
    if (!this.isChapterAllowedByClass(chapter)) return true;
    if (this.isClassRestricted()) return false;
    return !age || age < chapter.ageMin;
  },
  /** دلیل قفل بودن فصل، برای نمایش به دانش‌آموز */
  chapterLockText(chapter) {
    if (!this.isChapterAllowedByClass(chapter)) return 'این فصل برای کلاس شما باز نشده است؛ دسترسی فصل‌ها را مدیر مدرسه تعیین می‌کند.';
    return this.ageRangeLabel(chapter) + '؛ برای دسترسی باید حداقل ' + toPersianDigits(chapter.ageMin) + ' سال داشته باشی.';
  },
  getLessonIndex(lessonId) {
    for (let ci = 0; ci < CURRICULUM.length; ci++) {
      const li = CURRICULUM[ci].lessons.findIndex(l => l.id === lessonId);
      if (li >= 0) return { chapterIndex: ci, lessonIndex: li };
    }
    return null;
  },
  /**
   * باز بودن یک درس:
   * - فصل باید از نظر سنی باز باشد؛
   * - اولین درس هر فصلِ باز، آزاد است (هر فصل از همان ابتدا در دسترس است)؛
   * - درس‌های بعدی با قبولی در آزمون درس قبلی (یا تکمیل آن در صورت نداشتن آزمون) باز می‌شوند.
   */
  isLessonUnlocked(lessonId, profileId) {
    const idx = this.getLessonIndex(lessonId);
    if (!idx) return false;
    if (this.isAdminViewer()) return true;      // ادمین: همهٔ درس‌ها بدون هیچ قفلی باز است
    const chapter = CURRICULUM[idx.chapterIndex];
    if (this.isChapterLocked(chapter, State.activeProfile?.age || 0)) return false;
    if (idx.lessonIndex === 0) return true;
    const prevId = chapter.lessons[idx.lessonIndex - 1].id;
    const prevPassed = !!State.progress[profileId + '_' + prevId + '_passed'];
    const prevCompleted = !!State.progress[profileId + '_' + prevId + '_completed'];
    /* اگر درسِ قبلی آزمونی نداشته باشد، تکمیلش کافی است */
    const prevHasQuiz = QuizBank.get(prevId).length > 0;
    return prevPassed || (prevCompleted && !prevHasQuiz);
  }
};

/* ============ 7. QUIZ BANK ============ */
/**
 * بانک سؤال هر درس. سؤالات فقط از راه کد تعیین می‌شوند؛ یعنی در
 * فایل monio/data.js داخل DEFAULT_QUIZ نوشته می‌شوند. برای عوض کردن
 * سؤال‌های یک درس، همان‌جا سؤال‌ها را ویرایش کن.
 */
const QuizBank = {
  get(lessonId) { return DEFAULT_QUIZ[lessonId] || []; }
};

/* موتور آزمون: سؤال‌گیری و نمره‌دهی */
const Quiz = {
  /** همهٔ سؤالات مؤثر درس، به صورت درهم‌ریخته */
  getQuestions(lessonId) {
    const bank = QuizBank.get(lessonId);
    return [...bank].sort(() => Math.random() - 0.5);
  },
  grade(questions, answers) {
    let correct = 0;
    questions.forEach((q, i) => { if (answers[i] === q.correct) correct++; });
    const percent = questions.length ? Math.round((correct / questions.length) * 100) : 0;
    return { correct, total: questions.length, percent, passed: percent >= 70 };
  }
};

/* ============ 8. PROGRESS TRACKING ============ */
const Progress = {
  key(pid, lid, s) { return pid + '_' + lid + '_' + s; },
  async markCompleted(pid, lid) {
    const k = this.key(pid, lid, 'completed');
    await Storage.put('progress', { id: k, profileId: pid, lessonId: lid, value: true, at: new Date().toISOString() });
    State.progress[k] = true;
  },
  async markPassed(pid, lid, score) {
    const k = this.key(pid, lid, 'passed');
    await Storage.put('progress', { id: k, profileId: pid, lessonId: lid, value: true, score, at: new Date().toISOString() });
    State.progress[k] = true;
  },
  async getProfileProgress(pid) {
    const all = await Storage.getAll('progress');
    const map = {};
    all.filter(p => p.profileId === pid).forEach(p => { map[p.id] = p.value; });
    return map;
  },
  completionPercent(pid) {
    const total = CURRICULUM.reduce((s, c) => s + c.lessons.length, 0);
    let done = 0;
    CURRICULUM.forEach(c => c.lessons.forEach(l => {
      if (State.progress[pid + '_' + l.id + '_completed']) done++;
    }));
    return total ? Math.round((done / total) * 100) : 0;
  },
  completedLessons(pid) {
    let n = 0;
    CURRICULUM.forEach(c => c.lessons.forEach(l => {
      if (State.progress[pid + '_' + l.id + '_completed']) n++;
    }));
    return n;
  },
  lastLesson(pid) {
    let last = null, lastTime = 0;
    Object.keys(State.progress).forEach(k => {
      if (k.startsWith(pid + '_') && k.endsWith('_completed')) {
        const rec = State.progress[k];
        if (rec && rec.at) {
          const t = new Date(rec.at).getTime();
          if (t > lastTime) { lastTime = t; last = k.replace(pid + '_', '').replace('_completed', ''); }
        }
      }
    });
    return last;
  }
};

/* ============ 9. GAMIFICATION ============ */
const XP = {
  LEVELS: [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000, 5000],
  levelFor(xp) {
    let lvl = 1;
    for (let i = 0; i < this.LEVELS.length; i++) if (xp >= this.LEVELS[i]) lvl = i + 1;
    return lvl;
  },
  nextLevelXp(xp) {
    for (const t of this.LEVELS) if (t > xp) return t;
    return this.LEVELS[this.LEVELS.length - 1] + 1500;
  },
  progressInLevel(xp) {
    const lvl = this.levelFor(xp);
    const prev = this.LEVELS[lvl - 1] || 0;
    const next = this.nextLevelXp(xp);
    return next > prev ? Math.round(((xp - prev) / (next - prev)) * 100) : 100;
  }
};

/** آیا با اضافه‌شدن این امتیاز، کاربر به سطح تازه‌ای می‌رسد؟ */
function newLevelIsHigher(beforeXp, afterXp) {
  return XP.levelFor(afterXp) > XP.levelFor(beforeXp);
}

/* تاریخ محلی — ماموریت‌های روزانه باید نیمه‌شبِ وقت تهران عوض شوند،
   نه با UTC (که ۳:۳۰ بامداد عوض می‌شود). */
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function localDayKey(d) {
  const x = d || new Date();
  return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate());
}
function dayKeyOf(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? String(iso).slice(0, 10) : localDayKey(d);
}

const Gamification = {
  async award(pid, eventKey, amount, reason) {
    const existing = State.xpLog.find(x => x.profileId === pid && x.eventKey === eventKey);
    if (existing) return false;
    const before = this.totalFor(pid);
    const entry = { id: 'xp_' + Date.now() + '_' + Math.random().toString(36).slice(2,6), profileId: pid, eventKey, amount, reason, at: new Date().toISOString() };
    await Storage.put('xpLog', entry);
    State.xpLog.push(entry);
    /* جشن گرفتن سطح تازه: بچه‌ها باید «بزرگ شدن» خودشان را ببینند */
    if (amount > 0 && newLevelIsHigher(before, before + amount)) {
      const lvl = XP.levelFor(before + amount);
      setTimeout(() => {
        if (typeof toast === 'function') toast('🎉 سطح ' + toPersianDigits(lvl) + ' باز شد! کارت عالیه!', 'success');
        if (typeof confetti === 'function') confetti();
      }, 320);
    }
    return true;
  },
  totalFor(pid) { return State.xpLog.filter(x => x.profileId === pid).reduce((s, x) => s + x.amount, 0); },
  /** کلید تاریخ امروز (به وقت محلی) برای ماموریت‌های روزانه */
  todayKey() { return localDayKey(new Date()); },
  /** کلید روز یک تاریخ ISO — برای مقایسهٔ «همین روز» */
  dayKeyOf(iso) { return dayKeyOf(iso); },
  /** رخدادهای امروز کاربر (XP و نشان‌ها) */
  todayLog(pid) {
    const today = this.todayKey();
    return State.xpLog.filter(x => x.profileId === pid && dayKeyOf(x.at) === today);
  },
  /** آیا امروز کاری از این نوع انجام شده؟ (پیشوند کلید رخداد) */
  didToday(pid, prefix) {
    return this.todayLog(pid).some(x => String(x.eventKey || '').startsWith(prefix));
  },
  /**
   * هفتهٔ جاری از شنبه تا جمعه (هفتهٔ ایرانی).
   * برای هر روز: برچسب حرف اول روز، فعال بودن و امروز بودن.
   */
  weekActivity(pid) {
    const labels = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']; // شنبه → جمعه
    const now = new Date();
    const satOffset = (now.getDay() + 1) % 7; // شنبه = ۰، یکشنبه = ۱ …
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - satOffset);
    const todayKey = this.todayKey();
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = localDayKey(d);
      days.push({
        key,
        label: labels[i],
        active: State.xpLog.some(x => x.profileId === pid && dayKeyOf(x.at) === key),
        today: key === todayKey,
        future: key > todayKey
      });
    }
    return days;
  },
  async awardBadge(pid, badge, reason) { return this.award(pid, 'badge_' + badge, 0, reason); },
  /** زنجیرهٔ روزهای پیوستهٔ فعال (به وقت محلی) */
  streak(pid) {
    const keys = new Set(State.xpLog.filter(x => x.profileId === pid).map(x => dayKeyOf(x.at)));
    keys.delete('');
    if (!keys.size) return 0;
    const d = new Date();
    // اگر امروز هنوز کاری نکرده، زنجیرهٔ دیروز هنوز زنده است.
    if (!keys.has(localDayKey(d))) d.setDate(d.getDate() - 1);
    let streak = 0;
    while (keys.has(localDayKey(d))) {
      streak++;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  },
  /**
   * دامنهٔ مدرسهٔ کاربر واردشده.
   * دانش‌آموز → هممدرسه‌ای‌هایش، مدیر مدرسه → دانش‌آموزان خودش،
   * معلم → دانش‌آموزان کلاس خودش. برای کاربر عادی null برمی‌گردد.
   */
  schoolScope() {
    try {
      if (!window.Comm || !Comm.sessionAccount) return null;
      const me = Comm.sessionAccount();
      if (!me) return null;
      if (me.type === 'student' && me.owner) {
        const owner = Comm.listAccounts().filter(a => a.username === me.owner)[0];
        return {
          title: (owner && owner.display) || me.ownerName || 'مدرسهٔ من',
          me: me.username,
          members: Comm.listOwnedAccounts(me.owner).filter(a => a.type === 'student')
        };
      }
      if (me.type === 'school') {
        return {
          title: me.display || me.username,
          me: null,
          members: Comm.listOwnedAccounts(me.username).filter(a => a.type === 'student')
        };
      }
      if (me.type === 'teacher' && me.owner) {
        const ids = {};
        Comm.listClasses(me.owner).forEach(c => { if (c.teacher === me.username) ids[c.id] = 1; });
        const kids = Comm.listAccounts().filter(a => a.type === 'student' && a.classId && ids[a.classId]);
        return { title: 'کلاس من', me: null, members: kids };
      }
    } catch (e) {}
    return null;
  },

  /**
   * جدول امتیاز محدود به مدرسه/کلاس خود کاربر (نه همهٔ کاربران).
   * اگر کاربر عضو مدرسه نباشد null برمی‌گردد تا جدول عمومی نمایش داده شود.
   */
  async schoolBoard(period = 'all') {
    const scope = this.schoolScope();
    if (!scope) return null;
    const now = Date.now();
    const cutoff = period === 'week' ? now - 7 * 86400000 : period === 'month' ? now - 30 * 86400000 : 0;
    const profiles = await Auth.getAll();
    const byAccount = {};
    profiles.forEach(p => { const k = String(p.account || '').toLowerCase(); if (k) byAccount[k] = p; });
    const active = State.activeProfile;
    if (active && scope.me) {
      /* پروفایل همین دانش‌آموز را به حسابش وصل می‌کنیم تا دفعهٔ بعد هم پیدا شود */
      if (!active.account) {
        active.account = scope.me;
        try { await Auth.update(active); } catch (e) {}
      }
      byAccount[String(scope.me).toLowerCase()] = active;
    }
    /* امتیاز فعالیت از رویدادهای همین برنامه (درس ۳۰ و قبولی آزمون ۵۰) تا
     * دانش‌آموزانی که هنوز XP محلی ندارند هم در جدول امتیاز داشته باشند */
    let activity = {};
    try {
      (window.Comm && Comm.events ? Comm.events() : []).forEach(e => {
        if (!e.account || !e.t) return;
        if (new Date(e.t).getTime() < cutoff) return;
        const k = String(e.account).toLowerCase();
        const cur = activity[k] || (activity[k] = 0);
        if (e.type === 'monio.lesson') activity[k] = cur + 30;
        else if (e.type === 'monio.quiz' && e.passed) activity[k] = cur + 50;
      });
    } catch (e) { activity = {}; }

    const rows = scope.members.map(a => {
      const key = String(a.username).toLowerCase();
      const p = byAccount[key];
      const xp = p ? State.xpLog.filter(x => x.profileId === p.id && new Date(x.at).getTime() >= cutoff)
        .reduce((s, x) => s + x.amount, 0) : 0;
      return {
        profileId: p ? p.id : 'acc:' + a.username,
        account: a.username,
        name: (p && p.name) || a.display || a.username,
        avatar: (p && p.avatar) || '🧒',
        xp: Math.max(xp, activity[key] || 0),
        isMe: !!(scope.me && a.username === scope.me)
      };
    });
    rows.sort((x, y) => y.xp - x.xp || String(x.name).localeCompare(String(y.name), 'fa'));
    return rows;
  },

  async leaderboard(pid, period = 'all') {
    const profiles = await Auth.getAll();
    const now = Date.now();
    const cutoff = period === 'week' ? now - 7*86400000 : period === 'month' ? now - 30*86400000 : 0;
    const rows = profiles.map(p => ({
      profileId: p.id, name: p.name, avatar: p.avatar,
      xp: State.xpLog.filter(x => x.profileId === p.id && new Date(x.at).getTime() >= cutoff).reduce((s,x) => s + x.amount, 0)
    }));
    rows.sort((a,b) => b.xp - a.xp);
    return rows;
  }
};
