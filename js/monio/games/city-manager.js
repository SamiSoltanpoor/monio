/* -*- coding: utf-8 -*-
 * monio/games/city-manager.js — «مدیر شهر»
 *
 * شهر خیالی: ساخت خانه، مغازه، مدرسه، پارک و جاده با بودجهٔ محدود؛
 * تعیین نرخ مالیات و دیدن اثر آن روی درآمد، هزینه و رضایت شهروندان.
 */
(function () {
  const TYPES = [
    { id: 'house', name: 'خانه', ico: '🏠', cost: 200000, upkeep: 15000, sat: 1, note: 'جمعیت و پایهٔ مالیات را بالا می‌برد' },
    { id: 'shop', name: 'مغازه', ico: '🏪', cost: 180000, upkeep: 20000, sat: 2, note: 'درآمد شهر را بیشتر می‌کند' },
    { id: 'school', name: 'مدرسه', ico: '🏫', cost: 300000, upkeep: 55000, sat: 7, note: 'رضایت خانواده‌ها را زیاد می‌کند' },
    { id: 'park', name: 'پارک', ico: '🌳', cost: 150000, upkeep: 35000, sat: 6, note: 'شهر را دلپذیرتر می‌کند' },
    { id: 'road', name: 'جاده', ico: '🛣', cost: 120000, upkeep: 25000, sat: 3, note: 'رفت‌وآمد و اقتصاد را بهتر می‌کند' }
  ];

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  MonioGames.define('city-manager', {
    title: 'مدیر شهر',
    desc: 'با بودجهٔ محدود شهر بساز، مالیات بگیر و رضایت شهروندان را بالا ببر.',
    goal: 'شهری آباد با بودجهٔ متعادل',
    image: 'assets/games/city-manager.jpg',
    level: 'چالشی',
    levelKey: 'hard',
    minutes: '۷ تا ۱۲',
    skill: 'econ',

    render: function (ctx) {
      const band = ctx.band;
      const startBudget = band.key === 'kid' ? 800000 : band.key === 'pro' ? 1800000 : 1200000;
      const YEARS = 2;
      const stage = ctx.stage;

      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/city-manager.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '🏙 شهردار کوچک' }));
      intro.appendChild(art);
      const body = ctx.el('div', { class: 'mg-intro-body' });
      body.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۶ • چالشی • ۷ تا ۱۲ دقیقه' }));
      body.appendChild(ctx.el('h2', { text: 'مدیر شهر' }));
      body.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'تو شهردار یک شهر کوچک هستی و ' + ctx.money(startBudget) + ' بودجه داری. با پول موجود خانه، مغازه، مدرسه، پارک و جاده بساز. بعد نرخ مالیات را تعیین کن و یک سال را اجرا کن. مالیات زیاد، درآمد شهر را بالا می‌برد ولی رضایت شهروندان را کم می‌کند.' }));
      const objs = ctx.el('div', { class: 'mg-objectives' });
      [
        'از هر نوع ساختمان حداقل یکی بساز',
        'نرخ مالیات را طوری بگذار که شهر بدهکار نشود',
        'رضایت شهروندان را بالای ۷۰ نگه دار',
        'دو سال را با بودجهٔ متعادل تمام کن'
      ].forEach(function (t, i) {
        objs.appendChild(ctx.el('div', { class: 'mg-objective' }, [
          ctx.el('span', { class: 'mg-objective-num', text: toPersianDigits(i + 1) }),
          ctx.el('span', { text: t })
        ]));
      });
      body.appendChild(objs);
      const start = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '🏙 شهر را بساز' });
      start.addEventListener('click', function () { ctx.sound('tap'); begin(); });
      body.appendChild(start);
      intro.appendChild(body);
      stage.appendChild(intro);

      function begin() {
        let year = 1;
        let budget = startBudget;
        let tax = 15;
        let satisfaction = 50;
        let lastBalance = 0;
        let totalRevenue = 0;
        let totalUpkeep = 0;
        let inflation = 1;
        let events = 0;
        const counts = { house: 0, shop: 0, school: 0, park: 0, road: 0 };

        const shell = ctx.el('div', { class: 'mg-sim' });
        stage.innerHTML = '';
        stage.appendChild(shell);

        function header() {
          return ctx.el('div', { class: 'mg-sim-head' }, [
            ctx.el('div', { class: 'mg-sim-day' }, [
              ctx.el('span', { class: 'mg-sim-day-label', text: 'سال' }),
              ctx.el('b', { text: toPersianDigits(year) + ' از ' + toPersianDigits(YEARS) })
            ]),
            ctx.el('div', { class: 'mg-sim-money' }, [
              ctx.el('span', { text: 'بودجه' }),
              ctx.el('b', { text: ctx.money(budget) })
            ]),
            ctx.el('div', { class: 'mg-sim-money is-soft' }, [
              ctx.el('span', { text: 'رضایت شهروندان' }),
              ctx.el('b', { text: toPersianDigits(Math.round(satisfaction)) + '٪' })
            ])
          ]);
        }

        function economy() {
          const taxBase = (band.key === 'kid' ? 300000 : band.key === 'pro' ? 600000 : 450000)
            + counts.shop * 180000 + counts.house * 120000 + counts.road * 40000;
          const revenue = Math.round(taxBase * tax / 100);
          let upkeep = 0;
          TYPES.forEach(function (t) { upkeep += counts[t.id] * t.upkeep; });
          upkeep = Math.round(upkeep * inflation);
          return { taxBase: taxBase, revenue: revenue, upkeep: upkeep, balance: revenue - upkeep };
        }

        const CITY_COLORS = { house: '#D69376', shop: '#EEB05D', school: '#039FB8', park: '#7BB76D', road: '#8E988B' };

        /** شهر دوبعدی: ساختمان‌ها روی زمین کشیده می‌شوند. */
        function paintCity(world) {
          world.props.innerHTML = '';
          const built = [];
          TYPES.forEach(function (t) {
            const limit = t.id === 'road' ? 4 : 5;
            for (let i = 0; i < Math.min(counts[t.id], limit); i++) built.push(t);
          });
          const shown = built.slice(0, 10);
          const total = Math.max(8, shown.length);
          shown.forEach(function (t, i) {
            const left = 10 + (80 * i) / total;
            if (t.id === 'park') {
              world.prop('mgw-tree', 'left:' + left + '%;bottom:28px;');
              return;
            }
            if (t.id === 'road') {
              world.prop('mgw-road', 'left:' + left + '%;bottom:20px;--w:54px;');
              return;
            }
            const h = 46 + Math.round(t.cost / 22000) + (i % 3) * 8;
            const w = t.id === 'school' ? 46 : 38;
            world.prop('mgw-bld', 'left:' + left + '%;bottom:28px;--w:' + w + 'px;--h:' + h + 'px;--c:' + CITY_COLORS[t.id]);
          });
          const builtCount = TYPES.reduce(function (a, t) { return a + counts[t.id]; }, 0);
          const hud = ctx.el('div', { class: 'mgw-hud' });
          hud.appendChild(ctx.el('span', { class: 'mgw-chip', text: '🏗 ' + toPersianDigits(builtCount) + ' ساختمان' }));
          hud.appendChild(ctx.el('span', { class: 'mgw-chip', text: '😊 رضایت ' + toPersianDigits(Math.round(satisfaction)) + '٪' }));
          world.root.appendChild(hud);
        }

        function build() {
          shell.innerHTML = '';
          shell.appendChild(header());

          const city = ctx.world('city');
          shell.appendChild(city.root);
          paintCity(city);

          const grid = ctx.el('div', { class: 'mg-build-grid' });
          TYPES.forEach(function (t) {
            const card = ctx.el('button', { class: 'mg-build', type: 'button', 'aria-label': 'ساختن ' + t.name });
            card.appendChild(ctx.el('span', { class: 'mg-build-ico', text: t.ico }));
            card.appendChild(ctx.el('b', { text: t.name }));
            card.appendChild(ctx.el('span', { class: 'mg-build-cost', text: ctx.money(t.cost) }));
            card.appendChild(ctx.el('span', { class: 'mg-build-note', text: t.note }));
            card.appendChild(ctx.el('span', { class: 'mg-build-count', text: 'ساخته‌شده: ' + toPersianDigits(counts[t.id]) }));
            card.addEventListener('click', function () {
              if (budget < t.cost) { toast('بودجهٔ کافی برای ' + t.name + ' نیست.', 'warn'); ctx.sound('bad'); return; }
              budget -= t.cost;
              counts[t.id] += 1;
              ctx.sound('add');
              shell.innerHTML = '';
              shell.appendChild(header());
              const sc = ctx.world('city');
              shell.appendChild(sc.root);
              paintCity(sc);
              shell.appendChild(grid);
              shell.appendChild(taxPanel());
              shell.appendChild(runBtn());
            });
            grid.appendChild(card);
          });
          shell.appendChild(grid);
          shell.appendChild(taxPanel());
          shell.appendChild(runBtn());

          function taxPanel() {
            const panel = ctx.el('div', { class: 'mg-panel mg-tax' });
            panel.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
              ctx.el('span', { class: 'mg-panel-ico', text: '🧾' }),
              ctx.el('b', { text: 'نرخ مالیات سال' })
            ]));
            const row = ctx.el('div', { class: 'mg-tax-row' });
            const minus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'کم کردن مالیات', text: '−' });
            const value = ctx.el('b', { class: 'mg-step-value', text: toPersianDigits(tax) + '٪' });
            const plus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'زیاد کردن مالیات', text: '+' });
            minus.addEventListener('click', function () {
              tax = Math.max(5, tax - 5);
              value.textContent = toPersianDigits(tax) + '٪';
              info.textContent = hint();
              ctx.sound('tap');
            });
            plus.addEventListener('click', function () {
              tax = Math.min(30, tax + 5);
              value.textContent = toPersianDigits(tax) + '٪';
              info.textContent = hint();
              ctx.sound('tap');
            });
            row.appendChild(minus);
            row.appendChild(value);
            row.appendChild(plus);
            panel.appendChild(row);
            const info = ctx.el('div', { class: 'mg-step-hint', text: hint() });
            panel.appendChild(info);
            return panel;
          }

          function hint() {
            const e = economy();
            return 'درآمد مالیات این سال: ' + ctx.money(e.revenue) + ' • هزینهٔ نگهداری: ' + ctx.money(e.upkeep) +
              (e.balance >= 0 ? ' • تراز مثبت' : ' • کسری بودجه');
          }

          function runBtn() {
            const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '📆 این سال را اجرا کن' });
            btn.addEventListener('click', function () {
              const e = economy();
              totalRevenue += e.revenue;
              totalUpkeep += e.upkeep;
              budget += e.balance;
              lastBalance = e.balance;

              let sat = 40;
              TYPES.forEach(function (t) { sat += counts[t.id] * t.sat; });
              sat -= (tax - 10) * 1.6;
              if (counts.house > 8) sat -= (counts.house - 8) * 2;
              if (e.balance < 0) sat -= 15;
              satisfaction = Math.max(0, Math.min(100, sat));

              const inflationEvent = Math.random() < 0.45;
              if (inflationEvent) { inflation = 1.15; events += 1; }

              ctx.sound(e.balance >= 0 ? 'good' : 'bad');
              result(e, inflationEvent);
            });
            return btn;
          }
        }

        function result(e, inflationEvent) {
          shell.innerHTML = '';
          shell.appendChild(header());

          const card = ctx.el('div', { class: 'mg-panel mg-month' });
          card.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'درآمد مالیات' }),
            ctx.el('b', { text: ctx.money(e.revenue) })
          ]));
          card.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'هزینهٔ نگهداری شهر' }),
            ctx.el('b', { text: ctx.money(e.upkeep) })
          ]));
          card.appendChild(ctx.el('div', { class: 'mg-month-line is-total' }, [
            ctx.el('span', { text: 'تراز بودجه' }),
            ctx.el('b', { text: ctx.money(e.balance), style: e.balance >= 0 ? 'color:var(--success)' : 'color:var(--primary)' })
          ]));
          card.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'رضایت شهروندان' }),
            ctx.el('b', { text: toPersianDigits(Math.round(satisfaction)) + '٪' })
          ]));

          if (inflationEvent) {
            card.appendChild(ctx.el('div', { class: 'mg-day-event is-warn' }, [
              ctx.el('span', { class: 'mg-day-event-ico', text: '📈' }),
              ctx.el('div', {}, [
                ctx.el('b', { text: 'تورم در شهر' }),
                ctx.el('span', { text: 'قیمت‌ها بالا رفت؛ هزینهٔ نگهداری سال بعد ۱۵٪ بیشتر می‌شود.' })
              ])
            ]));
          }

          card.appendChild(ctx.el('p', { class: 'mg-month-ok', text: satisfaction >= 70
            ? 'شهروندان راضی‌اند: مدرسه و پارک و جاده کار خودشان را کرده‌اند.'
            : 'رضایت پایین است؛ ساخت مدرسه و پارک یا کم کردن مالیات کمک می‌کند.' }));

          const btn = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button' });
          if (year < YEARS) {
            btn.textContent = 'سال بعد →';
            btn.addEventListener('click', function () { year += 1; ctx.sound('tap'); build(); });
          } else {
            btn.textContent = '📊 کارنامهٔ شهردار';
            btn.addEventListener('click', function () { ctx.sound('coin'); finishGame(); });
          }
          card.appendChild(btn);
          shell.appendChild(card);
        }

        function finishGame() {
          const usedTypes = TYPES.filter(function (t) { return counts[t.id] > 0; }).length;
          const satScore = satisfaction * 0.5;
          const deficitPenalty = lastBalance < 0 ? Math.min(25, Math.abs(lastBalance) / 40000) : 0;
          const balanceScore = Math.max(0, 25 - deficitPenalty);
          const diversityScore = (usedTypes / TYPES.length) * 15;
          const taxScore = tax >= 10 && tax <= 20 ? 10 : tax <= 25 ? 6 : 2;
          const finalBalance = Math.max(0, balanceScore);
          const score = Math.max(0, Math.min(100, Math.round(satScore + finalBalance + diversityScore + taxScore)));
          const stars = starsFor(score);

          const lines = [];
          if (satisfaction >= 70) {
            lines.push({ tone: 'good', text: 'رضایت شهروندان ' + toPersianDigits(Math.round(satisfaction)) + '٪ است؛ مدرسه، پارک و خدمات شهری اثر گذاشت.' });
          } else {
            lines.push({ tone: 'warn', text: 'رضایت ' + toPersianDigits(Math.round(satisfaction)) + '٪ ماند. مالیات بالا یا کمبود خدمات، شهروندان را ناراضی می‌کند.' });
          }
          if (lastBalance >= 0) {
            lines.push({ tone: 'good', text: 'سال آخر با تراز مثبت ' + ctx.money(lastBalance) + ' تمام شد؛ شهر بدهکار نیست.' });
          } else {
            lines.push({ tone: 'warn', text: 'کسری بودجه ' + ctx.money(Math.abs(lastBalance)) + ' داشتی. شهرداری‌ها برای جبران، یا مالیات را بالا می‌برند یا هزینه‌ها را کم می‌کنند.' });
          }
          if (usedTypes < TYPES.length) {
            lines.push({ tone: 'info', text: 'همهٔ نوع‌های ساختمان را نساختی؛ شهر متعادل، ترکیبی از خانه، مغازه، مدرسه، پارک و جاده دارد.' });
          }
          if (events) {
            lines.push({ tone: 'info', text: 'تورم هزینه‌های شهر را بالا برد. در بودجهٔ عمومی همیشه جای هزینه‌های پیش‌بینی‌نشده را باز بگذار.' });
          }

          ctx.finish({
            title: satisfaction >= 70 && lastBalance >= 0 ? 'شهردار موفقی بودی!' : 'شهر هنوز کار دارد',
            stars: stars,
            score: score,
            xp: 40 + Math.round(score * 0.9),
            coins: 30 + stars * 18,
            skillDelta: 9 + stars * 4,
            summary: 'رضایت ' + toPersianDigits(Math.round(satisfaction)) + '٪ • درآمد مالیات کل ' + ctx.money(totalRevenue),
            metrics: [
              { label: 'رضایت', value: toPersianDigits(Math.round(satisfaction)) + '٪' },
              { label: 'تراز سال آخر', value: ctx.money(lastBalance), tone: lastBalance >= 0 ? 'good' : 'bad' },
              { label: 'مالیات', value: toPersianDigits(tax) + '٪' }
            ],
            lines: lines,
            lesson: 'بودجهٔ عمومی هم مثل بودجهٔ خانه است: درآمد از مالیات می‌آید و خرج به خدمات شهر می‌رود. مالیات خیلی کم یعنی خدمت کم، مالیات خیلی زیاد یعنی نارضایتی. تورم هم هزینه‌ها را بالا می‌برد، پس بودجه باید انعطاف داشته باشد.'
          });
        }

        build();
      }
    }
  });
})();
