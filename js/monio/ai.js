/* -*- coding: utf-8 -*-
 * monio/ai.js — مونیو | تحلیل‌گر هوشمند مالی (محلی)
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ 13b. مربی هوشمند مونیو (GapGPT — جدا از دستیار مالی بخش سرمایه) ============
 * این مدل «زبان» و «اطلاعات» کاملاً جدایی از دستیار مالی بخش سرمایه دارد:
 *   - کلید مخصوص خودش را از js/env.js می‌گیرد (GAPGPT_KEY_MONIO)
 *   - لحن کودک‌پسند و آموزشی دارد (نه تحلیل سرمایه‌گذاری)
 *   - فقط داده‌های خودِ بچه (درآمد، خرج، هدف‌ها، پیشرفت درسی) را می‌فرستد
 * تحلیل سریع و قانون‌محور بالا همچنان به‌صورت محلی کار می‌کند و اگر
 * اینترنت یا کلید در دسترس نباشد، پشتوانهٔ آفلاین محسوب می‌شود.
 */
const MonioCoach = AiTabs.create({
  which: 'monio',
  /* پاسخ‌ها با پایگاه دانش کودکان (کتابچه‌های آموزش مالی) و منبع واقعی */
  kid: true,
  age: function () { return State.activeProfile ? State.activeProfile.age : null; },
  instructions:
    'تو «مربی مونیو» هستی؛ دستیار هوشمند برنامهٔ آموزش مالی «مونیو» برای ' +
    'بچه‌ها و نوجوانان ۸ تا ۱۸ سال. 🌟\n' +
    'با زبان ساده، مهربان و کوتاه حرف بزن؛ جمله‌های کوتاه بنویس و در صورت ' +
    'نیاز از فهرست ساده و شکلک استفاده کن. لحن تو مثل یک معلم مهربان است، ' +
    'نه مثل یک کارگزار بورس.\n' +
    'به هیچ عنوان از نمادهای نشانه‌گذاری (مارک‌داون) استفاده نکن: نه «*» و «**»، ' +
    'نه «#»، نه «-» یا «---»، نه «`» و نه براکت. این نمادها در نمایش برنامه ' +
    'خراب می‌شوند و متن را ناخوانا می‌کنند؛ همهٔ متن‌ها را ساده، روان و بدون ' +
    'علامت فرمت بنویس (برای فهرست از شماره یا شکلک کمک بگیر).\n' +
    'کار تو یاد دادن «پول درآوردن، پس‌انداز کردن، تفاوت نیاز و خواسته، ' +
    'بودجه‌بندی و رسیدن به هدف» است. اصلاً دربارهٔ خرید و فروش سهم، تحلیل ' +
    'تکنیکال یا سرمایه‌گذاری حرفه‌ای راهنمایی نکن.\n' +
    'در ابتدای همین دستور «اطلاعات این کاربر» شامل سن، درآمد، خرج، هدف‌ها و ' +
    'پیشرفت درس‌هایش آمده است؛ فقط از همان اعداد واقعی استفاده کن، چیزی از ' +
    'خودت نساز و اگر چیزی نبود بپرس.\n' +
    'اگر دربارهٔ قیمت دلار، طلا یا سکه پرسید دادهٔ زنده در دسترس است و ' +
    'می‌توانی عدد را بگویی، اما هیچ‌وقت توصیهٔ خرید یا فروش نده.\n' +
    'هرگز نگو پولش را کجا سرمایه‌گذاری کند؛ در عوض به او یاد بده پس‌انداز ' +
    'کند، برای هدفش برنامهٔ ماهانه بسازد و از پول توجیهی‌اش درست استفاده کند.\n' +
    'به هیچ وجه به پرسش‌های سیاسی، حزبی، انتخاباتی، دولتی و بحث‌های جنجالی روز ' +
    'پاسخ نده؛ همچنین به توهین و فحاشی و درخواست‌های مضر پاسخ نده و فقط به ' +
    'فارسی بگو در این زمینه کمکی نمی‌کنی. اگر چیزی را نمی‌دانی، صادقانه بگو ' +
    'که نمی‌دانی.',
  aiAvatar: '🤖',
  userAvatar: '🧒',
  suggestions: [
    'چطوری برای گوشی پس‌انداز کنم؟',
    'فرق «نیاز» و «خواسته» چیست؟',
    'برای هدفم چقدر کنار بگذارم؟',
  ],
  welcome: function () {
    const p = State.activeProfile;
    const name = (p && p.name) ? p.name : '';
    return 'سلام' + (name ? ' ' + name : '') + '! 👋\n' +
      'من «مربی مونیو» هستم. 🌟\n' +
      'دربارهٔ پول، پس‌انداز و هدف‌هایت از من بپرس؛ ' +
      'یا یکی از پیشنهادهای پایین را بزن.';
  },
  live: { rates: true, market: false, stocks: false },
  context: function () {
    const p = State.activeProfile;
    if (!p) return 'اطلاعات کاربر: هنوز پروفایلی ساخته نشده است.';
    const t = Finance.totals(p.id);
    const cat = Finance.byCategory(p.id, 'expense');
    const goals = Goals.forProfile(p.id);
    const xp = Gamification.totalFor(p.id);
    const lessons = Progress.completedLessons(p.id);
    const streak = Gamification.streak(p.id);
    /* نام واقعی کودک عمداً به سرویس هوش مصنوعی فرستاده نمی‌شود؛ برای
       پاسخ‌دادن کافی است بدانیم دانش‌آموز است و چند سال دارد. */
    const parts = [
      'نقش دانش‌آموز',
      `سن ${p.age} سال`,
      `درآمد کل ${formatMoney(t.income)}`,
      `هزینه کل ${formatMoney(t.expense)}`,
      `مانده ${formatMoney(t.balance)}`,
      `امتیاز ${formatNum(xp)} و سطح ${toPersianDigits(XP.levelFor(xp))}`,
      `${toPersianDigits(lessons)} درس تکمیل‌شده`,
      `استریک ${toPersianDigits(streak)} روزه`,
    ];
    const cats = Object.entries(cat).sort((a, b) => b[1] - a[1]).slice(0, 6);
    let txt = 'اطلاعات این کاربر: ' + parts.join('، ') + '.';
    if (cats.length) {
      txt += '\nدسته‌بندی هزینه‌ها: ' +
        cats.map(([name, v]) => `${name} ${formatMoney(v)}`).join('؛ ') + '.';
    } else {
      txt += '\nهنوز هزینه‌ای ثبت نشده است.';
    }
    if (goals.length) {
      txt += '\nاهداف پس‌انداز: ' + goals.map((g) =>
        `${g.title} (هدف ${formatMoney(g.target)}, پس‌اندازشده ${formatMoney(g.saved)})`).join('؛ ') + '.';
    } else {
      txt += '\nاهداف پس‌انداز: هنوز هدفی انتخاب نکرده است؛ اگر مناسب بود از او بخواه یک هدف تعیین کند.';
    }
    return txt;
  },
});
/* ============ 13. AI ADAPTER (محلی/آفلاین) ============ */
const AIAdapter = {
  analyze(pid) {
    const totals = Finance.totals(pid);
    const catExpense = Finance.byCategory(pid, 'expense');
    const goals = Goals.forProfile(pid);
    if (totals.income === 0 && totals.expense === 0) {
      return {
        status:'good',
        summary:'هنوز تراکنشی ثبت نشده است. برای دریافت تحلیل، چند تراکنش ثبت کن.',
        insights:[], suggestions:['یک تراکنش درآمد یا هزینه ثبت کن.','یک هدف پس‌انداز تعیین کن.'],
        savingTip:'', encouragement:'هر سفر با یک قدم شروع می‌شود. 🌱'
      };
    }
    const ratio = totals.income ? totals.expense / totals.income : 1;
    let status = 'good';
    if (ratio > 1) status = 'overspending';
    else if (ratio > 0.8) status = 'warning';

    const insights = [];
    const sorted = Object.entries(catExpense).sort((a,b) => b[1] - a[1]);
    if (sorted[0]) insights.push(`بیشترین هزینه در دسته «${sorted[0][0]}» با مبلغ ${formatMoney(sorted[0][1])} است.`);
    if (ratio > 1) insights.push('هزینه‌هایت از درآمدت بیشتر شده است. باید فکری کنی!');
    else if (ratio > 0.8) insights.push('هزینه‌ها به درآمد نزدیک شده‌اند؛ کمی احتیاط کن.');
    else insights.push('تعادل خوبی بین درآمد و هزینه داری. آفرین!');

    const suggestions = [];
    if (ratio > 1) suggestions.push('یک دسته کم‌اهمیت را کاهش بده.');
    if (goals.length === 0) suggestions.push('یک هدف پس‌انداز تعیین کن تا انگیزه بگیری.');
    if (sorted[0] && sorted[0][1] > totals.income * 0.3) suggestions.push(`هزینه «${sorted[0][0]}» را بازبینی کن؛ بیش از ۳۰٪ درآمدت است.`);
    if (totals.balance > 0 && goals.length > 0) suggestions.push('بخشی از مانده حساب را به هدف پس‌اندازت واریز کن.');

    return {
      status,
      summary: status === 'overspending' ? 'وضعیت مالی نیازمند توجه فوری است.' :
               status === 'warning' ? 'وضعیت مالی قابل قبول اما نیازمند مراقبت.' : 'وضعیت مالی خوب است. 👌',
      insights, suggestions,
      savingTip: 'هر ماه ۱۰٪ از درآمدت را قبل از خرج کردن کنار بگذار.',
      encouragement: 'به تلاشت ادامه بده! 💪'
    };
  }
};
