/* -*- coding: utf-8 -*-
 * monio/state.js — مونیو | وضعیت برنامه و پروفایل کاربران
 * جداشده از monio.html (ادغام‌شده در پوستهٔ اصلی).
 */
/* ============ 4. APPLICATION STATE ============ */
const State = {
  activeProfileId: null,
  activeProfile: null,
  currentView: 'dashboard',
  activeLessonId: null,
  transactions: [],
  goals: [],
  progress: {},
  xpLog: [],
  quizHistory: [],
  notifications: [],
  certificates: [],
  games: { shop: null, budget: null }
};

const AVATAR_DIR = 'assets/avatar/';
const AVATAR_COUNT = 116;
/* تصاویر آواتار آماده در assets/avatar/Number=1..116.png */
const AVATARS = Array.from({ length: AVATAR_COUNT }, (_, i) => AVATAR_DIR + 'Number=' + (i + 1) + '.png');
/* پروفایل‌های قدیمی ممکن است ایموجی ذخیره کرده باشند */
function isAvatarImage(avatar) {
  return typeof avatar === 'string' && avatar.indexOf('.png') >= 0;
}
const THEME_COLORS = { primary: '#A20222', warm: '#D26707', success: '#2B6A0F', info: '#024BB1', achievement: '#401A87' };

/* ============ 5. AUTHENTICATION ============ */
const Auth = {
  async createProfile({ name, age, avatar, role }) {
    if (!name || name.trim().length < 2) throw new Error('نام باید حداقل ۲ کاراکتر باشد');
    if (age < 8 || age > 18) throw new Error('سن باید بین ۸ تا ۱۸ سال باشد');
    /* قانون یک‌پروفایلی: هر شخص فقط یک پروفایل دارد */
    const existing = await this.getAll();
    if (existing && existing.length >= 1) throw new Error('فقط یک پروفایل می‌توانید داشته باشید؛ اول پروفایل فعلی را حذف کنید.');
    const cleaned = name.trim().replace(/[<>]/g, '').slice(0, 30);
    const profile = {
      id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: cleaned,
      age: Number(age),
      avatar: avatar || AVATARS[0],
      role: role || 'student',
      createdAt: new Date().toISOString(),
      parentalConsent: age < 13 ? false : true
    };
    await Storage.put('profiles', profile);
    return profile;
  },
  async getAll() { return await Storage.getAll('profiles'); },
  async get(id) { return await Storage.get('profiles', id); },
  async update(profile) { await Storage.put('profiles', profile); },
  async remove(id) {
    await Storage.del('profiles', id);
    try {
      const progress = await Storage.getAll('progress');
      for (const p of progress) if (p.profileId === id) await Storage.del('progress', p.id);
      const txs = await Storage.getAll('transactions');
      for (const t of txs) if (t.profileId === id) await Storage.del('transactions', t.id);
      const goals = await Storage.getAll('goals');
      for (const g of goals) if (g.profileId === id) await Storage.del('goals', g.id);
      const xp = await Storage.getAll('xpLog');
      for (const x of xp) if (x.profileId === id) await Storage.del('xpLog', x.id);
      const q = await Storage.getAll('quizHistory');
      for (const x of q) if (x.profileId === id) await Storage.del('quizHistory', x.id);
    } catch(e) { console.warn('cleanup error', e); }
  }
};
