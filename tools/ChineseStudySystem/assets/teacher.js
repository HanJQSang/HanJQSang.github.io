/* ============================================================
   早读安排 · 教师编排工作台 + 课堂驾驶舱 + 大字投屏
   v1.9.18：统一状态层 ZAODU_STATE（稳定 id / 按班隔离 / 旧数据迁移）、
            今日任务面板、双栏编排工作台、阅读窗口连续推进、全局弹层守门。
   依赖：data-poems.js(POEMS/ZAODU_PLAN) · data-keju.js(PIAN/PIAN_BOOK/CHENGYU) · window.APP
   localStorage：wq_zaodu_admin_v1 / wq_zaodu_done_<date>[_<cid>] / wq_win_fontsize / wq_win_geom
   ============================================================ */
(function () {
  'use strict';
  if (!window.APP) return;
  var A = window.APP;
  var $ = A.$, $$ = A.$$, esc = A.esc;
  var KEY = 'wq_zaodu_admin_v1';

  var TYPES = [
    { t: 'poem', n: '齐读课内必背篇目', i: '《', s: '自选篇目 · 点击展示全文' },
    { t: 'wenyan', n: '文言积累（实词/虚词齐读）', i: '文', s: '教师勾选实词/虚词 · 点击齐读' },
    { t: 'moxie', n: '理解性默写（教师圈定）', i: '写', s: '教师圈定题目 · 点击展示' },
    { t: 'custom', n: '自定义文字内容', i: '字', s: '教师设置文字 · 点击展示' },
    { t: 'idiom', n: '成语积累', i: '成', s: '每次 15 个 · 点击展示' },
    { t: 'sucai', n: '作文素材', i: '材', s: '教师今日粘贴 · 点击展示' },
    { t: 'free', n: '自由读 / 背诵', i: '读', s: '自由读、背诵皆可' }
  ];
  function typeOf(t) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].t === t) return TYPES[i];
    return TYPES[6];
  }

  function loadCfg() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function saveCfg(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }
  /* v1.9.18：旧数据里 start 存的是 "06:50–07:05" 区间串，现规范为 HH:mm 起止两个字段 */
  function normTime(s) {
    s = String(s || '').trim();
    var m = /^(\d{1,2}):(\d{2})$/.exec(s);
    return m ? String(Number(m[1])).padStart(2, '0') + ':' + m[2] : '';
  }
  function normRow(r) {
    if (!r) return;
    var t = String(r.start || '');
    if (/[–—\-]/.test(t) && !r.end) {
      var p = t.split(/[–—\-]/); r.start = p[0]; r.end = p[1] || '';
    }
    r.start = normTime(r.start); r.end = normTime(r.end);
  }
  function defaultCfg() {
    return {
      ranges: (window.ZAODU_PLAN || []).map(function (it) {
        var note = it.task || '';
        var ty = it.textId ? 'poem' : 'free';
        if (note.indexOf('成语') >= 0) ty = 'idiom';
        else if (it.textId) ty = 'poem';
        var pp = String(it.time || '').split(/[–—\-]/);
        return { start: normTime(pp[0]), end: normTime(pp[1]), type: ty, note: note, focus: it.focus || '', textId: it.textId || '' };
      }),
      sucai: { text: '', updated: '' },
      moxie: { mode: 'random', book: '', pian: '', min: 4, max: 6 },
      wenyanPick: { date: '', sc: [], xu: [] },
      moxieCustom: { text: '', updated: '' },
      customText: { text: '', updated: '' },
      weekMode: false, week: {}, cyPick: { date: '', list: [] }
    };
  }
  function cfg() {
    var c = loadCfg();
    if (!c) return defaultCfg();
    var changed = false;
    (c.ranges || []).forEach(function (r) {
      if (r && (r.note || '').indexOf('成语') >= 0 && r.type === 'free') { r.type = 'idiom'; changed = true; }
    });
    /* 稳定 id 补齐（只增字段，不改旧字段含义） */
    function ensureIds(list) {
      (list || []).forEach(function (r) {
        if (!r) return;
        var before = r.start + '|' + r.end;
        normRow(r);
        if (before !== (r.start + '|' + r.end)) changed = true;
        if (!r.id) { r.id = stableId(r); changed = true; }
      });
    }
    ensureIds(c.ranges);
    Object.keys(c.week || {}).forEach(function (k) { ensureIds(c.week[k]); });
    if (changed) saveCfg(c);
    return c;
  }
  function stableId(r) {
    var base = (r.type || 'free') + '|' + (r.textId || r.note || (r.wyList && r.wyList[0]) || (r.lxList && r.lxList[0] && r.lxList[0].t) || r.start || 'x');
    var h = 0;
    for (var i = 0; i < base.length; i++) h = ((h << 5) - h + base.charCodeAt(i)) >>> 0;
    return 'z' + h.toString(36) + '-' + base.length;
  }
  function dayIdx(n) { var k = n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate(); return (k * 2654435761) >>> 0; }
  function ymd(n) { return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }
  function nowMin() { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
  function toMin(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function deep(o) { return JSON.parse(JSON.stringify(o || {})); }
  function cidOf() { try { var c = window.CLASS_CTX && CLASS_CTX.current(); return c ? (c.clsId || c.clsName || '') : ''; } catch (e) { return ''; } }
  function clsLabel() { try { var c = window.CLASS_CTX && CLASS_CTX.current(); return c ? (c.clsName || '') : ''; } catch (e) { return ''; } }

  /* ============================================================
     ZAODU_STATE · 统一状态层（对外）
     ============================================================ */
  var ZAODU_STATE = (function () {
    function rowsOf(c) {
      var c2 = c || cfg();
      var d = new Date().getDay();
      var list = c2.weekMode ? ((c2.week && c2.week[d]) || []) : (c2.ranges && c2.ranges.length ? c2.ranges : defaultCfg().ranges);
      return (list || []).map(function (r) {
        var x = {};
        for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) x[k] = r[k];
        if (!x.id) x.id = stableId(x);
        return x;
      }).sort(function (a, b) { return (toMin(a.start) == null ? 9999 : toMin(a.start)) - (toMin(b.start) == null ? 9999 : toMin(b.start)); });
    }
    function doneKey() {
      var base = 'wq_zaodu_done_' + ymd(new Date());
      var cid = cidOf();
      return cid ? base + '_' + cid : base;
    }
    function legacyKey() { return 'wq_zaodu_done_' + ymd(new Date()); }
    function readDone(rows) {
      var k = doneKey(), raw = null;
      try { raw = JSON.parse(localStorage.getItem(k)); } catch (e) { }
      /* 兼容旧 key 一次 */
      if (raw == null && k !== legacyKey()) {
        try { raw = JSON.parse(localStorage.getItem(legacyKey())); } catch (e) { }
      }
      if (!Array.isArray(raw)) raw = [];
      var ids = [], migrated = false;
      raw.forEach(function (v) {
        if (typeof v === 'number') { if (rows[v]) { ids.push(rows[v].id); migrated = true; } }
        else if (typeof v === 'string' && v) ids.push(v);
      });
      if (migrated) writeDone(ids);
      /* 迁移 S.zaodu 下标 */
      try {
        var s = JSON.parse(localStorage.getItem('yuwen_learning_system_v1'));
        if (s && s.zaodu && Array.isArray(s.zaodu.done) && s.zaodu.done.length) {
          var changed = false;
          s.zaodu.done.forEach(function (v) { if (typeof v === 'number' && rows[v] && ids.indexOf(rows[v].id) < 0) { ids.push(rows[v].id); changed = true; } });
          if (changed) { s.zaodu.done = ids.slice(); s.zaodu.doneCount = ids.length; localStorage.setItem('yuwen_learning_system_v1', JSON.stringify(s)); writeDone(ids); }
        }
      } catch (e) { }
      return ids;
    }
    function writeDone(ids) {
      try { localStorage.setItem(doneKey(), JSON.stringify(ids)); } catch (e) { }
      /* 大厅只读 doneCount，S.zaodu 保留兼容字段 */
      try {
        var s = JSON.parse(localStorage.getItem('yuwen_learning_system_v1')) || {};
        s.zaodu = s.zaodu || {};
        s.zaodu.date = ymd(new Date()); s.zaodu.doneCount = ids.length; s.zaodu.done = ids.slice();
        localStorage.setItem('yuwen_learning_system_v1', JSON.stringify(s));
      } catch (e) { }
    }
    function today() {
      var rows = rowsOf();
      return { date: ymd(new Date()), rows: rows, total: rows.length, doneIds: readDone(rows), doneCount: readDone(rows).length };
    }
    function progress() {
      var t = today();
      return { doneCount: t.doneCount, total: t.total, ratio: t.total ? t.doneCount / t.total : 0 };
    }
    function emit() {
      var p = progress();
      try { window.dispatchEvent(new CustomEvent('yuwen:zaodu-progress', { detail: { date: ymd(new Date()), doneCount: p.doneCount, total: p.total } })); } catch (e) { }
      if (p.total && p.doneCount === p.total && A.toast) A.toast('今日早读任务全部完成，效率很高！🌅', '🌅');
    }
    function setDone(id, on) {
      var t = today(), ids = t.doneIds.slice(), k = ids.indexOf(id);
      if (on && k < 0) ids.push(id);
      if (!on && k >= 0) ids.splice(k, 1);
      writeDone(ids); emit();
      return ids;
    }
    function toggle(id) { var t = today(); return setDone(id, t.doneIds.indexOf(id) < 0); }
    return { today: today, progress: progress, toggle: toggle, setDone: setDone, emit: emit, rowsOf: rowsOf };
  })();
  window.ZAODU_STATE = ZAODU_STATE;

  /* ============================================================
     大字投屏窗口（连续推进 / 全屏 / 几何记忆 / 字号记忆）
     ============================================================ */
  var GEOM = 'wq_win_geom';
  function geom() { try { return JSON.parse(localStorage.getItem(GEOM)) || {}; } catch (e) { return {}; } }
  function saveGeom(g) { try { localStorage.setItem(GEOM, JSON.stringify(g)); } catch (e) { } }
  var navState = null;

  /* ============================================================
     板块化投屏渲染：把「一行行纯文本」变成可阅读的卡片板块
     lines 既支持字符串数组（旧接口），也支持板块对象数组
     板块：sec / word / q / verse / idiom / para / note
     ============================================================ */
  function toBlocks(lines) {
    var out = [], word = null;
    function flush() { if (word) { out.push(word); word = null; } }
    (lines || []).forEach(function (raw) {
      if (raw && typeof raw === 'object') {
        flush();
        var k = raw.k || raw.kind || 'para';
        if (k === 'q') out.push({ k: 'q', t: raw.t || raw.q || '', m: raw.m || '', ans: raw.ans || raw.a || '' });
        else if (k === 'word') out.push({ k: 'word', t: raw.t || raw.w || '', lines: raw.lines || [] });
        else out.push({ k: k, t: raw.t || '', m: raw.m || '', star: !!raw.star });
        return;
      }
      var s = String(raw == null ? '' : raw), t = s.trim();
      if (!t) { flush(); return; }
      /* 分组标题：【实词积累 · 齐读】 / ━━ … ━━ */
      if (/^【[^】]{1,24}】$/.test(t) || /^━+.*━+$/.test(t)) { flush(); out.push({ k: 'sec', t: t.replace(/^━+\s*|\s*━+$/g, '') }); return; }
      /* 实词/虚词词头：◆ 词 */
      var mw = /^[◆◇]\s*(.+)$/.exec(t);
      if (mw) { flush(); word = { k: 'word', t: mw[1], lines: [] }; return; }
      /* 义项（缩进的 · 开头）归到上一个词 */
      if (word && /^[·•]\s*/.test(t)) { word.lines.push(t.replace(/^[·•]\s*/, '')); return; }
      /* 成语：【成语】释义 */
      var mi = /^【([^】]+)】(.+)$/.exec(t);
      if (mi) { flush(); out.push({ k: 'idiom', t: mi[1], m: mi[2].replace(/　?★教师圈定/g, '').trim(), star: t.indexOf('★教师圈定') >= 0 }); return; }
      /* 理解性默写 / 情境默写题目 */
      var mq = /^(\d+)[.、．]\s*(.+)$/.exec(t);
      if (mq && (t.indexOf('＿＿') >= 0 || t.indexOf('{}') >= 0 || /[：:]/.test(t))) {
        flush(); out.push({ k: 'q', t: mq[2].replace(/\{\}/g, '＿＿'), m: '第 ' + mq[1] + ' 题', ans: '' }); return;
      }
      /* 括注说明 */
      if (/^[（(]/.test(t) && /[）)]$/.test(t)) { flush(); out.push({ k: 'note', t: t }); return; }
      flush();
      out.push({ k: (t.length <= 34 && /[，。；、？！]$/.test(t)) ? 'verse' : 'para', t: t });
    });
    flush();
    return out;
  }
  function renderWinBlocks(box, lines, opt) {
    opt = opt || {};
    /* v1.9.19：layout='stack' → 纵向单列模块化，适合教室黑板/投屏齐读 */
    var stack = opt.layout === 'stack';
    var blocks = toBlocks(lines), showAns = !!opt.showAns, html = '';
    blocks.forEach(function (b, i) {
      if (b.k === 'sec') html += '<div class="wb-sec">' + esc(b.t) + '</div>';
      else if (b.k === 'word') html += '<div class="wb-word"><div class="wb-wt">' + esc(b.t) + '</div>' +
        ((b.lines || []).length ? '<ul class="wb-wl">' + b.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      else if (b.k === 'q') html += '<div class="wb-q" data-wbq="' + i + '">' +
        (b.m ? '<span class="wb-qn">' + esc(b.m) + '</span>' : '') +
        '<p class="wb-qt">' + esc(b.t) + '</p>' +
        (b.ans ? '<button class="wb-eye" data-wbeye="1" type="button">👁 答案</button>' : '') +
        (b.ans ? '<div class="wb-ans"' + (showAns ? '' : ' hidden') + '>答案：' + esc(b.ans) + '</div>' : '') + '</div>';
      else if (b.k === 'idiom') html += '<div class="wb-idiom' + (b.star ? ' star' : '') + '"><b>' + esc(b.t) + '</b>' +
        (b.star ? '<span class="wb-star">★教师圈定</span>' : '') + '<span>' + esc(b.m) + '</span></div>';
      else if (b.k === 'verse') html += '<p class="wb-verse">' + esc(b.t) + '</p>';
      else if (b.k === 'note') html += '<p class="wb-note">' + esc(b.t) + '</p>';
      else html += '<p class="wb-para">' + esc(b.t) + '</p>';
    });
    box.innerHTML = '<div class="wb-grid' + (stack ? ' wb-stack' : '') + '">' + (html || '<p class="wb-note">（暂无内容）</p>') + '</div>';
    $$('[data-wbeye]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.parentElement.querySelector('.wb-ans');
        if (!a) return;
        a.hidden = !a.hidden; b.textContent = a.hidden ? '👁 答案' : '隐藏答案';
      });
    });
    return blocks.length;
  }
  function setAnsVisible(box, on) {
    $$('.wb-ans', box).forEach(function (a) { a.hidden = !on; });
    $$('[data-wbeye]', box).forEach(function (b) { b.textContent = on ? '隐藏答案' : '👁 答案'; });
  }

  function openRead(title, meta, lines, size, min, max, extra) {
    extra = extra || {};
    size = size || 26; min = min == null ? 24 : min; max = max == null ? 28 : max;
    var savedFs = Number(localStorage.getItem('wq_win_fontsize'));
    if (savedFs >= 14 && savedFs <= 60) size = Math.max(min, Math.min(60, savedFs));
    var root = $('#modalRoot');
    var nav = extra.nav || null;
    navState = nav;
    var allBtn = extra.label ? '<button class="btn btn-ghost btn-sm" id="tReadAll">' + esc(extra.label) + '</button>' : '';
    var navBtns = nav ? '<button class="btn btn-ghost btn-sm" id="tPrev">‹ 上一项</button>' +
      '<button class="btn btn-ghost btn-sm" id="tNext">下一项 ›</button>' +
      '<button class="btn btn-soft btn-sm" id="tDoneNext">✓ 完成并下一项</button>' : '';
    root.innerHTML =
      '<div class="reader zd2-reader"><div class="reader-panel zd2-panel">' +
      '<div class="reader-head zd2-bar"><div><h3 id="tTitle">' + esc(title) + '</h3><div class="meta" id="tMeta">' + esc(meta || '') + '</div></div>' +
      '<div class="reader-tools">' + navBtns + allBtn +
      '<button class="btn btn-ghost btn-sm" id="tAnsBtn" title="显示全部答案">👁 显示答案</button>' +
      '<div class="font-ctrl fs-slider-wrap"><span class="fs-ic">A</span><input type="range" class="fs-slider" id="tfsRange" min="' + min + '" max="' + Math.max(max, 56) + '" step="1" value="' + size + '" aria-label="拖动调整字号"><span class="fs-val" id="tfs">' + size + ' 号</span></div>' +
      '<button class="btn btn-ghost btn-sm" id="tFull" title="全屏投屏">⛶ 全屏</button>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ESC</button></div></div>' +
      '<div class="reader-body" id="tReadBody"></div>' +
      '<div class="reader-foot zd2-status"><span class="tip" id="tStatus"></span>' +
      '<span class="tip">先齐读两遍，再自由读一遍；读准字音，读出节奏。</span></div>' +
      '</div></div>';
    var bd = $('#tReadBody'), panel = root.querySelector('.zd2-panel');
    var blockCount = 0, showAns = false, curLayout = extra.layout || 'grid';
    function paint(data) {
      title = data.title; meta = data.meta || '';
      lines = data.lines || [];
      size = data.size || size; min = data.min == null ? Math.min(min, 20) : data.min; max = data.max == null ? Math.max(max, 36) : data.max;
      extra = data.extra || {};
      curLayout = data.layout || extra.layout || curLayout;
      $('#tTitle').textContent = title; $('#tMeta').textContent = meta;
      blockCount = renderWinBlocks(bd, lines, { showAns: showAns, layout: curLayout });
      bd.style.setProperty('--read-size', size + 'px');
      var r = $('#tfsRange'); r.min = min; r.max = Math.max(max, 56, extra.allSize || 0); r.value = size;
      $('#tfs').textContent = size + ' 号';
      var ab = $('#tReadAll');
      if (ab) { ab.style.display = extra.label ? '' : 'none'; if (extra.label) { ab.textContent = extra.label; ab.dataset.full = '0'; } }
      updateStatus();
      bd.scrollTop = 0;
    }
    function updateStatus() {
      var n = navState ? ('任务 ' + (navState.index + 1) + '/' + navState.total + ' · ') : '';
      $('#tStatus').textContent = n + '共 ' + blockCount + ' 个板块 · 字号 ' + size;
    }
    paint({ title: title, meta: meta, lines: lines, size: size, min: min, max: max, extra: extra, layout: curLayout });

    /* 几何记忆 */
    var g = geom();
    if (g.max || innerWidth < 1024) panel.classList.add('is-max');
    else if (g.w && g.h) {
      panel.style.width = Math.min(g.w, innerWidth - 40) + 'px';
      panel.style.height = Math.min(g.h, innerHeight - 40) + 'px';
    }
    function applyMax(on) {
      panel.classList.toggle('is-max', on);
      g.max = on; if (!on) { g.w = panel.offsetWidth; g.h = panel.offsetHeight; }
      saveGeom(g);
    }
    root.querySelector('.zd2-bar').addEventListener('dblclick', function (e) {
      if (e.target.closest('button,input')) return;
      applyMax(!panel.classList.contains('is-max'));
    });
    $('#tFull').addEventListener('click', function () {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      var p = panel.requestFullscreen && panel.requestFullscreen();
      if (p && p.catch) p.catch(function () { applyMax(true); });
      else if (!p) applyMax(true);
    });
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement) applyMax(!!g.max);
    });

    var fsRange = $('#tfsRange');
    fsRange.addEventListener('input', function () {
      size = Math.max(min, Math.min(60, Number(fsRange.value)));
      bd.style.setProperty('--read-size', size + 'px');
      $('#tfs').textContent = size + ' 号';
      try { localStorage.setItem('wq_win_fontsize', String(size)); } catch (e) { }
      updateStatus();
    });
    /* 「全部」按钮 */
    var ab = $('#tReadAll');
    if (ab) ab.addEventListener('click', function () {
      var full = ab.dataset.full !== '1';
      ab.dataset.full = full ? '1' : '0';
      var ls = full ? (extra.lines || []) : (extra.baseLines || lines);
      blockCount = renderWinBlocks(bd, ls, { showAns: showAns, layout: curLayout });
      var s2 = full ? (extra.allSize || size) : size;
      bd.style.setProperty('--read-size', s2 + 'px');
      $('#tfs').textContent = s2 + ' 号'; fsRange.value = s2;
      ab.textContent = full ? (extra.backLabel || '收起') : (extra.label || '全部');
      bd.scrollTop = 0;
    });
    /* 答案：全局开关 + 每道题小眼睛（renderWinBlocks 内绑定） */
    var ansBtn = $('#tAnsBtn');
    ansBtn.addEventListener('click', function () {
      showAns = !showAns; setAnsVisible(bd, showAns);
      ansBtn.textContent = showAns ? '隐藏全部答案' : '👁 显示答案';
    });
    /* 连续推进 */
    if (nav) {
      $('#tPrev').addEventListener('click', function () { if (nav.onPrev) paint(nav.onPrev()); });
      $('#tNext').addEventListener('click', function () { if (nav.onNext) paint(nav.onNext()); });
      $('#tDoneNext').addEventListener('click', function () {
        if (nav.onDone) nav.onDone();
        if (nav.onNext) paint(nav.onNext());
      });
    }
    var close = function () { root.innerHTML = ''; navState = null; document.removeEventListener('keydown', onKey); closeGuard(); };
    var onKey = function (e) { if (e.key === 'Escape' && !document.fullscreenElement) { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (e) { if (e.target.classList.contains('reader')) close(); });
    guardClose(close);
    return { close: close, paint: paint };
  }
  /* 弹层守门：统一关闭入口 */
  var closeFns = [];
  function guardClose(fn) { closeFns.push(fn); }
  function closeGuard() { closeFns = []; }

  /* ============================================================
     任务内容生成（沿用三源查找，支持 textId）
     ============================================================ */
  function poemOfToday(note) {
    if (window.POEMS && note) { var hit = POEMS.find(function (p) { return p.title === note || p.title.indexOf(note) >= 0; }); if (hit) return hit; }
    if (!window.POEMS) return null;
    return POEMS[dayIdx(new Date()) % POEMS.length];
  }
  function readTextOf(note) {
    if (!note) return null;
    /* 优先 textId → APP.resolveText（与篇目库同源） */
    if (/^(poem-|zd-|bs-)/.test(note) && A.resolveText) {
      var rt = A.resolveText(note);
      if (rt) {
        var e0 = window.bs60Find ? bs60Find(rt.title) : null;
        var ls = (e0 && e0.orig && e0.orig.length) ? e0.orig.slice() :
          (rt.lines || rt.paragraphs || []).reduce(function (a, l) { return a.concat(String(l).split('\n')); }, []);
        return { title: rt.title, meta: rt.meta || rt.author || '', lines: ls, tip: rt.tip || '' };
      }
    }
    if (window.POEMS) {
      var p1 = POEMS.find(function (x) { return x.title === note || x.title.indexOf(note) >= 0; });
      if (p1) {
        var e1 = window.bs60Find ? bs60Find(p1.title) : null;
        var lines1 = (e1 && e1.orig && e1.orig.length) ? e1.orig.slice() : poemLines(p1);
        return { title: p1.title, meta: (p1.author || '') + (p1.era ? ' · ' + p1.era : ''), lines: lines1, tip: p1.note || '' };
      }
    }
    if (window.ZAODU_TEXTS) {
      var z1 = ZAODU_TEXTS.find(function (x) { return x.title === note || x.title.indexOf(note) >= 0; });
      if (z1) return { title: z1.title, meta: z1.author || '早读文本', lines: z1.text.split('\n'), tip: z1.tip || '' };
    }
    if (window.bs60Find) {
      var e2 = bs60Find(note);
      if (e2 && e2.orig && e2.orig.length) return { title: e2.t, meta: e2.author || '必背篇目', lines: e2.orig.slice(), tip: '' };
    }
    return null;
  }
  function poemLines(p) { return p ? (p.lines || p.paragraphs || [p.text || '']).reduce(function (a, l) { return a.concat(String(l).split('\n')); }, []) : ['（未找到篇目内容）']; }
  function idiomLines() {
    var n = window.CHENGYU ? CHENGYU.length : 0;
    if (!n) return ['（未加载成语库）'];
    var c = loadCfg() || defaultCfg();
    var pick = [], picked = {};
    var cp = c.cyPick || {}, today = ymd(new Date());
    var cyLive = !cp.date || cp.date === today;
    if (cyLive && cp.list && cp.list.length) {
      cp.list.forEach(function (name) {
        var hit = CHENGYU.find(function (x) { return x[0] === name || x[0].indexOf(name) >= 0; });
        if (hit && !picked[hit[0]]) { picked[hit[0]] = 1; pick.push('【' + hit[0] + '】' + hit[1] + '　★教师圈定'); }
        else if (!hit && !picked[name]) { picked[name] = 1; pick.push('【' + name + '】教师圈定 · 库外自定义　★教师圈定'); }
      });
    }
    /* 括注形式 → 投屏走 .wb-note 小字提示，不占大字齐读版面 */
    var out = ['（今日成语 · 每次积累 15 个 · 右上「全部 ' + n + ' 条」可看全库' +
      (!cyLive ? ' · ⚠ 教师圈定日期为 ' + cp.date + '，今日未生效' : '') + '）', ''];
    pick.forEach(function (l) { out.push(l); });
    var base = dayIdx(new Date()) % n;
    for (var i = 0; out.length < 17 && i < n; i++) {
      var e = CHENGYU[(base + i * 7) % n];
      if (!picked[e[0]]) out.push('【' + e[0] + '】' + e[1]);
    }
    return out;
  }
  function idiomAllLines() {
    var out = ['（全部成语 · 共 ' + (window.CHENGYU ? CHENGYU.length : 0) + ' 条 · 纵向大字齐读）'];
    if (!window.CHENGYU) return ['（未加载成语库）'];
    for (var i = 0; i < CHENGYU.length; i++) out.push('【' + CHENGYU[i][0] + '】' + CHENGYU[i][1]);
    return out;
  }
  function sucaiLines(c) {
    var t = (c.sucai && c.sucai.text || '').trim();
    if (!t) return ['（教师还没在后台粘贴今日作文素材。打开「教师后台」即可粘贴。）'];
    return t.split('\n').filter(function (x) { return x.trim(); });
  }
  function wenyanWords() {
    var sc = {}, xu = {};
    var bank = window.WENYAN_BANK;
    if (bank && Object.keys(bank).length) {
      Object.keys(bank).forEach(function (k) {
        var q = bank[k]; if (!q) return;
        if (q.type === '实词') { var p = (q.point || '').replace(/^实词[·:：]?/, ''); if (p) sc[p] = 1; }
        else if (q.type === '虚词') { var m = /虚词[「"']?(.+?)[」"']?$/.exec(q.point || ''); var v = m ? m[1] : (q.point || '').replace(/^虚词[·:：]?/, ''); if (v) xu[v] = 1; }
      });
    }
    if (!Object.keys(sc).length && !Object.keys(xu).length && window.BATTLE_QUESTIONS) {
      window.BATTLE_QUESTIONS.forEach(function (q) {
        var m = /^([sx])-(.+?)-\d+$/.exec(String(q.id || '')); if (!m) return;
        if (m[1] === 's') sc[m[2]] = 1; else xu[m[2]] = 1;
      });
    }
    return { sc: Object.keys(sc).sort(), xu: Object.keys(xu).sort() };
  }
  function wenyanLines(c) {
    var out = [], words = wenyanWords();
    var pick = c.wenyanPick || {};
    var pickSc = (pick.sc || []).slice(), pickXu = (pick.xu || []).slice();
    if (!pickSc.length && words.sc.length) {
      var base = dayIdx(new Date()) % words.sc.length;
      for (var i = 0; i < 8 && i < words.sc.length; i++) pickSc.push(words.sc[(base + i) % words.sc.length]);
    }
    if (!pickXu.length && words.xu.length) {
      var b2 = dayIdx(new Date()) % words.xu.length;
      for (var j = 0; j < 4 && j < words.xu.length; j++) pickXu.push(words.xu[(b2 + j) % words.xu.length]);
    }
    function linesFor(word, type) {
      var res = [], pre = type === '实词' ? 's-' : 'x-', bank = window.WENYAN_BANK;
      if (bank && Object.keys(bank).length) {
        Object.keys(bank).forEach(function (k) {
          var q = bank[k]; if (!q || q.type !== type) return;
          var point = q.point || '';
          var hit = type === '实词' ? point.replace(/^实词[·:：]?/, '') === word : point.indexOf(word) >= 0;
          if (hit && res.length < 3) res.push('· ' + q.quote + '　【' + q.exp + '】' + (q.src ? '　—' + q.src : ''));
        });
      }
      if (!res.length && window.BATTLE_QUESTIONS) {
        window.BATTLE_QUESTIONS.forEach(function (q) {
          if (res.length >= 3) return;
          var id = String(q.id || ''); if (id.indexOf(pre) !== 0) return;
          if (id.slice(pre.length).replace(/-\d+$/, '') !== word) return;
          var quote = String(q.q || '').replace(/^[^「]*「([^」]*)」的意思是[：:]\s*/, '');
          res.push('· ' + quote + '　【' + (q.x || '') + '】' + (q.src ? '　—' + q.src : ''));
        });
      }
      return res;
    }
    out.push('【实词积累 · 齐读】');
    pickSc.forEach(function (w) { out.push('◆ ' + w); linesFor(w, '实词').forEach(function (l) { out.push('   ' + l); }); });
    out.push('', '【虚词积累 · 齐读】');
    pickXu.forEach(function (w) { out.push('◆ ' + w); linesFor(w, '虚词').forEach(function (l) { out.push('   ' + l); }); });
    out.push('', '（与「文言闯关」题库同源 · 教师可在后台勾选当天要读的字）');
    return out;
  }
  function customLines(c) {
    var t = (c.customText && c.customText.text || '').trim();
    if (!t) return ['（教师还没在后台填写自定义齐读内容。打开「教师后台 · 自定义文字」即可填写。）'];
    return t.split('\n').filter(function (x) { return x.trim(); });
  }
  function moxieCustomLines(c) {
    var t = (c.moxieCustom && c.moxieCustom.text || '').trim();
    if (!t && c.lxPick && c.lxPick.length) return c.lxPick.map(function (x, i) { return (i + 1) + '. ' + x.t + '：' + x.q.replace(/\{\}/g, '＿＿'); });
    if (!t) return ['（教师还没在后台设置理解性默写内容。）'];
    return t.split('\n').filter(function (x) { return x.trim(); });
  }
  function taskLines(r, c) {
    var ty = typeOf(r.type).t;
    if (ty === 'poem') {
      var rt = readTextOf(r.textId || r.note);
      /* v1.9.19：齐读只展示课文全文，不再拼接情境默写题面 */
      if (rt) return { title: '齐读《' + rt.title + '》', meta: rt.meta, lines: rt.lines.slice(), size: 30, layout: 'stack' };
      var p = poemOfToday(r.note);
      return { title: '齐读《' + (p ? p.title : r.note || '课内必背') + '》', meta: p ? (p.author || '') : '', lines: p ? poemLines(p) : ['（未找到篇目内容）'], size: 30, layout: 'stack' };
    }
    if (ty === 'idiom') {
      var n = window.CHENGYU ? CHENGYU.length : 0;
      return { title: '成语齐读 · 15 个', meta: '全库 ' + n + ' 条 · 纵向大字齐读 · 右上可看全部', lines: idiomLines(), size: 32, layout: 'stack',
        extra: { label: '全部 ' + n + ' 条', backLabel: '收起，回今日 15 个', baseLines: idiomLines(), lines: idiomAllLines(), allSize: 26, layout: 'stack' } };
    }
    if (ty === 'wenyan') return { title: r.note || '文言积累 · 实词虚词齐读', meta: (c.wenyanPick && ((c.wenyanPick.sc || []).length + (c.wenyanPick.xu || []).length)) ? '教师已勾选 ' + ((c.wenyanPick.sc || []).length + (c.wenyanPick.xu || []).length) + ' 字' : '未勾选按日轮换', lines: wenyanLines(c), size: 32, layout: 'stack' };
    if (ty === 'moxie') {
      var qb = null;
      if (c.lxPick && c.lxPick.length) qb = c.lxPick.map(function (x, i) {
        return { k: 'q', m: '第 ' + (i + 1) + ' 题 · ' + x.t, t: String(x.q).replace(/\{\}/g, '＿＿'), ans: x.ans || '' };
      });
      return { title: r.note || '理解性默写（教师圈定）', meta: qb ? '教师圈定 ' + qb.length + ' 题 · 每题可单独看答案' : '教师设置 · 直接展示', lines: qb || moxieCustomLines(c), size: 26 };
    }
    if (ty === 'custom') return { title: r.note || '自定义齐读内容', meta: '教师设置 · 直接展示', lines: r.text ? r.text.split('\n') : customLines(c), size: 26 };
    if (ty === 'sucai') return { title: r.note || '作文素材齐读', meta: '更新于 ' + ((c.sucai && c.sucai.updated) || '—'), lines: sucaiLines(c), size: 28 };
    return { title: r.note || '自由读 / 背诵', meta: r.focus || '', lines: (r.text ? r.text.split('\n') : (r.note ? [r.note, '（自由读、背诵皆可）'] : ['自由读：可背课文、看成语、读素材'])), size: 26 };
  }

  /* ============================================================
     今日早读面板 · 课堂驾驶舱
     ============================================================ */
  function taskData(i) {
    var c = cfg(), t = ZAODU_STATE.today(), r = t.rows[i];
    if (!r) return null;
    var d = taskLines(r, c);
    return { title: d.title, meta: (r.start || '') + (r.end ? '–' + r.end : '') + (d.meta ? ' · ' + d.meta : ''),
      lines: d.lines, size: d.size, min: 20, max: 56, extra: d.extra, layout: d.layout };
  }
  function openTask(i, useNav) {
    var t = ZAODU_STATE.today(), d = taskData(i);
    if (!d) { if (A.toast) A.toast('该任务暂无内容', '⚠'); return; }
    var idx = i;
    var nav = useNav === false ? null : {
      index: idx, total: t.total,
      onPrev: function () { idx = (idx - 1 + t.total) % t.total; nav.index = idx; var x = taskData(idx); x.nav = nav; return x; },
      onNext: function () { idx = (idx + 1) % t.total; nav.index = idx; var x = taskData(idx); x.nav = nav; return x; },
      onDone: function () { ZAODU_STATE.setDone(t.rows[idx].id, true); renderPlan(); }
    };
    d.nav = nav;
    openRead(d.title, d.meta, d.lines, d.size, d.min, d.max,
      Object.assign({}, d.extra || {}, { nav: nav, layout: d.layout }));
  }
  function inlineHtml(r, c) {
    var ty = typeOf(r.type).t;
    if (ty === 'wenyan') {
      var p = c.wenyanPick || {}, all = (p.sc || []).concat(p.xu || []);
      if (!all.length) return '';
      var show = all.slice(0, 8).map(function (w) { return '<span class="zd2-chip">' + esc(w) + '</span>'; }).join('');
      return '<div class="zd2-inline"><div class="zd2-inline-hd">教师已配置 · 课堂展示请点「展示」</div><div class="zd2-chips">' + show +
        (all.length > 8 ? '<span class="zd2-more">…还有 ' + (all.length - 8) + ' 个 · 点击看全部</span>' : '') + '</div></div>';
    }
    if (ty === 'moxie') {
      var qs = (c.moxieCustom && c.moxieCustom.text || '').split('\n').filter(function (x) { return x.trim(); });
      if (c.lxPick && c.lxPick.length) qs = c.lxPick.map(function (x) { return x.t + '：' + x.q.replace(/\{\}/g, '＿＿'); });
      if (!qs.length) return '';
      return '<div class="zd2-inline"><div class="zd2-inline-hd">教师已配置 · 课堂展示请点「展示」</div>' +
        qs.slice(0, 2).map(function (q, i) { return '<div class="zd2-q">' + (i + 1) + '. ' + esc(q) + '</div>'; }).join('') +
        (qs.length > 2 ? '<button class="zd2-expand" data-zdexpand="1">展开全部 ' + qs.length + ' 题</button>' : '') +
        '<div class="zd2-qall" hidden>' + qs.slice(2).map(function (q, i) { return '<div class="zd2-q">' + (i + 3) + '. ' + esc(q) + '</div>'; }).join('') + '</div></div>';
    }
    return '';
  }
  function renderPlan() {
    var box = $('#zaoduPlan'); if (!box) return;
    var c = cfg(), t = ZAODU_STATE.today(), rows = t.rows;
    var today = new Date(), wk = '日一二三四五六'[today.getDay()];
    var p = ZAODU_STATE.progress();
    var head = '<div class="zd2-top">' +
      '<div class="zd2-top-l"><b>' + (today.getMonth() + 1) + '月' + today.getDate() + '日 周' + wk + '</b>' +
      '<span class="zd2-cls">' + (esc(clsLabel()) || '未指定班级') + '</span>' +
      (c.weekMode ? '<span class="zd2-wk">今日为周' + wk + '专属安排</span>' : '') + '</div>' +
      '<div class="zd2-top-r"><span>已完成 <b>' + p.doneCount + '/' + p.total + '</b></span>' +
      '<div class="zd2-bar"><i style="width:' + Math.round(p.ratio * 100) + '%"></i></div></div></div>';
    if ($('#zaoduDate')) $('#zaoduDate').textContent = (today.getMonth() + 1) + '月' + today.getDate() + '日（周' + wk + '） · 共 ' + rows.length + ' 项';
    var now = nowMin();
    var html = rows.map(function (r, i) {
      var ty = typeOf(r.type), tm = (r.start || '') + (r.end ? ' – ' + r.end : '');
      var name = r.note || ty.n, done = t.doneIds.indexOf(r.id) >= 0;
      var s = toMin(r.start), e = toMin(r.end);
      var st = 'future', stTxt = '未开始';
      if (s != null && e != null && now >= s && now <= e) { st = 'now'; stTxt = '进行中'; }
      else if (e != null && now > e) { st = 'past'; stTxt = '已结束'; }
      var configured = true;
      if (ty.t === 'wenyan' && !(c.wenyanPick && ((c.wenyanPick.sc || []).length || (c.wenyanPick.xu || []).length))) configured = false;
      if (ty.t === 'poem' && !(r.textId || r.note)) configured = false;
      if (ty.t === 'moxie' && !((c.moxieCustom && c.moxieCustom.text) || (c.lxPick || []).length)) configured = false;
      if (ty.t === 'custom' && !(r.text || (c.customText && c.customText.text))) configured = false;
      return '<div class="zd2-card ' + st + (done ? ' done' : '') + '" data-zi="' + i + '">' +
        '<div class="zd2-time"><i class="zd2-dot"></i><b>' + esc(tm || '—') + '</b><span>' + stTxt + '</span></div>' +
        '<div class="zd2-mid"><span class="zd2-type"><i>' + ty.i + '</i>' + esc(ty.n) + '</span>' +
        '<b class="zd2-name">' + esc(name) + '</b>' +
        '<small>' + esc(ty.s) + (configured ? '' : ' · 未配置内容') + '</small>' +
        (configured ? '' : '<button class="zd2-cfg" data-zcfg="' + i + '">去配置 →</button>') +
        inlineHtml(r, c) + '</div>' +
        '<div class="zd2-act"><button class="zd2-show" data-zshow="' + i + '">展示</button>' +
        '<button class="zd2-chk' + (done ? ' on' : '') + '" data-zdone="' + esc(r.id) + '" title="标记完成">✓</button></div></div>';
    }).join('');
    if (!rows.length) html = '<div class="zd2-empty">今天（周' + wk + '）暂无预设任务。<button class="btn btn-soft btn-sm" id="zd2GoAdmin">去教师后台编排今日任务 →</button></div>';
    box.innerHTML = head + html;
    $$('[data-zshow]', box).forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); openTask(Number(b.dataset.zshow)); }); });
    $$('[data-zi]', box).forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('button')) return;
        if (e.target.closest('.zd2-inline')) return;
        openTask(Number(el.dataset.zi));
      });
    });
    $$('[data-zdone]', box).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); ZAODU_STATE.toggle(b.dataset.zdone); renderPlan(); });
    });
    $$('[data-zcfg]', box).forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); openAdmin(Number(b.dataset.zcfg)); });
    });
    $$('[data-zdexpand]', box).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var all = b.parentElement.querySelector('.zd2-qall');
        all.hidden = !all.hidden; b.textContent = all.hidden ? '展开全部' : '收起';
      });
    });
    if ($('#zd2GoAdmin')) $('#zd2GoAdmin').addEventListener('click', function () { openAdmin(0); });
  }
  /* 必背篇目投屏区：按体裁分组 + 输入即过滤（不改 app.js 的渲染，只在其后增强 DOM） */
  function enhanceLib() {
    var box = $('#zaoduLib'); if (!box) return;
    var btns = [].slice.call(box.querySelectorAll('[data-read]'));
    if (!btns.length) return;
    var genre = {};
    (window.POEMS || []).forEach(function (p) { genre['poem-' + p.id] = p.genre || '文'; });
    var groups = {};
    btns.forEach(function (b) {
      var g = b.dataset.read.indexOf('poem-') === 0 ? (genre[b.dataset.read] || '文') + ' · 课内必背' : '早读选段';
      (groups[g] = groups[g] || []).push(b);
    });
    var order = Object.keys(groups).sort(function (a, b) { return a.indexOf('早读选段') >= 0 ? 1 : (b.indexOf('早读选段') >= 0 ? -1 : a.localeCompare(b, 'zh')); });
    var html = '<div class="zd2-libq"><input class="adm2-in" id="zd2LibQ" placeholder="搜索篇名 / 作者（输入即过滤）"><span id="zd2LibCnt">共 ' + btns.length + ' 篇</span></div>';
    order.forEach(function (g) {
      html += '<div class="zd2-libgrp" data-grp="' + esc(g) + '"><b>' + esc(g) + '</b><span>' + groups[g].length + ' 篇</span>' +
        '<div class="zd2-libitems">' + groups[g].map(function (b) { return b.outerHTML; }).join('') + '</div></div>';
    });
    box.innerHTML = html;
    var q = $('#zd2LibQ'), cnt = $('#zd2LibCnt');
    if (q) q.addEventListener('input', function () {
      var s = q.value.trim(), n = 0;
      $$('#zaoduLib .zlib').forEach(function (b) {
        var ok = !s || b.textContent.indexOf(s) >= 0;
        b.style.display = ok ? '' : 'none'; if (ok) n++;
      });
      $$('#zaoduLib .zd2-libgrp').forEach(function (g) {
        var vis = [].slice.call(g.querySelectorAll('.zlib')).some(function (b) { return b.style.display !== 'none'; });
        g.style.display = vis ? '' : 'none';
      });
      if (cnt) cnt.textContent = s ? '匹配 ' + n + ' 篇' : '共 ' + btns.length + ' 篇';
    });
  }
  function startToday() {
    var t = ZAODU_STATE.today();
    if (!t.total) { openAdmin(0); return; }
    var i = 0;
    for (var k = 0; k < t.total; k++) if (t.doneIds.indexOf(t.rows[k].id) < 0) { i = k; break; }
    openTask(i);
  }

  /* ============================================================
     教师后台 · 双栏编排工作台
     ============================================================ */
  function poemBook(title) {
    try { var info = window.POEM_BANK && POEM_BANK.pianInfo && POEM_BANK.pianInfo(title); if (info && info.book) return info.book; } catch (e) { }
    return '其他篇目';
  }
  function poemGroups(book) {
    var g = [], seen = {};
    if (window.POEMS && POEMS.length) {
      var items = POEMS.filter(function (p) { return !book || poemBook(p.title) === book; }).map(function (p) {
        return { id: 'poem-' + p.id, t: p.title, m: p.author || p.era || '', book: poemBook(p.title) };
      });
      if (items.length) g.push({ k: book || '课内必背 · 古诗词 / 文言文', items: items });
    }
    if (!book && window.ZAODU_TEXTS && ZAODU_TEXTS.length) g.push({ k: '早读选段', items: ZAODU_TEXTS.map(function (z) { return { id: z.id, t: z.title, m: z.author || '', book: '早读选段' }; }) });
    return g;
  }
  function lxPool() {
    /* v2.0.7：统一走题库后台，内置题 + 教师自定义题按书目/篇目合并 */
    if (window.POEM_BANK && POEM_BANK.questions) return POEM_BANK.questions({ source: 'zaodu' });
    var out = [];
    if (!window.PIAN) return out;
    PIAN.forEach(function (p) {
      (p.x || []).forEach(function (q) { out.push({ t: p.t, a: p.a || '', q: q[0], ans: q[1] || '', book: (window.PIAN_BOOK || {})[p.t] || '', pian: p.t }); });
    });
    return out;
  }
  function openAdmin(focusIndex) {
    var c = cfg(), root = $('#modalRoot');
    var d = { cfg: deep(c), weekMode: !!c.weekMode, curWd: new Date().getDay(), sel: 0, dirty: false, wyKind: 'sc', showPreview: true };
    d.week = {}; Object.keys(c.week || {}).forEach(function (k) { d.week[k] = deep(c.week[k] || []); });
    d.ranges = deep(c.ranges || []);
    if (c.weekMode) d.ranges = deep(d.week[d.curWd] || []);
    if (typeof focusIndex === 'number' && focusIndex >= 0) d.sel = Math.min(focusIndex, Math.max(0, d.ranges.length - 1));
    d.ranges.forEach(function (r) { if (!r.id) r.id = stableId(r); });
    var words = wenyanWords(), pool = lxPool(), groups = poemGroups();

    function curRows() { return d.ranges; }
    function cur() { return curRows()[d.sel] || null; }
    function markDirty() { d.dirty = true; var s = $('#adm2Dirty'); if (s) s.textContent = '● 有未保存的修改'; }
    function syncWeek() { if (d.weekMode) d.week[d.curWd] = deep(curRows()); }
    function collect() {
      var nc = deep(d.cfg);
      nc.ranges = d.weekMode ? deep(d.cfg.ranges || []) : deep(curRows());
      nc.weekMode = d.weekMode; nc.week = deep(d.week);
      if (d.weekMode) nc.week[d.curWd] = deep(curRows());
      return nc;
    }
    function close() { root.innerHTML = ''; closeGuard(); }
    function confirmLeave(cb) {
      if (!d.dirty) { cb(); return; }
      if (window.confirm('有未保存的修改，确定放弃？')) cb();
    }

    /* ---------- DOM 骨架 ---------- */
    root.innerHTML =
      '<div class="reader adm2-mask"><div class="reader-panel adm2-panel">' +
      '<div class="reader-head adm2-hd"><div><h3>早读编排工作台</h3><div class="meta">30 秒完成当天编排 · 保存后课堂一点即投屏</div></div>' +
      '<span class="adm2-dirty" id="adm2Dirty"></span>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ✕</button></div>' +
      '<div class="adm2-body">' +
      '<aside class="adm2-left">' +
      '<div class="adm2-mode"><div class="seg" id="adm2WkMode">' +
      '<button class="' + (!d.weekMode ? 'on' : '') + '" data-wm="0">单日模板</button>' +
      '<button class="' + (d.weekMode ? 'on' : '') + '" data-wm="1">按周设置</button></div>' +
      '<div class="adm2-wktabs" id="adm2WkTabs" style="display:' + (d.weekMode ? 'flex' : 'none') + '">' +
      ['日','一','二','三','四','五','六'].map(function (w, i) { return '<button class="seg-btn' + (i === d.curWd ? ' on' : '') + '" data-wd="' + i + '">周' + w + '</button>'; }).join('') + '</div>' +
      '<button class="adm2-copy" id="adm2Copy" title="把当前列表复制到选定星期">复制到…</button></div>' +
      '<div class="adm2-list" id="adm2List"></div>' +
      '<button class="adm2-add" id="adm2Add">＋ 添加任务</button></aside>' +
      '<section class="adm2-right" id="adm2Right"></section></div>' +
      '<div class="adm2-foot">' +
      '<button class="btn btn-primary" id="adm2Save">保存并应用</button>' +
      '<button class="btn btn-soft" id="adm2SavePreview">保存并预览</button>' +
      '<button class="btn btn-ghost btn-sm" id="adm2Reset">恢复默认</button>' +
      '<button class="btn btn-ghost btn-sm" id="adm2Cancel">取消</button>' +
      '<span class="adm2-tip">改动只影响这台电脑 · 未保存时关闭会先确认</span></div>' +
      '</div></div>';

    /* ---------- 左栏 ---------- */
    function renderList() {
      var list = curRows();
      $('#adm2List').innerHTML = list.map(function (r, i) {
        var ty = typeOf(r.type);
        var sum = '';
        if (ty.t === 'wenyan') sum = '实词 ' + ((d.cfg.wenyanPick || {}).sc || []).length + ' · 虚词 ' + ((d.cfg.wenyanPick || {}).xu || []).length;
        else if (ty.t === 'moxie') sum = '圈定 ' + ((d.cfg.lxPick || []).length || ((d.cfg.moxieCustom || {}).text || '').split('\n').filter(Boolean).length) + ' 题';
        else if (ty.t === 'poem') sum = r.textId || r.note || '未选篇目';
        else if (ty.t === 'custom' || ty.t === 'free') sum = (r.text || '').length + ' 字';
        else if (ty.t === 'idiom') sum = '圈定 ' + (((d.cfg.cyPick || {}).list || []).length) + ' 个';
        else sum = ty.n;
        return '<div class="adm2-item' + (i === d.sel ? ' on' : '') + '" data-sel="' + i + '">' +
          '<div class="adm2-item-hd"><b>' + esc((r.start || '—') + (r.end ? '–' + r.end : '')) + '</b>' +
          '<span class="adm2-badge">' + ty.i + ' ' + esc(ty.n) + '</span></div>' +
          '<div class="adm2-item-nm">' + esc(r.note || ty.n) + '</div>' +
          '<div class="adm2-item-sum">' + esc(sum) + '</div>' +
          '<div class="adm2-ops"><button data-op="up" data-i="' + i + '" title="上移">↑</button>' +
          '<button data-op="down" data-i="' + i + '" title="下移">↓</button>' +
          '<button data-op="dup" data-i="' + i + '" title="复制">⧉</button>' +
          '<button data-op="del" data-i="' + i + '" title="删除">✕</button></div></div>';
      }).join('') || '<div class="adm2-none">暂无任务，点下方「＋ 添加任务」</div>';
      $$('#adm2List [data-sel]').forEach(function (el) { el.addEventListener('click', function (e) { if (e.target.closest('[data-op]')) return; d.sel = Number(el.dataset.sel); renderList(); renderRight(); }); });
      $$('#adm2List [data-op]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation(); var i = Number(b.dataset.i), op = b.dataset.op, l = curRows();
          if (op === 'up' && i > 0) { var x = l.splice(i, 1)[0]; l.splice(i - 1, 0, x); d.sel = i - 1; }
          if (op === 'down' && i < l.length - 1) { var y = l.splice(i, 1)[0]; l.splice(i + 1, 0, y); d.sel = i + 1; }
          if (op === 'dup') { l.splice(i + 1, 0, Object.assign({}, deep(l[i]), { id: stableId(l[i]) + '-' + Date.now().toString(36) })); d.sel = i + 1; }
          if (op === 'del') { if (!window.confirm('确定删除这条任务？')) return; l.splice(i, 1); d.sel = Math.max(0, Math.min(d.sel, l.length - 1)); }
          markDirty(); renderList(); renderRight();
        });
      });
    }
    $('#adm2Add').addEventListener('click', function () {
      var l = curRows(), last = l[l.length - 1];
      l.push({ id: 'znew-' + Date.now().toString(36), start: last ? last.end || '7:50' : '7:30', end: '', type: 'free', note: '', focus: '' });
      d.sel = l.length - 1; markDirty(); renderList(); renderRight();
    });
    $$('#adm2WkMode [data-wm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.dataset.wm === '1'; if (on === d.weekMode) return;
        syncWeek();
        var src = deep(curRows());
        d.weekMode = on;
        d.ranges = on ? deep(d.week[d.curWd] || []) : deep(d.cfg.ranges || []);
        /* 首次切到按周：把当前单日模板带到今天这个星期，避免保存后今日任务被清空 */
        if (on && !d.ranges.length) { d.ranges = src; d.week[d.curWd] = deep(src); }
        d.sel = 0; markDirty();
        $$('#adm2WkMode [data-wm]').forEach(function (x) { x.classList.toggle('on', x === b); });
        $('#adm2WkTabs').style.display = on ? 'flex' : 'none';
        renderList(); renderRight();
      });
    });
    $$('#adm2WkTabs [data-wd]').forEach(function (b) {
      b.addEventListener('click', function () {
        syncWeek(); d.curWd = Number(b.dataset.wd); d.ranges = deep(d.week[d.curWd] || []); d.sel = 0;
        $$('#adm2WkTabs [data-wd]').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderList(); renderRight();
      });
    });
    $('#adm2Copy').addEventListener('click', function () {
      var w = window.prompt('复制到星期几？输入 0–6（0=周日，1=周一…6=周六）', String((d.curWd + 1) % 7));
      if (w == null || !/^[0-6]$/.test(w.trim())) return;
      syncWeek(); d.week[Number(w)] = deep(curRows()); markDirty();
      if (A.toast) A.toast('已复制到周' + '日一二三四五六'[Number(w)], '✅');
    });

    /* ---------- 右栏 ---------- */
    function sec(title, body) { return '<div class="adm2-sec"><h4>' + esc(title) + '</h4>' + body + '</div>'; }
    function fld(label, html, hint) { return '<label class="adm2-fld"><span>' + esc(label) + '</span>' + html + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>'; }
    function renderRight() {
      var r = cur(), box = $('#adm2Right');
      /* 重建右栏时保留滚动位置，避免点击题目/切换筛选后回弹到最上面 */
      var savedTop = box ? box.scrollTop : 0;
      var savedPool = $('#adm2LxPool') ? $('#adm2LxPool').scrollTop : 0;
      if (!r) { box.innerHTML = '<div class="adm2-none">先在左栏添加一条任务</div>'; return; }
      var ty = typeOf(r.type);
      var base = sec('基本信息',
        '<div class="adm2-grid3">' +
        fld('开始时间', '<input type="time" class="adm2-in" data-b="start" value="' + esc(r.start || '') + '">') +
        fld('结束时间', '<input type="time" class="adm2-in" data-b="end" value="' + esc(r.end || '') + '">') +
        fld('任务类型', '<select class="adm2-in" data-b="type">' + TYPES.map(function (t) { return '<option value="' + t.t + '"' + (r.type === t.t ? ' selected' : '') + '>' + t.n + '</option>'; }).join('') + '</select>') +
        '</div>' + fld('任务标题（留空用默认名）', '<input class="adm2-in" data-b="note" value="' + esc(r.note || '') + '" placeholder="例如：齐读《登高》">') +
        '<div class="adm2-err" id="adm2TimeErr"></div>');
      var spec = '';
      if (ty.t === 'poem') {
        var bookOpts = '';
        if (window.POEM_BANK && POEM_BANK.catalog) POEM_BANK.catalog().forEach(function (b) { bookOpts += '<option>' + esc(b.book) + '</option>'; });
        bookOpts += '<option>其他篇目</option><option>早读选段</option>';
        var pg = poemGroups(d.poemBook);
        spec = sec('齐读篇目 · 按书目选择', '<div class="adm2-search" style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<select class="adm2-in" id="adm2PoemBook" style="width:auto;min-width:132px;"><option value="">全部书目</option>' + bookOpts + '</select>' +
          '<input class="adm2-in" id="adm2PoemQ" placeholder="搜索篇名 / 作者" style="flex:1;min-width:160px;"></div>' +
          '<div class="adm2-pool" id="adm2PoemPool">' + pg.map(function (g) {
            return '<div class="adm2-grp"><b>' + esc(g.k) + '</b><div class="adm2-cards">' + g.items.map(function (it) {
              return '<button class="adm2-card' + ((r.textId || r.note) === it.id || (r.note && r.note === it.t) ? ' on' : '') + '" data-pid="' + esc(it.id) + '" data-pt="' + esc(it.t) + '"><b>' + esc(it.t) + '</b><small>' + esc(it.m) + '</small></button>';
            }).join('') + '</div></div>';
          }).join('') + '</div><div class="adm2-err" id="adm2PoemErr">未选择篇目时保存会被阻止</div>');
      } else if (ty.t === 'wenyan') {
        var wp = d.cfg.wenyanPick || { sc: [], xu: [] };
        var draft = d.wyDraft || {};
        if (!d.wyDraft) { d.wyDraft = { sc: (wp.sc || []).slice(), xu: (wp.xu || []).slice() }; }
        var kind = d.wyKind, sel = d.wyDraft[kind] || [], opts = kind === 'sc' ? words.sc : words.xu;
        spec = sec('文言积累 · 实词 / 虚词',
          '<div class="adm2-tabs"><button class="' + (kind === 'sc' ? 'on' : '') + '" data-wyk="sc">实词</button><button class="' + (kind === 'xu' ? 'on' : '') + '" data-wyk="xu">虚词</button>' +
          '<button class="adm2-quick" id="adm2WyQuick">按考频选前 6 个</button></div>' +
          '<div class="adm2-search"><input class="adm2-in" id="adm2WyQ" placeholder="搜索字词"></div>' +
          '<div class="adm2-words" id="adm2WyPool">' + opts.map(function (w) {
            return '<button class="adm2-word' + (sel.indexOf(w) >= 0 ? ' on' : '') + '" data-w="' + esc(w) + '">' + esc(w) + '</button>';
          }).join('') + '</div>' +
          '<div class="adm2-selected"><b>已选（按点击顺序，' + sel.length + ' 个）</b><div class="adm2-sellist">' + sel.map(function (w, i) {
            return '<span class="adm2-sel" data-w="' + esc(w) + '">' + esc(w) +
              '<button data-wop="l" data-i="' + i + '">←</button><button data-wop="r" data-i="' + i + '">→</button><button data-wop="x" data-i="' + i + '">×</button></span>';
          }).join('') + '</div><div class="adm2-hint">建议 4–8 个/次（5 分钟早读约可齐读 5 个实词的义项+例句）' + (sel.length > 10 ? '　⚠ 超过 10 个，课堂时间可能不够' : '') + '</div></div>');
      } else if (ty.t === 'moxie') {
        var picked = d.cfg.lxPick || [];
        spec = sec('理解性默写 · 教师圈定（按书目 → 篇目选题；与页面下方「情境默写 · 随机自测」互不影响）',
          '<div class="adm2-search" style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<select class="adm2-in" id="adm2LxBook" style="width:auto;min-width:128px;"><option value="">全部书目</option></select>' +
          '<select class="adm2-in" id="adm2LxPian" style="width:auto;min-width:168px;"><option value="">全部篇目</option></select>' +
          '<input class="adm2-in" id="adm2LxQ" placeholder="搜索题干 / 篇名 / 答案" style="flex:1;min-width:180px;"></div>' +
          '<div class="adm2-pool adm2-lxpool" id="adm2LxPool"></div>' +
          '<div class="adm2-selected"><b>已选题（' + picked.length + '）</b><div class="adm2-sellist">' + picked.map(function (x, i) {
            return '<span class="adm2-sel">' + (i + 1) + '. ' + esc(x.t) + '：' + esc(String(x.q).slice(0, 18)) + '<button data-lxdel="' + i + '">×</button></span>';
          }).join('') + '</div><div class="adm2-hint">建议 3–5 题</div></div>');
      } else if (ty.t === 'idiom') {
        var cp = d.cfg.cyPick || { date: ymd(new Date()), list: [] };
        spec = sec('成语积累 · 今日圈定',
          '<div class="adm2-grid3">' + fld('生效方式', '<select class="adm2-in" id="adm2CyMode"><option value="today">今天立即生效</option><option value="date">指定日期</option></select>') +
          fld('生效日期', '<input type="date" class="adm2-in" id="adm2CyDate" value="' + esc(cp.date || ymd(new Date())) + '">') + '</div>' +
          '<div class="adm2-hint' + (cp.date && cp.date !== ymd(new Date()) ? ' bad' : '') + '">圈定额满 15 个自动补足，窗口里带 ★教师圈定 标记' +
          (cp.date && cp.date !== ymd(new Date()) ? '；⚠ 当前生效日期 ' + esc(cp.date) + ' 不是今天，今日投屏不会置顶这些成语' : '；默认今日立即生效') + '。</div>' +
          '<div class="adm2-search"><input class="adm2-in" id="adm2CyQ" placeholder="搜索成语 / 释义"></div>' +
          '<div class="adm2-words" id="adm2CyPool"></div>' +
          '<div class="adm2-selected"><b>已圈定（' + (cp.list || []).length + '）</b><div class="adm2-sellist">' + (cp.list || []).map(function (w, i) {
            return '<span class="adm2-sel">' + esc(w) + '<button data-cydel="' + i + '">×</button></span>';
          }).join('') + '</div></div>');
      } else {
        var val = ty.t === 'custom' ? (r.text || (d.cfg.customText || {}).text || '') :
          ty.t === 'free' ? (r.text || '') : (d.cfg.sucai || {}).text || '';
        spec = sec(ty.t === 'sucai' ? '作文素材' : (ty.t === 'free' ? '自由读 / 背诵 · 说明' : '自定义文字内容'),
          '<textarea class="adm2-in adm2-ta" data-b="text" rows="8" placeholder="每行一段，自动分段展示">' + esc(val) + '</textarea>' +
          '<div class="adm2-hint" id="adm2TaStat"></div>' +
          (ty.t === 'sucai' ? '<div class="adm2-hint">最后更新 ' + esc((d.cfg.sucai || {}).updated || '—') + ' <button class="adm2-mini" id="adm2SucaiClear">一键清空</button></div>' : ''));
      }
      var prev = '<div class="adm2-preview"><div class="adm2-prevhd"><b>学生端预览</b><button class="adm2-mini" id="adm2PrevToggle">' + (d.showPreview ? '收起' : '展开') + '</button></div>' +
        '<div class="adm2-prevbody" id="adm2PrevBody"' + (d.showPreview ? '' : ' hidden') + '></div></div>';
      box.innerHTML = base + spec + prev;
      bindRight();
      renderPreview();
      box.scrollTop = savedTop;
      /* lxRender 会在 bindRight 内把题池滚回重建前位置；这里再兜底恢复一次 */
      if (savedPool) { var np = $('#adm2LxPool'); if (np) np.scrollTop = savedPool; }
    }
    function bindRight() {
      var r = cur(); if (!r) return;
      $$('[data-b]', $('#adm2Right')).forEach(function (el) {
        el.addEventListener(el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' ? 'input' : 'change', function () {
          var f = el.dataset.b, v = el.value;
          if (f === 'type') { r.type = v; r.note = r.note || ''; markDirty(); renderList(); renderRight(); return; }
          r[f] = v;
          if (f === 'text') {
            if (typeOf(r.type).t === 'sucai') { d.cfg.sucai = d.cfg.sucai || {}; d.cfg.sucai.text = v; }
            if (typeOf(r.type).t === 'custom') { d.cfg.customText = d.cfg.customText || {}; d.cfg.customText.text = v; }
          }
          markDirty(); validate(); renderPreview();
          var st = $('#adm2TaStat');
          if (st) st.textContent = v.replace(/\s/g, '').length + ' 字 · ' + v.split('\n').filter(function (x) { return x.trim(); }).length + ' 段';
        });
      });
      /* 篇目选择：书目 → 篇目 级联 */
      var pb = $('#adm2PoemBook');
      if (pb) {
        if (d.poemBook) pb.value = d.poemBook;
        pb.addEventListener('change', function () {
          d.poemBook = pb.value || '';
          var st = $('#adm2Right'); var top = st ? st.scrollTop : 0;
          renderRight();
          var st2 = $('#adm2Right'); if (st2) st2.scrollTop = top;
        });
      }
      var pq = $('#adm2PoemQ');
      if (pq) pq.addEventListener('input', function () { filterCards('#adm2PoemPool .adm2-card', pq.value, function (e) { return e.dataset.pt; }); });
      $$('#adm2PoemPool [data-pid]').forEach(function (b) {
        b.addEventListener('click', function () {
          r.textId = b.dataset.pid; r.note = b.dataset.pt;
          $$('#adm2PoemPool .adm2-card').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); markDirty(); validate(); renderList(); renderPreview();
        });
      });
      /* 文言 */
      $$('[data-wyk]').forEach(function (b) {
        b.addEventListener('click', function () {
          d.wyKind = b.dataset.wyk; markDirty(); renderRight();
        });
      });
      var wq = $('#adm2WyQ');
      if (wq) wq.addEventListener('input', function () { filterCards('#adm2WyPool .adm2-word', wq.value, function (e) { return e.dataset.w; }); });
      $$('#adm2WyPool [data-w]').forEach(function (b) {
        b.addEventListener('click', function () {
          var k = d.wyKind, arr = d.wyDraft[k] = d.wyDraft[k] || [], w = b.dataset.w, i = arr.indexOf(w);
          if (i >= 0) arr.splice(i, 1); else arr.push(w);
          d.cfg.wenyanPick = d.cfg.wenyanPick || {};
          d.cfg.wenyanPick.sc = d.wyDraft.sc || []; d.cfg.wenyanPick.xu = d.wyDraft.xu || [];
          markDirty(); renderRight();
        });
      });
      if ($('#adm2WyQuick')) $('#adm2WyQuick').addEventListener('click', function () {
        var k = d.wyKind; d.wyDraft[k] = (k === 'sc' ? words.sc : words.xu).slice(0, 6);
        d.cfg.wenyanPick = d.cfg.wenyanPick || {}; d.cfg.wenyanPick.sc = d.wyDraft.sc || []; d.cfg.wenyanPick.xu = d.wyDraft.xu || [];
        markDirty(); renderRight();
      });
      $$('[data-wop]').forEach(function (b) {
        b.addEventListener('click', function () {
          var arr = d.wyDraft[d.wyKind], i = Number(b.dataset.i), op = b.dataset.wop;
          if (op === 'x') arr.splice(i, 1);
          else { var j = op === 'l' ? i - 1 : i + 1; if (j >= 0 && j < arr.length) { var t = arr[i]; arr[i] = arr[j]; arr[j] = t; } }
          d.cfg.wenyanPick.sc = d.wyDraft.sc || []; d.cfg.wenyanPick.xu = d.wyDraft.xu || [];
          markDirty(); renderRight();
        });
      });
      /* 理解性默写题池 */
      function lxRender(q) {
        var box = $('#adm2LxPool'); if (!box) return;
        var poolTop = box.scrollTop;
        var picked = d.cfg.lxPick || [];
        var lb = $('#adm2LxBook'), lp = $('#adm2LxPian');
        var bk = lb ? lb.value : '', pn = lp ? lp.value : '';
        var list = pool.filter(function (x) {
          var p = x.pian || x.t;
          if (bk && (x.book || '') !== bk) return false;
          if (pn && p !== pn) return false;
          return !q || (x.t + x.q + x.ans + x.a + (x.src || '')).indexOf(q) >= 0;
        }).slice(0, 120);
        box.innerHTML = list.map(function (x) {
          var on = picked.some(function (p) { return p.t === x.t && p.q === x.q; });
          return '<button class="adm2-lx' + (on ? ' on' : '') + '" data-lxi="' + pool.indexOf(x) + '"><b>' + esc(x.t) +
            (x.builtin === false ? ' <i style="font-style:normal;color:#0e7a52;font-size:11px;">教师补充</i>' : '') + '</b>' +
            '<span>' + esc(String(x.q).replace(/\{\}/g, '＿＿').replace(/_{2,}/g, '＿＿').slice(0, 42)) + '</span><small>' + esc(x.ans) + '</small></button>';
        }).join('') || '<div class="adm2-none">该书目/篇目下无匹配题目，可到「诗词雅集 → 题库检测 → 题库管理」补充</div>';
        box.scrollTop = poolTop;
        $$('#adm2LxPool [data-lxi]').forEach(function (b) {
          b.addEventListener('click', function () {
            var x = pool[Number(b.dataset.lxi)], arr = d.cfg.lxPick = d.cfg.lxPick || [];
            var k = arr.findIndex(function (p) { return p.t === x.t && p.q === x.q; });
            if (k >= 0) arr.splice(k, 1); else arr.push(x);
            markDirty(); renderRight();
          });
        });
      }
      /* 书目 → 篇目 级联：与「齐读篇目」同一套教材口径 */
      function fillLxPians() {
        var lb = $('#adm2LxBook'), lp = $('#adm2LxPian'); if (!lb || !lp) return;
        var bk = lb.value, seen = {}, arr = [];
        pool.forEach(function (x) { var p = x.pian || x.t; if ((!bk || (x.book || '') === bk) && !seen[p]) { seen[p] = 1; arr.push(p); } });
        var old = lp.value;
        lp.innerHTML = '<option value="">全部篇目</option>' + arr.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('');
        if (old && arr.indexOf(old) >= 0) lp.value = old;
      }
      var lxBookSel = $('#adm2LxBook');
      if (lxBookSel) {
        var bks = [];
        if (window.POEM_BANK && POEM_BANK.catalog) POEM_BANK.catalog().forEach(function (b) { bks.push(b.book); });
        pool.forEach(function (x) { if (x.book && bks.indexOf(x.book) < 0) bks.push(x.book); });
        lxBookSel.innerHTML = '<option value="">全部书目</option>' + bks.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('');
        lxBookSel.addEventListener('change', function () { fillLxPians(); lxRender(lq ? lq.value.trim() : ''); });
      }
      var lxPianSel = $('#adm2LxPian');
      if (lxPianSel) lxPianSel.addEventListener('change', function () { lxRender(lq ? lq.value.trim() : ''); });
      fillLxPians();
      var lq = $('#adm2LxQ'); if (lq) { lxRender(''); lq.addEventListener('input', function () { lxRender(lq.value.trim()); }); }
      $$('[data-lxdel]').forEach(function (b) { b.addEventListener('click', function () { d.cfg.lxPick.splice(Number(b.dataset.lxdel), 1); markDirty(); renderRight(); }); });
      /* 成语 */
      function cyRender(q) {
        var box = $('#adm2CyPool'); if (!box) return;
        var list = (window.CHENGYU || []).filter(function (x) { return !q || (x[0] + x[1]).indexOf(q) >= 0; }).slice(0, 150);
        var picked = (d.cfg.cyPick || {}).list || [];
        box.innerHTML = list.map(function (x) {
          return '<button class="adm2-word' + (picked.indexOf(x[0]) >= 0 ? ' on' : '') + '" data-cy="' + esc(x[0]) + '" title="' + esc(x[1]) + '">' + esc(x[0]) + '</button>';
        }).join('') || '<div class="adm2-none">无匹配成语</div>';
        $$('#adm2CyPool [data-cy]').forEach(function (b) {
          b.addEventListener('click', function () {
            d.cfg.cyPick = d.cfg.cyPick || { date: ymd(new Date()), list: [] };
            var arr = d.cfg.cyPick.list = d.cfg.cyPick.list || [], w = b.dataset.cy, i = arr.indexOf(w);
            if (i >= 0) arr.splice(i, 1); else arr.push(w);
            markDirty(); renderRight();
          });
        });
      }
      var cq = $('#adm2CyQ'); if (cq) { cyRender(''); cq.addEventListener('input', function () { cyRender(cq.value.trim()); }); }
      $$('[data-cydel]').forEach(function (b) { b.addEventListener('click', function () { d.cfg.cyPick.list.splice(Number(b.dataset.cydel), 1); markDirty(); renderRight(); }); });
      if ($('#adm2CyMode')) $('#adm2CyMode').addEventListener('change', function () {
        if (this.value === 'today') { $('#adm2CyDate').value = ymd(new Date()); d.cfg.cyPick = d.cfg.cyPick || {}; d.cfg.cyPick.date = ymd(new Date()); markDirty(); }
      });
      if ($('#adm2CyDate')) $('#adm2CyDate').addEventListener('change', function () { d.cfg.cyPick = d.cfg.cyPick || {}; d.cfg.cyPick.date = this.value; markDirty(); renderPreview(); });
      if ($('#adm2SucaiClear')) $('#adm2SucaiClear').addEventListener('click', function () {
        d.cfg.sucai = { text: '', updated: ymd(new Date()) }; markDirty(); renderRight();
      });
      if ($('#adm2PrevToggle')) $('#adm2PrevToggle').addEventListener('click', function () { d.showPreview = !d.showPreview; renderRight(); });
      validate();
      var st = $('#adm2TaStat'), ta = $('[data-b="text"]', $('#adm2Right'));
      if (st && ta) st.textContent = ta.value.replace(/\s/g, '').length + ' 字 · ' + ta.value.split('\n').filter(function (x) { return x.trim(); }).length + ' 段';
    }
    function filterCards(sel, q, get) {
      $$(sel).forEach(function (e) { e.style.display = !q || get(e).indexOf(q) >= 0 ? '' : 'none'; });
    }
    function validate() {
      var r = cur(); if (!r) return true;
      var s = toMin(r.start), e = toMin(r.end), err = $('#adm2TimeErr');
      var ok = !(s != null && e != null && s >= e);
      if (err) err.textContent = ok ? '' : '开始时间必须早于结束时间，请修正后再保存';
      var pe = $('#adm2PoemErr');
      if (pe && typeOf(r.type).t === 'poem') { var has = !!(r.textId || r.note); pe.textContent = has ? '' : '未选择篇目，保存会被阻止'; pe.className = 'adm2-err' + (has ? '' : ' bad'); }
      var btn = $('#adm2Save'); if (btn) btn.disabled = !ok;
      return ok;
    }
    function renderPreview() {
      var box = $('#adm2PrevBody'); if (!box || !d.showPreview) return;
      var r = cur(); if (!r) { box.innerHTML = '<span class="adm2-none">暂无任务</span>'; return; }
      var d2 = taskLines(r, collect()), ls = d2.lines || [];
      box.innerHTML = '<div class="adm2-prevcard"><b>' + esc(d2.title) + '</b><small>' + esc(d2.meta || '') + '</small>' +
        '<div class="adm2-prevwb"></div>' +
        (ls.length > 8 ? '<p class="adm2-prevmore">…共 ' + ls.length + ' 行，窗口内可看全部</p>' : '') + '</div>';
      renderWinBlocks(box.querySelector('.adm2-prevwb'), ls.slice(0, 8), { showAns: false });
    }

    /* ---------- 底部操作 ---------- */
    function doSave(preview) {
      if (!validate()) { if (A.toast) A.toast('时间或篇目配置有误，请先看红字提示', '⚠'); return; }
      syncWeek();
      var nc = collect();
      nc.cyPick = nc.cyPick || { date: ymd(new Date()), list: [] };
      if (!nc.cyPick.date) nc.cyPick.date = ymd(new Date());
      if (nc.cyPick.date !== ymd(new Date()) && A.toast) A.toast('注意：成语圈定日期为 ' + nc.cyPick.date + '，今天不会生效', '⚠');
      nc.wenyanPick = nc.wenyanPick || {}; nc.wenyanPick.date = ymd(new Date());
      nc.sucai = nc.sucai || {}; nc.sucai.updated = ymd(new Date());
      saveCfg(nc); d.dirty = false; close();
      renderPlan(); renderMoxie();
      try { window.dispatchEvent(new CustomEvent('yuwen:zaodu-admin-saved')); } catch (e) { }
      if (A.toast) A.toast('早读编排已保存，任务表已更新', '✅');
      if (preview) setTimeout(function () { openTask(Math.min(d.sel, ZAODU_STATE.today().total - 1) || 0); }, 60);
    }
    $('#adm2Save').addEventListener('click', function () { doSave(false); });
    $('#adm2SavePreview').addEventListener('click', function () { doSave(true); });
    $('#adm2Reset').addEventListener('click', function () {
      if (!window.confirm('将清空你的全部自定义早读安排，恢复为系统默认，确定？')) return;
      localStorage.removeItem(KEY); d.dirty = false; close(); renderPlan(); renderMoxie();
      if (A.toast) A.toast('已恢复默认任务表', '↩️');
    });
    $('#adm2Cancel').addEventListener('click', function () { confirmLeave(close); });
    root.querySelector('[data-close]').addEventListener('click', function () { confirmLeave(close); });
    root.querySelector('.adm2-mask').addEventListener('click', function (e) { if (e.target.classList.contains('adm2-mask')) confirmLeave(close); });
    guardClose(function () { confirmLeave(close); });
    renderList(); renderRight();
  }

  /* ============================================================
     情境默写卡（随机自测，与教师圈定任务互不影响）
     ============================================================ */
  var mxPool = [];
  function pickQuestions(c) {
    var m = c.moxie || { mode: 'random', min: 4, max: 6 };
    var opt = { source: 'zaodu' };
    if (m.mode === 'book' && m.book) opt.book = m.book;
    else if (m.mode === 'pian' && m.pian) opt.pian = m.pian;
    var qs = [];
    if (window.POEM_BANK && POEM_BANK.questions) qs = POEM_BANK.questions(opt);
    else if (window.PIAN && PIAN.length) {
      var pool = (opt.book ? PIAN.filter(function (p) { return (window.PIAN_BOOK || {})[p.t] === opt.book; })
        : opt.pian ? PIAN.filter(function (p) { return p.t === opt.pian; }) : PIAN.slice());
      pool.forEach(function (p) { (p.x || []).forEach(function (q) { qs.push({ t: p.t, a: p.a, q: q[0], ans: q[1] }); }); });
    }
    var min = Math.max(1, m.min || 4), max = Math.max(min, m.max || 6);
    var n = min + Math.floor(Math.random() * (max - min + 1));
    for (var i = qs.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = qs[i]; qs[i] = qs[j]; qs[j] = t; }
    return qs.slice(0, Math.min(n, qs.length));
  }
  function qHTML(q) {
    var body = esc(q.q).replace(/\{\}/g, '<u class="mx-blank">＿＿</u>');
    return '<div class="mx-card"><div class="mx-head"><b>' + esc(q.t) + '</b><span>' + esc(q.a) + '</span></div>' +
      '<div class="mx-q">' + body + '</div><div class="mx-foot"><span class="mx-tip">先背，再核对</span>' +
      '<button class="mx-show" data-mx="1">显示答案</button></div>' +
      '<div class="mx-ans" hidden><b>答案</b>' + esc(q.ans) + '</div></div>';
  }
  function renderMoxie() {
    var grid = $('#mxGrid'); if (!grid) return;
    var c = cfg(), qs = pickQuestions(c);
    mxPool = qs;
    grid.innerHTML = qs.length ? qs.map(qHTML).join('') : '<p style="color:var(--muted);font-size:13px;">题库未加载，或该范围暂无默写题。</p>';
    var sum = $('#mxSummary');
    if (sum) {
      var scope = c.moxie && c.moxie.mode === 'book' && c.moxie.book ? c.moxie.book : (c.moxie && c.moxie.mode === 'pian' && c.moxie.pian ? '《' + c.moxie.pian + '》' : '全部 57 篇');
      var total = window.POEM_BANK && POEM_BANK.questions ? POEM_BANK.questions({ source: 'zaodu' }).length
        : (window.PIAN ? PIAN.reduce(function (a, p) { return a + (p.x || []).length; }, 0) : 0);
      sum.textContent = scope + ' · 本次抽 ' + qs.length + ' 题 · 共 ' + total + ' 题（含教师自定义）';
    }
    $$('[data-mx]', grid).forEach(function (b) {
      b.addEventListener('click', function () {
        var card = b.closest('.mx-card'), ans = card.querySelector('.mx-ans'), show = ans.hidden;
        ans.hidden = !show; b.textContent = show ? '收起答案' : '显示答案'; card.classList.toggle('open', show);
      });
    });
  }
  function bindMoxie() {
    var mode = $('#mxMode'); if (!mode) return;
    var c = cfg().moxie || { mode: 'random', min: 4, max: 6 };
    var modes = [['random', '随机'], ['book', '按书目'], ['pian', '按课文']];
    function paintSeg() {
      mode.innerHTML = modes.map(function (m) { return '<button class="seg-btn' + (c.mode === m[0] ? ' on' : '') + '" data-mmode="' + m[0] + '">' + m[1] + '</button>'; }).join('');
      if ($('#mxBook')) $('#mxBook').style.display = c.mode === 'book' ? '' : 'none';
      if ($('#mxPian')) $('#mxPian').style.display = c.mode === 'pian' ? '' : 'none';
    }
    paintSeg();
    var books = [];
    if (window.PIAN_BOOK && window.PIAN) PIAN.forEach(function (p) { var b = PIAN_BOOK[p.t]; if (b && books.indexOf(b) < 0) books.push(b); });
    if ($('#mxBook')) $('#mxBook').innerHTML = books.map(function (b) { return '<option' + (c.book === b ? ' selected' : '') + '>' + b + '</option>'; }).join('');
    var pianList = window.PIAN ? PIAN.map(function (p) { return p.t; }) : [];
    if ($('#mxPian')) $('#mxPian').innerHTML = pianList.map(function (t) { return '<option' + (c.pian === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    [$('#mxMin'), $('#mxMax')].forEach(function (sel, k) {
      if (!sel) return;
      sel.innerHTML = [2, 3, 4, 5, 6, 8, 10].map(function (n) { return '<option value="' + n + '"' + ((k === 0 ? c.min : c.max) === n ? ' selected' : '') + '>' + n + '</option>'; }).join('');
    });
    mode.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mmode]'); if (!b) return;
      c.mode = b.dataset.mmode;
      var nc = cfg(); nc.moxie = nc.moxie || {}; nc.moxie.mode = c.mode; saveCfg(nc);
      paintSeg(); renderMoxie();
    });
    ['#mxBook', '#mxPian', '#mxMin', '#mxMax'].forEach(function (sel) {
      var el = $(sel); if (!el) return;
      el.addEventListener('change', function () {
        var nc = cfg(); nc.moxie = nc.moxie || {};
        nc.moxie.book = $('#mxBook') ? $('#mxBook').value : '';
        nc.moxie.pian = $('#mxPian') ? $('#mxPian').value : '';
        nc.moxie.min = Number($('#mxMin') ? $('#mxMin').value : 4) || 4;
        nc.moxie.max = Number($('#mxMax') ? $('#mxMax').value : 6) || 6;
        if (nc.moxie.min > nc.moxie.max) { var t = nc.moxie.min; nc.moxie.min = nc.moxie.max; nc.moxie.max = t; }
        saveCfg(nc);
        if ($('#mxMin')) $('#mxMin').value = nc.moxie.min;
        if ($('#mxMax')) $('#mxMax').value = nc.moxie.max;
        renderMoxie();
      });
    });
    if ($('#mxRegen')) $('#mxRegen').addEventListener('click', renderMoxie);
    if ($('#mxShowAll')) $('#mxShowAll').addEventListener('click', function () {
      var open = $$('#mxGrid .mx-ans').filter(function (x) { return x.hidden; }).length > 0;
      $$('#mxGrid .mx-ans').forEach(function (x) { x.hidden = !open; });
      $$('#mxGrid [data-mx]').forEach(function (b) { b.textContent = open ? '收起答案' : '显示答案'; });
      $$('#mxGrid .mx-card').forEach(function (card) { card.classList.toggle('open', open); });
    });
  }

  /* ============================================================
     任务表独立窗口（模块化卡片）
     ============================================================ */
  function openPlanFloat() {
    if (!window.FLOATWIN) { if (A.toast) A.toast('独立窗口模块未加载', '⚠'); return; }
    var c = cfg(), t = ZAODU_STATE.today(), rows = t.rows;
    var dateTxt = ($('#zaoduDate') && $('#zaoduDate').textContent) || '';
    var blocks = [], times = rows.map(function (r) { return r.start || ''; }).filter(Boolean).sort();
    blocks.push({ kind: 'overview', title: '今日早读任务', meta: dateTxt || '莞启书院 · 早读安排',
      stats: [{ k: '任务模块', v: rows.length + ' 项' }, { k: '开始时间', v: times.length ? times[0] : '—' },
        { k: '已完成', v: t.doneCount + '/' + t.total }],
      lines: ['按卡片顺序推进：齐读 — 自由读 — 展示读', '拖动标题栏可移动窗口，右上滑轨调整投屏字号'] });
    var wp = c.wenyanPick || {};
    /* v1.9.19：不再把「理解性默写题面」置顶塞进齐读窗口；理解性默写只在它自己的任务卡里出现 */
    if ((wp.sc && wp.sc.length) || (wp.xu && wp.xu.length)) blocks.push({ kind: 'group', title: '文言积累 · 实词虚词齐读', meta: '与「文言闯关」题库同源', badge: '置顶', lines: wenyanLines(c), layout: 'stack' });
    if (c.customText && c.customText.text && c.customText.text.trim()) blocks.push({ kind: 'group', title: '自定义齐读', meta: '教师后台设置', badge: '置顶', lines: customLines(c) });
    rows.forEach(function (r, i) {
      var d = taskLines(r, c), span = (r.start || '') + (r.end ? '–' + r.end : '');
      blocks.push({ kind: 'card', title: span || ('任务 ' + (i + 1)), meta: d.title + (d.meta ? ' · ' + d.meta : ''), badge: typeOf(r.type).n, lines: d.lines, layout: d.layout });
    });
    FLOATWIN.open({ title: '今日早读任务 · 独立窗口', meta: '纵向模块化投屏 · 拖动 / 缩放 / 字号滑轨 · Esc 关闭', blocks: blocks, size: 30, min: 16, max: 56 });
  }

  /* ============================================================
     全局弹层守门 · 解决「界面打开后关不掉」
     ============================================================ */
  function installModalGuard() {
    function forceClose() {
      /* 教师系统弹窗（.tw-mask）：capture 守门已 stopPropagation，必须在此显式关闭 */
      var tw = document.querySelector('.tw-mask');
      if (tw) { tw.remove(); return true; }
      var root = $('#modalRoot');
      if (root && root.innerHTML.trim()) {
        /* 有守卫函数（如编排工作台未保存确认）时优先交给它 */
        if (closeFns.length) { var f = closeFns[closeFns.length - 1]; closeGuard(); f(); return true; }
        root.innerHTML = ''; closeGuard(); return true;
      }
      var fw = document.querySelector('.floatwin');
      if (fw) {
        if (window.FLOATWIN) window.FLOATWIN.close();
        else { if (fw._cleanup) fw._cleanup(); fw.remove(); }
        return true;
      }
      var sq = document.querySelector('#sqMask'); if (sq) { sq.remove(); return true; }
      return false;
    }
    /* 1) 任何 [data-close] 都关闭 #modalRoot 或最近的浮层 */
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-close],[data-tw-close],[data-sqclose]');
      if (!b) return;
      e.stopPropagation(); forceClose();
    }, true);
    /* 2) Esc 关闭最上层浮层（capture，先于各模块监听） */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || document.fullscreenElement) return;
      if (forceClose()) e.stopPropagation();
    }, true);
    /* 3) 遮罩自身点击关闭 */
    document.addEventListener('click', function (e) {
      if (!e.target.classList.contains('reader') || e.target.classList.contains('adm2-mask')) return;
      forceClose();
    });
    /* 4) 自动补「关闭」按钮，防止某些弹层没有关闭入口 */
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        var root = $('#modalRoot'); if (!root || !root.innerHTML.trim()) return;
        if (root.querySelector('[data-close]')) return;
        var hd = root.querySelector('.reader-head,.adm2-hd,.win-bar');
        var btn = document.createElement('button');
        btn.className = 'btn btn-ghost btn-sm zd2-autoclose'; btn.setAttribute('data-close', '1'); btn.textContent = '关闭 ✕';
        (hd || root.firstElementChild || root).appendChild(btn);
      });
      mo.observe($('#modalRoot') || document.body, { childList: true, subtree: true });
    }
  }

  /* ============================================================
     挂接
     ============================================================ */
  document.addEventListener('DOMContentLoaded', function () {
    installModalGuard();
    /* 篇目库 / 内置展示按钮改走新版阅读器 */
    document.addEventListener('click', function (e) {
      if (e.target.closest('.bs-chip')) return;
      var b = e.target.closest('[data-read]'); if (!b) return;
      var rt = A.resolveText && A.resolveText(b.dataset.read); if (!rt) return;
      e.stopPropagation(); e.preventDefault();
      var lines = (rt.lines || rt.paragraphs || []).reduce(function (a, l) { return a.concat(String(l).split('\n')); }, []);
      openRead(rt.title || '投屏展示', rt.meta || (rt.author || ''), lines, 26, 24, 36);
    }, true);
    /* 接管早读任务表渲染 */
    if (A.renderers && A.renderers.zaodu) {
      var old = A.renderers.zaodu;
      A.renderers.zaodu = function () { old(); renderPlan(); enhanceLib(); bindMoxie(); renderMoxie(); };
    }
    if ($('#btnZaoduAdmin')) $('#btnZaoduAdmin').addEventListener('click', function () { openAdmin(); });
    if ($('#btnZaoduFloat')) $('#btnZaoduFloat').addEventListener('click', openPlanFloat);
    if ($('#btnZaoduAll')) $('#btnZaoduAll').addEventListener('click', startToday);
    /* 班级切换只更新顶部标签；进度事件同步大厅 */
    window.addEventListener('yuwen:class-change', function () { renderPlan(); });
    window.addEventListener('yuwen:zaodu-progress', function () {
      try { if (A.renderers && A.renderers.home) A.renderers.home(); } catch (e) { }
    });
    window.addEventListener('yuwen:zaodu-admin-saved', function () { renderPlan(); renderMoxie(); });
    /* 页面切到早读时刷新 */
    window.addEventListener('yuwen:view', function (e) {
      var v = e && e.detail && (e.detail.view || e.detail.v);
      if (v === 'zaodu') renderPlan();
    });
    /* 暴露 */
    window.ZAODU_TEACHER = { openRead: openRead, openAdmin: openAdmin, renderPlan: renderPlan,
      wyPool: wenyanWords, lxPool: lxPool, openTask: openTask, startToday: startToday, renderMoxie: renderMoxie,
      renderWinBlocks: renderWinBlocks };
  });
})();
