/* -*- coding: utf-8 -*-
 * monio/games/hub.js — «دنیای بازی» | داشبورد اصلی
 *
 * صفحهٔ اول بازی‌ها: پروفایل بازیکن، سطح، سکه، مأموریت‌ها، مهارت‌ها و
 * شش کارت بازی. هر کارت تصویر و پیشرفت خودش را دارد.
 */
const MonioGamesHub = (() => {

  function avatarNode(avatar) {
    if (typeof window.avatarNode === 'function') return window.avatarNode(avatar);
    const box = el('div', { class: 'mg-avatar' });
    if (isAvatarImage(avatar)) {
      box.appendChild(el('img', { src: avatar, alt: '', loading: 'lazy' }));
    } else {
      box.appendChild(el('span', { text: avatar || '🙂' }));
    }
    return box;
  }

  function xpCard(ctx) {
    const p = ctx.profile;
    const xp = Gamification.totalFor(p.id);
    const level = XP.levelFor(xp);
    const next = XP.nextLevelXp(xp);
    const percent = XP.progressInLevel(xp);
    const done = ctx.games.filter(function (g) { return ctx.save.games[g.id]; }).length;

    const head = el('div', { class: 'mg-hero' });
    const who = el('div', { class: 'mg-hero-who' }, [
      avatarNode(p.avatar),
      el('div', { class: 'mg-hero-id' }, [
        el('div', { class: 'mg-hero-hello', text: 'سلام ' + p.name + ' 👋' }),
        el('div', { class: 'mg-hero-title', text: 'دنیای بازی' }),
        el('div', { class: 'mg-hero-sub', text: 'با تصمیم‌های مالی، دنیای خودت را بساز' })
      ])
    ]);

    const levelPill = el('div', { class: 'mg-level' }, [
      el('span', { class: 'mg-level-label', text: 'سطح' }),
      el('b', { text: toPersianDigits(level) }),
      el('span', { class: 'mg-level-xp', text: toPersianDigits(xp) + ' XP' })
    ]);

    head.appendChild(who);
    head.appendChild(levelPill);

    const bar = el('div', { class: 'mg-xpbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent) });
    bar.appendChild(el('span', { class: 'mg-xpbar-fill', style: 'width:' + percent + '%' }));
    head.appendChild(bar);
    head.appendChild(el('div', { class: 'mg-xpnote', text: toPersianDigits(Math.max(0, next - xp)) + ' XP تا سطح بعدی' }));

    const stats = el('div', { class: 'mg-hero-stats' });
    stats.appendChild(el('div', { class: 'mg-stat' }, [
      el('span', { class: 'mg-stat-ico', text: '🪙' }),
      el('b', { text: MonioGames.num(ctx.save.coins) }),
      el('span', { text: 'سکهٔ مونیو' })
    ]));
    stats.appendChild(el('div', { class: 'mg-stat' }, [
      el('span', { class: 'mg-stat-ico', text: '🎮' }),
      el('b', { text: toPersianDigits(done) + '/۶' }),
      el('span', { text: 'بازی انجام‌شده' })
    ]));
    stats.appendChild(el('div', { class: 'mg-stat' }, [
      el('span', { class: 'mg-stat-ico', text: '🔥' }),
      el('b', { text: toPersianDigits(ctx.save.plays || 0) }),
      el('span', { text: 'دور بازی' })
    ]));
    head.appendChild(stats);
    return head;
  }

  /* ------------------------------------------------------ مأموریت‌ها ---- */

  function missions(save) {
    const played = Object.keys(save.games || {});
    const maxStars = played.reduce(function (a, id) { return Math.max(a, save.games[id].stars || 0); }, 0);
    return [
      { key: 'm-first', title: 'اولین قدم', desc: 'یکی از بازی‌ها را تا آخر ببر.', done: played.length >= 1, coins: 40, progress: Math.min(1, played.length) },
      { key: 'm-stars3', title: 'سه‌ستاره شو', desc: 'در یک بازی هر سه ستاره را بگیر.', done: maxStars >= 3, coins: 80, progress: maxStars / 3 },
      { key: 'm-save', title: 'پس‌انداز حرفه‌ای', desc: 'در «هدف بزرگ من» حداقل ۲ ستاره بگیر.', done: ((save.games['savings-goal'] || {}).stars || 0) >= 2, coins: 90, progress: Math.min(1, ((save.games['savings-goal'] || {}).stars || 0) / 2) },
      { key: 'm-all', title: 'گشت‌وگذار در دنیا', desc: 'هر شش بازی را یک بار انجام بده.', done: played.length >= 6, coins: 150, progress: played.length / 6 }
    ];
  }

  function missionCard(ctx, root) {
    const box = el('div', { class: 'mg-panel mg-missions' });
    box.appendChild(el('div', { class: 'mg-panel-head' }, [
      el('span', { class: 'mg-panel-ico', text: '🎯' }),
      el('b', { text: 'مأموریت‌های امروز' }),
      el('span', { class: 'mg-panel-hint', text: 'با انجام دادن، سکه بگیر' })
    ]));

    missions(ctx.save).forEach(function (m) {
      const claimed = (ctx.save.claimed || []).indexOf(m.key) >= 0;
      const row = el('div', { class: 'mg-mission' + (claimed ? ' is-claimed' : m.done ? ' is-done' : '') });
      const info = el('div', { class: 'mg-mission-info' }, [
        el('b', { text: m.title }),
        el('span', { text: m.desc })
      ]);
      row.appendChild(info);
      const right = el('div', { class: 'mg-mission-right' });
      const track = el('div', { class: 'mg-mini-track' });
      track.appendChild(el('span', { style: 'width:' + Math.min(100, Math.round(m.progress * 100)) + '%' }));
      right.appendChild(track);
      if (claimed) {
        right.appendChild(el('span', { class: 'mg-mission-done', text: 'جایزه گرفته شد' }));
      } else if (m.done) {
        const btn = el('button', { class: 'mg-btn is-small is-coin', type: 'button', text: 'دریافت ' + toPersianDigits(m.coins) + ' 🪙' });
        btn.addEventListener('click', async function () {
          const ok = await MonioGames.claim(m.key, m.coins);
          if (ok) {
            MonioGames.sound.play('coin');
            toast('🎉 ' + toPersianDigits(m.coins) + ' سکهٔ مونیو گرفتی!', 'success');
            MonioGames.render(root);
          }
        });
        right.appendChild(btn);
      } else {
        right.appendChild(el('span', { class: 'mg-mission-prize', text: '🎁 ' + toPersianDigits(m.coins) + ' سکه' }));
      }
      row.appendChild(right);
      box.appendChild(row);
    });
    return box;
  }

  /* --------------------------------------------------------- مهارت‌ها ---- */

  function skillsCard(ctx) {
    const box = el('div', { class: 'mg-panel mg-skills' });
    box.appendChild(el('div', { class: 'mg-panel-head' }, [
      el('span', { class: 'mg-panel-ico', text: '🧠' }),
      el('b', { text: 'مهارت‌های مالی تو' })
    ]));
    Object.keys(MonioGames.skills).forEach(function (key) {
      const meta = MonioGames.skills[key];
      const value = Math.round((ctx.save.skills || {})[key] || 0);
      const row = el('div', { class: 'mg-skill' }, [
        el('span', { class: 'mg-skill-name', text: meta.icon + ' ' + meta.label }),
        el('span', { class: 'mg-skill-value', text: toPersianDigits(value) + '٪' })
      ]);
      const track = el('div', { class: 'mg-track' });
      track.appendChild(el('span', { class: 'mg-track-fill', style: 'width:' + value + '%' }));
      row.appendChild(track);
      box.appendChild(row);
    });
    return box;
  }

  /* --------------------------------------------------------- نشان‌ها ---- */

  function badgesCard(ctx) {
    const played = Object.keys(ctx.save.games || {});
    const maxStars = played.reduce(function (a, id) { return Math.max(a, ctx.save.games[id].stars || 0); }, 0);
    const maxSkill = Object.keys(ctx.save.skills || {}).reduce(function (a, k) { return Math.max(a, ctx.save.skills[k] || 0); }, 0);
    const list = [
      { ico: '🥇', title: 'اولین قدم', on: played.length >= 1 },
      { ico: '⭐', title: 'سه‌ستاره', on: maxStars >= 3 },
      { ico: '🏆', title: 'جهان‌گرد', on: played.length >= 6 },
      { ico: '🪙', title: 'سکه‌ساز', on: (ctx.save.coins || 0) >= 300 },
      { ico: '🧠', title: 'مهارت‌آموز', on: maxSkill >= 40 }
    ];
    const box = el('div', { class: 'mg-panel mg-badges' });
    box.appendChild(el('div', { class: 'mg-panel-head' }, [
      el('span', { class: 'mg-panel-ico', text: '🏅' }),
      el('b', { text: 'نشان‌ها' }),
      el('span', { class: 'mg-panel-hint', text: toPersianDigits(list.filter(function (b) { return b.on; }).length) + ' از ' + toPersianDigits(list.length) })
    ]));
    const row = el('div', { class: 'mg-badge-row' });
    list.forEach(function (b) {
      row.appendChild(el('div', { class: 'mg-badge' + (b.on ? ' is-on' : ''), title: b.title }, [
        el('span', { class: 'mg-badge-ico', text: b.ico }),
        el('span', { class: 'mg-badge-title', text: b.title })
      ]));
    });
    box.appendChild(row);
    return box;
  }

  /* ------------------------------------------------------ کارت بازی ---- */

  function gameCard(ctx, def) {
    const rec = ctx.save.games[def.id] || null;
    const stars = rec ? rec.stars || 0 : 0;
    const card = el('article', { class: 'mg-card' + (rec ? ' is-played' : '') });

    const media = el('div', { class: 'mg-card-media' });
    media.appendChild(el('img', { src: def.image, alt: 'تصویر ' + def.title, loading: 'lazy' }));
    media.appendChild(el('span', { class: 'mg-chip mg-chip-level is-' + (def.levelKey || 'easy'), text: def.level }));
    media.appendChild(el('span', { class: 'mg-chip mg-chip-time', text: '⏱ ' + def.minutes + ' دقیقه' }));
    card.appendChild(media);

    const body = el('div', { class: 'mg-card-body' });
    body.appendChild(el('h3', { class: 'mg-card-title', text: def.title }));
    body.appendChild(el('p', { class: 'mg-card-desc', text: def.desc }));

    const goalLine = el('div', { class: 'mg-card-goal' }, [
      el('span', { class: 'mg-card-goal-ico', text: '🎯' }),
      el('span', { text: def.goal })
    ]);
    body.appendChild(goalLine);

    const meta = el('div', { class: 'mg-card-meta' });
    const starRow = el('span', { class: 'mg-stars mg-stars-sm' });
    for (let i = 1; i <= 3; i++) starRow.appendChild(el('span', { class: 'mg-star' + (i <= stars ? ' is-on' : ''), text: '★' }));
    meta.appendChild(starRow);
    meta.appendChild(el('span', { class: 'mg-card-best', text: rec ? 'بهترین: ' + MonioGames.num(rec.best) : 'هنوز بازی نکرده‌ای' }));
    body.appendChild(meta);

    const progress = el('div', { class: 'mg-track mg-card-track' });
    progress.appendChild(el('span', { class: 'mg-track-fill', style: 'width:' + Math.round((stars / 3) * 100) + '%' }));
    body.appendChild(progress);

    const play = el('button', { class: 'mg-play', type: 'button' }, [
      el('span', { class: 'mg-play-ico', 'aria-hidden': 'true', text: '▶' }),
      el('span', { text: rec ? 'ادامهٔ بازی' : 'شروع بازی' })
    ]);
    play.addEventListener('click', function () {
      MonioGames.sound.play('tap');
      MonioGames.open(def.id);
    });
    body.appendChild(play);

    card.appendChild(body);
    return card;
  }

  /* ------------------------------------------------------------- رندر ---- */

  async function render(root, ctx) {
    root.appendChild(xpCard(ctx));

    const layout = el('div', { class: 'mg-layout' });
    const main = el('div', { class: 'mg-main' });
    const side = el('div', { class: 'mg-side' });

    main.appendChild(el('div', { class: 'mg-section-head' }, [
      el('h2', { text: 'بازی‌های دنیای مونیو' }),
      el('span', { text: '۶ بازی شبیه‌سازی مالی' })
    ]));
    const grid = el('div', { class: 'mg-grid' });
    ctx.games.forEach(function (def) { grid.appendChild(gameCard(ctx, def)); });
    main.appendChild(grid);

    side.appendChild(missionCard(ctx, root));
    side.appendChild(skillsCard(ctx));
    side.appendChild(badgesCard(ctx));

    const muteRow = el('div', { class: 'mg-panel mg-sound' }, [
      el('span', { class: 'mg-panel-ico', text: MonioGames.sound.isMuted() ? '🔇' : '🔊' }),
      el('div', { class: 'mg-sound-info' }, [
        el('b', { text: 'صدای بازی' }),
        el('span', { text: MonioGames.sound.isMuted() ? 'خاموش است' : 'روشن است' })
      ])
    ]);
    const soundBtn = el('button', { class: 'mg-btn is-small', type: 'button', text: MonioGames.sound.isMuted() ? 'روشن کن' : 'بی‌صدا کن' });
    soundBtn.addEventListener('click', function () {
      MonioGames.sound.toggle();
      MonioGames.render(root);
    });
    muteRow.appendChild(soundBtn);
    side.appendChild(muteRow);

    layout.appendChild(main);
    layout.appendChild(side);
    root.appendChild(layout);
  }

  return { render: render, missions: missions };
})();
