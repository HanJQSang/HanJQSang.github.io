/* ============================================================
   语文学习系统 · 文阵攻城入口控制器
   ------------------------------------------------------------
   · 激活「文言闯关 · 择阵而入」第三席，载入独立题库游戏
   · 从右栏「选择学子」读取两位学子，作为玩家 1 / 玩家 2 传入游戏
   · 沉浸层、全屏、Esc / F、加载态与另两阵保持一致
   · 工具条音量控件与游戏内 WZ_AUDIO 双向同步，调节即时生效
   · 退出时先停音再卸载 iframe，避免返回书院后音乐继续播放
   · 结算积分由 wenyan-rank.js 统一处理（答对 1 题 = 1 分）
   ============================================================ */
(function () {
  'use strict';
  var GAME_SRC = 'assets/wenzhen/index.html';
  var VOL_KEY = 'yuwen_wz_audio_v1';
  var layer, frame, loading, loadTimer, stageTimer, entered = false, wantFull = true;
  var volPop, volBtn, volMusic, volSfx, volMute, volBrief, pendingVol = null;

  function $(s) { return document.querySelector(s); }
  var LOAD_STEPS = [
    ['点将列阵中', '正在展开三路水墨战场…'],
    ['墨甲入城中', '独立题库正在就位…'],
    ['五分钟倒计时', '两位学子即将登场…']
  ];
  function setLoadStep(i) {
    var t = $('#wzLoadTitle'), s = $('#wzLoadSub');
    if (t) t.textContent = LOAD_STEPS[i][0];
    if (s) s.textContent = LOAD_STEPS[i][1];
  }
  function showLoading() {
    clearTimeout(loadTimer); clearInterval(stageTimer);
    if (loading) loading.classList.remove('done');
    setLoadStep(0);
    var step = 1;
    stageTimer = setInterval(function () { setLoadStep(step % LOAD_STEPS.length); step++; }, 600);
    loadTimer = setTimeout(hideLoading, 6500); /* 独立题库体积较大，兜底略放宽 */
  }
  function hideLoading() {
    clearTimeout(loadTimer); clearInterval(stageTimer);
    if (loading) loading.classList.add('done');
  }

  function pair() {
    if (window.WY_RANK && WY_RANK.wenzhenStudents) return WY_RANK.wenzhenStudents();
    return { a: null, b: null };
  }
  function notifyFit() {
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ __wz: 'refit' }, '*'); } catch (e) { }
  }
  function requestFull() {
    if (!layer || !wantFull) return;
    try {
      if (!document.fullscreenElement) {
        var fn = layer.requestFullscreen || layer.webkitRequestFullscreen;
        if (!fn) return;
        var p = fn.call(layer);
        if (p && typeof p.catch === 'function') p.catch(function () { });
      }
    } catch (e) { }
  }
  function fullscreen() {
    if (!layer) return;
    try {
      if (!document.fullscreenElement) requestFull();
      else {
        var ex = document.exitFullscreen || document.webkitExitFullscreen;
        if (!ex) return;
        var q = ex.call(document);
        if (q && typeof q.catch === 'function') q.catch(function () { });
      }
    } catch (e) { }
  }

  /* ---------- 音量：父页工具条 ↔ 游戏内 WZ_AUDIO ---------- */
  function audio() {
    try { return frame && frame.contentWindow ? frame.contentWindow.WZ_AUDIO : null; } catch (e) { return null; }
  }
  function savedVol() {
    try {
      var o = JSON.parse(localStorage.getItem(VOL_KEY) || 'null');
      if (o) return { music: Math.max(0, Math.min(100, +o.music || 0)), sfx: Math.max(0, Math.min(100, +o.sfx || 0)), muted: !!o.muted };
    } catch (e) { }
    return { music: 16, sfx: 28, muted: false };
  }
  function paintVol(v) {
    if (volMusic) { volMusic.value = v.music; $('#wzVolMusicNum').textContent = v.music; }
    if (volSfx) { volSfx.value = v.sfx; $('#wzVolSfxNum').textContent = v.sfx; }
    if (volBrief) volBrief.textContent = v.music + ' / ' + v.sfx;
    if (volMute) {
      volMute.classList.toggle('on', !!v.muted);
      volMute.textContent = v.muted ? '恢复声音' : '静音 / 恢复';
    }
  }
  function syncVol() {
    var a = audio(), v = a ? a.state() : savedVol();
    paintVol(v);
    /* 打开过程中用户先调过滑块：游戏加载完成后补应用 */
    if (a && pendingVol) {
      if (pendingVol.music != null) a.setMusic(pendingVol.music);
      if (pendingVol.sfx != null) a.setSfx(pendingVol.sfx);
      pendingVol = null;
      paintVol(a.state());
    }
  }
  function setVol(kind, value) {
    var a = audio();
    if (a) { kind === 'music' ? a.setMusic(value) : a.setSfx(value); paintVol(a.state()); }
    else {
      pendingVol = pendingVol || {};
      pendingVol[kind] = value;
      var v = savedVol(); v[kind] = +value; paintVol(v);
    }
  }
  function toggleVolPop(force) {
    if (!volPop) return;
    var open = force == null ? volPop.hidden : !!force;
    volPop.hidden = !open;
    if (volBtn) volBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function open() {
    if (!layer) return;
    entered = true;
    toggleVolPop(false);
    var p = pair(), a = p.a ? p.a.name : '', b = p.b ? p.b.name : '';
    var qs = (a || b) ? '?' + [a ? 'stu1=' + encodeURIComponent(a) : '', b ? 'stu2=' + encodeURIComponent(b) : ''].filter(Boolean).join('&') : '';
    showLoading();
    try { frame.src = 'about:blank'; } catch (e) { }
    setTimeout(function () { frame.src = GAME_SRC + qs; }, 30);
    if (!a || !b) {
      if (window.APP && APP.toast) APP.toast('请在右栏为「文阵攻城」选齐两位学子，未选的一方不计入金榜', '🏅');
    }
    layer.classList.add('on');
    layer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('bt-lock');
    if (wantFull) requestFull();
    setTimeout(notifyFit, 300);
    syncVol();
  }
  function close() {
    if (!entered) return;
    entered = false;
    clearTimeout(loadTimer); clearInterval(stageTimer);
    toggleVolPop(false);
    /* 1) 立即停止游戏内三路 BGM 与两个 AudioContext */
    try { var a = audio(); if (a && a.stopAll) a.stopAll(); } catch (e) { }
    /* 2) 通知桥接层兜底停音 */
    try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ __wz: 'exit' }, '*'); } catch (e) { }
    /* 3) 卸载 iframe 文档，音频对象随文档销毁，杜绝返回后继续播放 */
    setTimeout(function () { try { frame.src = 'about:blank'; } catch (e) { } }, 80);
    if (layer) { layer.classList.remove('on'); layer.setAttribute('aria-hidden', 'true'); }
    document.body.classList.remove('bt-lock');
    if (document.fullscreenElement) {
      try { (document.exitFullscreen || document.webkitExitFullscreen || function () { }).call(document); } catch (e) { }
    }
  }

  function ready() {
    layer = $('#wzImmersive'); frame = $('#wzFrame'); loading = $('#wzLoading');
    volPop = $('#wzVolPop'); volBtn = $('#wzVolBtn'); volMusic = $('#wzVolMusic');
    volSfx = $('#wzVolSfx'); volMute = $('#wzVolMute'); volBrief = $('#wzVolBrief');
    if (!layer || !frame) return;
    var exit = $('#wzExit'); if (exit) exit.addEventListener('click', close);
    frame.addEventListener('load', function () {
      if (!entered || frame.src.indexOf(GAME_SRC) < 0) return;
      setTimeout(hideLoading, 320); notifyFit(); syncVol();
    });
    if (volBtn) volBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleVolPop(); syncVol(); });
    if ($('#wzVolClose')) $('#wzVolClose').addEventListener('click', function () { toggleVolPop(false); });
    if (volMusic) volMusic.addEventListener('input', function () { setVol('music', volMusic.value); });
    if (volSfx) volSfx.addEventListener('input', function () { setVol('sfx', volSfx.value); });
    if (volMute) volMute.addEventListener('click', function () {
      var a = audio();
      if (a) { a.toggleMute(); paintVol(a.state()); }
      else { var v = savedVol(); v.muted = !v.muted; paintVol(v); }
    });
    if (volPop) volPop.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function (e) {
      if (volPop && !volPop.hidden && volBtn && !volBtn.contains(e.target) && !volPop.contains(e.target)) toggleVolPop(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!entered) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fullscreen(); }
    });
    document.addEventListener('fullscreenchange', function () { setTimeout(notifyFit, 120); });
    document.addEventListener('fullscreenerror', function () { setTimeout(notifyFit, 120); });
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d) return;
      if (d.__wz === 'exit') close();
      else if (d.__wz === 'volume' && d.state) paintVol(d.state);
      else if (d.__wz === 'pause') { /* 预留：主页面失焦时暂停 */ }
    });
    syncVol();
    /* 激活预留席位：封面、标题、玩法介绍、标签、按钮 */
    if (window.WY_GAME_HUB && WY_GAME_HUB.activate) {
      WY_GAME_HUB.activate('wenzhen', open, {
        label: '进入文阵',
        cover: 'assets/wz-cover.jpg',
        title: '文阵攻城',
        coverTitle: '',
        sub: '三路攻城 · 独立题库',
        badge: '独立题库 · 已在阵',
        desc: '文言答题遣将，三路水墨攻城，五分钟限时定胜负。答对聚墨召将，破城者胜。',
        tags: ['<b>3,974</b> 道独立题', '🏯 三路攻城', '⏱ 五分钟决胜', '🏅 金榜计分']
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
