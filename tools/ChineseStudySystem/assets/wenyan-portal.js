/* ============================================================
   文言闯关 · 文气修仙入口
   职责：① 读存档渲染进度 ② 全屏沉浸层内嵌 文气修仙.html ③ 退出时静音
   依赖：无（与 app.js / wenyan.js 互不干扰）
   ============================================================ */
(function () {
  'use strict';

  var GAME = '文气修仙.html';           // 与 index.html 同级
  var KEY = 'keju_xiuxian_v1';          // 与游戏内 CFG.key 一致
  var REALMS = [                         // 与游戏 REALMS 对齐（名称 / 晋级文气）
    ['童生', 0], ['秀才', 120], ['举人', 320], ['进士', 620],
    ['探花', 1000], ['榜眼', 1500], ['状元', 2200]
  ];

  var $ = function (s) { return document.querySelector(s); };
  var frame = $('#wyFrame');
  var im = $('#wyImmersive');
  if (!frame || !im) return;

  var loading = $('#wyLoading');
  var exitBtn = $('#wyExit');
  var loaded = false;
  var lastFocus = null;

  /* ---------------- 存档 → 进度 ---------------- */
  function readSave() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function byId(id) { return document.getElementById(id); }
  function setTx(id, v) { var e = byId(id); if (e) e.textContent = v; }

  function paintStats(s) {
    var qi = s.qi || 0;
    var idx = Math.min(s.realm == null ? 0 : s.realm, REALMS.length - 1);
    var ans = (s.stat && s.stat.t && s.stat.t.ans) || 0;
    var ok = (s.stat && s.stat.t && s.stat.t.ok) || 0;
    setTx('wsRealm', REALMS[idx][0]);
    setTx('wsAns', ans || '0');
    setTx('wsAcc', ans ? Math.round(ok / ans * 100) + '%' : '—');
    setTx('wsDays', (s.days || []).length);
    setTx('wsOwn', Object.keys(s.own || {}).length);
    /* 七级阶梯高亮 */
    var nodes = document.querySelectorAll('#wypRealms .rl-node');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('past', i < idx);
      nodes[i].classList.toggle('cur', i === idx);
    }
  }

  function paint() {
    var s = readSave();
    var realm = $('#wypRealm'), bar = $('#wypBar'), txt = $('#wypTxt');
    var resume = $('#wyResume');
    if (!s) {
      if (realm) realm.textContent = '童生';
      if (bar) bar.style.width = '0%';
      if (txt) txt.textContent = '尚未开笔 · 点「鲤鱼跃龙门」开始三十日山径';
      if (resume) { resume.disabled = true; resume.title = '还没有修行记录'; }
      paintStats({ qi: 0, realm: 0, stat: null, days: [], own: { '0-0': 1 } });
      return;
    }
    paintStats(s);
    var qi = s.qi || 0;
    var idx = Math.min(s.realm == null ? 0 : s.realm, REALMS.length - 1);
    var cur = REALMS[idx], nxt = REALMS[idx + 1];
    if (realm) realm.textContent = cur[0];
    if (bar) {
      var pct = nxt ? Math.max(2, Math.min(100, (qi - cur[1]) / (nxt[1] - cur[1]) * 100)) : 100;
      bar.style.width = pct.toFixed(1) + '%';
    }
    if (txt) {
      var day = Math.min(30, s.day || 1);
      var done = (s.days || []).length;
      if (nxt) txt.textContent = '第 ' + day + ' 日 · 文气 ' + qi + ' / ' + nxt[1] + '（距' + nxt[0] + '还差 ' + Math.max(0, nxt[1] - qi) + '）';
      else txt.textContent = '第 ' + day + ' 日 · 文气 ' + qi + ' · 已大魁天下';
      if (done) txt.textContent += ' · 已过 ' + done + ' 日';
    }
    if (resume) {
      resume.disabled = !(s.days && s.days.length) && !qi;
      if (resume.disabled) resume.title = '还没有修行记录';
    }
  }

  /* ---------------- 打开 / 关闭 ---------------- */
  function openImmersive() {
    lastFocus = document.activeElement;
    if (!loaded) {
      frame.src = GAME;
      loaded = true;
      if (loading) loading.classList.remove('done');
    } else if (loading) {
      loading.classList.add('done');
    }
    im.classList.add('on');
    im.setAttribute('aria-hidden', 'false');
    document.body.classList.add('wyp-lock');
    if (exitBtn) exitBtn.focus({ preventScroll: true });
    resumeAudio();
  }

  function closeImmersive() {
    if (!im.classList.contains('on')) return;
    im.classList.remove('on');
    im.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('wyp-lock');
    silence();
    paint();                                   // 退出时刷新进度
    /* 通知金榜模块：本次以文入道修行结束，按新增答对题数计分 */
    try { window.dispatchEvent(new Event('wy:session-end')); } catch (e) { }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* 同源可直接操作 iframe 内的全局词法变量（用 eval 访问，file:// 下会静默失败） */
  function silence() {
    try {
      var w = frame.contentWindow;
      w.eval('if(typeof AU!=="undefined"&&AU.bgmStop){AU.bgmStop();}' +
        '(function(){var v=document.querySelector("#introV");if(v&&!v.paused)v.pause();})()');
    } catch (e) { /* 跨源或被拦，忽略 */ }
  }
  function resumeAudio() {
    try {
      var w = frame.contentWindow;
      w.eval('if(typeof AU!=="undefined"&&typeof S!=="undefined"&&S.bgm&&window.__introDone&&!AU.bgmOn){AU.bgmStart();}');
    } catch (e) { }
  }

  frame.addEventListener('load', function () {
    if (loaded && loading) loading.classList.add('done');
    if (loaded && frame.contentWindow && frame.contentWindow.location.href.indexOf('about:blank') < 0) {
      try { frame.contentWindow.eval('window.__fromSystem=true;'); } catch (e) { }
    }
  });

  /* ---------------- 事件绑定 ---------------- */
  var enter = $('#wyEnter');
  if (enter) enter.addEventListener('click', openImmersive);

  var resume = $('#wyResume');
  if (resume) resume.addEventListener('click', function () {
    if (!resume.disabled) openImmersive();
  });

  if (exitBtn) exitBtn.addEventListener('click', closeImmersive);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && im.classList.contains('on')) {
      e.preventDefault();
      closeImmersive();
    }
  });

  /* 切到别的板块时自动退出，避免遮罩悬空 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-view]');
    if (b && im.classList.contains('on')) closeImmersive();
  }, true);

  window.addEventListener('hashchange', closeImmersive);

  /* 从游戏里点「返回书院」之类，若日后再加 postMessage 也可扩展 */
  window.addEventListener('message', function (e) {
    if (e && e.data === 'wy:exit') closeImmersive();
  });

  /* ---------------- 初始化 ---------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', paint);
  } else {
    paint();
  }
  /* 每次切到文言闯关都刷新一次进度（存档在游戏里变更） */
  var nav = document.getElementById('nav');
  if (nav) {
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]');
      if (b && b.dataset.view === 'wenyan') setTimeout(paint, 60);
    });
  }
})();
