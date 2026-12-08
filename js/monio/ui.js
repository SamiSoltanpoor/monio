/* -*- coding: utf-8 -*-
 * monio/ui.js — مونیو | ابزارهای رابط کاربری، لوگو و ناوبری
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ HELPERS ============ */
function formatNum(n) {
  if (n === null || n === undefined || isNaN(n)) return '۰';
  return Number(n).toLocaleString('fa-IR');
}
function toPersianDigits(s) { return String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }
function formatMoney(n) { return formatNum(n) + ' تومان'; }
function formatJalali(iso) {
  if (!iso) return '—';
  try {
    const p = Jalali.isoToJalali(iso);
    return toPersianDigits(p.jd) + ' ' + Jalali.MONTH_FA[p.jm - 1] + ' ' + toPersianDigits(p.jy);
  } catch { return String(iso); }
}
/** مُهر تاریخ شمسی برای نام فایل‌ها: 1405-07-27 */
function jalaliStamp() {
  const j = Jalali.jalaliNow();
  const p = (n) => (n < 10 ? '0' : '') + n;
  return j.jy + '-' + p(j.jm) + '-' + p(j.jd);
}
function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style') e.setAttribute('style', v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else e.setAttribute(k, v);
  }
  // فرزند می‌تواند آرایهٔ تو در تو باشد (مثل نتیجهٔ map)؛ همه صاف می‌شوند.
  (function addAll(childs) {
    (Array.isArray(childs) ? childs : [childs]).forEach(function (c) {
      if (c === null || c === undefined || c === false || c === true) return;
      if (Array.isArray(c)) { addAll(c); return; }
      if (typeof c === 'string' || typeof c === 'number') e.appendChild(document.createTextNode(String(c)));
      else if (c && c.nodeType) e.appendChild(c);
    });
  })(children);
  return e;
}
function clear(container) { while (container.firstChild) container.removeChild(container.firstChild); }

function toast(msg, type = 'info') {
  // نوتیفیکیشن یکپارچهٔ برنامه (بالا و راست، با زمان کافی برای خواندن)
  if (window.Toast && Toast.simple) { Toast.simple(msg, type); return; }
  const wrap = document.getElementById('toastWrap');
  const t = el('div', { class: 'toast ' + type, text: msg });
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 6000);
}

let modalPrevFocus = null;
const modalKeyHandlers = [];

function openModal(contentEl, opts = {}) {
  const root = document.getElementById('modalRoot');
  if (!root.children.length) modalPrevFocus = document.activeElement;
  const overlay = el('div', { class: 'modal-overlay' });
  const modal = el('div', { class: 'modal' + (opts.wide ? ' modal-wide' : ''), role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
  modal.appendChild(contentEl);
  const titleEl = contentEl.querySelector('.modal-title');
  modal.setAttribute('aria-label', (titleEl && titleEl.textContent.trim()) || 'پنجرهٔ گفتگو');
  overlay.appendChild(modal);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  root.appendChild(overlay);

  // کیبورد: Esc ببندد، Tab داخل پنجره بماند
  const focusables = () => Array.prototype.slice.call(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter(n => !n.disabled && n.getBoundingClientRect().width > 0);
  const onKey = (e) => {
    if (!document.body.contains(modal)) return;
    if (e.key === 'Escape') { e.stopPropagation(); closeModal(); return; }
    if (e.key !== 'Tab') return;
    const list = focusables();
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  modalKeyHandlers.push(onKey);
  requestAnimationFrame(() => { try { modal.focus({ preventScroll: true }); } catch (err) {} });
  return { overlay, modal };
}
function closeModal() {
  document.getElementById('modalRoot').innerHTML = '';
  modalKeyHandlers.splice(0).forEach(h => document.removeEventListener('keydown', h));
  const back = modalPrevFocus;
  modalPrevFocus = null;
  if (back && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (err) {} }
}

/**
 * دیالوگ تأیید حذف — با متن کوتاه و کودک‌پسند («مطمئنی می‌خوای پاک کنی؟»)
 * هر دکمهٔ حذفِ برنامه باید از این همین تابع بپرسد.
 * @param {string} message متن پرسش
 * @param {string} [title] عنوان پنجره
 * @param {string} [okLabel] متن دکمهٔ تأیید
 * @returns {Promise<boolean>} درست = حذف کن، نادرست = انصراف
 */
function confirmDanger(message, title, okLabel) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(value);
    };
    const form = el('div');
    form.appendChild(el('div', { class: 'modal-header' }, [
      el('div', { class: 'modal-title', text: title || '⚠️ مطمئنی؟' }),
      el('button', { class: 'modal-close', onclick: () => finish(false), text: '✕' })
    ]));
    form.appendChild(el('p', { class: 'confirm-text', text: message || 'مطمئنی می‌خوای پاکش کنی؟' }));
    form.appendChild(el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn btn-danger', onclick: () => finish(true), text: okLabel || 'بله، پاک کن' }),
      el('button', { class: 'btn btn-outline', onclick: () => finish(false), text: 'انصراف' })
    ]));
    const inst = openModal(form);
    inst.overlay.addEventListener('click', (e) => { if (e.target === inst.overlay) finish(false); });
  });
}

