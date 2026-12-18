/* ============================================================
   随堂提问 · 随机点名
   - 名单粘贴导入（每行一个：姓名 或 「学号 姓名」），存本机
   - 一次点 N 人；可排除最近点过的（防重复尴尬）；可按学号区间点
   - 点名记录留痕，方便教师回看
   ============================================================ */
(function () {
  'use strict';
  if (!window.APP) return;
  var A = window.APP;
  var $ = A.$, $$ = A.$$, esc = A.esc;
  var KEY = 'wq_ask_v1';
  var HISTORY_MAX = 200;

  function load() {
    var st;
    try { st = JSON.parse(localStorage.getItem(KEY)) || { names: [], hist: [], recent: [] }; }
    catch (e) { st = { names: [], hist: [], recent: [] }; }
    /* 默认名单：优先用「教师管理系统」设定的主体班级学生（先选班 → 再点名）。
       教师手动导入过的名单仍优先；选择"跟随班级"时用 global 名单。 */
    if (st.followClass !== false && window.CLASS_CTX) {
      var ns = CLASS_CTX.names();
      if (ns && ns.length) {
        st.names = ns.map(function (n) { return { no: '', name: n }; });
      }
    }
    return st;
  }
  function save(st) {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { }
  }

  function parseNames(text) {
    var out = [];
    text.split('\n').forEach(function (line) {
      line = line.trim().replace(/[,，、;；\t]+/g, ' ').replace(/\s+/g, ' ');
      if (!line) return;
      var m = line.match(/^(\d{1,4})\s+(.+)$/);
      if (m) out.push({ no: m[1], name: m[2] });
      else out.push({ no: '', name: line });
    });
    return out;
  }

  function paintStat() {
    var st = load();
    var el = $('#askStat');
    var src = (st.followClass !== false && window.CLASS_CTX)
      ? ('主体班级「' + CLASS_CTX.current().clsName + '」· ') : '手动导入 · ';
    if (el) el.textContent = st.names.length ? (src + st.names.length + ' 人') : '未导入';
    var hint = $('#askSourceHint');
    if (hint) hint.textContent = (st.followClass !== false && window.CLASS_CTX)
      ? '当前名单来自教师管理系统设定的主体班级（切换后自动更新）。' : '当前为手动导入名单，点「清空」可恢复跟随班级。';
    // 同步 textarea（跟随班级时展示班级名单）
    var ta = $('#askNames');
    if (ta && st.followClass !== false && st.names.length) {
      ta.value = st.names.map(function (x) { return (x.no ? x.no + ' ' : '') + x.name; }).join('\n');
    }
  }

  function paintCount() {
    var sel = $('#askCount');
    if (!sel) return;
    sel.innerHTML = [1, 2, 3, 4, 5, 6, 8].map(function (n) {
      return '<option value="' + n + '"' + (n === 1 ? ' selected' : '') + '>' + n + '</option>';
    }).join('');
  }

  function fmtStu(s) { return s.no ? s.no + ' · ' + s.name : s.name; }

  function draw() {
    var st = load();
    var byId = $('#askById') && $('#askById').checked;
    var cnt = Number(($('#askCount') || {}).value || 1);
    var picked = [];

    if (byId) {
      var a = Number(($('#askFrom') || {}).value || 1), b = Number(($('#askTo') || {}).value || 50);
      if (a > b) { var t = a; a = b; b = t; }
      var nos = [];
      for (var i = a; i <= b; i++) nos.push(i);
      /* 打乱取前 N */
      for (var j = nos.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var tmp = nos[j]; nos[j] = nos[k]; nos[k] = tmp; }
      nos.slice(0, cnt).forEach(function (n) {
        var hit = st.names.find(function (x) { return Number(x.no) === n; });
        picked.push(hit ? hit : { no: String(n), name: '' });
      });
    } else {
      if (!st.names.length) { if (A.toast) A.toast('请先在左侧导入学生名单', '⚠️'); return; }
      var pool = st.names.slice();
      if ($('#askNoRepeat') && $('#askNoRepeat').checked && st.recent.length) {
        var recentKeys = st.recent.slice(-cnt * 2).map(fmtStu);
        var rest = pool.filter(function (x) { return recentKeys.indexOf(fmtStu(x)) < 0; });
        if (rest.length >= cnt) pool = rest;
      }
      for (var m = pool.length - 1; m > 0; m--) { var r = Math.floor(Math.random() * (m + 1)); var t2 = pool[m]; pool[m] = pool[r]; pool[r] = t2; }
      picked = pool.slice(0, Math.min(cnt, pool.length));
    }

    /* 记录 */
    var now = new Date();
    var stamp = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
    picked.forEach(function (p) {
      st.hist.push({ t: stamp, d: now.toLocaleDateString(), no: p.no, name: p.name });
      if (p.name) st.recent.push(fmtStu(p));
    });
    while (st.hist.length > HISTORY_MAX) st.hist.shift();
    while (st.recent.length > 40) st.recent.shift();
    save(st);

    showResult(picked, byId);
    paintLast(picked, stamp);
  }

  function showResult(picked, byId) {
    var root = $('#modalRoot');
    var cards = picked.map(function (p) {
      var main = byId && !p.name ? String(p.no) : p.name;
      var sub = p.no && p.name ? '学号 ' + p.no : (byId ? '学号' : '');
      return '<div class="ask-card"><b>' + esc(main || '—') + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
    }).join('');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel ask-panel">' +
      '<div class="reader-head"><div><h3>请这几位同学回答</h3><div class="meta">真随机 · 同学们闭上眼睛数三秒再睁眼</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ESC</button></div>' +
      '<div class="ask-result">' + cards + '</div>' +
      '<div style="text-align:center;padding:0 0 18px;"><button class="btn btn-blue" id="askAgain">再点一次</button></div>' +
      '</div></div>';
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (e) { if (e.target.classList.contains('reader')) close(); });
    root.querySelector('#askAgain').addEventListener('click', function () { close(); draw(); });
  }

  function paintLast(picked, stamp) {
    var el = $('#askLast');
    if (el) el.innerHTML = '<b>刚刚点：</b>' + picked.map(function (p) { return esc(p.name || p.no); }).join('、') +
      ' <span class="ask-t">' + stamp + '</span>';
  }

  function paintHist() {
    var st = load();
    var root = $('#modalRoot');
    var rows = st.hist.slice().reverse().slice(0, 60).map(function (h) {
      return '<div class="ask-hrow"><span class="ask-hd">' + esc(h.d) + ' ' + esc(h.t) + '</span><b>' +
        esc(h.name || h.no) + '</b>' + (h.no && h.name ? '<span>学号 ' + esc(h.no) + '</span>' : '') + '</div>';
    }).join('');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>点名记录（最近 60 条）</h3><div class="meta">仅保存在本机浏览器</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ESC</button></div>' +
      '<div class="reader-body" style="padding:14px 26px;">' + (rows || '<p style="color:var(--muted);">还没有记录。</p>') + '</div>' +
      '<div class="reader-foot"><span class="tip"><button class="btn btn-ghost btn-sm" id="askHistClear">清空记录</button></span></div>' +
      '</div></div>';
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (e) { if (e.target.classList.contains('reader')) close(); });
    root.querySelector('#askHistClear').addEventListener('click', function () {
      var st2 = load(); st2.hist = []; st2.recent = []; save(st2); close();
      if (A.toast) A.toast('点名记录已清空', '🗑️');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var ta = $('#askNames');
    if (!ta) return;
    var st = load();
    if (st.names.length) ta.value = st.names.map(function (x) { return (x.no ? x.no + ' ' : '') + x.name; }).join('\n');
    paintStat(); paintCount();

    $('#askImport').addEventListener('click', function () {
      var list = parseNames(ta.value);
      if (!list.length) { if (A.toast) A.toast('没有解析到姓名，请每行写一个', '⚠️'); return; }
      var s2 = load(); s2.names = list; s2.followClass = false; save(s2);
      paintStat();
      if (A.toast) A.toast('已导入 ' + list.length + ' 位同学', '✅');
    });
    $('#askClear').addEventListener('click', function () {
      var s3 = load(); s3.names = []; s3.followClass = true; save(s3);
      ta.value = ''; paintStat();
      if (A.toast) A.toast('已恢复为导航栏所选班级名单', '🏫');
    });
    var byId = $('#askById');
    byId.addEventListener('change', function () {
      $('#askRange').style.display = byId.checked ? 'flex' : 'none';
    });
    $('#askGo').addEventListener('click', draw);
    $('#askHistoryBtn').addEventListener('click', paintHist);

    /* 注册渲染钩子（进入板块时刷新统计） */
    if (A.renderers) A.renderers.ask = function () { paintStat(); };
    /* 导航栏切换班级：点名名单自动跟随 */
    window.addEventListener('yuwen:class-change', function () { setTimeout(paintStat, 40); });
  });
})();
