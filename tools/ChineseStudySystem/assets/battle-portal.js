/* ============================================================
   语文学习系统 · 笔阵争锋（文言对战）入口控制器
   - 每次进入都重建 iframe：切换对决人员后不再出现「一直加载」
   - 入场动画：印章 + 进度条（与以文入道风格一致），载荷完成即淡出
   - 双人对战：左阵 / 右阵各选 1 名学子，由 wenyan-rank.js 提供
   - 进入即请求浏览器全屏，适配不同浏览器窗口；Esc 返回 · F 切换全屏
   ============================================================ */
(function () {
  'use strict';
  var GAME_SRC = 'assets/game/index.html';
  var layer, frame, scene, loading, loadTimer, stageTimer;
  var entered = false, wantFull = true, loadedOnce = false;

  function $(s) { return document.querySelector(s); }

  var LOAD_STEPS = [
    ['点兵布阵中', '正在展开笔阵战场…'],
    ['列阵点将中', '两阵学子即将登场…'],
    ['文气汇聚中', '同源题库正在就位…']
  ];

  function setLoadStep(i) {
    var t = $('#btLoadTitle'), s = $('#btLoadSub');
    if (t) t.textContent = LOAD_STEPS[i][0];
    if (s) s.textContent = LOAD_STEPS[i][1];
  }

  function showLoading() {
    clearTimeout(loadTimer); clearInterval(stageTimer);
    if (loading) loading.classList.remove('done');
    setLoadStep(0);
    var step = 1;
    stageTimer = setInterval(function () { setLoadStep(step % LOAD_STEPS.length); step++; }, 600);
    // 安全兜底：任何情况下 4.5s 后强制收起，杜绝卡在加载页
    loadTimer = setTimeout(hideLoading, 4500);
  }

  function hideLoading() {
    clearTimeout(loadTimer); clearInterval(stageTimer);
    if (loading) loading.classList.add('done');
  }

  function ready() {
    layer = $('#btImmersive');
    frame = $('#btFrame');
    scene = $('.bt-scene');
    loading = $('#btLoading');
    if (!layer || !frame) return;

    var cnt = $('#btQCount');
    if (cnt && window.BATTLE_QUESTIONS && window.BATTLE_QUESTIONS.length) {
      cnt.textContent = window.BATTLE_QUESTIONS.length;
    }

    ['#btEnter', '#btEnter2'].forEach(function (sel) {
      var btn = $(sel);
      if (btn) btn.addEventListener('click', open);
    });
    var exit = $('#btExit');
    if (exit) exit.addEventListener('click', close);

    frame.addEventListener('load', function () {
      loadedOnce = true;
      // 稍作停留展示完成态，再淡出动画
      setTimeout(hideLoading, 320);
      // iframe 内容就位后按最终尺寸重算舞台
      notifyFit();
    });

    document.addEventListener('keydown', function (e) {
      if (!entered) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fullscreen(); }
    });
    // 全屏成功/失败、进入/退出都会改变 iframe 尺寸，主动通知重算
    document.addEventListener('fullscreenchange', function () { setTimeout(notifyFit, 120); });
    document.addEventListener('fullscreenerror', function () { setTimeout(notifyFit, 120); });
  }

  function open() {
    if (!layer) return;
    entered = true;
    var pair = (window.WY_RANK && WY_RANK.battleStudents && WY_RANK.battleStudents()) || { a: null, b: null };
    var a = pair.a ? pair.a.name : '', b = pair.b ? pair.b.name : '';
    var qs = (a || b) ? '?' + [a ? 'stu1=' + encodeURIComponent(a) : '', b ? 'stu2=' + encodeURIComponent(b) : ''].filter(Boolean).join('&') : '';
    var url = GAME_SRC + qs;

    showLoading();
    // 关键修复：始终重建 iframe（先 about:blank 断开旧局，再载入新对局），
    // 保证 load 事件一定会触发 → 加载动画必然收起，切换人员也不会卡住。
    try { frame.src = 'about:blank'; } catch (e) { }
    setTimeout(function () { frame.src = url; }, 30);

    if (!a || !b) {
      if (window.APP && APP.toast) APP.toast('请在右栏为「笔阵争锋」选齐左阵 / 右阵两位学子，未选阵营不计入金榜', '🏅');
    }
    layer.classList.add('on');
    layer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('bt-lock');
    // 必须在 click 的同一用户手势内请求全屏；延迟请求会被 Edge/Chromium 拒绝，
    // 并抛出未捕获的 Permissions check failed，部分环境会因此表现为「打不开」。
    if (wantFull) requestFull();
    // 全屏是异步完成的，兜底再通知一次，确保舞台按最终视口重算
    setTimeout(notifyFit, 240);
  }

  function close() {
    if (!entered) return;
    entered = false;
    clearTimeout(loadTimer); clearInterval(stageTimer);
    if (layer) { layer.classList.remove('on'); layer.setAttribute('aria-hidden', 'true'); }
    document.body.classList.remove('bt-lock');
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ __bt: 'pause' }, '*'); } catch (e) { }
    if (document.fullscreenElement) {
      try { (document.exitFullscreen || document.webkitExitFullscreen || function () { }).call(document); } catch (e) { }
    }
  }

  // 通知 iframe 里的固定舞台重新按当前视口等比缩放
  function notifyFit() {
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ __bt: 'refit' }, '*'); } catch (e) { }
  }

  function requestFull() {
    if (!layer || !wantFull) return;
    try {
      if (!document.fullscreenElement) {
        var fn = layer.requestFullscreen || layer.webkitRequestFullscreen;
        if (!fn) return;
        var p = fn.call(layer);
        // 浏览器拒绝全屏时只保留沉浸层，不再抛出未捕获异常
        if (p && typeof p.catch === 'function') p.catch(function () { });
      }
    } catch (e) { }
  }

  function fullscreen() {
    if (!layer) return;
    try {
      if (!document.fullscreenElement) {
        var fn = layer.requestFullscreen || layer.webkitRequestFullscreen;
        if (!fn) return;
        var p = fn.call(layer);
        if (p && typeof p.catch === 'function') p.catch(function () { });
      } else {
        var ex = document.exitFullscreen || document.webkitExitFullscreen;
        if (!ex) return;
        var q = ex.call(document);
        if (q && typeof q.catch === 'function') q.catch(function () { });
      }
    } catch (e) { }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