function confetti() {
  const colors = ['#A20222','#EEB05D','#D26707','#2B6A0F','#039FB8','#401A87','#D69376'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDelay = Math.random() * 0.5 + 's';
    p.style.animationDuration = (2 + Math.random() * 1.5) + 's';
    p.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    if (Math.random() > 0.7) p.style.width = p.style.height = '6px';
    document.getElementById('monioRoot').appendChild(p);
    setTimeout(() => p.remove(), 4000);
  }
}

function barChart(data, colors) {
  const entries = Object.entries(data);
  if (!entries.length) return el('div', { class:'empty' }, [el('div',{class:'empty-icon',text:'📊'}), el('div',{class:'empty-text',text:'داده‌ای برای نمایش نیست'})]);
  const max = Math.max(...entries.map(e => e[1]), 1);
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 400 200');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const padL = 20, padR = 10, padT = 20, padB = 30;
  const chartW = 400 - padL - padR, chartH = 200 - padT - padB;
  const barW = chartW / entries.length;
  entries.forEach((e, i) => {
    const h = (e[1] / max) * chartH;
    const x = padL + i * barW + barW * 0.15;
    const y = padT + (chartH - h);
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', x); rect.setAttribute('y', y);
    rect.setAttribute('width', barW * 0.7); rect.setAttribute('height', h);
    rect.setAttribute('fill', colors && colors[i % colors.length] || 'url(#barGrad1)');
    rect.setAttribute('rx', 6);
    svg.appendChild(rect);
    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('x', padL + i * barW + barW * 0.5);
    label.setAttribute('y', 195);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('font-size', '10');
    label.setAttribute('fill', 'currentColor');
    label.setAttribute('opacity', '.7');
    label.textContent = e[0].length > 9 ? e[0].slice(0, 8) + '…' : e[0];
    svg.appendChild(label);
    const valText = document.createElementNS(svgNS, 'text');
    valText.setAttribute('x', padL + i * barW + barW * 0.5);
    valText.setAttribute('y', y - 5);
    valText.setAttribute('text-anchor', 'middle');
    valText.setAttribute('font-size', '9');
    valText.setAttribute('font-weight', 'bold');
    valText.setAttribute('fill', 'currentColor');
    valText.textContent = formatNum(e[1]);
    svg.appendChild(valText);
  });
  const box = el('div', { class: 'chart-box' });
  box.appendChild(svg);
  return box;
}

function donutChart(data) {
  const entries = Object.entries(data);
  if (!entries.length) return el('div', { class:'empty' }, [el('div',{class:'empty-icon',text:'🥧'}), el('div',{class:'empty-text',text:'داده‌ای برای نمایش نیست'})]);
  const total = entries.reduce((s,e) => s + e[1], 0);
  const colors = ['#A20222','#D26707','#EEB05D','#2B6A0F','#039FB8','#401A87','#D69376','#7BB76D','#024BB1'];
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  let offset = 0;
  const r = 38, cx = 50, cy = 50, circ = 2 * Math.PI * r;
  entries.forEach((e, i) => {
    const frac = e[1] / total;
    const dash = frac * circ;
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', cx); circle.setAttribute('cy', cy); circle.setAttribute('r', r);
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', colors[i % colors.length]);
    circle.setAttribute('stroke-width', '16');
    circle.setAttribute('stroke-dasharray', `${dash} ${circ - dash}`);
    circle.setAttribute('stroke-dashoffset', -offset);
    circle.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
    svg.appendChild(circle);
    offset += dash;
  });
  const centerText = document.createElementNS(svgNS, 'text');
  centerText.setAttribute('x', cx); centerText.setAttribute('y', cy + 4);
  centerText.setAttribute('text-anchor', 'middle');
  centerText.setAttribute('font-size', '10');
  centerText.setAttribute('font-weight', 'bold');
  centerText.setAttribute('fill', 'currentColor');
  centerText.textContent = formatNum(total);
  svg.appendChild(centerText);
  const box = el('div', { class: 'chart-box' });
  box.appendChild(svg);
  const legend = el('div', { class: 'chart-legend' });
  entries.forEach((e, i) => {
    legend.appendChild(el('div', { class:'legend-item' }, [
      el('span', { class:'legend-dot', style:`background:${colors[i % colors.length]}` }),
      el('span', { text: `${e[0]} (${formatNum(Math.round(e[1]/total*100))}٪)` })
    ]));
  });
  const wrap = el('div');
  wrap.appendChild(box); wrap.appendChild(legend);
  return wrap;
}

