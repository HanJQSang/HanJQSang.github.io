/* ============================================================
   文言闯关 · 游戏选择区（国潮三阵）
   ------------------------------------------------------------
   职责：只做「入口转发 + 席位管理」，既有游戏逻辑一字不改
     · 以文入道卡 → 触发既有 #wyEnter / #wyResume
     · 笔阵争锋卡 → 卡内 #btEnter2 由 battle-portal.js 直接绑定
     · 文阵攻城卡 → 预留席位（data-game="wenzhen"），默认敬请期待
   未来接入新游戏：调用 WY_GAME_HUB.activate('wenzhen', opener) 启用预留席位
   ============================================================ */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  /* 新卡按钮转发到原入口，保留原有沉浸式打开 / 退出 / 存档 / 计分逻辑 */
  function forward(trigger, target) {
    var a = byId(trigger), b = byId(target);
    if (!a || !b) return;
    a.addEventListener('click', function () { if (!a.disabled) b.click(); });
  }
  forward('ghWyEnter', 'wyEnter');
  forward('ghWyResume', 'wyResume');

  /* 与 hero 区「继续上次修行」保持同一可用状态（wenyan-portal.js 的 paint 会改它） */
  function syncResume() {
    var r = byId('wyResume'), g = byId('ghWyResume');
    if (!r || !g) return;
    g.disabled = !!r.disabled;
    g.title = r.title || '';
  }

  /* 切回文言闯关 / 退出以文入道后刷新一次 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-view]');
    if (b && b.dataset.view === 'wenyan') setTimeout(syncResume, 90);
  }, true);
  window.addEventListener('wy:session-end', function () { setTimeout(syncResume, 140); });

  /**
   * 启用预留席位。
   * @param {string} game  data-game 值，如 'wenzhen'
   * @param {function} opener 点击「进入」按钮时的打开器
   * @param {object} [opt] { label, cover, title, desc, tags }
   */
  function activate(game, opener, opt) {
    var card = document.querySelector('.gh-card[data-game="' + game + '"]');
    if (!card || typeof opener !== 'function') return false;
    var o = opt || {};
    card.classList.remove('gh-slot');
    card.removeAttribute('aria-disabled');
    var btn = card.querySelector('.gh-btn');
    if (btn) {
      btn.disabled = false;
      btn.className = 'gh-btn gold';
      btn.textContent = o.label || '进入文阵';
      var em = document.createElement('em'); em.textContent = '→'; btn.appendChild(em);
      btn.addEventListener('click', opener);
    }
    var cover = card.querySelector('.gh-cover');
    if (cover && o.cover) {
      cover.classList.remove('gh-cover-empty');
      cover.style.backgroundImage = 'url("' + o.cover + '")';
      var emblem = cover.querySelector('.gh-slot-emblem'), hint = cover.querySelector('.gh-slot-hint');
      if (emblem) emblem.remove();
      if (hint) hint.remove();
      var t = null;
      if (o.coverTitle !== '') {
        t = document.createElement('div'); t.className = 'gh-cover-title';
        t.textContent = o.coverTitle || o.title || '文阵攻城';
        cover.appendChild(t);
      }
      var badge = cover.querySelector('.gh-badge');
      if (badge && o.badge) { badge.classList.remove('soon'); badge.textContent = o.badge; }
    }
    if (o.title) { var h = card.querySelector('h4'); if (h) h.childNodes[0].nodeValue = o.title + ' '; }
    if (o.sub) { var sm = card.querySelector('h4 small'); if (sm) sm.textContent = o.sub; }
    if (o.desc) { var p = card.querySelector('.gh-body p'); if (p) p.textContent = o.desc; }
    if (o.tags && o.tags.length) {
      var box = card.querySelector('.gh-tags');
      if (box) box.innerHTML = o.tags.map(function (s) { return '<span>' + s + '</span>'; }).join('');
    }
    return true;
  }

  window.WY_GAME_HUB = { syncResume: syncResume, activate: activate };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncResume);
  else syncResume();
  setTimeout(syncResume, 600);   /* 兜底：等存档模块 paint 完成 */
})();
