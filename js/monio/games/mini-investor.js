/* -*- coding: utf-8 -*-
 * monio/games/mini-investor.js — «سرمایه‌گذار کوچک»
 *
 * شبیه‌سازی سرمایه‌گذاری با پول خیالی: تقسیم سرمایه بین سه دارایی،
 * نوسان بازار در ۶ ماه، سود/زیان و شاخص ریسک.
 * هیچ پول واقعی و هیچ معاملهٔ واقعی در این بازی وجود ندارد.
 */
(function () {
  const ASSETS = [
    { id: 'fund', name: 'صندوق کم‌ریسک', emoji: '🛡', mean: 0.015, vol: 0.012, risk: 'کم', color: 'teal', note: 'بازده آرام و قابل پیش‌بینی' },
    { id: 'gold', name: 'طلا', emoji: '🥇', mean: 0.025, vol: 0.04, risk: 'متوسط', color: 'amber', note: 'پناهگاه ارزش در تورم' },
    { id: 'stock', name: 'سهام رشد', emoji: '📈', mean: 0.04, vol: 0.09, risk: 'بالا', color: 'violet', note: 'بازده بیشتر، نوسان بیشتر' }
  ];

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  function gauss() {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  MonioGames.define('mini-investor', {
    title: 'سرمایه‌گذار کوچک',
    desc: 'پول خیالی‌ات را بین چند دارایی پخش کن و نوسان بازار را تجربه کن.',
    goal: 'سود متعادل با ریسک منطقی',
    image: 'assets/games/mini-investor.jpg',
    level: 'چالشی',
    levelKey: 'hard',
    minutes: '۷ تا ۱۲',
    skill: 'invest',

    render: function (ctx) {
      const band = ctx.band;
      const capital = band.key === 'kid' ? 500000 : band.key === 'pro' ? 1500000 : 1000000;
      const MONTHS = 6;
      const stage = ctx.stage;

      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/mini-investor.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '📈 بازار شبیه‌سازی‌شده' }));
      intro.appendChild(art);
      const body = ctx.el('div', { class: 'mg-intro-body' });
      body.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۵ • چالشی • ۷ تا ۱۲ دقیقه' }));
      body.appendChild(ctx.el('h2', { text: 'سرمایه‌گذار کوچک' }));
      body.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'یک سرمایهٔ خیالی ' + ctx.money(capital) + ' داری. آن را بین سه دارایی تقسیم کن و شش ماه بازار را ببین. هیچ پول واقعی در این بازی نیست؛ هدف یاد گرفتن رابطهٔ ریسک و بازده و اهمیت پخش کردن سرمایه است.' }));
      const objs = ctx.el('div', { class: 'mg-objectives' });
      [
        'سرمایه را بین هر سه دارایی پخش کن (تنوع)',
        'همهٔ ۱۰۰٪ سرمایه را در پرریسک‌ترین دارایی نگذار',
        'نوسان‌ها را تحمل کن و وسط راه همه‌چیز را نفروش',
        'در پایان، بازده و ریسک را با هم ببین'
      ].forEach(function (t, i) {
        objs.appendChild(ctx.el('div', { class: 'mg-objective' }, [
          ctx.el('span', { class: 'mg-objective-num', text: toPersianDigits(i + 1) }),
          ctx.el('span', { text: t })
        ]));
      });
      body.appendChild(objs);
      const start = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '📈 وارد بازار شو' });
      start.addEventListener('click', function () { ctx.sound('tap'); begin(); });
      body.appendChild(start);
      intro.appendChild(body);
      stage.appendChild(intro);

      function begin() {
        const shell = ctx.el('div', { class: 'mg-sim' });
        stage.innerHTML = '';
        stage.appendChild(shell);

        /* ---------------------- صحنهٔ دوبعدی بازار ---- */
        const world = ctx.world('market');
        world.scene('mgw-tree', 'left:5%;bottom:30px;');
        world.scene('mgw-tree', 'left:95%;bottom:30px;');
        const STORE_META = [
          { id: 'fund', title: 'صندوق', color: '#039FB8', left: '22%' },
          { id: 'gold', title: 'طلا', color: '#EEB05D', left: '50%' },
          { id: 'stock', title: 'سهام', color: '#401A87', left: '78%' }
        ];
        const stores = {};
        STORE_META.forEach(function (m) {
          const store = world.prop('mgw-store', 'left:' + m.left + ';bottom:30px;--c:' + m.color);
          store.appendChild(ctx.el('span', { class: 'mgw-store-sign', text: m.title }));
          store.appendChild(ctx.el('span', { class: 'mgw-store-win' }));
          stores[m.id] = store;
        });
        world.person('left:92%;bottom:24px;z-index:4;');
        const chip = ctx.el('span', { class: 'mgw-chip' });
        const hud = ctx.el('div', { class: 'mgw-hud' });
        hud.appendChild(chip);
        world.root.appendChild(hud);

        function paintStores(current) {
          STORE_META.forEach(function (m) {
            const pct = current[m.id] || 0;
            const node = stores[m.id];
            node.style.width = (58 + pct * 0.7) + 'px';
            node.style.height = (56 + pct * 0.8) + 'px';
            node.firstChild.textContent = m.title + ' ' + toPersianDigits(pct) + '٪';
          });
          chip.textContent = '💰 ' + ctx.money(value);
        }

        /** نمودار دوبعدی بازار: خط و سایهٔ زیر آن. */
        function chartSvg(history, base) {
          const W = 640, H = 150, pad = 16;
          const vals = history.map(function (h) { return h.value; }).concat([base]);
          const max = Math.max.apply(null, vals);
          const min = Math.min.apply(null, vals);
          const span = Math.max(1, max - min);
          const pts = history.map(function (h, i) {
            const x = pad + (W - pad * 2) * (i / Math.max(1, history.length - 1));
            const y = H - pad - ((h.value - min) / span) * (H - pad * 2);
            return [x, y];
          });
          const line = pts.map(function (p, i) {
            return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
          }).join(' ');
          const last = pts[pts.length - 1];
          const area = line + ' L' + last[0].toFixed(1) + ' ' + (H - pad) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - pad) + ' Z';
          const NS = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(NS, 'svg');
          svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
          svg.setAttribute('preserveAspectRatio', 'none');
          const grad = document.createElementNS(NS, 'linearGradient');
          grad.setAttribute('id', 'mgwGrad');
          grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0');
          grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
          [[0, '#039FB8', '.5'], [1, '#039FB8', '0']].forEach(function (stop) {
            const s = document.createElementNS(NS, 'stop');
            s.setAttribute('offset', String(stop[0]));
            s.setAttribute('stop-color', stop[1]);
            s.setAttribute('stop-opacity', stop[2]);
            grad.appendChild(s);
          });
          const defs = document.createElementNS(NS, 'defs');
          defs.appendChild(grad);
          svg.appendChild(defs);
          const areaPath = document.createElementNS(NS, 'path');
          areaPath.setAttribute('d', area);
          areaPath.setAttribute('fill', 'url(#mgwGrad)');
          areaPath.setAttribute('class', 'mgw-chart-area');
          svg.appendChild(areaPath);
          const linePath = document.createElementNS(NS, 'path');
          linePath.setAttribute('d', line);
          linePath.setAttribute('class', 'mgw-chart-line');
          svg.appendChild(linePath);
          const dot = document.createElementNS(NS, 'circle');
          dot.setAttribute('cx', last[0]);
          dot.setAttribute('cy', last[1]);
          dot.setAttribute('r', '6');
          dot.setAttribute('class', 'mgw-chart-dot');
          svg.appendChild(dot);
          const box = ctx.el('div', { class: 'mgw-chart' });
          box.appendChild(svg);
          return box;
        }

        const alloc = { fund: 40, gold: 30, stock: 30 };
        let month = 0;
        let value = capital;
        let history = [];
        let bestWeight = 0;

        function header() {
          return ctx.el('div', { class: 'mg-sim-head' }, [
            ctx.el('div', { class: 'mg-sim-day' }, [
              ctx.el('span', { class: 'mg-sim-day-label', text: 'ماه' }),
              ctx.el('b', { text: toPersianDigits(month) + ' از ' + toPersianDigits(MONTHS) })
            ]),
            ctx.el('div', { class: 'mg-sim-money' }, [
              ctx.el('span', { text: 'ارزش پرتفوی' }),
              ctx.el('b', { text: ctx.money(value) })
            ]),
            ctx.el('div', { class: 'mg-sim-money is-soft' }, [
              ctx.el('span', { text: 'سود/زیان' }),
              ctx.el('b', { text: ctx.money(value - capital) })
            ])
          ]);
        }

        function plan() {
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());
          paintStores(alloc);

          const card = ctx.el('div', { class: 'mg-panel mg-alloc' });
          card.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '⚖️' }),
            ctx.el('b', { text: 'سرمایه را چطور پخش کنی؟' })
          ]));
          card.appendChild(ctx.el('p', { class: 'mg-choice-note', text: 'سرمایهٔ کل: ' + ctx.money(capital) + ' • جمع درصدها باید ۱۰۰٪ شود.' }));

          const rows = {};
          const totalEl = ctx.el('div', { class: 'mg-alloc-total' });

          ASSETS.forEach(function (a) {
            const row = ctx.el('div', { class: 'mg-alloc-row is-' + a.color });
            row.appendChild(ctx.el('span', { class: 'mg-alloc-ico', text: a.emoji }));
            const info = ctx.el('div', { class: 'mg-alloc-info' }, [
              ctx.el('b', { text: a.name }),
              ctx.el('span', { text: 'ریسک ' + a.risk + ' • ' + a.note })
            ]);
            row.appendChild(info);
            const val = ctx.el('b', { class: 'mg-alloc-value', text: toPersianDigits(alloc[a.id]) + '٪' });
            const ctrl = ctx.el('div', { class: 'mg-qty' });
            const minus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'کمتر ' + a.name, text: '−' });
            const plus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'بیشتر ' + a.name, text: '+' });
            minus.addEventListener('click', function () { alloc[a.id] = Math.max(0, alloc[a.id] - 10); paint(); ctx.sound('tap'); });
            plus.addEventListener('click', function () { alloc[a.id] = Math.min(100, alloc[a.id] + 10); paint(); ctx.sound('tap'); });
            ctrl.appendChild(minus);
            ctrl.appendChild(plus);
            row.appendChild(val);
            row.appendChild(ctrl);
            card.appendChild(row);
            rows[a.id] = val;
          });

          card.appendChild(totalEl);
          shell.appendChild(card);

          const riskBox = ctx.el('div', { class: 'mg-risk' });
          shell.appendChild(riskBox);

          const run = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button' });
          shell.appendChild(run);

          function paint() {
            ASSETS.forEach(function (a) { rows[a.id].textContent = toPersianDigits(alloc[a.id]) + '٪'; });
            paintStores(alloc);
            const sum = alloc.fund + alloc.gold + alloc.stock;
            totalEl.innerHTML = '';
            totalEl.appendChild(ctx.el('span', { text: 'جمع تخصیص' }));
            totalEl.appendChild(ctx.el('b', { text: toPersianDigits(sum) + '٪' }));
            run.disabled = sum !== 100;
            run.classList.toggle('is-disabled', run.disabled);
            run.textContent = sum === 100 ? '📊 شش ماه را اجرا کن' : 'جمع درصدها ' + toPersianDigits(sum) + '٪ است';

            const risk = (alloc.fund * 1 + alloc.gold * 4 + alloc.stock * 9) / 100;
            riskBox.innerHTML = '';
            riskBox.appendChild(ctx.el('span', { class: 'mg-risk-label', text: 'شاخص ریسک پرتفوی' }));
            const track = ctx.el('div', { class: 'mg-risk-track' });
            track.appendChild(ctx.el('span', { class: 'mg-risk-fill', style: 'width:' + Math.round(risk * 10) + '%' }));
            riskBox.appendChild(track);
            riskBox.appendChild(ctx.el('b', { class: 'mg-risk-value', text: risk < 3 ? 'کم' : risk < 6 ? 'متوسط' : 'بالا' }));
          }
          paint();

          run.addEventListener('click', function () {
            if (run.disabled) return;
            bestWeight = Math.max(alloc.fund, alloc.gold, alloc.stock);
            playMonths();
          });
        }

        function playMonths() {
          shell.innerHTML = '';
          shell.appendChild(world.root);
          shell.appendChild(header());

          const card = ctx.el('div', { class: 'mg-panel mg-market' });
          card.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '📉' }),
            ctx.el('b', { text: 'بازار شش ماه' })
          ]));

          let current = capital;
          history = [];
          for (let m = 1; m <= MONTHS; m++) {
            let nextValue = 0;
            const detail = [];
            ASSETS.forEach(function (a) {
              const r = a.mean + a.vol * gauss();
              nextValue += (current * alloc[a.id] / 100) * (1 + r);
              detail.push({ id: a.id, r: r });
            });
            current = Math.max(0, nextValue);
            history.push({ month: m, value: current, detail: detail });
          }
          value = current;

          world.root.appendChild(chartSvg(history, capital));
          paintStores(alloc);
          world.coins('50%', '80px', 4);

          const last = history[history.length - 1];
          const lines = ctx.el('div', { class: 'mg-month-list' });
          lines.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'سرمایهٔ اولیه' }),
            ctx.el('b', { text: ctx.money(capital) })
          ]));
          lines.appendChild(ctx.el('div', { class: 'mg-month-line' }, [
            ctx.el('span', { text: 'ارزش پایانی' }),
            ctx.el('b', { text: ctx.money(last.value) })
          ]));
          card.appendChild(lines);

          const months = ctx.el('div', { class: 'mg-market-months' });
          history.forEach(function (h) {
            const row = ctx.el('div', { class: 'mg-market-month' });
            const pctChange = ((h.value / (h.month === 1 ? capital : history[h.month - 2].value)) - 1) * 100;
            row.appendChild(ctx.el('span', { text: 'ماه ' + toPersianDigits(h.month) }));
            const tags = ctx.el('div', { class: 'mg-market-tags' });
            h.detail.forEach(function (d) {
              const a = ASSETS.filter(function (x) { return x.id === d.id; })[0];
              tags.appendChild(ctx.el('span', { class: 'mg-tag ' + (d.r >= 0 ? 'is-up' : 'is-down'), text: a.emoji + ' ' + (d.r >= 0 ? '+' : '') + toPersianDigits(d.r.toFixed(1)) + '٪' }));
            });
            row.appendChild(tags);
            row.appendChild(ctx.el('b', { class: 'mg-market-change ' + (pctChange >= 0 ? 'is-up' : 'is-down'), text: (pctChange >= 0 ? '+' : '') + toPersianDigits(pctChange.toFixed(1)) + '٪' }));
            months.appendChild(row);
          });
          card.appendChild(months);

          const done = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '📊 کارنامهٔ سرمایه‌گذاری' });
          done.addEventListener('click', function () { ctx.sound('coin'); finishGame(); });
          card.appendChild(done);

          shell.appendChild(card);
          shell.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        function finishGame() {
          const totalReturn = (value / capital) - 1;
          const diversified = bestWeight <= 60;

          /* بازده مبنا: پرتفوی متعادل ۵۰/۳۰/۲۰ برای مقایسه */
          const benchMean = ASSETS.reduce(function (s, a) {
            const w = a.id === 'fund' ? 0.5 : a.id === 'gold' ? 0.3 : 0.2;
            return s + w * a.mean * MONTHS;
          }, 0);

          const returnScore = Math.max(0, Math.min(45, 22 + (totalReturn - benchMean) * 400));
          const diversityScore = diversified ? 35 : bestWeight <= 80 ? 20 : 8;
          const riskScore = Math.max(0, 20 - Math.round((bestWeight - 40) / 3));
          const score = Math.max(0, Math.min(100, Math.round(returnScore + diversityScore + riskScore)));
          const stars = starsFor(score);

          const lines = [];
          if (totalReturn >= 0) {
            lines.push({ tone: 'good', text: 'در شش ماه ' + toPersianDigits((totalReturn * 100).toFixed(1)) + '٪ رشد کردی؛ یعنی ' + ctx.money(value - capital) + ' بیشتر از سرمایهٔ اولیه.' });
          } else {
            lines.push({ tone: 'warn', text: 'در شش ماه ' + toPersianDigits(Math.abs(totalReturn * 100).toFixed(1)) + '٪ ضرر کردی. ضرر بخشی از سرمایه‌گذاری است؛ مهم این است که پولت را برای این ضرر لازم نداشته باشی.' });
          }
          if (diversified) {
            lines.push({ tone: 'good', text: 'سرمایه‌ات را پخش کردی؛ وقتی یک دارایی می‌افتد، دیگری بخشی از ضرر را جبران می‌کند.' });
          } else {
            lines.push({ tone: 'warn', text: 'بیشتر سرمایه‌ات در یک دارایی بود (' + toPersianDigits(bestWeight) + '٪). تنوع، ساده‌ترین راه کم کردن ریسک است.' });
          }
          lines.push({ tone: 'info', text: 'بازده بیشتر همیشه بهتر نیست؛ باید ببینی در برابر چه مقدار نوسان به دست آمده.' });

          ctx.finish({
            title: stars === 3 ? 'سرمایه‌گذاری مسئولانه!' : stars === 2 ? 'پرتفوی متعادل' : stars === 1 ? 'تجربهٔ خوبی گرفتی' : 'ریسک زیاد، نتیجهٔ نامطمئن',
            stars: stars,
            score: score,
            xp: 40 + Math.round(score * 0.9),
            coins: 30 + stars * 18,
            skillDelta: 9 + stars * 4,
            summary: 'ارزش پایانی: ' + ctx.money(value) + ' از ' + ctx.money(capital),
            metrics: [
              { label: 'بازده شش‌ماهه', value: toPersianDigits((totalReturn * 100).toFixed(1)) + '٪', tone: totalReturn >= 0 ? 'good' : 'bad' },
              { label: 'بزرگ‌ترین سهم', value: toPersianDigits(bestWeight) + '٪', tone: bestWeight > 60 ? 'warn' : 'good' },
              { label: 'ارزش پایانی', value: ctx.money(value) }
            ],
            lines: lines,
            lesson: 'سرمایه‌گذاری یعنی پولت را برای آینده کار بیندازی، نه شرط‌بندی. سه قاعده: فقط با پولی سرمایه‌گذاری کن که چند سال لازمش نداری، سرمایه را بین دارایی‌ها پخش کن، و بازده را همیشه همراه ریسک ببین. این بازی شبیه‌سازی است و توصیهٔ خرید واقعی نیست.'
          });
        }

        plan();
      }
    }
  });
})();
