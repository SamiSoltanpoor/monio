/* -*- coding: utf-8 -*-
 * monio/views-play.js — مونیو | نمای «دنیای بازی مونیو»
 *
 * این نما فقط دروازهٔ پلتفرم بازی‌هاست؛ خودِ داشبورد و بازی‌ها در
 * js/monio/games/ هستند (core، hub و یک فایل برای هر بازی).
 */
async function renderGames(root) {
  const p = State.activeProfile;
  if (!p) { root.appendChild(needLoginCard()); return; }
  await MonioGames.render(root);
}
