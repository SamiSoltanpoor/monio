/* -*- coding: utf-8 -*-
 * monio/games/my-business.js — «کسب‌وکار من»
 *
 * یک غرفهٔ آبمیوه: خرید مواد اولیه، قیمت‌گذاری، فروش روزانه و سود/زیان.
 * هر روز یک رویداد بازار (هوا، مسابقهٔ مدرسه…) تقاضا را عوض می‌کند.
 */
(function () {
  const UNIT_COST = 4000;
  const FAIR_PRICE = 10000;

  const EVENTS = [
    { title: 'هوای گرم', text: 'امروز هوا خیلی گرم است و همه دنبال نوشیدنی خنک‌اند.', mul: 1.35, tone: 'good' },
    { title: 'مسابقهٔ مدرسه', text: 'بعد از مسابقهٔ مدرسه بچه‌ها دسته‌دسته می‌آیند.', mul: 1.2, tone: 'good' },
    { title: 'هوای ابری', text: 'هوا ابری است و مشتری کمتر می‌آید.', mul: 0.75, tone: 'warn' },
    { title: 'رقیب تازه', text: 'یک غرفهٔ دیگر آن طرف خیابان باز شده است.', mul: 0.85, tone: 'warn' },
    { title: 'روز معمولی', text: 'روز آرامی است؛ بازار مثل همیشه است.', mul: 1, tone: 'info' }
  ];

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  MonioGames.define('my-business', {
    title: 'کسب‌وکار من',
    desc: 'غرفهٔ آبمیوه‌ات را بچرخان: مواد بخر، قیمت بگذار و سود بساز.',
    goal: 'سه روز سودآور و بدون دور ریختن مواد',
    image: 'assets/games/my-business.jpg',
    level: 'متوسط',
    levelKey: 'mid',
    minutes: '۶ تا ۱۰',
    skill: 'business',

    render: function (ctx) {
      const band = ctx.band;
      const DAYS = 3;
      const startCash = band.key === 'kid' ? 120000 : band.key === 'pro' ? 200000 : 150000;
      const targetProfit = band.key === 'kid' ? 60000 : band.key === 'pro' ? 120000 : 90000;
      const stage = ctx.stage;

      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/my-business.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '🍋 غرفهٔ آبمیوه' }));
      intro.appendChild(art);
      const body = ctx.el('div', { class: 'mg-intro-body' });
      body.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۲ • متوسط • ۶ تا ۱۰ دقیقه' }));
      body.appendChild(ctx.el('h2', { text: 'کسب‌وکار من' }));
      body.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'تو صاحب یک غرفهٔ آبمیوه هستی و ' + ctx.money(startCash) + ' سرمایه داری. هر لیوان مواد اولیه ' + ctx.money(UNIT_COST) + ' هزینه دارد. هر روز اول مواد می‌خری، بعد قیمت می‌گذاری و مغازه را باز می‌کنی. اگر قیمت خیلی بالا باشد مشتری نمی‌آید؛ اگر مواد اضافه بخری، دور می‌ریزد.' }));
      const objs = ctx.el('div', { class: 'mg-objectives' });
      [
        'هر روز فقط به اندازهٔ نیاز مواد بخر',
        'قیمتی بگذار که هم سود داشته باشد هم مشتری بیاورد',
        'در پایان سه روز بیشتر از ' + ctx.money(targetProfit) + ' سود کن',
        'هیچ روزی مواد خریداری‌شده را هدر نده'
      ].forEach(function (t, i) {
        objs.appendChild(ctx.el('div', { class: 'mg-objective' }, [
          ctx.el('span', { class: 'mg-objective-num', text: toPersianDigits(i + 1) }),
          ctx.el('span', { text: t })
        ]));
      });
      body.appendChild(objs);
      const start = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '🍋 غرفه را باز کن' });
      start.addEventListener('click', function () { ctx.sound('tap'); begin(); });
      body.appendChild(start);
      intro.appendChild(body);
      stage.appendChild(intro);

      function begin() {
        let day = 1;
        let cash = startCash;
        let price = 8000;
        let stock = 0;
        let profitTotal = 0;
        let revenueTotal = 0;
        let costTotal = 0;
        let soldTotal = 0;
        let wastedTotal = 0;
        let prices = [];

        const shell = ctx.el('div', { class: 'mg-sim' });
        stage.innerHTML = '';
        stage.appendChild(shell);

        function dayHeader() {
          return ctx.el('div', { class: 'mg-sim-head' }, [
            ctx.el('div', { class: 'mg-sim-day' }, [
              ctx.el('span', { class: 'mg-sim-day-label', text: 'روز' }),
              ctx.el('b', { text: toPersianDigits(day) + ' از ' + toPersianDigits(DAYS) })
            ]),
            ctx.el('div', { class: 'mg-sim-money' }, [
              ctx.el('span', { text: 'صندوق' }),
              ctx.el('b', { text: ctx.money(cash) })
            ]),
            ctx.el('div', { class: 'mg-sim-money is-soft' }, [
              ctx.el('span', { text: 'سود تا امروز' }),
              ctx.el('b', { text: ctx.money(profitTotal) })
            ])
          ]);
        }

        /** صحنهٔ دوبعدی غرفه: آسمان، ساختمان‌های پشت و مشتری‌ها. */
        function stallScene(customers) {
          const world = ctx.world('stall');
          world.scene('mgw-bld', 'left:14%;bottom:48px;--w:34px;--h:54px;--c:#D69376');
          world.scene('mgw-bld', 'left:25%;bottom:48px;--w:24px;--h:36px;--c:#EEB05D');
          world.scene('mgw-bld', 'left:86%;bottom:48px;--w:38px;--h:60px;--c:#D26707');
          world.scene('mgw-tree', 'left:5%;bottom:38px;');
          world.scene('mgw-tree', 'left:95%;bottom:38px;');

          const stall = world.prop('mgw-stall2', 'left:50%;bottom:26px;');
          stall.appendChild(ctx.el('span', { class: 'mgw-stall2-awning' }));
          stall.appendChild(ctx.el('span', { class: 'mgw-stall2-sign', text: '🍹 آبمیوهٔ تازه' }));
          const cups = ctx.el('span', { class: 'mgw-stall2-cups' });
          for (let i = 0; i < Math.min(6, customers); i++) cups.appendChild(ctx.el('span', { text: '🥤' }));
          stall.appendChild(cups);
          stall.appendChild(ctx.el('span', { class: 'mgw-stall2-counter' }));

          world.person('left:50%;bottom:58px;z-index:2;');
          const spots = ['15%', '29%', '71%', '85%', '22%'];
          for (let i = 0; i < Math.min(5, customers); i++) {
            world.person('left:' + spots[i] + ';bottom:' + (28 + (i % 2) * 6) + 'px;animation-delay:' + (i * 0.3) + 's;');
          }
          return world;
        }

        function setup() {
          shell.innerHTML = '';
          shell.appendChild(dayHeader());

          const world = stallScene(0);
          shell.appendChild(world.root);

          const panels = ctx.el('div', { class: 'mg-sim-grid' });

          /* خرید مواد */
          const buy = ctx.el('div', { class: 'mg-panel' });
          buy.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '🍋' }),
            ctx.el('b', { text: 'خرید مواد اولیه' })
          ]));
          const maxBuy = Math.max(0, Math.floor(cash / UNIT_COST));
          let qty = Math.min(20, maxBuy);
          const qtyValue = ctx.el('b', { class: 'mg-step-value', text: toPersianDigits(qty) + ' لیوان' });
          const qtyCost = ctx.el('div', { class: 'mg-step-hint' });
          const stepper = ctx.el('div', { class: 'mg-stepper' });
          const minus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'کمتر', text: '−' });
          const plus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'بیشتر', text: '+' });
          minus.addEventListener('click', function () { qty = Math.max(0, qty - 5); paintQty(); ctx.sound('tap'); });
          plus.addEventListener('click', function () { qty = Math.min(maxBuy, qty + 5); paintQty(); ctx.sound('tap'); });
          stepper.appendChild(minus);
          stepper.appendChild(qtyValue);
          stepper.appendChild(plus);
          buy.appendChild(stepper);
          buy.appendChild(qtyCost);
          function paintQty() {
            qtyValue.textContent = toPersianDigits(qty) + ' لیوان';
            qtyCost.textContent = qty ? 'هزینهٔ مواد: ' + ctx.money(qty * UNIT_COST) + ' • هر لیوان ' + ctx.money(UNIT_COST) : 'موادی خریداری نشده';
          }
          paintQty();
          panels.appendChild(buy);

          /* قیمت‌گذاری */
          const priceBox = ctx.el('div', { class: 'mg-panel' });
          priceBox.appendChild(ctx.el('div', { class: 'mg-panel-head' }, [
            ctx.el('span', { class: 'mg-panel-ico', text: '🏷' }),
            ctx.el('b', { text: 'قیمت هر لیوان' })
          ]));
          const priceValue = ctx.el('b', { class: 'mg-step-value', text: ctx.money(price) });
          const priceHint = ctx.el('div', { class: 'mg-step-hint' });
          const pStepper = ctx.el('div', { class: 'mg-stepper' });
          const pMinus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'ارزان‌تر', text: '−' });
          const pPlus = ctx.el('button', { class: 'mg-step-btn', type: 'button', 'aria-label': 'گران‌تر', text: '+' });
          pMinus.addEventListener('click', function () { price = Math.max(UNIT_COST + 2000, price - 1000); paintPrice(); ctx.sound('tap'); });
          pPlus.addEventListener('click', function () { price = Math.min(20000, price + 1000); paintPrice(); ctx.sound('tap'); });
          pStepper.appendChild(pMinus);
          pStepper.appendChild(priceValue);
          pStepper.appendChild(pPlus);
          priceBox.appendChild(pStepper);
          priceBox.appendChild(priceHint);
          function paintPrice() {
            priceValue.textContent = ctx.money(price);
            const margin = price - UNIT_COST;
            priceHint.textContent = 'سود هر لیوان: ' + ctx.money(margin) + (price > FAIR_PRICE ? ' • گران‌تر از بازار' : price < FAIR_PRICE ? ' • ارزان‌تر از بازار' : ' • قیمت بازار');
          }
          paintPrice();
          panels.appendChild(priceBox);

          shell.appendChild(panels);

          const run = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '☀️ مغازه را باز کن' });
          run.disabled = maxBuy < 5;
          if (run.disabled) run.textContent = 'پول کافی برای خرید مواد نیست';
          run.addEventListener('click', function () {
            if (qty < 5) { toast('حداقل ۵ لیوان مواد بخر.', 'warn'); ctx.sound('bad'); return; }
            const cost = qty * UNIT_COST;
            cash -= cost;
            costTotal += cost;
            stock = qty;
            prices.push(price);
            ctx.sound('coin');
            world.coins('50%', '72px', 5);
            const ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
            runDay(ev, stock, price, cost);
          });
          shell.appendChild(run);

          shell.appendChild(ctx.el('div', { class: 'mg-sim-tip', text: '💡 قیمت بازار برای هر لیوان حدود ' + ctx.money(FAIR_PRICE) + ' است؛ خیلی گران بفروشی، مشتری نمی‌آید.' }));
        }

        function runDay(ev, boughtStock, priceToday, cost) {
          const base = (band.key === 'kid' ? 11 : band.key === 'pro' ? 20 : 15) + Math.round(Math.random() * 5);
          const demand = Math.max(0, Math.round(base * Math.pow(FAIR_PRICE / priceToday, 1.4) * ev.mul));
          const sales = Math.min(boughtStock, demand);
          const revenue = sales * priceToday;
          const profit = revenue - cost;
          const wasted = boughtStock - sales;

          cash += revenue;
          revenueTotal += revenue;
          profitTotal += profit;
          soldTotal += sales;
          wastedTotal += wasted;

          const world = stallScene(Math.min(5, Math.round(sales / 3)));
          shell.innerHTML = '';
          shell.appendChild(dayHeader());
          shell.appendChild(world.root);

          const card = ctx.el('div', { class: 'mg-day' });
          card.appendChild(ctx.el('div', { class: 'mg-day-event is-' + ev.tone }, [
            ctx.el('span', { class: 'mg-day-event-ico', text: ev.mul >= 1 ? '🌤' : '🌧' }),
            ctx.el('div', {}, [
              ctx.el('b', { text: 'رویداد امروز: ' + ev.title }),
              ctx.el('span', { text: ev.text })
            ])
          ]));

          const rows = [
            { label: 'مواد خریداری‌شده', value: toPersianDigits(boughtStock) + ' لیوان' },
            { label: 'لیوان فروخته‌شده', value: toPersianDigits(sales) + ' لیوان' },
            { label: 'دور ریخته‌شده', value: toPersianDigits(wasted) + ' لیوان', tone: wasted > 4 ? 'bad' : wasted > 0 ? 'warn' : 'good' },
            { label: 'درآمد فروش', value: ctx.money(revenue) },
            { label: 'هزینهٔ مواد', value: ctx.money(cost) },
            { label: 'سود امروز', value: ctx.money(profit), tone: profit >= 0 ? 'good' : 'bad' }
          ];
          const table = ctx.el('div', { class: 'mg-day-rows' });
          rows.forEach(function (r) {
            table.appendChild(ctx.el('div', { class: 'mg-day-row' + (r.tone ? ' is-' + r.tone : '') }, [
              ctx.el('span', { text: r.label }),
              ctx.el('b', { text: r.value })
            ]));
          });
          card.appendChild(table);

          card.appendChild(ctx.el('p', { class: 'mg-day-lesson', text: wasted > 0
            ? 'برای روز بعد کمتر مواد بخر: ' + toPersianDigits(wasted) + ' لیوان دور ریخت و همان پول از سود کم کرد.'
            : 'دقیقاً به اندازهٔ فروش مواد خریدی؛ هیچ هزینه‌ای هدر نرفت.' }));

          const next = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button' });
          if (day < DAYS) {
            next.textContent = 'روز بعد →';
            next.addEventListener('click', function () { day += 1; stock = 0; ctx.sound('tap'); setup(); });
          } else {
            next.textContent = '📊 دیدن نتیجهٔ کسب‌وکار';
            next.addEventListener('click', function () { ctx.sound('coin'); finishGame(); });
          }
          card.appendChild(next);
          shell.appendChild(card);
        }

        function finishGame() {
          const avgPrice = prices.length ? prices.reduce(function (a, b) { return a + b; }, 0) / prices.length : 0;
          const profitShare = Math.max(0, Math.min(1, profitTotal / targetProfit));
          const made = soldTotal + wastedTotal;
          const soldRatio = made ? soldTotal / made : 0;
          const priceFit = Math.max(0, 1 - Math.abs(avgPrice - FAIR_PRICE) / FAIR_PRICE);
          const score = Math.max(0, Math.min(100, Math.round(profitShare * 60 + soldRatio * 25 + priceFit * 15)));
          const stars = starsFor(score);

          const lines = [];
          if (profitTotal > 0) {
            lines.push({ tone: 'good', text: 'در سه روز ' + ctx.money(profitTotal) + ' سود ساختی؛ یعنی درآمدت از هزینه‌ها بیشتر بود.' });
          } else {
            lines.push({ tone: 'warn', text: 'سودت ' + ctx.money(profitTotal) + ' شد. سود یعنی درآمد منهای هزینه؛ وقتی مواد بیشتر از فروش باشد، ضرر می‌کنی.' });
          }
          if (wastedTotal > 6) {
            lines.push({ tone: 'warn', text: toPersianDigits(wastedTotal) + ' لیوان دور ریخته شد. مواد اضافه، هزینهٔ پنهان کسب‌وکار است.' });
          } else {
            lines.push({ tone: 'good', text: 'مدیریت انبار خوب بود؛ تقریباً همهٔ مواد فروخته شد.' });
          }
          if (Math.abs(avgPrice - FAIR_PRICE) <= 1500) {
            lines.push({ tone: 'good', text: 'قیمت‌گذاری‌ات نزدیک بازار بود؛ هم مشتری راضی بود هم سود کردی.' });
          } else if (avgPrice > FAIR_PRICE) {
            lines.push({ tone: 'info', text: 'قیمتت از بازار بالاتر بود؛ مشتری کم آمد. قیمت بالا همیشه سود بیشتر نمی‌آورد.' });
          } else {
            lines.push({ tone: 'info', text: 'قیمتت از بازار پایین‌تر بود؛ مشتری زیاد آمد ولی سود هر لیوان کم شد.' });
          }

          ctx.finish({
            title: stars === 3 ? 'کسب‌وکار پررونق!' : stars === 2 ? 'کسب‌وکار خوب' : stars === 1 ? 'تجربهٔ خوبی گرفتی' : 'باید دوباره برنامه بریزی',
            stars: stars,
            score: score,
            xp: 35 + Math.round(score * 0.85),
            coins: 25 + stars * 18,
            skillDelta: 7 + stars * 4,
            summary: 'سود سه روز: ' + ctx.money(profitTotal) + ' • درآمد: ' + ctx.money(revenueTotal),
            metrics: [
              { label: 'سود کل', value: ctx.money(profitTotal), tone: profitTotal >= 0 ? 'good' : 'bad' },
              { label: 'فروش', value: toPersianDigits(soldTotal) + ' لیوان' },
              { label: 'مواد تلف‌شده', value: toPersianDigits(wastedTotal) + ' لیوان', tone: wastedTotal > 6 ? 'warn' : 'good' }
            ],
            lines: lines,
            lesson: 'سود = درآمد − هزینه. سه کار سود را بالا می‌برد: قیمت درست، خرید به‌اندازهٔ نیاز و کم کردن هدررفت. برای کسب‌وکار واقعی همیشه بخشی از پول را برای هزینه‌های پیش‌بینی‌نشده نگه دار.'
          });
        }

        setup();
      }
    }
  });
})();
