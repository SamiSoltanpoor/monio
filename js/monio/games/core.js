/* -*- coding: utf-8 -*-
 * monio/games/core.js — «دنیای بازی» | زیرساخت مشترک
 *
 * این فایل فقط موتور مشترک است: ثبت بازی‌ها، ذخیرهٔ پیشرفت، سکه‌های مونیو،
 * مهارت‌ها، صدا و صفحهٔ نتیجه. منطق هر بازی در فایل خودش است تا هم قابل
 * نگهداری باشد و هم بتوان بازی تازه اضافه کرد.
 *
 * توجه: این نسخه یک نمونهٔ کاملِ محلی است (بدون سرور). امتیازها را خودِ
 * موتور بازی از روی تصمیم‌های بازیکن حساب می‌کند و ذخیره‌سازی محلی است؛
 * برای نسخهٔ تولیدی، همین امتیاز باید دوباره در سرور محاسبه شود.
 */
const MonioGames = (() => {
  const STORE = 'gameSaves';

  const SKILLS = {
    budget: { label: 'بودجه‌بندی', icon: '🧾' },
    saving: { label: 'پس‌انداز و هدف', icon: '🐖' },
    business: { label: 'کسب‌وکار', icon: '🏪' },
    invest: { label: 'سرمایه‌گذاری', icon: '📈' },
    econ: { label: 'اقتصاد شهری', icon: '🏙' }
  };

  const DEFS = {};
  const ORDER = [];
  let save = null;
  let hostEl = null;
  let currentId = null;

  /* ------------------------------------------------ ذخیره و پیشرفت ---- */

  function blank(id) {
    return {
      id: id,
      coins: 0,
      plays: 0,
      games: {},
      skills: { budget: 0, saving: 0, business: 0, invest: 0, econ: 0 },
      claimed: [],
      updatedAt: null
    };
  }

  async function loadSave(id) {
    let stored = null;
    try { stored = await Storage.get(STORE, id); } catch (e) { stored = null; }
    const s = blank(id);
    if (!stored) return s;
    return Object.assign(s, stored, {
      games: stored.games || {},
      claimed: Array.isArray(stored.claimed) ? stored.claimed : [],
      skills: Object.assign({ budget: 0, saving: 0, business: 0, invest: 0, econ: 0 }, stored.skills || {})
    });
  }

  async function persist() {
    if (!save) return;
    save.updatedAt = new Date().toISOString();
    try { await Storage.put(STORE, save); }
    catch (e) { console.warn('ذخیرهٔ بازی انجام نشد', e); }
  }

  async function ensureSave() {
    const p = State.activeProfile;
    if (!p) return null;
    if (!save || save.id !== p.id) save = await loadSave(p.id);
    return save;
  }

  /** بازهٔ سنی: تصمیم‌ها، بودجه‌ها و طول بازی با سن بازیکن تنظیم می‌شود. */
  function band(age) {
    const a = Number(age) || 12;
    if (a <= 11) return { key: 'kid', label: '۸ تا ۱۱ سال', scale: 0.75, rounds: 3 };
    if (a <= 15) return { key: 'teen', label: '۱۲ تا ۱۵ سال', scale: 1, rounds: 4 };
    return { key: 'pro', label: '۱۶ تا ۱۸ سال', scale: 1.3, rounds: 5 };
  }

  /* --------------------------------------------------------- صدا ---- */

  const Sound = (() => {
    let ac = null;
    let muted = !!Settings.get('mg_mute', false);

    function audio() {
      if (ac) return ac;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ac = new C(); } catch (e) { ac = null; }
      return ac;
    }

    function play(kind) {
      if (muted) return;
      const c = audio();
      if (!c) return;
      const map = {
        tap: [520],
        add: [620, 820],
        remove: [420, 320],
        good: [660, 880, 1046],
        bad: [320, 240],
        coin: [880, 1174, 1318],
        win: [660, 880, 1046, 1318]
      };
      const notes = map[kind] || map.tap;
      try {
        if (c.state === 'suspended') c.resume();
        const t0 = c.currentTime;
        notes.forEach(function (f, i) {
          const o = c.createOscillator();
          const g = c.createGain();
          const t = t0 + i * 0.075;
          o.type = 'triangle';
          o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
          o.connect(g).connect(c.destination);
          o.start(t);
          o.stop(t + 0.2);
        });
      } catch (e) { /* صدا اختیاری است */ }
    }

    return {
      play: play,
      isMuted: function () { return muted; },
      toggle: function () {
        muted = !muted;
        Settings.set('mg_mute', muted);
        if (!muted) play('tap');
        return muted;
      }
    };
  })();

  /* --------------------------------------------------- ثبت بازی‌ها ---- */

  function define(id, def) {
    if (!id || DEFS[id]) return;
    DEFS[id] = Object.assign({ id: id }, def);
    ORDER.push(id);
  }

  function list() { return ORDER.map(function (id) { return DEFS[id]; }); }
  function get(id) { return DEFS[id]; }

  /* ------------------------------------------------------- جایزه ---- */

  /**
   * امتیاز پایان بازی. امتیاز نه از ورودی بازیکن، بلکه از خروجی موتور
   * شبیه‌سازی می‌آید؛ همین مقدار هم مبنای XP و سکه است.
   */
  async function award(def, result) {
    const p = State.activeProfile;
    if (!p || !save) return { xp: 0, coins: 0, levelUp: false };
    const rec = save.games[def.id] || { plays: 0, best: 0, stars: 0 };
    rec.plays += 1;
    rec.best = Math.max(Number(rec.best) || 0, Math.round(Number(result.score) || 0));
    rec.stars = Math.max(Number(rec.stars) || 0, Math.round(Number(result.stars) || 0));
    rec.lastAt = new Date().toISOString();
    save.games[def.id] = rec;
    save.plays = (Number(save.plays) || 0) + 1;

    const coins = Math.max(0, Math.round(Number(result.coins) || 0));
    save.coins = (Number(save.coins) || 0) + coins;

    if (def.skill && SKILLS[def.skill]) {
      const delta = Math.max(0, Number(result.skillDelta) || 0);
      save.skills[def.skill] = Math.min(100, (Number(save.skills[def.skill]) || 0) + delta);
    }
    await persist();

    const xp = Math.max(0, Math.round(Number(result.xp) || 0));
    const before = Gamification.totalFor(p.id);
    let granted = false;
    if (xp > 0) {
      granted = await Gamification.award(p.id, 'mg_' + def.id + '_' + Date.now(), xp, 'دنیای بازی — ' + def.title);
    }
    return { xp: granted ? xp : 0, coins: coins, levelUp: XP.levelFor(before + xp) > XP.levelFor(before) };
  }

  /** افزودن سکه (جایزهٔ مأموریت‌ها) با ذخیرهٔ فوری. */
  async function claim(key, amount) {
    if (!save) return false;
    if ((save.claimed || []).indexOf(key) >= 0) return false;
    save.claimed = (save.claimed || []).concat(key);
    save.coins = (Number(save.coins) || 0) + Math.max(0, Math.round(Number(amount) || 0));
    await persist();
    return true;
  }

  /* -------------------------------------------------- ابزار نمایش ---- */

  function money(n) { return formatNum(Math.round(Number(n) || 0)) + ' تومان'; }
  function num(n) { return formatNum(Math.round(Number(n) || 0)); }

  function starsRow(count) {
    const box = el('div', { class: 'mg-stars', 'aria-label': 'امتیاز ' + toPersianDigits(count) + ' از ۳' });
    for (let i = 1; i <= 3; i++) {
      box.appendChild(el('span', { class: 'mg-star' + (i <= count ? ' is-on' : ''), text: '★' }));
    }
    return box;
  }

  function coinsPill(amount) {
    return el('span', { class: 'mg-coins-pill' }, [
      el('span', { class: 'mg-coin', 'aria-hidden': 'true', text: '🪙' }),
      el('span', { text: num(amount) })
    ]);
  }

  /* ------------------------------------------------ صحنهٔ دوبعدی ---- */

  /**
   * سازندهٔ صحنهٔ دوبعدی: آسمان، افق، زمین، اشیا و افکت‌ها. همهٔ بازی‌ها
   * صحنهٔ خود را با همین ابزار می‌سازند تا حس یک دنیای یکدست دوبعدی داشته
   * باشد؛ اشیا با CSS کشیده می‌شوند و هیچ تصویر یا کتابخانهٔ بیرونی لازم نیست.
   */
  const World = (() => {
    function create(theme) {
      const root = el('div', { class: 'mgw mgw--' + (theme || 'street'), 'aria-hidden': 'true' });
      root.appendChild(el('div', { class: 'mgw-sky' }, [
        el('span', { class: 'mgw-sun' }),
        el('span', { class: 'mgw-cloud is-a' }),
        el('span', { class: 'mgw-cloud is-b' }),
        el('span', { class: 'mgw-cloud is-c' })
      ]));
      const back = el('div', { class: 'mgw-back' });
      const ground = el('div', { class: 'mgw-ground' });
      const props = el('div', { class: 'mgw-props' });
      const fx = el('div', { class: 'mgw-fx' });
      root.appendChild(back);
      root.appendChild(ground);
      root.appendChild(props);
      root.appendChild(fx);

      function prop(host, cls, css, text) {
        const node = el('div', { class: 'mgw-prop ' + cls, style: css || '' });
        if (text != null) node.textContent = text;
        host.appendChild(node);
        return node;
      }

      /** آدمک دوبعدی (سر، تن و پا) که آرام نفس می‌کشد. */
      function person(css) {
        const node = el('div', { class: 'mgw-prop mgw-person', style: css || 'left:50%;bottom:24px;' });
        node.appendChild(el('span', { class: 'mgw-person-legs' }));
        node.appendChild(el('span', { class: 'mgw-person-arm' }));
        props.appendChild(node);
        return node;
      }

      /** بازیکن: آدمک + سبد خرید. */
      function player(css) {
        const wrap = el('div', { class: 'mgw-prop mgw-player', style: css || 'left:50%;bottom:24px;' });
        const who = el('div', { class: 'mgw-person' }, [
          el('span', { class: 'mgw-person-legs' }),
          el('span', { class: 'mgw-person-arm' })
        ]);
        wrap.appendChild(who);
        wrap.appendChild(el('div', { class: 'mgw-cart2' }, [
          el('span', { class: 'mgw-cart2-basket' }),
          el('span', { class: 'mgw-cart2-wheel is-l' }),
          el('span', { class: 'mgw-cart2-wheel is-r' })
        ]));
        props.appendChild(wrap);
        return wrap;
      }

      function coins(x, y, n) {
        const count = Math.max(1, Math.min(8, n || 3));
        for (let i = 0; i < count; i++) {
          const c = el('span', {
            class: 'mgw-coin',
            style: 'left:' + x + ';bottom:' + y + ';animation-delay:' + (i * 70) + 'ms;',
            text: '🪙'
          });
          fx.appendChild(c);
          setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 1100 + i * 70);
        }
      }

      function text(msg, x, y, tone) {
        const node = el('span', {
          class: 'mgw-float' + (tone ? ' is-' + tone : ''),
          style: 'left:' + x + ';bottom:' + y + ';',
          text: msg
        });
        fx.appendChild(node);
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 1250);
      }

      function pop(node) {
        if (!node) return;
        node.classList.remove('is-pop');
        void node.offsetWidth;
        node.classList.add('is-pop');
      }

      function shake() {
        root.classList.remove('is-shake');
        void root.offsetWidth;
        root.classList.add('is-shake');
      }

      return {
        root: root,
        sky: root.firstChild,
        back: back,
        ground: ground,
        props: props,
        fx: fx,
        add: function (node) { props.appendChild(node); return node; },
        prop: function (cls, css, txt) { return prop(props, cls, css, txt); },
        scene: function (cls, css, txt) { return prop(back, cls, css, txt); },
        person: person,
        player: player,
        coins: coins,
        text: text,
        pop: pop,
        shake: shake
      };
    }

    return { create: create };
  })();

  function topbar(def) {
    const bar = el('div', { class: 'mg-topbar' });
    const back = el('button', { class: 'mg-topback', type: 'button', 'aria-label': 'بازگشت به دنیای بازی' }, [
      el('span', { 'aria-hidden': 'true', text: '→' }),
      el('span', { text: 'دنیای بازی' })
    ]);
    back.addEventListener('click', function () { Sound.play('tap'); render(hostEl); });
    bar.appendChild(back);
    bar.appendChild(el('div', { class: 'mg-topbar-title', text: def.title }));
    const mute = el('button', {
      class: 'mg-mute', type: 'button',
      'aria-label': Sound.isMuted() ? 'روشن کردن صدا' : 'بی‌صدا کردن',
      title: 'صدا',
      text: Sound.isMuted() ? '🔇' : '🔊'
    });
    mute.addEventListener('click', function () {
      const m = Sound.toggle();
      mute.textContent = m ? '🔇' : '🔊';
      mute.setAttribute('aria-label', m ? 'روشن کردن صدا' : 'بی‌صدا کردن');
    });
    bar.appendChild(mute);
    return bar;
  }

  /* ------------------------------------------------ صفحهٔ نتیجه ---- */

  function resultScreen(ctx, def, result, reward) {
    const wrap = el('div', { class: 'mg-result' });
    const card = el('div', { class: 'mg-result-card' });
    card.appendChild(starsRow(result.stars));
    card.appendChild(el('h2', { class: 'mg-result-title', text: result.title || 'پایان مأموریت' }));
    if (result.summary) card.appendChild(el('p', { class: 'mg-result-summary', text: result.summary }));

    if (Array.isArray(result.metrics) && result.metrics.length) {
      const grid = el('div', { class: 'mg-metrics' });
      result.metrics.forEach(function (m) {
        grid.appendChild(el('div', { class: 'mg-metric' + (m.tone ? ' is-' + m.tone : '') }, [
          el('span', { class: 'mg-metric-label', text: m.label }),
          el('b', { class: 'mg-metric-value', text: m.value })
        ]));
      });
      card.appendChild(grid);
    }

    if (Array.isArray(result.lines) && result.lines.length) {
      const list = el('div', { class: 'mg-feedback' });
      result.lines.forEach(function (line) {
        list.appendChild(el('div', { class: 'mg-feedback-row is-' + (line.tone || 'info') }, [
          el('span', { class: 'mg-feedback-ico', 'aria-hidden': 'true', text: line.tone === 'good' ? '✅' : line.tone === 'warn' ? '⚠️' : '💡' }),
          el('span', { text: line.text })
        ]));
      });
      card.appendChild(list);
    }

    if (result.lesson) {
      card.appendChild(el('div', { class: 'mg-lesson' }, [
        el('div', { class: 'mg-lesson-head', text: 'درسِ این بازی' }),
        el('p', { text: result.lesson })
      ]));
    }

    const rewards = el('div', { class: 'mg-rewards' });
    rewards.appendChild(el('div', { class: 'mg-reward' }, [
      el('span', { class: 'mg-reward-ico', text: '⭐' }),
      el('b', { text: '+' + num(reward.xp) }),
      el('span', { text: 'تجربه (XP)' })
    ]));
    rewards.appendChild(el('div', { class: 'mg-reward' }, [
      el('span', { class: 'mg-reward-ico', text: '🪙' }),
      el('b', { text: '+' + num(reward.coins) }),
      el('span', { text: 'سکهٔ مونیو' })
    ]));
    if (def.skill && SKILLS[def.skill]) {
      rewards.appendChild(el('div', { class: 'mg-reward' }, [
        el('span', { class: 'mg-reward-ico', text: SKILLS[def.skill].icon }),
        el('b', { text: '+' + num(result.skillDelta || 0) + '٪' }),
        el('span', { text: 'مهارت ' + SKILLS[def.skill].label })
      ]));
    }
    card.appendChild(rewards);

    const actions = el('div', { class: 'mg-result-actions' });
    const again = el('button', { class: 'mg-btn is-primary', type: 'button', text: '↺ یک بار دیگر' });
    again.addEventListener('click', function () { Sound.play('tap'); open(def.id); });
    const hub = el('button', { class: 'mg-btn', type: 'button', text: 'بازگشت به دنیای بازی' });
    hub.addEventListener('click', function () { Sound.play('tap'); render(hostEl); });
    actions.appendChild(again);
    actions.appendChild(hub);
    card.appendChild(actions);

    wrap.appendChild(card);
    ctx.stage.appendChild(wrap);
    try { confetti(); } catch (e) {}
  }

  async function finish(ctx, def, result) {
    Sound.play(result.stars >= 2 ? 'win' : 'good');
    const reward = await award(def, result);
    ctx.stage.innerHTML = '';
    resultScreen(ctx, def, result, reward);
    ctx.stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* -------------------------------------------------- باز کردن بازی ---- */

  async function open(id) {
    const def = DEFS[id];
    const p = State.activeProfile;
    if (!def || !p || !hostEl) return;
    const s = await ensureSave();
    currentId = id;
    clear(hostEl);
    hostEl.appendChild(topbar(def));
    const stage = el('div', { class: 'mg-stage' });
    hostEl.appendChild(stage);
    hostEl.scrollTop = 0;
    const ctx = {
      def: def,
      save: s,
      profile: p,
      band: band(p.age),
      stage: stage,
      sound: Sound.play,
      money: money,
      num: num,
      el: el,
      goal: function (n) { return Math.round(n * band(p.age).scale); },
      world: World.create,
      finish: function (result) { return finish(ctx, def, result); },
      home: function () { render(hostEl); }
    };
    try {
      await def.render(ctx);
    } catch (e) {
      console.error(e);
      stage.appendChild(el('div', { class: 'mg-error', text: 'اجرای این بازی با خطا روبه‌رو شد. یک بار دیگر امتحان کن.' }));
    }
  }

  /* ------------------------------------------------------ میزبان ---- */

  async function render(root) {
    hostEl = root;
    currentId = null;
    const p = State.activeProfile;
    if (!p) { clear(root); root.appendChild(needLoginCard()); return; }
    const s = await ensureSave();
    clear(root);
    const hub = el('div', { class: 'mg-hub' });
    root.appendChild(hub);
    await MonioGamesHub.render(hub, {
      save: s,
      profile: p,
      band: band(p.age),
      games: list(),
      skills: SKILLS,
      open: open,
      sound: Sound,
      money: money,
      num: num
    });
  }

  return {
    define: define,
    get: get,
    list: list,
    render: render,
    open: open,
    claim: claim,
    save: function () { return save; },
    band: band,
    money: money,
    num: num,
    sound: Sound,
    skills: SKILLS,
    starsRow: starsRow,
    coinsPill: coinsPill,
    world: World.create
  };
})();
