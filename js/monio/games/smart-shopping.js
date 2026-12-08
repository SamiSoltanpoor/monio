/* -*- coding: utf-8 -*-
 * monio/games/smart-shopping.js — «خرید هوشمندانه»
 *
 * سوپرمارکت دوبعدی: قفسه‌های کالا، قیمت و قیمت واحد، سبد خرید و پرداخت.
 * هدف: مدیریت بودجه، تشخیص نیاز از خواسته و مقایسهٔ قیمت.
 * همهٔ محاسبات از قیمت‌های همان قفسه انجام می‌شود (بدون ورودی آزاد بازیکن).
 */
(function () {
  const NEED_KEYS = ['milk', 'bread', 'fruit'];
  const NEED_LABEL = { milk: 'شیر', bread: 'نان', fruit: 'میوه' };

  const SHELVES = [
    {
      id: 'milk', title: 'لبنیات', ico: '🥛', need: true,
      items: [
        { sku: 'milk-1l', name: 'شیر پرچرب ۱ لیتری', price: 34000, unit: 'هر لیتر ۳۴٬۰۰۰ تومان', best: true, emoji: '🥛' },
        { sku: 'milk-900', name: 'شیر کم‌چرب ۹۰۰ میلی‌لیتری', price: 32000, unit: 'هر لیتر ۳۵٬۵۵۶ تومان', emoji: '🥛' }
      ]
    },
    {
      id: 'bread', title: 'نانوایی', ico: '🍞', need: true,
      items: [
        { sku: 'bread-sangak', name: 'نان سنگک تازه', price: 12000, unit: 'یک عدد', best: true, emoji: '🥖' },
        { sku: 'bread-pack', name: 'نان بسته‌بندی', price: 18000, unit: 'یک بسته', emoji: '🍞' }
      ]
    },
    {
      id: 'fruit', title: 'میوه‌فروشی', ico: '🍎', need: true,
      items: [
        { sku: 'fruit-apple', name: 'سیب ۱ کیلو', price: 48000, unit: 'هر کیلو ۴۸٬۰۰۰', best: true, emoji: '🍎' },
        { sku: 'fruit-banana', name: 'موز ۱ کیلو', price: 62000, unit: 'هر کیلو ۶۲٬۰۰۰', emoji: '🍌' }
      ]
    },
    {
      id: 'chocolate', title: 'خوراکی شیرین', ico: '🍫', need: false,
      items: [
        { sku: 'chocolate-bar', name: 'شکلات تخته‌ای', price: 25000, unit: 'یک تخته', emoji: '🍫' },
        { sku: 'chocolate-mini', name: 'شکلات کوچک', price: 12000, unit: 'یک عدد', best: true, emoji: '🍬' }
      ]
    },
    {
      id: 'juice', title: 'نوشیدنی', ico: '🧃', need: false,
      items: [
        { sku: 'juice-1l', name: 'آبمیوه ۱ لیتری', price: 38000, unit: 'هر لیتر ۳۸٬۰۰۰', best: true, emoji: '🧃' },
        { sku: 'juice-200', name: 'آبمیوه ۲۰۰ میلی‌لیتری', price: 12000, unit: 'هر لیتر ۶۰٬۰۰۰', emoji: '🥤' }
      ]
    },
    {
      id: 'icecream', title: 'بستنی', ico: '🍦', need: false,
      items: [
        { sku: 'ice-family', name: 'بستنی خانواده', price: 55000, unit: 'یک بسته', emoji: '🍨' },
        { sku: 'ice-small', name: 'بستنی کوچک', price: 22000, unit: 'یک عدد', best: true, emoji: '🍦' }
      ]
    },
    {
      id: 'snack', title: 'تنقلات', ico: '🍿', need: false,
      items: [
        { sku: 'snack-chips', name: 'چیپس', price: 25000, unit: 'یک بسته', emoji: '🥔' },
        { sku: 'snack-pop', name: 'پاپ‌کورن', price: 15000, unit: 'یک بسته', best: true, emoji: '🍿' }
      ]
    }
  ];

  const ALL_ITEMS = (function () {
    const all = [];
    SHELVES.forEach(function (shelf) {
      shelf.items.forEach(function (item) {
        all.push({
          sku: item.sku, name: item.name, price: item.price, unit: item.unit,
          best: !!item.best, emoji: item.emoji, shelf: shelf.id, need: shelf.need
        });
      });
    });
    return all;
  })();

  function itemBySku(sku) {
    for (let i = 0; i < ALL_ITEMS.length; i++) if (ALL_ITEMS[i].sku === sku) return ALL_ITEMS[i];
    return null;
  }

  function starsFor(score) {
    if (score >= 85) return 3;
    if (score >= 65) return 2;
    if (score >= 45) return 1;
    return 0;
  }

  MonioGames.define('smart-shopping', {
    title: 'خرید هوشمندانه',
    desc: 'با بودجهٔ محدود به سوپرمارکت برو؛ اول نیازها، بعد خواسته‌ها.',
    goal: 'خرید نیازهای خانه بدون رد کردن بودجه',
    image: 'assets/games/smart-shopping.jpg',
    level: 'آسان',
    levelKey: 'easy',
    minutes: '۵ تا ۸',
    skill: 'budget',

    render: function (ctx) {
      const band = ctx.band;
      const budget = band.key === 'kid' ? 400000 : band.key === 'pro' ? 600000 : 500000;
      const stage = ctx.stage;

      /* ------------------------------------------------ مقدمهٔ داستانی ---- */
      const intro = ctx.el('div', { class: 'mg-intro' });
      const art = ctx.el('div', { class: 'mg-intro-art' });
      art.appendChild(ctx.el('img', { src: 'assets/games/smart-shopping.jpg', alt: '' }));
      art.appendChild(ctx.el('span', { class: 'mg-intro-badge', text: '🛒 مأموریت خرید' }));
      intro.appendChild(art);

      const introBody = ctx.el('div', { class: 'mg-intro-body' });
      introBody.appendChild(ctx.el('div', { class: 'mg-kicker', text: 'بازی ۱ • آسان • ۵ تا ۸ دقیقه' }));
      introBody.appendChild(ctx.el('h2', { text: 'خرید هوشمندانه' }));
      introBody.appendChild(ctx.el('p', { class: 'mg-intro-story', text: 'خانواده‌ات برای خرید هفته ' + ctx.money(budget) + ' به تو داده‌اند. شیر، نان و میوه لازم است؛ بقیهٔ قفسه‌ها خواسته‌های توست. باید تا آخر خرید داخل بودجه بمانی و پول برای پس‌انداز هم باقی بگذاری.' }));

      const objs = ctx.el('div', { class: 'mg-objectives' });
      [
        'شیر، نان و میوه را بخر (نیازهای خانه)',
        'هیچ‌وقت بیشتر از بودجه خرج نکن',
        'در هر قفسه گزینهٔ به‌صرفه‌تر را انتخاب کن',
        'حداقل ۱۵٪ بودجه را برای پس‌انداز نگه دار'
      ].forEach(function (text, i) {
        objs.appendChild(ctx.el('div', { class: 'mg-objective' }, [
          ctx.el('span', { class: 'mg-objective-num', text: toPersianDigits(i + 1) }),
          ctx.el('span', { text: text })
        ]));
      });
      introBody.appendChild(objs);

      const start = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '🛒 وارد سوپرمارکت شو' });
      start.addEventListener('click', function () { ctx.sound('tap'); build(); });
      introBody.appendChild(start);
      intro.appendChild(introBody);
      stage.appendChild(intro);

      /* -------------------------------------------------- سوپرمارکت ---- */
      function build() {
        stage.innerHTML = '';
        const cart = {};
        const qtyEls = {};
        let combo = 0;

        /* ------------------------------ صحنهٔ دوبعدی سوپرمارکت ---- */
        const world = ctx.world('shop');
        const SHELF_COLORS = [
          ['#039FB8', '#EEB05D', '#7BB76D', '#D69376'],
          ['#401A87', '#D26707', '#039FB8', '#2B6A0F'],
          ['#A20222', '#EEB05D', '#039FB8', '#7BB76D'],
          ['#2B6A0F', '#D69376', '#D26707', '#024BB1']
        ];
        [[11, 0], [31, 1], [69, 2], [89, 3]].forEach(function (pair) {
          const shelf = world.prop('mgw-shelf', 'left:' + pair[0] + '%;bottom:30px;--w:74px;--h:92px;');
          for (let r = 0; r < 3; r++) {
            const row = ctx.el('div', { class: 'mgw-shelf-row' });
            for (let i = 0; i < 4; i++) {
              row.appendChild(ctx.el('span', { class: 'mgw-good', style: '--c:' + SHELF_COLORS[pair[1]][(r + i) % 4] }));
            }
            shelf.appendChild(row);
          }
        });
        world.scene('mgw-bld', 'left:50%;bottom:196px;--w:22px;--h:26px;--c:#D69376');
        world.scene('mgw-bld', 'left:60%;bottom:196px;--w:18px;--h:20px;--c:#EEB05D');
        const shopper = world.player('left:50%;bottom:20px;');
        const bubble = world.prop('mgw-bubble', 'left:50%;bottom:112px;', 'سبد خالی • ۰ قلم');
        stage.appendChild(world.root);

        const shell = ctx.el('div', { class: 'mg-shop' });
        const main = ctx.el('div', { class: 'mg-shop-main' });

        const hud = ctx.el('div', { class: 'mg-shop-hud' });
        const budgetChip = ctx.el('div', { class: 'mg-hud-chip' });
        const spentChip = ctx.el('div', { class: 'mg-hud-chip' });
        const leftChip = ctx.el('div', { class: 'mg-hud-chip is-left' });
        hud.appendChild(budgetChip);
        hud.appendChild(spentChip);
        hud.appendChild(leftChip);
        main.appendChild(hud);

        const needsRow = ctx.el('div', { class: 'mg-needs' });
        main.appendChild(needsRow);

        const aisles = ctx.el('div', { class: 'mg-aisles' });
        SHELVES.forEach(function (shelf) {
          const row = ctx.el('section', { class: 'mg-aisle' });
          const head = ctx.el('div', { class: 'mg-aisle-head' }, [
            ctx.el('span', { class: 'mg-aisle-ico', text: shelf.ico }),
            ctx.el('b', { text: shelf.title }),
            ctx.el('span', { class: 'mg-aisle-tag ' + (shelf.need ? 'is-need' : 'is-want'), text: shelf.need ? 'نیاز' : 'خواسته' })
          ]);
          row.appendChild(head);

          const grid = ctx.el('div', { class: 'mg-products' });
          shelf.items.forEach(function (item) {
            const btn = ctx.el('button', { class: 'mg-prod', type: 'button', 'aria-label': 'افزودن ' + item.name });
            btn.appendChild(ctx.el('span', { class: 'mg-prod-emoji', 'aria-hidden': 'true', text: item.emoji }));
            btn.appendChild(ctx.el('b', { class: 'mg-prod-name', text: item.name }));
            btn.appendChild(ctx.el('span', { class: 'mg-prod-price', text: ctx.money(item.price) }));
            btn.appendChild(ctx.el('span', { class: 'mg-prod-unit', text: item.unit }));
            if (item.best) btn.appendChild(ctx.el('span', { class: 'mg-prod-best', text: '⭐ ارزش بهتر' }));
            const qty = ctx.el('span', { class: 'mg-prod-qty' });
            qtyEls[item.sku] = qty;
            btn.appendChild(qty);
            btn.addEventListener('click', function () {
              cart[item.sku] = Math.min(5, (cart[item.sku] || 0) + 1);
              ctx.sound('add');
              combo = item.best ? combo + 1 : 0;
              world.coins('50%', '58px', item.best ? 3 : 1);
              world.text(
                item.best ? (combo > 1 ? '🔥 کمبو ×' + toPersianDigits(combo) : '⭐ ارزش بهتر') : 'به سبد رفت',
                '50%', '96px', item.best ? 'good' : ''
              );
              world.pop(shopper);
              refresh();
            });
            grid.appendChild(btn);
          });
          row.appendChild(grid);
          aisles.appendChild(row);
        });
        main.appendChild(aisles);

        /* ----------------------------------------------------- سبد ---- */
        const aside = ctx.el('aside', { class: 'mg-cart' });
        aside.appendChild(ctx.el('div', { class: 'mg-cart-head' }, [
          ctx.el('span', { class: 'mg-cart-ico', text: '🧺' }),
          ctx.el('b', { text: 'سبد خرید' })
        ]));
        const cartList = ctx.el('div', { class: 'mg-cart-list' });
        const cartEmpty = ctx.el('div', { class: 'mg-cart-empty', text: 'سبد خالی است. از قفسه‌ها جنس بردار.' });
        const totals = ctx.el('div', { class: 'mg-cart-totals' });
        const note = ctx.el('div', { class: 'mg-cart-note' });
        const pay = ctx.el('button', { class: 'mg-btn is-primary is-wide', type: 'button', text: '💳 پرداخت در صندوق' });
        aside.appendChild(cartList);
        aside.appendChild(cartEmpty);
        aside.appendChild(totals);
        aside.appendChild(note);
        aside.appendChild(pay);

        shell.appendChild(main);
        shell.appendChild(aside);
        stage.appendChild(shell);

        function totalsOf() {
          let spent = 0, needs = 0, wants = 0, count = 0;
          Object.keys(cart).forEach(function (sku) {
            const q = cart[sku];
            if (!q) return;
            const it = itemBySku(sku);
            const line = it.price * q;
            spent += line;
            count += q;
            if (it.need) needs += line; else wants += line;
          });
          return { spent: spent, needs: needs, wants: wants, count: count, left: budget - spent };
        }

        function setChip(node, label, value) {
          node.innerHTML = '';
          node.appendChild(ctx.el('span', { text: label }));
          node.appendChild(ctx.el('b', { text: value }));
        }

        function refresh() {
          const t = totalsOf();
          setChip(budgetChip, 'بودجه', ctx.money(budget));
          setChip(spentChip, 'خرج‌شده', ctx.money(t.spent));
          setChip(leftChip, 'باقی‌مانده', ctx.money(t.left));
          leftChip.className = 'mg-hud-chip is-left' + (t.left < 0 ? ' is-over' : t.left < budget * 0.15 ? ' is-tight' : ' is-ok');
          bubble.textContent = t.count
            ? 'سبد: ' + toPersianDigits(t.count) + ' قلم • ' + ctx.money(t.spent)
            : 'سبد خالی • ۰ قلم';

          needsRow.innerHTML = '';
          NEED_KEYS.forEach(function (key) {
            const bought = Object.keys(cart).some(function (sku) {
              return cart[sku] > 0 && itemBySku(sku).shelf === key;
            });
            needsRow.appendChild(ctx.el('span', { class: 'mg-need' + (bought ? ' is-done' : ''), text: (bought ? '✅ ' : '⭕ ') + NEED_LABEL[key] }));
          });
          needsRow.appendChild(ctx.el('span', { class: 'mg-need-hint', text: ctx.num(t.count) + ' قلم در سبد' }));

          Object.keys(qtyEls).forEach(function (sku) {
            const q = cart[sku] || 0;
            qtyEls[sku].textContent = q > 0 ? '× ' + toPersianDigits(q) : '';
            qtyEls[sku].parentElement.classList.toggle('is-in-cart', q > 0);
          });

          cartList.innerHTML = '';
          const keys = Object.keys(cart).filter(function (k) { return cart[k] > 0; });
          cartEmpty.style.display = keys.length ? 'none' : '';
          keys.forEach(function (sku) {
            const it = itemBySku(sku);
            const row = ctx.el('div', { class: 'mg-cart-item' });
            row.appendChild(ctx.el('span', { class: 'mg-cart-emoji', 'aria-hidden': 'true', text: it.emoji }));
            row.appendChild(ctx.el('div', { class: 'mg-cart-info' }, [
              ctx.el('b', { text: it.name }),
              ctx.el('span', { text: ctx.money(it.price) + ' × ' + toPersianDigits(cart[sku]) })
            ]));
            const ctrl = ctx.el('div', { class: 'mg-qty' });
            const minus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'کم کردن ' + it.name, text: '−' });
            minus.addEventListener('click', function () {
              cart[sku] = Math.max(0, cart[sku] - 1);
              ctx.sound('remove');
              refresh();
            });
            const plus = ctx.el('button', { class: 'mg-qty-btn', type: 'button', 'aria-label': 'زیاد کردن ' + it.name, text: '+' });
            plus.addEventListener('click', function () {
              cart[sku] = Math.min(5, cart[sku] + 1);
              ctx.sound('add');
              refresh();
            });
            ctrl.appendChild(minus);
            ctrl.appendChild(ctx.el('b', { text: toPersianDigits(cart[sku]) }));
            ctrl.appendChild(plus);
            row.appendChild(ctrl);
            cartList.appendChild(row);
          });

          totals.innerHTML = '';
          totals.appendChild(ctx.el('div', { class: 'mg-cart-total' }, [
            ctx.el('span', { text: 'جمع سبد' }),
            ctx.el('b', { text: ctx.money(t.spent) })
          ]));
          totals.appendChild(ctx.el('div', { class: 'mg-cart-total is-small' }, [
            ctx.el('span', { text: 'نیاز / خواسته' }),
            ctx.el('b', { text: ctx.money(t.needs) + ' / ' + ctx.money(t.wants) })
          ]));

          const over = t.left < 0;
          pay.disabled = !keys.length || over;
          pay.classList.toggle('is-disabled', pay.disabled);
          if (!keys.length) {
            note.className = 'mg-cart-note';
            note.textContent = '';
          } else if (over) {
            note.className = 'mg-cart-note is-bad';
            note.textContent = '⛔ ' + ctx.money(Math.abs(t.left)) + ' بیشتر از بودجه شد؛ چند قلم را کم کن.';
          } else if (t.left < budget * 0.15) {
            note.className = 'mg-cart-note is-warn';
            note.textContent = '⚠️ کمتر از ۱۵٪ بودجه برای پس‌انداز مانده.';
          } else {
            note.className = 'mg-cart-note is-ok';
            note.textContent = '✅ داخل بودجه‌ای؛ ' + ctx.money(t.left) + ' برای پس‌انداز می‌ماند.';
          }
        }

        pay.addEventListener('click', function () {
          const t = totalsOf();
          if (!t.count) return;
          if (t.left < 0) { ctx.sound('bad'); world.shake(); return; }
          ctx.sound('coin');
          ctx.finish(evaluate(cart, t, budget));
        });

        refresh();
      }

      /* ------------------------------------------- ارزیابی تصمیم‌ها ---- */
      function evaluate(cart, t, budget) {
        const bought = Object.keys(cart).filter(function (sku) { return cart[sku] > 0; }).map(itemBySku);
        const boughtNeeds = NEED_KEYS.filter(function (key) {
          return bought.some(function (it) { return it.shelf === key; });
        });

        const needsScore = (boughtNeeds.length / NEED_KEYS.length) * 40;

        const shelvesBought = {};
        bought.forEach(function (it) { shelvesBought[it.shelf] = true; });
        const comparable = Object.keys(shelvesBought);
        const bestChosen = bought.filter(function (it) { return it.best; });
        const bestShelves = {};
        bestChosen.forEach(function (it) { bestShelves[it.shelf] = true; });
        const valueScore = comparable.length ? (Object.keys(bestShelves).length / comparable.length) * 15 : 0;

        const share = t.spent ? t.wants / t.spent : 0;
        const wantsScore = t.spent
          ? Math.max(0, Math.min(20, share <= 0.35 ? 20 : 20 * (1 - (share - 0.35) / 0.5)))
          : 0;

        const leftover = budget - t.spent;
        const leftScore = leftover >= budget * 0.15 ? 10 : Math.max(0, 10 * (leftover / (budget * 0.15)));
        const budgetScore = leftover >= 0 ? 15 : 0;

        const score = Math.max(0, Math.min(100, Math.round(needsScore + valueScore + wantsScore + leftScore + budgetScore)));
        const stars = starsFor(score);

        const lines = [];
        if (boughtNeeds.length === NEED_KEYS.length) {
          lines.push({ tone: 'good', text: 'همهٔ نیازهای خانه را خریدی: شیر، نان و میوه.' });
        } else {
          const missing = NEED_KEYS.filter(function (k) { return boughtNeeds.indexOf(k) < 0; }).map(function (k) { return NEED_LABEL[k]; });
          lines.push({ tone: 'warn', text: 'این نیازها جا ماند: ' + missing.join('، ') + '. نیازها باید قبل از خواسته‌ها خریداری شوند.' });
        }

        if (!share) {
          lines.push({ tone: 'info', text: 'کل خریدت نیاز بود؛ عالی، اما یک خواستهٔ کوچک هم اشکالی ندارد.' });
        } else if (share <= 0.35) {
          lines.push({ tone: 'good', text: 'فقط ' + toPersianDigits(Math.round(share * 100)) + '٪ پولت خرج خواسته‌ها شد؛ تعادل خوبی ساختی.' });
        } else if (share <= 0.5) {
          lines.push({ tone: 'info', text: toPersianDigits(Math.round(share * 100)) + '٪ پولت خرج خواسته‌ها شد؛ کمی زیاد است. اول نیاز، بعد خواسته.' });
        } else {
          lines.push({ tone: 'warn', text: 'بیشتر از نیمی از پولت (' + toPersianDigits(Math.round(share * 100)) + '٪) خرج خواسته‌ها شد. برای همین پس‌انداز کم ماند.' });
        }

        if (comparable.length && Object.keys(bestShelves).length === comparable.length) {
          lines.push({ tone: 'good', text: 'در همهٔ قفسه‌ها گزینهٔ به‌صرفه‌تر را انتخاب کردی؛ قیمت واحد را خوب مقایسه می‌کنی.' });
        } else if (comparable.length) {
          lines.push({ tone: 'info', text: 'قیمت واحد را مقایسه کن: مثلاً آبمیوهٔ ۱ لیتری هر لیتر ۳۸٬۰۰۰ تومان است ولی بطری ۲۰۰ میلی‌لیتری هر لیتر ۶۰٬۰۰۰ تومان.' });
        }

        if (leftover >= budget * 0.15) {
          lines.push({ tone: 'good', text: ctx.money(leftover) + ' باقی ماند؛ همین پول می‌تواند اولین قدم پس‌انداز باشد.' });
        } else {
          lines.push({ tone: 'warn', text: 'تنها ' + ctx.money(Math.max(0, leftover)) + ' باقی ماند؛ برای پس‌انداز حداقل ۱۵٪ بودجه لازم است.' });
        }

        const title = stars === 3 ? 'خرید حرفه‌ای! سه‌ستاره' :
          stars === 2 ? 'خرید خوب بود' :
          stars === 1 ? 'خریدت جای بهتر شدن دارد' : 'باید دوباره برنامه بریزی';

        return {
          title: title,
          stars: stars,
          score: score,
          xp: 30 + Math.round(score * 0.8),
          coins: 20 + stars * 15,
          skillDelta: 6 + stars * 4,
          summary: 'جمع خرید ' + ctx.money(t.spent) + ' از ' + ctx.money(budget) + ' بود.',
          metrics: [
            { label: 'جمع سبد', value: ctx.money(t.spent) },
            { label: 'باقی‌مانده', value: ctx.money(t.left), tone: t.left < 0 ? 'bad' : 'good' },
            { label: 'سهم خواسته‌ها', value: toPersianDigits(Math.round(share * 100)) + '٪' }
          ],
          lines: lines,
          lesson: 'خرید هوشمندانه سه قدم دارد: اول فهرست نیازها را بنویس، دوم قیمت واحد کالاها را با هم مقایسه کن، سوم قبل از پرداخت مطمئن شو پولی برای پس‌انداز باقی می‌ماند.'
        };
      }
    }
  });
})();
