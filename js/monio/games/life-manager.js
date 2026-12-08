/* -*- coding: utf-8 -*-
 * monio/games/life-manager.js — «زندگی مستقل»
 *
 * بودجهٔ ماهانهٔ یک خانهٔ کوچک: درآمد ثابت، هزینه‌های ثابت و متغیر،
 * صندوق اضطراری و هزینه‌های پیش‌بینی‌نشده.
 */
(function () {
  const CATS = [
    { id: 'food', title: 'خوراک', ico: '🍲', step: 0.02, min: 0.12 },
    { id: 'transport', title: 'حمل‌ونقل', ico: '🚌', step: 0.01, min: 0.03 },
    { id: 'bills', title: 'قبض‌ها', ico: '💡', step: 0.01, min: 0.05 },
    { id: 'fun', title: 'تفریح', ico: '🎬', step: 0.01, min: 0 },
    { id: 'save', title: 'پس‌انداز', ico: '🐖', step: 0.01, min: 0 }
  ];

  const EVENTS = [
    { title: 'دندان‌درد و dentist', cost: 0.12, emoji: '🦷' },
    { title: 'خرابی یخچال', cost: 0.15, emoji: '🧊' },
    { title: 'سفر کاری ناگهانی', cost: 0.1, emoji: '🚕' }
  ];

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  MonioGames.define('life-manager', {
    title: 'زندگی مستقل',
    desc: 'با حقوق ماهانه خانه‌ات را بگردان و برای روز مبادا پول نگه دار.',
    goal: 'سه ماه بدون بدهی و با پس‌انداز',
    image: 'assets/games/life-manager.jpg',
    level: 'متوسط',
    levelKey: 'mid',
    minutes: '۵ تا ۹',
    skill: 'budget',

    render: function (ctx) {
      const band = ctx.band;
      const income = band.key === 'kid' ? 2000000 : band.key === 'pro' ? 4000000 : 3000000;
      const MONTHS = 3;
      const rent = Math.round(income * 0.35 / 10000) * 10000;
      const stage = ctx.stage;

      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/life-manager.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '🏠 بودجهٔ خانه' }));
      intro.appendChild(art);
      const body = ctx.el('div', { class: 'mg-intro-body' });
      body.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۴ • متوسط • ۵ تا ۹ دقیقه' }));
      body.appendChild(ctx.el('h2', { text: 'زندگی مستقل' }));
      body.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'حالا خودت خانه داری! ماهی ' + ctx.money(income) + ' درآمد داری و اجارهٔ خانه ثابت ' + ctx.money(rent) + ' است. بقیهٔ پول را بین خوراک، رفت‌وآمد، قبض‌ها، تفریح و پس‌انداز تقسیم کن. اگر بیشتر از درآمدت خرج کنی، بدهکار می‌شوی.' }));
      const objs = ctx.el('div', { class: 'mg-objectives' });
      [
        'هر ماه بیشتر از درآمد خرج نکن',
        'حداقل ۱۰٪ درآمد را پس‌انداز کن',
        'برای هزینه‌های غیرمنتظره پول نگه دار',
        'سه ماه را بدون بدهی تمام کن'
      ].forEach(function (t, i) {
        objs.appendChild(ctx.el('div', { class: 'mg-objective' }, [
          ctx.el('span', { class: 'mg-objective-num', text: toPersianDigits(i + 1) }),
          ctx.el('span', { text: t })
        ]));
      });
      body.appendChild(objs);
      const start = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '🏠 ماه اول را شروع کن' });
      start.addEventListener('click', function () { ctx.sound('tap'); begin(); });
      body.appendChild(start);
      intro.appendChild(body);
      stage.appendChild(intro);

      function begin() {
        let month = 1;
        let savingsPot = 0;
        let debt = 0;
        let savedTotal = 0;
        let sumRate = 0;
        let events = 0;
        let eventPaid = 0;
        let emergencyOk = false;
        let emptyCategory = false;

        const shell = ctx.el('div', { class: 'mg-sim' });
        stage.innerHTML = '';
        stage.appendChild(shell);

        /* ------------------------- صحنهٔ دوبعدی خانه ---- */
        const world = ctx.world('room');
        world.prop('mgw-tree', 'left:5%;bottom:32px;');
        world.prop('mgw-tree', 'left:95%;bottom:32px;');
        const home = world.prop('mgw-home', 'left:50%;bottom:28px;');
        home.appendChild(ctx.el('span', { class: 'mgw-home-roof' }));
        home.appendChild(ctx.el('span', { class: 'mgw-home-door' }));
        const WIN = [
          { id: 'bills', ico: '💡', css: 'top:16px;right:12px' },
          { id: 'transport', ico: '🚌', css: 'top:16px;right:64px' },
          { id: 'food', ico: '🍲', css: 'top:16px;right:116px' },
          { id: 'fun', ico: '🎬', css: 'top:66px;right:12px' },
          { id: 'save', ico: '🐖', css: 'top:66px;right:64px' }
        ];
        const winEls = {};
        WIN.forEach(function (w) {
          const node = ctx.el('div', { class: 'mgw-win', style: w.css }, [
            ctx.el('span', { text: w.ico }),
            ctx.el('span', { text: '۰٪' })
          ]);
          home.appendChild(node);
          winEls[w.id] = node;
        });
        const chip = ctx.el('span', { class: 'mgw-chip' });
        const hud = ctx.el('div', { class: 'mgw-hud' });
        hud.appendChild(chip);
        world.root.appendChild(hud);
        let planAlloc = null;

        function paintHome(alloc) {
          if (!alloc) return;
          WIN.forEach(function (w) {
            const share = Math.round((alloc[w.id] || 0) / income * 100);
            winEls[w.id].classList.toggle('is-on', share >= 8);
            winEls[w.id].lastChild.textContent = toPersianDigits(share) + '٪';
          });
          chip.textContent = '🏠 اجاره ' + ctx.money(rent);
        }

        function header() {
          return ctx.el('div', { class: 'mg-sim-head' }, [
            ctx.el('div', { class: 'mg-sim-day' }, [
              ctx.el('span', { class: 'mg-sim-day-label', text: 'ماه' }),
              ctx.el('b', { text: toPersianDigits(month) + ' از ' + toPersianDigits(MONTHS) })
            ]),
            ctx.el('div', { class: 'mg-sim-money' }, [
              ctx.el('span', { text: 'درآمد' }),
              ctx.el('b', { text: ctx.money(income) })
            ]),
            ctx.el('div', { class: 'mg-sim-money is-soft' }, [
              ctx.el('span', { text: 'پس‌انداز' }),
              ctx.el('b', { text: ctx.money(savingsPot) })
            ]),
            debt > 0 ? ctx.el('div', { class: 'mg-sim-money is-bad' }, [
              ctx.el('span', { text: 'بدهی' }),
              ctx.el('b', { text: ctx.money(debt) })
            ]) : null
          ]);
        }

        function plan() {
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());

          const alloc = {
            food: Math.round(income * 0.22 / 10000) * 10000,
            transport: Math.round(income * 0.08 / 10000) * 10000,
            bills: Math.round(income * 0.1 / 10000) * 10000,
            fun: Math.round(income * 0.1 / 10000) * 10000,
            save: Math.round(income * 0.15 / 10000) * 10000
          };
          planAlloc = alloc;
          const step = Math.round(income * 0.01 / 10000) * 10000;

          const card = ctx.el('div', { class: 'mg-panel mg-budget' });
          card.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '📋' }),
            ctx.el('b', { text: 'تقسیم درآمد این ماه' })
          ]));
          card.appendChild(ctx.el('div', { class: 'mg-budget-fixed' }, [
            ctx.el('span', { text: '🏠 اجارهٔ خانه (ثابت)' }),
            ctx.el('b', { text: ctx.money(rent) })
          ]));

          const rows = {};
          const totals = ctx.el('div', { class: 'mg-budget-total' });

          CATS.forEach(function (cat) {
            const row = ctx.el('div', { class: 'mg-budget-row' });
            row.appendChild(ctx.el('span', { class: 'mg-budget-name', text: cat.ico + ' ' + cat.title }));
            const val = ctx.el('b', { class: 'mg-budget-value', text: ctx.money(alloc[cat.id]) });
            const ctrl = ctx.el('div', { class: 'mg-qty' });
            const minus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'کمتر ' + cat.title, text: '−' });
            const plus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'بیشتر ' + cat.title, text: '+' });
            minus.addEventListener('click', function () {
              const min = Math.round(income * cat.min / 10000) * 10000;
              alloc[cat.id] = Math.max(min, alloc[cat.id] - step);
              paint();
              ctx.sound('tap');
            });
            plus.addEventListener('click', function () {
              alloc[cat.id] = alloc[cat.id] + step;
              paint();
              ctx.sound('tap');
            });
            ctrl.appendChild(minus);
            ctrl.appendChild(plus);
            row.appendChild(val);
            row.appendChild(ctrl);
            card.appendChild(row);
            rows[cat.id] = val;
          });

          card.appendChild(totals);
          shell.appendChild(card);

          const run = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button' });
          shell.appendChild(run);

          function paint() {
            CATS.forEach(function (cat) { rows[cat.id].textContent = ctx.money(alloc[cat.id]); });
            paintHome(alloc);
            const spent = rent + CATS.reduce(function (a, cat) { return a + (cat.id === 'save' ? 0 : alloc[cat.id]); }, 0);
            const left = income - spent - alloc.save;
            totals.innerHTML = '';
            totals.appendChild(ctx.el('div', { class: 'mg-cart-total' }, [
              ctx.el('span', { text: 'خرج ماه (بدون پس‌انداز)' }),
              ctx.el('b', { text: ctx.money(spent) })
            ]));
            totals.appendChild(ctx.el('div', { class: 'mg-cart-total ' + (left < 0 ? 'is-small is-bad' : 'is-small') }, [
              ctx.el('span', { text: left < 0 ? 'کمبود بودجه' : 'باقی‌ماندهٔ تقسیم‌نشده' }),
              ctx.el('b', { text: ctx.money(Math.abs(left)) })
            ]));
            run.disabled = left < 0;
            run.classList.toggle('is-disabled', run.disabled);
            run.textContent = left < 0 ? '⛔ بیشتر از درآمد تقسیم کردی' : '📆 این ماه را اجرا کن';
          }
          paint();

          run.addEventListener('click', function () {
            if (run.disabled) return;
            const spent = rent + alloc.food + alloc.transport + alloc.bills + alloc.fun;
            const save = alloc.save;
            const rate = save / income;
            sumRate += rate;
            savedTotal += save;
            savingsPot += save;

            CATS.forEach(function (cat) {
              if (cat.id !== 'save' && alloc[cat.id] <= 0) emptyCategory = true;
            });

            const happened = Math.random() < 0.55;
            let ev = null;
            if (happened) {
              ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
              const cost = Math.round(income * ev.cost / 10000) * 10000;
              events += 1;
              if (savingsPot >= cost) {
                savingsPot -= cost;
                emergencyOk = true;
              } else {
                const short = cost - savingsPot;
                savingsPot = 0;
                debt += short;
              }
              eventPaid += cost;
            }

            ctx.sound(happened ? 'bad' : 'good');
            result(spent, save, rate, ev);
          });
        }

        function result(spent, save, rate, ev) {
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());
          paintHome(planAlloc);

          const card = ctx.el('div', { class: 'mg-panel mg-month' });
          card.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'خرج این ماه' }),
            ctx.el('b', { text: ctx.money(spent) })
          ]));
          card.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'پس‌انداز این ماه' }),
            ctx.el('b', { text: ctx.money(save) + ' (' + toPersianDigits(Math.round(rate * 100)) + '٪)' })
          ]));

          if (ev) {
            card.appendChild(ctx.el('div', { class: 'mg-day-event is-warn' }, [
              ctx.el('span', { class: 'mg-day-event-ico', text: ev.emoji }),
              ctx.el('div', {}, [
                ctx.el('b', { text: 'اتفاق غیرمنتظره: ' + ev.title }),
                ctx.el('span', { text: savingsPot > 0 || debt === 0
                  ? 'از صندوق پس‌اندازت پرداخت شد.'
                  : 'پس‌انداز کافی نبود و بخشی از آن بدهی شد.' })
              ])
            ]));
          } else {
            card.appendChild(ctx.el('p', { class: 'mg-month-ok', text: 'این ماه اتفاق غیرمنتظره‌ای نیفتاد. 👍' }));
          }

          if (debt > 0) {
            card.appendChild(ctx.el('p', { class: 'mg-month-fail', text: '⚠️ بدهی ' + ctx.money(debt) + ' داری. بدهی یعنی خرج کردن پولی که هنوز نداری.' }));
          }

          const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button' });
          if (month < MONTHS) {
            btn.textContent = 'ماه بعد →';
            btn.addEventListener('click', function () { month += 1; ctx.sound('tap'); plan(); });
          } else {
            btn.textContent = '📊 کارنامهٔ زندگی مستقل';
            btn.addEventListener('click', function () { ctx.sound('coin'); finishGame(); });
          }
          card.appendChild(btn);
          shell.appendChild(card);
        }

        function finishGame() {
          const avgRate = sumRate / MONTHS;
          const savingsShare = Math.min(1, avgRate / 0.2);
          const score = Math.max(0, Math.min(100, Math.round(
            savingsShare * 40 +
            (debt === 0 ? 30 : Math.max(0, 30 - Math.min(30, debt / income * 100))) +
            (emergencyOk ? 20 : 10) +
            (emptyCategory ? 0 : 10)
          )));
          const stars = starsFor(score);

          const lines = [];
          if (debt === 0) {
            lines.push({ tone: 'good', text: 'سه ماه را بدون بدهی تمام کردی؛ یعنی خرجت از درآمدت بیشتر نشد.' });
          } else {
            lines.push({ tone: 'warn', text: 'در پایان ' + ctx.money(debt) + ' بدهی ماند. اول بدهی را صفر کن، بعد به فکر خواسته‌های بزرگ‌تر باش.' });
          }
          if (avgRate >= 0.1) {
            lines.push({ tone: 'good', text: 'میانگین ' + toPersianDigits(Math.round(avgRate * 100)) + '٪ پس‌انداز کردی؛ این همان عادتی است که آیندهٔ مالی را می‌سازد.' });
          } else {
            lines.push({ tone: 'info', text: 'میانگین پس‌اندازت ' + toPersianDigits(Math.round(avgRate * 100)) + '٪ بود؛ هدف خوب حداقل ۱۰٪ درآمد است.' });
          }
          if (events) {
            lines.push({ tone: emergencyOk ? 'good' : 'info', text: toPersianDigits(events) + ' هزینهٔ پیش‌بینی‌نشده پیش آمد' + (emergencyOk ? ' و صندوق اضطراری‌ات جواب داد.' : ' و پس‌انداز کافی برای پوشش آن نداشتی.') });
          }
          lines.push({ tone: 'info', text: 'اجاره و قبض‌ها هزینهٔ ثابت‌اند؛ خوراک و تفریح متغیر. برای هزینه‌های متغیر سقف بگذار تا ماه سخت نشود.' });

          ctx.finish({
            title: debt === 0 ? 'خانه‌ات را خوب گرداندی!' : 'ماه سختی بود، ولی تجربه شد',
            stars: stars,
            score: score,
            xp: 35 + Math.round(score * 0.85),
            coins: 25 + stars * 16,
            skillDelta: 8 + stars * 4,
            summary: 'درآمد کل: ' + ctx.money(income * MONTHS) + ' • پس‌انداز: ' + ctx.money(savedTotal),
            metrics: [
              { label: 'پس‌انداز', value: ctx.money(savingsPot) },
              { label: 'بدهی', value: ctx.money(debt), tone: debt > 0 ? 'bad' : 'good' },
              { label: 'میانگین پس‌انداز', value: toPersianDigits(Math.round(avgRate * 100)) + '٪' }
            ],
            lines: lines,
            lesson: 'بودجهٔ ماهانه سه ستون دارد: هزینه‌های ثابت (اجاره و قبض)، هزینه‌های متغیر (خوراک و تفریح) و پس‌انداز. اول ثابت‌ها و پس‌انداز را کنار بگذار، بعد با باقی پول خرج کن. یک صندوق اضطراری کوچک، تفاوت بین یک اتفاق بد و یک فاجعه است.'
          });
        }

        plan();
      }
    }
  });
})();