/* ============ AVATAR ============ */
/** آواتار را می‌سازد؛ چه تصویر (assets/avatar/...) و چه ایموجی قدیمی */
function avatarNode(avatar, extraClass) {
  const cls = 'avatar' + (extraClass ? ' ' + extraClass : '');
  if (isAvatarImage(avatar)) {
    const wrap = el('div', { class: cls + ' avatar-pic' });
    const img = document.createElement('img');
    img.src = avatar;
    img.alt = 'آواتار';
    img.decoding = 'async';
    img.loading = 'lazy';
    wrap.appendChild(img);
    return wrap;
  }
  return el('div', { class: cls, text: avatar || '🙂' });
}

/* ============ LOGO ============ */
const LOGO_SRC = 'assets/mon.jpg?v=2';
function logoImg(container, fallbackText) {
  const img = document.createElement('img');
  img.className = 'logo-img';
  img.src = LOGO_SRC;
  img.alt = 'لوگوی مونیو';
  img.decoding = 'async';
  img.onerror = () => {
    img.remove();
    container.classList.add('fallback');
    container.textContent = fallbackText || 'م';
  };
  container.appendChild(img);
  return container;
}

/* ============ NAVIGATION ============ */

/* نام کوتاه برای نوار پایین گوشی: عنوان‌های بلند در ستون‌های باریک بریده
   می‌شدند؛ عنوان کامل در «بخش‌های بیشتر» و در توضیح دکمه می‌ماند. */
const NAV_SHORT = {
  dashboard: 'خانه',
  learn: 'یادگیری',
  finance: 'کیف پول',
  goals: 'هدف‌ها',
  games: 'بازی‌ها',
  analysis: 'مغز مونیو',
  achievements: 'جام‌ها',
  certificates: 'گواهی',
  parent: 'خانواده',
  profile: 'خودم'
};

const NAV_ITEMS = [
  { id:'dashboard', title:'خونه من', icon:'🏠' },
  { id:'learn', title:'ماجراجویی یادگیری', icon:'📚' },
  { id:'finance', title:'کیف پول من', icon:'💰' },
  { id:'goals', title:'آرزوها و هدف‌ها', icon:'🎯' },
  { id:'games', title:'دنیای بازی', icon:'🎮' },
  { id:'analysis', title:'مغز مونیو', icon:'🧠' },
  { id:'achievements', title:'جام‌ها و مدال‌ها', icon:'🏆' },
  { id:'certificates', title:'گواهی‌های من', icon:'📜' },
  { id:'parent', title:'بخش پدر و مادر', icon:'👪' },
  { id:'profile', title:'خودِ من', icon:'👤' }
];

function renderSidebar() {
  const sb = document.getElementById('sidebar');
  clear(sb);
  sb.appendChild(el('div', { class:'brand' }, [
    logoImg(el('div', { class:'brand-logo' }), 'م'),
    el('div', { class:'brand-text' }, [
      el('div', { class:'brand-name', text:'مونیو' }),
      el('div', { class:'brand-sub', text:'سواد مالی برای ۸ تا ۱۸ سال' })
    ])
  ]));
  sb.appendChild(el('div', { class:'nav-section-label', text:'منوی اصلی' }));
  NAV_ITEMS.forEach(item => {
    sb.appendChild(el('button', {
      class: 'nav-item' + (State.currentView === item.id ? ' active' : ''),
      'aria-current': State.currentView === item.id ? 'page' : false,
      dataset: { nav: item.id },
      onclick: () => navigate(item.id)
    }, [
      el('span', { class:'nav-icon', text:item.icon }),
      el('span', { text:item.title })
    ]));
  });
}

