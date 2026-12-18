/* ============================================================
   学习大厅增强：高考倒计时（取系统时间） / 今日寄语 / 今日实词卡
   依赖：data-jiyu.js (JIYU) · data-keju.js (SHICI) · window.APP
   ============================================================ */
(function () {
  'use strict';
  if (!window.APP) return;
  var A = window.APP;
  var $ = A.$, esc = A.esc;

  /* ---- 高考：每年 6 月 7 日 09:00，取系统时间的下一个高考 ---- */
  function nextGaokao(now) {
    var y = now.getFullYear();
    var d = new Date(y, 5, 7, 9, 0, 0);
    if (now.getTime() >= d.getTime()) d = new Date(y + 1, 5, 7, 9, 0, 0);
    return d;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }

  function tick() {
    var now = new Date();
    var t = nextGaokao(now) - now;
    var dd = Math.floor(t / 86400000);
    var hh = Math.floor(t % 86400000 / 3600000);
    var mm = Math.floor(t % 3600000 / 60000);
    var ss = Math.floor(t % 60000 / 1000);
    var D = document.getElementById('gkDays'), d = document.getElementById('gkD');
    if (D) D.textContent = dd;
    if (d) d.textContent = dd;
    var H = document.getElementById('gkH'), M = document.getElementById('gkM'), S = document.getElementById('gkS');
    if (H) H.textContent = two(hh);
    if (M) M.textContent = two(mm);
    if (S) S.textContent = two(ss);
  }

  /* ---- 今日寄语：按日期在词库中轮换 ---- */
  function dayIndex(n) {
    var k = n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate();
    /* 简单散列，保证同一天稳定、不同天不同 */
    k = (k ^ 0x5f3759df) >>> 0;
    k = (k * 2654435761) >>> 0;
    return k;
  }

  function paintJiyu() {
    var el = document.getElementById('jiyuMain');
    if (!el || !window.JIYU || !JIYU.length) return;
    var now = new Date();
    var idx = dayIndex(now) % JIYU.length;
    el.textContent = '「' + JIYU[idx] + '」';
    var sub = document.getElementById('jiyuSub');
    if (sub) sub.textContent = '—— 今日寄语 · 第 ' + (idx + 1) + ' 则 / 共 ' + JIYU.length + ' 则 · 每日更换';
  }

  /* ---- 今日实词卡：与「以文入道」题库同源，按日期随机 ---- */
  function paintShici(force) {
    var box = document.getElementById('shiciDay');
    if (!box || !window.SHICI || !SHICI.length) return;
    var now = new Date();
    var idx = force != null ? force : (dayIndex(now) >>> 3) % SHICI.length;
    var w = SHICI[idx];
    var word = document.getElementById('sdWord');
    if (word) word.textContent = '「' + w.w + '」';
    var meta = document.getElementById('sdMeta');
    if (meta) meta.textContent = '今日实词 · ' + w.m.length + ' 个义项 · 题库同源 ' + SHICI.length + ' 词';
    var list = document.getElementById('sdList');
    if (list) {
      list.innerHTML = w.m.slice(0, 3).map(function (m) {
        return '<div class="sd-row">' +
          '<b>' + esc(m[0]) + '</b>' +
          '<span class="ex">' + esc(m[1]) + '</span>' +
          '<span class="src">' + esc(m[2]) + '</span>' +
          '<span class="tr">' + esc(m[3] || '') + '</span>' +
          '</div>';
      }).join('');
    }
    box.dataset.idx = idx;
  }

  document.addEventListener('DOMContentLoaded', function () {
    tick(); setInterval(tick, 1000);
    paintJiyu();
    paintShici();
    var more = document.getElementById('sdMore');
    if (more) more.addEventListener('click', function () {
      var box = document.getElementById('shiciDay');
      var cur = box && box.dataset ? Number(box.dataset.idx || 0) : 0;
      paintShici((cur + 1 + Math.floor(Math.random() * (SHICI.length - 1))) % SHICI.length);
    });
  });
})();
