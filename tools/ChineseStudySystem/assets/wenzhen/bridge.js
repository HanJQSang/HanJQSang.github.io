/* ============================================================
   文阵攻城 · 与「语文学习系统」主页面的桥接层
   ------------------------------------------------------------
   · 从 URL 读取主页面「选择学子」栏选定的两位学子（stu1 / stu2）
   · 把姓名写入 HUD / 答题区 / 英雄池；开局后被重写的名字会自动补回
   · 结算时把双方答对题数上报主页面，由 WY_RANK.award 计入金榜积分
   · Esc / 退出消息转发给主页面沉浸层
   本游戏的题库 WZ_QUESTIONS 完全独立，不与另外两个游戏共享任何题目。
   ============================================================ */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function txt(id, v) { var el = $(id); if (el && v) el.textContent = v; }
  function get(k) {
    try { return new URLSearchParams(location.search).get(k) || ''; } catch (e) { return ''; }
  }
  var names = [get('stu1'), get('stu2')];
  function demo() { var m = $('cfgMode'); return !!(m && m.value === 'demo'); }
  function label(side) {
    if (side === 1 && demo()) return '演示 AI';
    return names[side] || (side ? '玩家 2' : '玩家 1');
  }
  function applyNames() {
    var a = label(0), b = label(1);
    txt('leftName', a); txt('answerLeftName', a); txt('shopLeftName', a + ' · 英雄池');
    txt('rightName', b); txt('answerRightName', b); txt('shopRightName', b + ' · 英雄池');
    /* 战报表头：与 HUD 一致 */
    try {
      var head = document.querySelectorAll('#overStats .head');
      if (head.length === 3) { head[1].textContent = a; head[2].textContent = b; }
    } catch (e) { }
  }
  /* startMatch 会重写右侧名字；监听 #game 显示状态变化即时补回 */
  function watch() {
    var g = $('game');
    if (!g || !window.MutationObserver) return;
    new MutationObserver(function () { if (g.classList.contains('on')) applyNames(); })
      .observe(g, { attributes: true, attributeFilter: ['class'] });
    var st = $('overStats');
    if (st) new MutationObserver(applyNames).observe(st, { childList: true });
  }
  function post(msg) {
    try { if (window.parent && window.parent !== window) parent.postMessage(msg, '*'); } catch (e) { }
  }

  window.WZ_BRIDGE = {
    name: function (side) { return label(side); },
    students: function () { return { a: names[0], b: names[1] }; },
    applyNames: applyNames,
    report: function (r) {
      r = r || {};
      post({
        __wz: 'result', game: 'wenzhen',
        right0: Math.max(0, parseInt(r.right0, 10) || 0),
        right1: Math.max(0, parseInt(r.right1, 10) || 0),
        total0: Math.max(0, parseInt(r.total0, 10) || 0),
        total1: Math.max(0, parseInt(r.total1, 10) || 0),
        winner: r.winner, reason: r.reason || '', demo: !!r.demo,
        name0: r.name0 || label(0), name1: r.name1 || label(1)
      });
    }
  };

  function stopAudio() { try { if (window.WZ_AUDIO) WZ_AUDIO.stopAll(); } catch (e) { } }
  /* Esc 返回书院（游戏内的开场过场会捕获按键，故用捕获阶段抢先转发） */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { stopAudio(); post({ __wz: 'exit' }); }
  }, true);
  /* 主页面发来的重算 / 退出通知 */
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d) return;
    if (d.__wz === 'refit' && typeof window.dispatchEvent === 'function') {
      try { window.dispatchEvent(new Event('resize')); } catch (err) { }
    } else if (d.__wz === 'exit') stopAudio();
  });
  window.addEventListener('pagehide', stopAudio);

  function init() { applyNames(); watch(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