function renderMobileNav() {
  const nav = document.getElementById('mobileNav');
  clear(nav);
  const MAIN = 4;
  const items = NAV_ITEMS.slice(0, MAIN);
  const rest = NAV_ITEMS.slice(MAIN);
  items.forEach(item => {
    nav.appendChild(el('button', {
      class: 'nav-item' + (State.currentView === item.id ? ' active' : ''),
      title: item.title,
      'aria-label': item.title,
      'aria-current': State.currentView === item.id ? 'page' : false,
      onclick: () => navigate(item.id)
    }, [
      el('span', { class:'nav-icon', text:item.icon }),
      el('span', { class:'nav-text', text: NAV_SHORT[item.id] || item.title })
    ]));
  });
  const moreActive = rest.some(r => r.id === State.currentView);
  nav.appendChild(el('button', {
    class: 'nav-item' + (moreActive ? ' active' : ''),
    'aria-label': 'بخش‌های بیشتر',
    'aria-current': moreActive ? 'page' : false,
    title: 'بخش‌های بیشتر',
    onclick: () => openMoreSheet(rest)
  }, [
    el('span', { class:'nav-icon', text:'✨' }),
    el('span', { class:'nav-text', text:'بیشتر' })
  ]));
}

function openMoreSheet(rest) {
  const box = el('div', { class:'more-sheet' }, [
    el('div', { class:'modal-title', text:'✨ بخش‌های بیشتر' }),
    el('div', { class:'more-grid' }, rest.map(item => el('button', {
      class: 'more-item' + (State.currentView === item.id ? ' active' : ''),
      'aria-current': State.currentView === item.id ? 'page' : false,
      onclick: () => { closeModal(); navigate(item.id); }
    }, [
      el('span', { class:'more-ico', text:item.icon }),
      el('span', { class:'more-txt', text:item.title })
    ])))
  ]);
  openModal(box);
}

function renderTopbar() {
  const tl = document.getElementById('topbarLogo');
  if (tl && !tl.firstChild) logoImg(tl, 'م');
  const titleMap = {};
  NAV_ITEMS.forEach(n => titleMap[n.id] = n.title);
  titleMap.lesson = 'درس';
  document.getElementById('pageTitle').textContent = titleMap[State.currentView] || 'مونیو';
  /* نشان زنجیرهٔ روزانه: همیشه جلوی چشم باشد تا بچه‌ها فراموشش نکنند */
  const streakChip = document.getElementById('streakChip');
  if (streakChip) {
    const streakDays = State.activeProfile ? Gamification.streak(State.activeProfile.id) : 0;
    const num = document.getElementById('streakChipNum');
    if (num) num.textContent = toPersianDigits(streakDays);
    streakChip.classList.toggle('is-hot', streakDays > 0);
    streakChip.hidden = !State.activeProfile;
    streakChip.onclick = () => navigate('achievements');
  }
  const chip = document.getElementById('profileChip');
  clear(chip);
  if (State.activeProfile) {
    const xp = Gamification.totalFor(State.activeProfile.id);
    chip.appendChild(avatarNode(State.activeProfile.avatar));
    chip.appendChild(el('div', { class:'profile-chip-info' }, [
      el('div', { class:'profile-chip-name', text: State.activeProfile.name }),
      el('div', { class:'profile-chip-level', text: `سطح ${toPersianDigits(XP.levelFor(xp))} • ${toPersianDigits(xp)} XP` })
    ]));
    chip.onclick = () => navigate('profile');
  } else {
    chip.appendChild(el('div', { class:'chip-login' }, [
      el('span', { class:'chip-login-ico', text:'👤' }),
      el('span', { class:'chip-login-txt', text:'ورود / ثبت‌نام' })
    ]));
    chip.onclick = () => showAuthModal();
  }
}

async function navigate(view) {
  State.currentView = view;
  if (typeof Comm !== 'undefined') {
    Comm.log('monio.view', { view: view });
    if (view === 'lesson' && State.activeLessonId) {
      Comm.log('monio.lesson', { lessonId: State.activeLessonId });
    }
  }
  renderSidebar();
  renderMobileNav();
  renderTopbar();
  const content = document.getElementById('content');
  clear(content);
  content.classList.remove('anim-fade-up');
  void content.offsetWidth;
  content.classList.add('anim-fade-up');
  try {
    switch(view) {
      case 'dashboard': await renderDashboard(content); break;
      case 'learn': await renderLearn(content); break;
      case 'lesson': await renderLesson(content); break;
      case 'finance': await renderFinance(content); break;
      case 'goals': await renderGoals(content); break;
      case 'games': await renderGames(content); break;
      case 'analysis': await renderAnalysis(content); break;
      case 'achievements': await renderAchievements(content); break;
      case 'certificates': await renderCertificates(content); break;
      case 'parent': await renderParent(content); break;
      case 'profile': await renderProfile(content); break;
      default: await renderDashboard(content);
    }
  } catch(e) {
    console.error(e);
    content.appendChild(el('div', { class:'card empty' }, [
      el('div', { class:'empty-icon', text:'⚠️' }),
      el('div', { class:'empty-title', text:'خطا در بارگذاری صفحه' }),
      el('div', { class:'empty-text', text: e.message })
    ]));
  }
}
