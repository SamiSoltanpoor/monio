/* -*- coding: utf-8 -*-
 * cursor.js — نشانگر ماوس کودکانهٔ مونیو
 * ---------------------------------------------------------------------------
 * سکهٔ خندان با تعقیب فنری (کمی جلو می‌زند)، نگاه به سمت حرکت، حلقهٔ
 * رنگین‌کمانیِ آرام، دنبالهٔ ستاره و کلیکِ همراه با انفجار رنگ.
 * روی دستگاه لمسی و در حالت «کاهش حرکت» خاموش است و روی کادرهای متنی
 * نشانگر متنی خود مرورگر می‌ماند.
 */
(function () {
  'use strict';

  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine) return;

  var doc = document;
  var html = doc.documentElement;
  var body = doc.body || html;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var COLORS = [
    ['#FFC21A', '#FF9F1A'],
    ['#FF6B8B', '#F0388C'],
    ['#10B5C9', '#2457E6'],
    ['#7A4DF0', '#B05CF0'],
    ['#7CBF3F', '#10B5C9']
  ];
  var INTERACTIVE = 'a, button, [role="button"], summary, label, select, .btn, .part, .chap, .tile, .card, .chip, .tab';

  /* ---------- ساخت نشانگر ---------- */
  var cursor = doc.createElement('div');
  cursor.className = 'mn-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML =
    '<div class="mn-glow"></div>' +
    '<div class="mn-ring-wrap"><div class="mn-ring"></div></div>' +
    '<div class="mn-coin">' +
      '<div class="mn-coin-body"></div>' +
      '<div class="mn-face">' +
        '<div class="mn-eyes"><i class="mn-eye l"></i><i class="mn-eye r"></i></div>' +
        '<i class="mn-blush l"></i><i class="mn-blush r"></i>' +
        '<i class="mn-mouth"></i>' +
      '</div>' +
    '</div>';

  var trail = doc.createElement('div');
  trail.className = 'mn-trail';
  trail.setAttribute('aria-hidden', 'true');

  var pops = doc.createElement('div');
  pops.className = 'mn-pops';
  pops.setAttribute('aria-hidden', 'true');

  body.appendChild(cursor);
  body.appendChild(trail);
  body.appendChild(pops);
  html.classList.add('mn-cursor-on');

  var ringWrap = cursor.querySelector('.mn-ring-wrap');
  var face = cursor.querySelector('.mn-face');

  /* ---------- وضعیت ---------- */
  var tx = -200, ty = -200;   // جای واقعی اشاره‌گر
  var cx = -200, cy = -200;   // جای سکه (فنری)
  var vx = 0, vy = 0;         // سرعت سکه
  var rx = -200, ry = -200;   // جای حلقه (نرم و دیرتر)
  var lastX = -200, lastY = -200;
  var lastSpark = 0;
  var started = false;
  var visible = false;
  var pumping = false;
  var lastT = 0;

  function isTextTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      var t = (el.getAttribute('type') || 'text').toLowerCase();
      return t !== 'checkbox' && t !== 'radio' && t !== 'range' && t !== 'color' &&
             t !== 'file' && t !== 'button' && t !== 'submit' && t !== 'reset';
    }
    return false;
  }

  function show() {
    if (visible) return;
    visible = true;
    cursor.classList.add('mn-live');
    cursor.classList.remove('mn-hidden');
  }

  function hide() {
    visible = false;
    cursor.classList.remove('mn-live');
  }

  /* ---------- ستاره و موج ---------- */
  function spawnSpark(x, y, opts) {
    var o = opts || {};
    var pair = COLORS[(Math.random() * COLORS.length) | 0];
    var el = doc.createElement(o.dot ? 'i' : 'i');
    el.className = o.dot ? 'mn-dot' : 'mn-spark';
    var size = o.size || (6 + Math.random() * 5);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.width = el.style.height = size + 'px';
    el.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px';
    el.style.setProperty('--mn-c1', o.color || pair[0]);
    var ang = o.angle != null ? o.angle : Math.random() * Math.PI * 2;
    var dist = o.dist || (9 + Math.random() * 16);
    el.style.setProperty('--mn-dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
    el.style.setProperty('--mn-dy', (Math.sin(ang) * dist - 7).toFixed(1) + 'px');
    el.style.setProperty('--mn-rot', ((Math.random() * 220 - 110) | 0) + 'deg');
    el.style.setProperty('--mn-life', (0.55 + Math.random() * 0.4).toFixed(2) + 's');
    el.addEventListener('animationend', function () { el.remove(); });
    trail.appendChild(el);

    /* سقف تعداد تا صفحه شلوغ نشود */
    while (trail.childNodes.length > 26) {
      trail.removeChild(trail.firstChild);
    }
  }

  function burst(x, y) {
    for (var i = 0; i < 9; i++) {
      var pair = COLORS[i % COLORS.length];
      spawnSpark(x, y, {
        angle: (Math.PI * 2 * i) / 9 + Math.random() * 0.45,
        dist: 16 + Math.random() * 20,
        size: 6 + Math.random() * 6,
        color: pair[0],
        dot: i % 3 === 0
      });
    }
    var p = doc.createElement('i');
    p.className = 'mn-pop';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.setProperty('--mn-c2', COLORS[(Math.random() * COLORS.length) | 0][1]);
    p.addEventListener('animationend', function () { p.remove(); });
    pops.appendChild(p);
    while (pops.childNodes.length > 5) pops.removeChild(pops.firstChild);
  }

  /* ---------- حلقهٔ حرکت ---------- */
  function tick(now) {
    if (!lastT) lastT = now;
    var dt = Math.min(34, now - lastT) / 16.667;
    lastT = now;

    if (reduce) {
      cx = tx; cy = ty; rx = tx; ry = ty;
    } else {
      /* فنر: تعقیب با کمی جلو زدن و بازگشت */
      var k = 0.24, damp = Math.pow(0.74, dt);
      vx = (vx + (tx - cx) * k * dt) * damp;
      vy = (vy + (ty - cy) * k * dt) * damp;
      cx += vx * dt;
      cy += vy * dt;

      /* حلقه دیرتر می‌رسد */
      rx += (cx - rx) * 0.16 * dt;
      ry += (cy - ry) * 0.16 * dt;
    }

    cursor.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
    ringWrap.style.transform = 'translate3d(' + (rx - cx).toFixed(2) + 'px,' + (ry - cy).toFixed(2) + 'px,0)';

    if (!reduce) {
      /* سکه با سرعت حرکت کمی می‌چرخد و چشم‌ها به همان سمت نگاه می‌کنند */
      var rot = Math.max(-20, Math.min(20, vx * 1.5));
      var coin = cursor.querySelector('.mn-coin');
      coin.style.transform = 'rotate(' + rot.toFixed(2) + 'deg)';
      var lx = Math.max(-1.4, Math.min(1.4, vx * 0.09));
      var ly = Math.max(-1.2, Math.min(1.2, vy * 0.09));
      face.style.setProperty('--mn-look-x', lx.toFixed(2) + 'px');
      face.style.setProperty('--mn-look-y', ly.toFixed(2) + 'px');
    }

    var active = Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2 ||
                 Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05 ||
                 Math.abs(cx - rx) > 0.2 || Math.abs(cy - ry) > 0.2;
    if (active) {
      requestAnimationFrame(tick);
    } else {
      pumping = false;
      lastT = 0;
    }
  }

  function pump() {
    if (pumping) return;
    pumping = true;
    requestAnimationFrame(tick);
  }

  /* ---------- رویدادها ---------- */
  doc.addEventListener('pointermove', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;

    tx = e.clientX;
    ty = e.clientY;

    if (!started) {
      started = true;
      cx = rx = tx;
      cy = ry = ty;
      cursor.style.transition = 'none';
      requestAnimationFrame(function () { cursor.style.transition = ''; });
    }
    show();
    pump();

    if (!reduce) {
      var dx = tx - lastX, dy = ty - lastY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var now = performance.now();
      if (dist > 11 && now - lastSpark > 60) {
        lastSpark = now;
        spawnSpark(tx + (Math.random() * 10 - 5), ty + (Math.random() * 10 - 5), {
          dist: 6 + Math.random() * 12,
          size: 4.5 + Math.random() * 5,
          dot: Math.random() > 0.72
        });
      }
    }

    lastX = tx;
    lastY = ty;
  }, { passive: true });

  doc.addEventListener('pointerover', function (e) {
    var el = e.target;
    if (!el || el.nodeType !== 1) return;

    cursor.classList.toggle('is-link', !!(el.closest && el.closest(INTERACTIVE)));
    cursor.classList.toggle('mn-hidden', isTextTarget(el));
  }, { passive: true });

  doc.addEventListener('pointerdown', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    cursor.classList.add('is-press');
    if (!reduce) burst(e.clientX, e.clientY);
  }, { passive: true });

  doc.addEventListener('pointerup', function () {
    cursor.classList.remove('is-press');
  }, { passive: true });

  doc.addEventListener('pointerleave', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    hide();
  });

  doc.addEventListener('pointerenter', function () { show(); });

  window.addEventListener('blur', hide);
  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) hide();
  });
  window.addEventListener('mouseout', function (e) {
    if (!e.relatedTarget && !e.toElement) hide();
  });
})();
