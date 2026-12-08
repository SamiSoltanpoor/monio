/* -*- coding: utf-8 -*-
 * monio/games/savings-goal.js — «هدف بزرگ من»
 *
 * انتخاب هدف، درآمد ماهانه، تصمیم پس‌انداز و هزینه‌های پیش‌بینی‌نشده.
 * بازیکن می‌بیند هر تصمیم، تعداد ماه‌های رسیدن به هدف را عوض می‌کند.
 */
(function () {
  const GOALS = [
    { id: 'bike', title: 'دوچرخه', target: 1200000, emoji: '🚲', desc: 'دوچرخهٔ کوهستان برای رفت‌وآمد و ورزش' },
    { id: 'console', title: 'کنسول بازی', target: 3000000, emoji: '🎮', desc: 'کنسول بازی خانگی با دو دسته' },
    { id: 'trip', title: 'سفر تابستانی', target: 2000000, emoji: '🏕', desc: 'سه روز سفر با دوستان' }
  ];

  const CHOICES = [
    { ratio: 1, label: 'همهٔ درآمد را پس‌انداز کن', tone: 'hard', note: 'سریع‌ترین راه، ولی این ماه چیزی برای خرج نداری.' },
    { ratio: 0.6, label: '۶۰٪ را پس‌انداز کن', tone: 'balanced', note: 'تعادل بین هدف و خرج این ماه.' },
    { ratio: 0.3, label: '۳۰٪ را پس‌انداز کن', tone: 'easy', note: 'هدف دیرتر می‌رسد، ولی راحت‌تری.' },
    { ratio: 0, label: 'این ماه پس‌انداز نکن', tone: 'skip', note: 'هیچ‌وقت به هدف نمی‌رسی اگر همیشه این را انتخاب کنی.' }
  ];

  const EVENTS = [
    { title: 'خرابی دوچرخهٔ قدیمی', cost: 150000, emoji: '🔧' },
    { title: 'دعوت به جشن تولد', cost: 120000, emoji: '🎂' },
    { title: 'خرید کتاب مدرسه', cost: 90000, emoji: '📚' },
    { title: 'تعمیر گوشی', cost: 220000, emoji: '📱' }
  ];

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  MonioGames.define('savings-goal', {
    title: 'هدف بزرگ من',
    desc: 'برای یک خرید بزرگ پس‌انداز کن و تصمیم‌های سخت بگیر.',
    goal: 'رسیدن به هدف با تصمیم‌های درست',
    image: 'assets/games/savings-goal.jpg',
    level: 'آسان',
    levelKey: 'easy',
    minutes: '۴ تا ۷',
    skill: 'saving',

    render: function (ctx) {
      const band = ctx.band;
      const income = band.key === 'kid' ? 200000 : band.key === 'pro' ? 420000 : 300000;
      const MAX_MONTHS = 18;
      const stage = ctx.stage;

      let goal = null;
      let saved = 0;
      let months = 0;
      let sumRatio = 0;
      let hits = 0;
      let eventCostTotal = 0;

      /* ------------------------------------------------ انتخاب هدف ---- */
      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/savings-goal.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '🐖 هدف پس‌انداز' }));
      intro.appendChild(art);

      const body = ctx.el('div', { class: 'mg-intro-body' });
      body.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۳ • آسان • ۴ تا ۷ دقیقه' }));
      body.appendChild(ctx.el('h2', { text: 'هدف بزرگ من' }));
      body.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'ماهی ' + ctx.money(income) + ' پول توجیبی می‌گیری. یک هدف انتخاب کن و هر ماه تصمیم بگیر چه مقدارش را پس‌انداز کنی. حواست باشد هزینه‌های پیش‌بینی‌نشده هم سر می‌رسند.' }));

      const goalsGrid = ctx.el('div', { class: 'mg-goals' });
      GOALS.forEach(function (g) {
        const target = Math.round(g.target * (band.key === 'kid' ? 0.6 : band.key === 'pro' ? 1.4 : 1) / 10000) * 10000;
        const btn = ctx.el('button', { class: 'mg-goal', type: 'button' });
        btn.appendChild(ctx.el('span', { class: 'mg-goal-emoji', text: g.emoji }));
        btn.appendChild(ctx.el('b', { text: g.title }));
        btn.appendChild(ctx.el('span', { class: 'mg-goal-target', text: ctx.money(target) }));
        btn.appendChild(ctx.el('span', { class: 'mg-goal-desc', text: g.desc }));
        btn.addEventListener('click', function () {
          ctx.sound('tap');
          goal = { id: g.id, title: g.title, emoji: g.emoji, target: target };
          startPlay();
        });
        goalsGrid.appendChild(btn);
      });
      body.appendChild(goalsGrid);
      intro.appendChild(body);
      stage.appendChild(intro);

      /* ------------------------------------------------ نمایش ماه ---- */
      function startPlay() {
        const shell = ctx.el('div', { class: 'mg-goal-play' });
        stage.innerHTML = '';
        stage.appendChild(shell);

        /* ------------------------ صحنهٔ دوبعدی قلک و هدف ---- */
        const world = ctx.world('room');
        world.prop('mgw-tree', 'left:5%;bottom:34px;');
        const pig = world.prop('mgw-pig', 'left:38%;bottom:26px;');
        const pigFill = ctx.el('span', { class: 'mgw-pig-fill' });
        pig.appendChild(pigFill);
        pig.appendChild(ctx.el('span', { class: 'mgw-pig-slot' }));
        pig.appendChild(ctx.el('span', { class: 'mgw-pig-snout' }));
        pig.appendChild(ctx.el('span', { class: 'mgw-pig-eye' }));
        pig.appendChild(ctx.el('span', { class: 'mgw-pig-ear' }));
        world.prop('mgw-bob', 'left:82%;bottom:56px;font-size:44px;', goal.emoji);
        world.prop('mgw-bubble', 'left:82%;bottom:110px;', goal.title);
        const chip = ctx.el('span', { class: 'mgw-chip' });
        const hud = ctx.el('div', { class: 'mgw-hud' });
        hud.appendChild(chip);
        world.root.appendChild(hud);

        function paintScene(percent) {
          const p = Math.max(0, Math.min(100, percent));
          pigFill.style.height = p + '%';
          chip.textContent = '🐖 ' + toPersianDigits(p) + '٪ هدف';
        }
        paintScene(0);

        function header() {
          const percent = Math.min(100, Math.round((saved / goal.target) * 100));
          const head = ctx.el('div', { class: 'mg-goal-head' });
          head.appendChild(ctx.el('div', { class: 'mg-goal-badge' }, [
            ctx.el('span', { class: 'mg-goal-emoji', text: goal.emoji }),
            ctx.el('div', {}, [
              ctx.el('b', { text: goal.title }),
              ctx.el('span', { text: 'هدف ' + ctx.money(goal.target) })
            ])
          ]));
          head.appendChild(ctx.el('div', { class: 'mg-goal-month' }, [
            ctx.el('span', { text: 'ماه' }),
            ctx.el('b', { text: toPersianDigits(months + 1) }),
            ctx.el('span', { text: 'از ' + toPersianDigits(MAX_MONTHS) })
          ]));
          const track = ctx.el('div', { class: 'mg-track mg-goal-track' });
          track.appendChild(ctx.el('span', { class: 'mg-track-fill', style: 'width:' + percent + '%' }));
          head.appendChild(track);
          head.appendChild(ctx.el('div', { class: 'mg-goal-numbers' }, [
            ctx.el('span', { text: 'پس‌انداز تا امروز' }),
            ctx.el('b', { text: ctx.money(saved) + ' (' + toPersianDigits(percent) + '٪)' })
          ]));
          return head;
        }

        function ask() {
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());
          paintScene(Math.round((saved / goal.target) * 100));

          const card = ctx.el('div', { class: 'mg-panel mg-choice-card' });
          card.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '💰' }),
            ctx.el('b', { text: 'این ماه چقدر پس‌انداز می‌کنی؟' })
          ]));
          card.appendChild(ctx.el('p', { class: 'mg-choice-note', text: 'درآمد این ماه: ' + ctx.money(income) + ' • هنوز ' + ctx.money(Math.max(0, goal.target - saved)) + ' تا هدف مانده.' }));

          CHOICES.forEach(function (c) {
            const amount = Math.round(income * c.ratio);
            const btn = ctx.el('button', { class: 'mg-choice is-' + c.tone, type: 'button' });
            btn.appendChild(ctx.el('span', { class: 'mg-choice-label', text: c.label }));
            btn.appendChild(ctx.el('b', { class: 'mg-choice-amount', text: '+ ' + ctx.money(amount) }));
            btn.appendChild(ctx.el('span', { class: 'mg-choice-note', text: c.note }));
            btn.addEventListener('click', function () {
              ctx.sound(c.ratio > 0 ? 'add' : 'tap');
              playMonth(c.ratio, amount);
            });
            card.appendChild(btn);
          });
          shell.appendChild(card);
        }

        function playMonth(ratio, amount) {
          months += 1;
          sumRatio += ratio;
          saved += amount;
          world.coins('38%', '64px', ratio > 0 ? 4 : 1);

          const hasEvent = Math.random() < 0.4 && saved > 0;
          const ev = hasEvent ? EVENTS[Math.floor(Math.random() * EVENTS.length)] : null;
          if (ev) {
            hits += 1;
            const paid = Math.min(saved, ev.cost);
            saved -= paid;
            eventCostTotal += paid;
            ev.paid = paid;
            ev.short = ev.cost - paid;
          }

          const reached = saved >= goal.target;
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());
          paintScene(Math.round((saved / goal.target) * 100));

          const result = ctx.el('div', { class: 'mg-panel mg-month' });
          result.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'پس‌انداز این ماه' }),
            ctx.el('b', { text: '+ ' + ctx.money(amount) })
          ]));
          if (ev) {
            result.appendChild(ctx.el('div', { class: 'mg-day-event is-warn' }, [
              ctx.el('span', { class: 'mg-day-event-ico', text: ev.emoji }),
              ctx.el('div', {}, [
                ctx.el('b', { text: 'هزینهٔ پیش‌بینی‌نشده: ' + ev.title }),
                ctx.el('span', { text: 'از پس‌اندازت ' + ctx.money(ev.paid) + ' رفت' + (ev.short > 0 ? ' و ' + ctx.money(ev.short) + ' کم آوردی.' : '.') })
              ])
            ]));
          } else {
            result.appendChild(ctx.el('p', { class: 'mg-month-ok', text: 'این ماه هزینهٔ غیرمنتظره‌ای پیش نیامد. 👍' }));
          }
          result.appendChild(ctx.el('div', { class: 'mg-month-line is-total' }, [
            ctx.el('span', { text: 'پس‌انداز کل' }),
            ctx.el('b', { text: ctx.money(saved) })
          ]));

          if (reached) {
            result.appendChild(ctx.el('p', { class: 'mg-month-win', text: '🎉 هدف ' + goal.title + ' رسید! در ' + toPersianDigits(months) + ' ماه جمعش کردی.' }));
            const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '📊 دیدن کارنامه' });
            btn.addEventListener('click', function () { ctx.sound('coin'); finishGame(true); });
            result.appendChild(btn);
          } else if (months >= MAX_MONTHS) {
            result.appendChild(ctx.el('p', { class: 'mg-month-fail', text: '⏳ ۱۸ ماه گذشت و هدف کامل نشد. با پس‌انداز بیشتر یا هدف کوچک‌تر می‌شد.' }));
            const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '📊 دیدن کارنامه' });
            btn.addEventListener('click', function () { ctx.sound('coin'); finishGame(false); });
            result.appendChild(btn);
          } else {
            const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: 'ماه بعد →' });
            btn.addEventListener('click', function () { ctx.sound('tap'); ask(); });
            result.appendChild(btn);
          }
          shell.appendChild(result);
          if (ev) ctx.sound('bad');
        }

        function finishGame(reached) {
          const avgRatio = months ? sumRatio / months : 0;
          const score = Math.max(0, Math.min(100, Math.round(
            (reached ? 50 : 15) +
            avgRatio * 30 +
            (reached ? Math.max(0, (MAX_MONTHS - months) / MAX_MONTHS) * 20 : 0)
          )));
          const stars = starsFor(score);

          const lines = [];
          if (reached) {
            lines.push({ tone: 'good', text: 'در ' + toPersianDigits(months) + ' ماه ' + ctx.money(goal.target) + ' جمع کردی. صبر کردن، بخش اصلی پس‌انداز است.' });
          } else {
            lines.push({ tone: 'warn', text: 'هدف کامل نشد؛ با میانگین پس‌انداز ' + toPersianDigits(Math.round(avgRatio * 100)) + '٪ رسیدن به هدف طولانی می‌شود.' });
          }
          if (hits > 0) {
            lines.push({ tone: 'info', text: toPersianDigits(hits) + ' هزینهٔ پیش‌بینی‌نشده پیش آمد و جمعاً ' + ctx.money(eventCostTotal) + ' از پس‌اندازت رفت. برای همین پول اضافه نگه داشتن مهم است.' });
          } else {
            lines.push({ tone: 'good', text: 'این دوره هزینهٔ پیش‌بینی‌نشده نداشتی؛ اما همیشه بخشی از پس‌انداز را برای همین روزها نگه دار.' });
          }
          if (avgRatio >= 0.55) {
            lines.push({ tone: 'good', text: 'میانگین ' + toPersianDigits(Math.round(avgRatio * 100)) + '٪ پس‌انداز، عادت خیلی خوبی است.' });
          }

          ctx.finish({
            title: reached ? 'هدف رسید! 🎉' : 'نیمهٔ راه را هم رفتن ارزش دارد',
            stars: stars,
            score: score,
            xp: 30 + Math.round(score * 0.8),
            coins: 22 + stars * 16,
            skillDelta: 7 + stars * 4,
            summary: reached
              ? goal.emoji + ' ' + goal.title + ' را بعد از ' + toPersianDigits(months) + ' ماه خریدی.'
              : 'در ' + toPersianDigits(months) + ' ماه ' + ctx.money(saved) + ' از ' + ctx.money(goal.target) + ' جمع شد.',
            metrics: [
              { label: 'پس‌انداز نهایی', value: ctx.money(saved) },
              { label: 'ماه‌ها', value: toPersianDigits(months) },
              { label: 'میانگین پس‌انداز', value: toPersianDigits(Math.round(avgRatio * 100)) + '٪' }
            ],
            lines: lines,
            lesson: 'برای هدف بزرگ، عدد هدف را به ماه‌های کوچک بشکن: «هر ماه این‌قدر». پس‌انداز اول ماه، نه آخر ماه. و همیشه یک صندوق کوچک برای هزینه‌های پیش‌بینی‌نشده کنار بگذار تا یک اتفاق، کل هدف را خراب نکند.'
          });
        }

        ask();
      }
    }
  });
})();
