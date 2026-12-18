/* ============================================================
   学生管理 · 座位表（模板上传/多班级）+ 作业/表扬/待提升标记
             + 语文成绩上传与变动追踪
   依赖：APP(app.js) · 数据存 localStorage: yuwen_stu_v1
   标记：座位颜色 = 今日标记；点开座位卡看历史与成绩
   ============================================================ */
(function () {
  'use strict';
  var A = window.APP || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function LS(k, v) { if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } } localStorage.setItem(k, JSON.stringify(v)); }
  function toast(msg, icon) { if (A.toast) A.toast(msg, icon); else console.log('[stu] ' + msg); }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function mdCN(iso) { var p = String(iso).split('-'); return p.length === 3 ? (+p[1]) + '月' + (+p[2]) + '日' : iso; }

  var KEY = 'yuwen_stu_v1';
  var COLS = 8;
  var MAXSEAT = 72;
  var mkMode = null;      /* null | 'hw' | 'pr' | 'up' | 'grp' | 'off' */
  var fileMode = null;    /* 'seats' | 'score' 待上传类型 */
  var grpSel = null;      /* 分组模式下当前选中的小组 id */
  var cmkSel = null;      /* 自定义标记模式下当前选中的标记 id */
  var PAL = ['#2f86d6', '#3fae7a', '#f08a1e', '#8e6bd1', '#e0552a', '#0ea5a4', '#c9a227', '#d15c9e', '#6b7fd1', '#7aa23f'];
  var CPAL = ['#e0552a', '#3fae7a', '#2f86d6', '#f08a1e', '#8e6bd1', '#d15c9e', '#0ea5a4', '#c0392b'];

  /* ---------------- 数据层 ---------------- */
  function db() {
    var d = LS(KEY);
    if (!d || !d.classes || !d.classes.length) {
      d = { classes: [], cur: '' };
    }
    if (!d.classes.some(function (c) { return c.id === d.cur; })) d.cur = d.classes.length ? d.classes[0].id : '';
    return d;
  }
  function save(d) { LS(KEY, d); }
  function uid() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function emptySeats(n) { var a = []; for (var i = 0; i < (n || 56); i++) a.push({ name: '', sid: '' }); return a; }

  function newClass(name, seedSeats) {
    var d = db();
    var c = { id: uid(), name: name || ('班级' + (d.classes.length + 1)), seats: seedSeats || emptySeats(56), hw: {}, pr: {}, up: {}, score: {} };
    d.classes.push(c); d.cur = c.id; save(d);
    return c;
  }
  function cur() {
    var d = db();
    if (!d.cur) {
      /* 首次进入：用主页座位管理的数据开班（若有） */
      var seed = null;
      try {
        var st = LS('yuwen_seats_v1');
        if (st && st.seats && st.seats.length) {
          seed = st.seats.map(function (s) { return { name: s.empty ? '' : (s.name || ''), sid: s.sid || '' }; });
        }
      } catch (e) { }
      return newClass('我的班级', seed || emptySeats(56));
    }
    return d.classes.filter(function (c) { return c.id === d.cur; })[0];
  }
  function sidKey(c, st) { return (st && st.sid ? 'S' + st.sid : 'N' + st.name); }
  /* 取当前班 + 其所属 db（保证变异后 save(d) 不丢） */
  function mutCur() {
    var d = db();
    var c = d.classes.filter(function (x) { return x.id === d.cur; })[0];
    if (!c) { cur(); d = db(); c = d.classes.filter(function (x) { return x.id === d.cur; })[0]; }
    return { d: d, c: c };
  }
  function stuAt(c, i) { return c.seats[i] || { name: '', sid: '' }; }
  function findStu(c, key) {
    for (var i = 0; i < c.seats.length; i++) if (sidKey(c, c.seats[i]) === key) return { st: c.seats[i], seat: i };
    return null;
  }

  /* ---------------- 记录层 ---------------- */
  /* 座位表同步到「学习大厅」（yuwen_seats_v1），保留原有职务徽章
     统一走 seat-link.js 联动中枢：同时把该班设为大厅的联动班级 */
  function syncLobby(silent) {
    var c = cur();
    if (!c) return;
    if (window.SEAT_LINK && SEAT_LINK.toLobby) { SEAT_LINK.toLobby(c, silent); paintLink(); return; }
    var old = LS('yuwen_seats_v1') || {};
    var oldSeats = old.seats || [];
    var seats = c.seats.map(function (s) {
      var role = '';
      for (var i = 0; i < oldSeats.length; i++) {
        if ((s.sid && oldSeats[i].sid && oldSeats[i].sid === s.sid) || (s.name && oldSeats[i].name === s.name)) {
          role = oldSeats[i].role || ''; break;
        }
      }
      return { name: s.name || '', sid: s.sid || '', role: role, empty: s.name ? 0 : 1 };
    });
    LS('yuwen_seats_v1', { v: 1, seats: seats });
    if (window.APP && window.APP.resyncSeats) window.APP.resyncSeats();
    if (!silent) toast('座位表已同步到「学习大厅」', '🔄');
  }
  /* 联动状态条：显示当前与学习大厅座位绑定的班级 */
  function paintLink() {
    var el = $('#stuSeatLinkInfo');
    if (!el) return;
    var info = (window.SEAT_LINK && SEAT_LINK.linkInfo) ? SEAT_LINK.linkInfo() : null;
    var c = cur();
    if (info) {
      el.innerHTML = '<i class="sl-dot"></i>座位联动：<b>' + esc(info.name) + '</b>' +
        (c && c.id !== info.id ? ' <em>（当前班级不同，点右侧按钮切换联动）</em>' : '');
      el.classList.remove('off');
    } else {
      el.textContent = '尚未建立班级';
      el.classList.add('off');
    }
    /* 数据联动状态：各链路实时数值，供老师确认同步结果 */
    var st = $('#stuSyncStat');
    if (st && window.SYNC_HUB && SYNC_HUB.status) {
      var s = SYNC_HUB.status();
      st.textContent = '语文成绩 ' + s.exams + ' 场 · 学子 ' + s.students + ' 人 · 题库 ' + s.questions + ' 题 · 金榜 ' + s.rank + ' 人';
      st.title = '班级 ' + s.classes + ' 个 · 大厅在座 ' + s.lobby + ' 人 · 联动中枢 ' +
        (s.apis.seat === 'object' && s.apis.score === 'object' && s.apis.rank === 'object' ? '接口就绪' : '接口待就绪');
    }
  }
  window.SEAT_LINK_UI = paintLink;
  /* hw/up：同日切换（已有今日标记则移除） */
  function recToggle(c, kind, key) {
    var arr = c[kind][key] || (c[kind][key] = []);
    var today = ymd();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].d === today) { arr.splice(i, 1); return false; }
    }
    arr.push({ d: today });
    return true;
  }
  /* pr：每日一次 */
  function recAddOnce(c, kind, key) {
    var arr = c[kind][key] || (c[kind][key] = []);
    var today = ymd();
    if (arr.some(function (r) { return r.d === today; })) return false;
    arr.push({ d: today });
    return true;
  }
  function recDel(c, kind, key) {
    var arr = c[kind][key] || [];
    var today = ymd();
    var before = arr.length;
    c[kind][key] = arr.filter(function (r) { return r.d !== today; });
    return c[kind][key].length < before;
  }
  function todayMark(c, key) {
    var t = ymd(), o = {};
    ['hw', 'pr', 'up'].forEach(function (k) {
      o[k] = (c[k][key] || []).some(function (r) { return r.d === t; });
    });
    return o;
  }

  /* ---------------- CSV ---------------- */
  function downloadCSV(fname, rows) {
    var csv = '\uFEFF' + rows.map(function (r) {
      return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = fname; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function readText(file, cb) {
    var rd = new FileReader();
    rd.onload = function () {
      var buf = new Uint8Array(rd.result);
      var txt = null;
      try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { }
      if (txt == null || /[\uFFFD]/.test(txt.replace(/^\uFEFF/, ''))) {
        try { txt = new TextDecoder('gbk').decode(buf); } catch (e) { }
      }
      cb(txt || '');
    };
    rd.readAsArrayBuffer(file);
  }
  function parseCSV(txt) {
    var lines = String(txt).replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) { return l.replace(/[\s,;\t]/g, '').length; });
    if (!lines.length) return [];
    var delim = (lines[0].indexOf('\t') >= 0 && lines[0].indexOf(',') < 0) ? '\t' : ',';
    return lines.map(function (l) {
      return l.split(delim).map(function (x) { return x.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'); });
    });
  }
  function colIdx(head, names) {
    var map = {};
    head.forEach(function (h, i) { var t = String(h).replace(/\s/g, ''); names.forEach(function (n) { if (t.indexOf(n) >= 0 && map[n] === undefined) map[n] = i; }); });
    return map;
  }

  /* ---------------- 座位挪动 ---------------- */
  function backupSeats(c) {
    c.seatBackup = JSON.stringify(c.seats);
    c.seatBackupAt = ymd();
  }
  function ensureCmk(c) {
    if (!c.cmk) c.cmk = [];
    if (!c.cm) c.cm = {};
    return c;
  }
  function cmkToday(c, key) {
    /* 该生今日命中的自定义标记 [{id,name,color}] */
    ensureCmk(c);
    var t = ymd(), out = [];
    c.cmk.forEach(function (m) {
      var arr = (c.cm[m.id] && c.cm[m.id][key]) || [];
      if (arr.some(function (r) { return r.d === t; })) out.push(m);
    });
    return out;
  }
  function cmkToggle(c, mid, key) {
    ensureCmk(c);
    var sub = c.cm[mid] || (c.cm[mid] = {});
    var arr = sub[key] || (sub[key] = []);
    var t = ymd();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].d === t) { arr.splice(i, 1); return false; }
    }
    arr.push({ d: t });
    return true;
  }

  function seatMoveModal() {
    var c = cur();
    var rows = Math.ceil(c.seats.length / COLS);
    var root = $('#modalRoot');
    var hasBak = !!c.seatBackup;
    root.innerHTML =
      '<div class="modal-mask"><div class="modal">' +
      '<h3>🔄 座位挪动</h3>' +
      '<div class="modal-body seat-form">' +
      '<p style="font-size:12.8px;color:#5a7080;line-height:1.8;margin:0 0 10px;">' + rows + ' 排 × ' + COLS + ' 列 · 全班整体挪动（到边缘自动绕回），空位随之移动；每次挪动前自动留底，可一键撤销。</p>' +
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
      '<span style="font-size:13px;color:#22374a;font-weight:600;">挪动格数 X：</span>' +
      '<select id="mvX" class="mx-sel" style="width:80px;"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select>' +
      '<span style="font-size:12px;color:#93aec2;">（右/左挪几列 × 后/前挪几排）</span>' +
      '</div>' +
      '<div class="mv-grid">' +
      '<button class="btn btn-blue mv-btn" data-mv="-1,-1">↖ 向左前挪 X</button>' +
      '<button class="btn btn-blue mv-btn" data-mv="-1,1">↗ 向右前挪 X</button>' +
      '<button class="btn btn-blue mv-btn" data-mv="1,-1">↙ 向左后挪 X</button>' +
      '<button class="btn btn-blue mv-btn" data-mv="1,1">↘ 向右后挪 X</button>' +
      '</div>' +
      '<button class="btn btn-primary" data-mv="rand" style="width:100%;margin-top:6px;">🎲 随机座位（全班随机重排）</button>' +
      '<div style="display:flex;gap:8px;margin-top:10px;">' +
      '<button class="btn btn-ghost btn-sm" data-mv="undo" style="flex:1;"' + (hasBak ? '' : ' disabled') + '>↩️ 撤销上次挪动' + (hasBak ? '（' + mdCN(c.seatBackupAt) + '留底）' : '') + '</button>' +
      '<button class="btn btn-ghost btn-sm" data-mv="reset" style="flex:1;color:#c0392b;">🏠 恢复默认座位</button>' +
      '</div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" data-mv="cancel">取消</button></div>' +
      '</div></div>';
    var close = function () { root.innerHTML = ''; };
    root.querySelector('.modal-mask').addEventListener('click', function (ev) { if (ev.target.classList.contains('modal-mask')) close(); });
    $$('[data-mv]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.mv;
        if (act === 'cancel') return close();
        var mc = mutCur(), cc = mc.c;
        ensureGroups(cc); ensureCmk(cc);
        if (act === 'rand') {
          backupSeats(cc);
          var a = cc.seats.slice();
          for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
          cc.seats = a;
          save(mc.d); render(); syncLobby(true); close();
          toast('已随机重排全班座位（可撤销）', '🎲');
          return;
        }
        if (act === 'undo') {
          if (!cc.seatBackup) return;
          cc.seats = JSON.parse(cc.seatBackup);
          cc.seatBackup = null;
          save(mc.d); render(); syncLobby(true); close();
          toast('已撤销上次挪动', '↩️');
          return;
        }
        if (act === 'reset') {
          backupSeats(cc);
          var seed = (window.SEATS_DEFAULT || []).map(function (s) { return { name: s.empty ? '' : (s.name || ''), sid: s.sid || '' }; });
          cc.seats = seed.length ? seed : emptySeats(56);
          save(mc.d); render(); syncLobby(true); close();
          toast('已恢复默认座位表（可撤销）', '🏠');
          return;
        }
        /* 对角挪动：act = "dr,dc"（行 dr：-1前/+1后，列 dc：-1左/+1右） */
        var parts = act.split(',');
        var dr = +parts[0], dc = +parts[1];
        var X = +($('#mvX').value || 1);
        backupSeats(cc);
        var R = Math.ceil(cc.seats.length / COLS), C = COLS;
        var old = cc.seats.slice();
        for (var r = 0; r < R; r++) {
          for (var c2 = 0; c2 < C; c2++) {
            var from = r * C + c2;
            var to = (((r + dr * X) % R + R) % R) * C + ((c2 + dc * X) % C + C) % C;
            cc.seats[to] = old[from] || { name: '', sid: '' };
          }
        }
        save(mc.d); render(); syncLobby(true); close();
        toast('已' + b.textContent.trim() + '（X=' + X + '）· 可撤销', '🔄');
      });
    });
  }

  /* ---------------- 自定义标记管理 ---------------- */
  function cmkModal() {
    var mc = mutCur(), c = mc.c;
    ensureCmk(c);
    save(mc.d);
    var t = ymd();
    var root = $('#modalRoot');
    function paint() {
      root.innerHTML =
        '<div class="modal-mask"><div class="modal" style="min-width:440px;">' +
        '<h3>✒️ 自定义标记</h3>' +
        '<div class="modal-body seat-form">' +
        '<p style="font-size:12.8px;color:#5a7080;line-height:1.8;margin:0 0 10px;">为常见情况自建标记（如：迟到、忘带书、回答精彩）。点某条标记的「点座位打标」后，点座位即可给该生打上今日标记（再点取消）；座位右上角显示对应颜色圆点。</p>' +
        '<div class="cmk-list">' +
        (c.cmk.length ? c.cmk.map(function (m) {
          var n = 0;
          Object.keys(c.cm[m.id] || {}).forEach(function (k) {
            if ((c.cm[m.id][k] || []).some(function (r) { return r.d === t; })) n++;
          });
          return '<div class="cmk-it"><span class="cmk-dot" style="background:' + m.color + ';"></span><b style="color:' + m.color + ';">' + esc(m.name) + '</b><span class="cmk-n">今日 ' + n + ' 人</span>' +
            '<span class="cmk-tools"><button class="cmk-lob btn btn-sm ' + (m.lobby ? 'btn-blue' : 'btn-ghost') + '" data-cmklob="' + m.id + '" title="是否在学习大厅便签中提示">' + (m.lobby ? '📋 大厅便签：开' : '📋 大厅便签：关') + '</button>' +
            '<button class="btn btn-blue btn-sm" data-cmkuse="' + m.id + '">点座位打标</button>' +
            '<button class="grp-t" data-cmkren="' + m.id + '" title="重命名">✎</button>' +
            '<button class="grp-t" data-cmkdel="' + m.id + '" title="删除">✕</button></span></div>';
        }).join('') : '<p class="sc-none">还没有自定义标记，先新建一个</p>') +
        '</div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap;">' +
        '<input id="cmkName" placeholder="新标记名称，如：迟到" style="flex:1;min-width:150px;padding:8px 12px;border:1px solid #d5e6f3;border-radius:8px;font-size:14px;">' +
        '<span id="cmkPal">' + CPAL.map(function (col, i) {
          return '<i class="pal-sw' + (i === 0 ? ' on' : '') + '" data-pal="' + col + '" style="background:' + col + ';"></i>';
        }).join('') + '</span>' +
        '<label class="cmk-lob-lab"><input type="checkbox" id="cmkLobby" checked> 大厅便签提示</label>' +
        '<button class="btn btn-primary btn-sm" id="cmkAdd">＋ 新建标记</button>' +
        '</div>' +
        '</div>' +
        '<div class="modal-actions"><button class="btn btn-ghost" data-cmkclose="1">关闭</button></div>' +
        '</div></div>';
      var close = function () { root.innerHTML = ''; };
      root.querySelector('[data-cmkclose]').addEventListener('click', close);
      root.querySelector('.modal-mask').addEventListener('click', function (ev) { if (ev.target.classList.contains('modal-mask')) close(); });
      var swatches = $$('#cmkPal .pal-sw');
      var picked = CPAL[0];
      swatches.forEach(function (sw) {
        sw.addEventListener('click', function () {
          swatches.forEach(function (x) { x.classList.remove('on'); });
          sw.classList.add('on');
          picked = sw.dataset.pal;
        });
      });
      $('#cmkAdd').addEventListener('click', function () {
        var name = $('#cmkName').value.trim();
        if (!name) { $('#cmkName').focus(); return; }
        ensureCmk(c);
        c.cmk.push({ id: 'k' + Date.now().toString(36) + Math.floor(Math.random() * 999).toString(36), name: name, color: picked, lobby: $('#cmkLobby').checked });
        save(mc.d); renderSeats(); paint(); renderNotes();
        toast('标记「' + name + '」已创建', '✅');
      });
      $$('[data-cmklob]', root).forEach(function (b) {
        b.addEventListener('click', function () {
          var m = c.cmk.filter(function (x) { return x.id === b.dataset.cmklob; })[0];
          if (!m) return;
          m.lobby = !m.lobby;
          save(mc.d); paint(); renderNotes();
          toast('「' + m.name + '」' + (m.lobby ? '已开启学习大厅便签提示' : '已关闭学习大厅便签提示'), '📋');
        });
      });
      $$('[data-cmkuse]', root).forEach(function (b) {
        b.addEventListener('click', function () {
          cmkSel = b.dataset.cmkuse;
          mkMode = 'cmk';
          $$('.mk-btn').forEach(function (x) { x.classList.remove('active'); });
          var mb = $('.mk-btn[data-mk="cmk"]');
          if (mb) mb.classList.add('active');
          var m = c.cmk.filter(function (x) { return x.id === cmkSel; })[0];
          close();
          renderSeats();
          toast('打标模式：' + (m ? '「' + m.name + '」' : '') + '点座位打标（再点取消）', '✒️');
        });
      });
      $$('[data-cmkren]', root).forEach(function (b) {
        b.addEventListener('click', function () {
          var m = c.cmk.filter(function (x) { return x.id === b.dataset.cmkren; })[0];
          if (!m) return;
          promptModal('重命名标记', '当前：' + m.name, function (v) {
            m.name = v; save(mc.d); renderSeats(); paint(); renderNotes(); toast('已改名为「' + v + '」', '✅');
          });
        });
      });
      $$('[data-cmkdel]', root).forEach(function (b) {
        b.addEventListener('click', function () {
          var mid = b.dataset.cmkdel;
          var m = c.cmk.filter(function (x) { return x.id === mid; })[0];
          if (!m) return;
          confirmModal('删除标记', '确定删除自定义标记「' + m.name + '」？已打的历史标记将一并清除。', function () {
            c.cmk = c.cmk.filter(function (x) { return x.id !== mid; });
            delete c.cm[mid];
            if (cmkSel === mid) { cmkSel = null; mkMode = null; }
            save(mc.d); renderSeats(); paint(); renderNotes(); toast('标记已删除', '🗑');
          });
        });
      });
    }
    paint();
  }

  /* ---------------- 渲染 ---------------- */
  function renderClassSel() {
    var d = db(), sel = $('#stuClass');
    if (!sel) return;
    sel.innerHTML = d.classes.map(function (c) {
      var n = c.seats.filter(function (s) { return s.name; }).length;
      return '<option value="' + c.id + '"' + (c.id === d.cur ? ' selected' : '') + '>' + esc(c.name) + '（' + n + '人）</option>';
    }).join('');
    if (!d.classes.length) sel.innerHTML = '<option>—</option>';
  }

  /* ---------------- 学习小组 ---------------- */
  function ensureGroups(c) {
    if (!c.groups) c.groups = [];
    if (!c.gmap) c.gmap = {};
    if (!c.glog) c.glog = {};
    if (!c.groups.length) {
      for (var i = 0; i < 4; i++) {
        c.groups.push({ id: 'g' + (i + 1) + '_' + Date.now().toString(36), name: '第' + (i + 1) + '组', color: PAL[i % PAL.length] });
      }
    }
    return c;
  }
  function grpById(c, gid) { return (c.groups || []).filter(function (g) { return g.id === gid; })[0] || null; }
  function grpOf(c, key) {
    var gid = (c.gmap || {})[key];
    return gid ? grpById(c, gid) : null;
  }
  function grpStats(c, gid) {
    var arr = (c.glog || {})[gid] || [];
    var total = 0, today = 0, t = ymd();
    arr.forEach(function (r) { total += r.v; if (r.d === t) today += r.v; });
    return { total: total, today: today, n: arr.length };
  }
  function grpMembers(c, gid) {
    var out = [];
    c.seats.forEach(function (s) {
      if (!s.name) return;
      var g = grpOf(c, sidKey(c, s));
      if (g && g.id === gid) out.push(s.name);
    });
    return out;
  }
  function nextColor(c) {
    var used = (c.groups || []).map(function (g) { return g.color; });
    for (var i = 0; i < PAL.length; i++) if (used.indexOf(PAL[i]) < 0) return PAL[i];
    return PAL[(c.groups || []).length % PAL.length];
  }
  function renderGrpPick() {
    var c = cur();
    ensureGroups(c);
    var box = $('#grpPickChips');
    if (!box) return;
    box.innerHTML = c.groups.map(function (g) {
      return '<button class="grp-chip' + (grpSel === g.id ? ' on' : '') + '" data-gsel="' + g.id + '" style="border-color:' + g.color + ';' + (grpSel === g.id ? 'background:' + g.color + ';color:#fff;' : 'color:' + g.color + ';') + '">' + esc(g.name) + '</button>';
    }).join('');
    $$('#grpPickChips [data-gsel]').forEach(function (b) {
      b.addEventListener('click', function () {
        grpSel = (grpSel === b.dataset.gsel) ? null : b.dataset.gsel;
        var c2 = cur(); ensureGroups(c2);
        $$('#grpPickChips .grp-chip').forEach(function (x) {
          var g = grpById(c2, x.dataset.gsel);
          var on = x.dataset.gsel === grpSel;
          x.classList.toggle('on', on);
          x.style.background = on && g ? g.color : '#fff';
          x.style.color = on && g ? '#fff' : (g ? g.color : '#333');
        });
        if (grpSel) { var g2 = grpById(c2, grpSel); toast('已选「' + (g2 ? g2.name : '') + '」，点座位即可把学生分入', '👥'); }
      });
    });
    $('#grpPick').style.display = (mkMode === 'grp') ? 'flex' : 'none';
  }
  function renderGroups() {
    var bar = $('#grpBar');
    if (!bar) return;
    var mc = mutCur(), c = mc.c;
    ensureGroups(c);
    save(mc.d);
    bar.innerHTML = c.groups.map(function (g) {
      var st = grpStats(c, g.id);
      var mem = grpMembers(c, g.id);
      return '<div class="grp-card" style="border-top-color:' + g.color + ';">' +
        '<div class="grp-top"><b class="grp-name" style="color:' + g.color + ';">' + esc(g.name) + '</b>' +
        '<span class="grp-tools"><button class="grp-t" data-gren="' + g.id + '" title="重命名">✎</button>' +
        '<button class="grp-t" data-gdel="' + g.id + '" title="删除小组">✕</button></span></div>' +
        '<div class="grp-mem">' + (mem.length ? mem.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') : '<i>暂无成员——「👥 分组」模式下点座位加入</i>') + '</div>' +
        '<div class="grp-score"><b style="color:' + g.color + ';">' + st.total + '</b><small>分</small>' +
        '<span class="grp-today ' + (st.today > 0 ? 'up' : st.today < 0 ? 'dn' : '') + '">今日 ' + (st.today > 0 ? '+' : '') + st.today + '</span></div>' +
        '<div class="grp-btns"><button class="btn btn-sm g-plus" data-gs="1" data-gid="' + g.id + '" style="background:' + g.color + ';border-color:' + g.color + ';">＋1 加分</button>' +
        '<button class="btn btn-sm btn-ghost g-minus" data-gs="-1" data-gid="' + g.id + '">−1 扣分</button></div>' +
        '</div>';
    }).join('');
    if (grpSel && !grpById(c, grpSel)) grpSel = null;
    renderGrpPick();
  }

  function renderSeats() {
    var grid = $('#stuGrid');
    if (!grid) return;
    var c = cur();
    var named = c.seats.filter(function (s) { return s.name; }).length;
    var cnt = { hw: 0, pr: 0, up: 0 };
    c.seats.forEach(function (s) {
      if (!s.name) return;
      var m = todayMark(c, sidKey(c, s));
      ['hw', 'pr', 'up'].forEach(function (k) { if (m[k]) cnt[k]++; });
    });
    var stat = $('#stuStat');
    if (stat) stat.textContent = '『' + c.name + '』 在座 ' + named + ' 人 · 空位 ' + (c.seats.length - named) +
      ' · 今日标记：作业未交 ' + cnt.hw + ' / 表扬 ' + cnt.pr + ' / 待提升 ' + cnt.up;
    grid.style.setProperty('grid-template-columns', 'repeat(' + COLS + ',1fr)');
    /* 老师视角：讲台在下方 → 前排（行 0）渲染在网格底部，倒序输出 */
    var R = Math.ceil(c.seats.length / COLS);
    var html = '';
    for (var rr = R - 1; rr >= 0; rr--) {
      for (var cc = 0; cc < COLS; cc++) {
        var i = rr * COLS + cc;
        if (i >= c.seats.length) continue;
        var s = c.seats[i];
        var key = sidKey(c, s);
        var m = s.name ? todayMark(c, key) : {};
        var g = s.name ? grpOf(c, key) : null;
        var cls = 'seat' + (!s.name ? ' empty' : '');
        if (m.hw) cls += ' mk-hw'; else if (m.pr) cls += ' mk-pr'; else if (m.up) cls += ' mk-up';
        var scoreN = (c.score[key] || []).length;
        var cms = s.name ? cmkToday(c, key) : [];
        var dots = cms.map(function (mm) {
          return '<i class="cdot" title="' + esc(mm.name) + '" style="background:' + mm.color + ';"></i>';
        }).join('');
        var cmTint = (cms.length && !m.hw && !m.pr && !m.up) ? 'background:' + cms[0].color + '18;' : '';
        var gstyle = g ? ' style="border-color:' + g.color + ';box-shadow:inset 0 -3px 0 ' + g.color + ';' + cmTint + '"' : (cmTint ? ' style="' + cmTint + '"' : '');
        var gtag = g ? '<span class="gtag" style="background:' + g.color + ';">' + (c.groups.indexOf(g) + 1) + '</span>' : '';
        var quick = (mkMode === 'mouse' && s.name) ?
          '<span class="seat-quick">' +
            '<i data-qm="hw" class="' + (m.hw ? 'on' : '') + '" title="作业未交">✍</i>' +
            '<i data-qm="pr" class="' + (m.pr ? 'on' : '') + '" title="表扬">🌟</i>' +
            '<i data-qm="up" class="' + (m.up ? 'on' : '') + '" title="待提升">📈</i>' +
          '</span>' : '';
        html += '<div class="' + cls + (mkMode === 'mouse' ? ' mouse-mode' : '') + '"' + gstyle + ' data-seat="' + i + '" title="点击' + (s.name ? '查看学生 / 打标 / 分组' : '空位') + '">' +
          gtag +
          (dots ? '<span class="cdots">' + dots + '</span>' : '') +
          '<b class="sn">' + esc(s.name || '空位') + '</b>' +
          (s.sid ? '<span class="sid">' + esc(s.sid) + '</span>' : '') +
          (s.name && scoreN ? '<span class="ss">' + scoreN + '次成绩</span>' : '') +
          '<span class="seatno">' + (i + 1) + '</span>' +
          quick +
          '</div>';
      }
    }
    grid.innerHTML = html;
    /* 打标后同步合并便签（自定义标记勾选了大厅便签提示时） */
    try { renderNotes(); } catch (e) { }
  }

  function render() {
    renderClassSel();
    renderSeats();
    renderGroups();
    paintLink();
  }

  /* ---------------- 语文成绩曲线 ---------------- */
  function examLabel(d) {
    var s = String(d == null ? '' : d), t = '', n = s;
    var p = s.split('·');
    if (p.length > 1) { t = p[0].replace(/（.*?）/g, ''); n = p.slice(1).join('·'); }
    n = n.replace(/（.*?）/g, '').replace(/成绩$/, '');
    if (n.length > 6) n = n.slice(0, 6);
    return { t: t, n: n };
  }
  function chartSvg(series, cfg) {
    var W = 620, H = 190, L = 46, R = 16, T = 22, B = 40;
    var n = series.length, lo = cfg.lo, hi = cfg.hi, span = (hi - lo) || 1;
    var X = function (i) { return L + (n > 1 ? i * (W - L - R) / (n - 1) : (W - L - R) / 2); };
    var Y = function (v) { return cfg.invert ? T + (v - lo) / span * (H - T - B) : T + (hi - v) / span * (H - T - B); };
    var grid = '';
    cfg.ticks.forEach(function (t) {
      var y = Y(t);
      grid += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '"/>' +
        '<text class="y" x="' + (L - 7) + '" y="' + (y + 4) + '">' + cfg.tickLabel(t) + '</text>';
    });
    var segs = [], dots = '', labels = '', prev = null;
    series.forEach(function (p, i) {
      var x = X(i);
      if (p.v != null) {
        var y = Y(p.v);
        if (prev) segs.push('M' + prev.x + ',' + prev.y + ' L' + x + ',' + y);
        prev = { x: x, y: y };
        dots += '<circle cx="' + x + '" cy="' + y + '" r="4.4"/>' +
          '<text class="v" x="' + x + '" y="' + Math.max(T + 11, y - 10) + '">' + cfg.dotLabel(p.v) + '</text>';
      } else prev = null;
      labels += '<text class="x" x="' + x + '" y="' + (H - 22) + '">' + esc(p.n) + '</text>' +
        '<text class="x2" x="' + x + '" y="' + (H - 7) + '">' + esc(p.t) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(cfg.aria) + '">' +
      '<g class="grid">' + grid + '</g>' +
      (segs.length ? '<path class="line" d="' + segs.join(' ') + '"/>' : '') +
      '<g class="dots">' + dots + '</g><g class="xlab">' + labels + '</g></svg>';
  }
  function scoreCharts(sc, c) {
    var pts = sc.map(function (r) {
      var l = examLabel(r.label || r.d);
      return { t: l.t, n: l.n, v: (r.s == null || isNaN(+r.s)) ? null : +r.s, r: (r.r == null ? null : +r.r) };
    });
    var vals = pts.map(function (p) { return p.v; }).filter(function (v) { return v != null; });
    if (!vals.length) return '';
    var lo = Math.floor((Math.min.apply(null, vals) - 5) / 10) * 10,
      hi = Math.ceil((Math.max.apply(null, vals) + 5) / 10) * 10;
    if (hi - lo < 30) hi = lo + 30;
    var ticks = [], step = (hi - lo) <= 60 ? 10 : 20;
    for (var g = lo; g <= hi; g += step) ticks.push(g);
    var avg = Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 10) / 10;
    var h = '<div class="sc-charts"><div class="sc-chart"><div class="sc-chart-h"><b>语文成绩曲线</b>' +
      '<span>' + vals.length + ' 场 · 平均 ' + avg + ' 分</span></div>' +
      chartSvg(pts, { lo: lo, hi: hi, ticks: ticks, tickLabel: function (t) { return t; },
        dotLabel: function (v) { return v; }, aria: '语文成绩曲线' }) + '</div>';

    var rvals = pts.map(function (p) { return p.r; }).filter(function (v) { return v != null; });
    if (rvals.length) {
      var classN = (c.seats || []).filter(function (s) { return s && s.name; }).length || 0;
      var maxR = Math.max(classN, Math.max.apply(null, rvals), 10);
      var rticks = [], rstep = maxR > 30 ? 10 : 5;
      for (var t = 1; t <= maxR; t += rstep) rticks.push(t);
      var rp = pts.map(function (p) { return { t: p.t, n: p.n, v: p.r }; });
      var best = Math.min.apply(null, rvals), lastR = null;
      for (var i = pts.length - 1; i >= 0; i--) if (pts[i].r != null) { lastR = pts[i].r; break; }
      h += '<div class="sc-chart rank"><div class="sc-chart-h"><b>语文班级排名曲线</b>' +
        '<span>全班 ' + classN + ' 人 · 最新第 ' + (lastR == null ? '—' : lastR) + ' 名 · 最好第 ' + best + ' 名</span></div>' +
        chartSvg(rp, { lo: 1, hi: maxR, invert: true, ticks: rticks, tickLabel: function (v) { return v; },
          dotLabel: function (v) { return '第' + v; }, aria: '语文成绩班级排名曲线' }) + '</div>';
    }
    return h + '</div>';
  }

  /* ---------------- 学生快捷卡：标记类型 + 学生卡入口（v1.9.17） ----------------
     点击座位姓名卡先弹出「标记类型 + 学生卡」组合面板；再点学生卡
     才展示该生的语文成绩情况（沿用原有 openStuCard）。 */
  var sqState = null;
  function sqOnKey(e) { if (e.key === 'Escape') closeStuQuick(); }
  function closeStuQuick() {
    var m = $('#sqMask'); if (m) m.remove();
    document.removeEventListener('keydown', sqOnKey);
    sqState = null;
  }
  function openStuQuick(i, anchor) {
    var c0 = cur(), s0 = stuAt(c0, i);
    if (!s0.name) { toast('这是空位，可在座位表模板中填入姓名', 'ℹ️'); return; }
    var pos = (sqState && sqState.pos) || (function () {
      var r = anchor ? anchor.getBoundingClientRect() : { left: 200, top: 160, bottom: 200, right: 300 };
      return { x: Math.max(12, Math.min(window.innerWidth - 336, r.right + 10)),
        y: Math.max(80, Math.min(window.innerHeight - 330, r.top - 20)) };
    })();
    closeStuQuick();
    sqState = { i: i, pos: pos };
    var c = cur(), s = stuAt(c, i), key = sidKey(c, s);
    var m = todayMark(c, key);
    var sc = (c.score[key] || []).slice().sort(function (a, b) {
      var ao = a.o == null ? 1e6 : a.o, bo = b.o == null ? 1e6 : b.o;
      return ao - bo || (String(a.d) < String(b.d) ? -1 : 1);
    });
    var avg = sc.length ? (Math.round(sc.reduce(function (a, r) { return a + (+r.s || 0); }, 0) / sc.length * 10) / 10) : null;
    var last = sc.length ? sc[sc.length - 1] : null;
    var hwN = (c.hw[key] || []).length, prN = (c.pr[key] || []).length, upN = (c.up[key] || []).length;
    var grp = grpOf(c, key);
    var marks = [
      { k: 'hw', t: '✍ 作业未交', n: hwN, on: m.hw },
      { k: 'pr', t: '🌟 表扬', n: prN, on: m.pr },
      { k: 'up', t: '📈 待提升', n: upN, on: m.up },
      { k: 'cmk', t: '✒️ 自定义', n: 0, on: false },
      { k: 'grp', t: '👥 分组', n: 0, on: false },
      { k: 'off', t: '🧹 取消标记', n: 0, on: false }
    ];
    var root = $('#modalRoot');
    var box = document.createElement('div');
    box.id = 'sqMask';
    box.className = 'sq-mask';
    box.innerHTML =
      '<div class="sq-panel" style="left:' + pos.x + 'px;top:' + pos.y + 'px;">' +
      '<div class="sq-hd"><span class="sq-seal">' + esc(s.name.slice(0, 1)) + '</span>' +
      '<div class="sq-id"><b>' + esc(s.name) + '</b><small>' + esc(c.name) + ' · 学号 ' + esc(s.sid || '—') + ' · 座位 ' + (i + 1) + ' 号' +
      (grp ? ' · ' + esc(grp.name) : '') + '</small></div>' +
      '<button class="sq-x" data-sqclose="1" title="关闭">×</button></div>' +
      '<div class="sq-sec"><div class="sq-lab">标记类型 <small>点按即打标 · 再点取消</small></div>' +
      '<div class="sq-marks">' + marks.map(function (x) {
        return '<button class="sq-mk ' + x.k + (x.on ? ' on' : '') + '" data-sqmk="' + x.k + '">' +
          '<b>' + x.t + '</b>' + (x.n ? '<i>' + x.n + ' 次</i>' : '') + '</button>';
      }).join('') + '</div></div>' +
      '<div class="sq-sec"><div class="sq-lab">学生卡 <small>点击查看语文成绩情况</small></div>' +
      '<button class="sq-stucard" data-sqcard="1">' +
      '<span class="sq-ava">' + esc(s.name.slice(0, 1)) + '</span>' +
      '<span class="sq-cardtxt"><b>' + esc(s.name) + ' · 学生卡</b>' +
      '<small>' + (sc.length ? '语文成绩 ' + sc.length + ' 次 · 平均 ' + avg + ' 分' +
        (last ? ' · 最近 ' + last.s + ' 分' + (last.r != null ? ' / 班排 ' + last.r : '') : '') : '暂无语文成绩记录') + '</small></span>' +
      '<span class="sq-go">成绩详情 →</span></button></div>' +
      '</div>';
    root.appendChild(box);
    document.addEventListener('keydown', sqOnKey);
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-sqmk]');
      if (!b) {
        if (ev.target.closest('[data-sqclose]') || ev.target === box) { closeStuQuick(); return; }
        if (ev.target.closest('[data-sqcard]')) {
          var idx = i; closeStuQuick(); openStuCard(idx); return;
        }
        return;
      }
      var kind = b.dataset.sqmk;
      var mc = mutCur(), cc = mc.c, st = stuAt(cc, i), k = sidKey(cc, st);
      if (kind === 'hw' || kind === 'up') {
        var on = recToggle(cc, kind, k);
        toast(st.name + (on ? (kind === 'hw' ? ' 已登记作业未交' : ' 已标记待提升') : ' 已取消该标记'), on ? '✍' : '🧹');
        save(mc.d); renderSeats(); openStuQuick(i, null); return;
      }
      if (kind === 'pr') {
        var ok = recAddOnce(cc, 'pr', k);
        toast(ok ? st.name + ' 已表扬 🌟' : st.name + ' 今日已表扬过啦', ok ? '🌟' : 'ℹ️');
        save(mc.d); renderSeats(); openStuQuick(i, null); return;
      }
      if (kind === 'off') {
        var ch = recDel(cc, 'hw', k) | recDel(cc, 'pr', k) | recDel(cc, 'up', k);
        ensureCmk(cc);
        cc.cmk.forEach(function (mm) {
          var sub = cc.cm[mm.id] || {}, arr = sub[k] || [], before = arr.length;
          cc.cm[mm.id][k] = arr.filter(function (r) { return r.d !== ymd(); });
          if (cc.cm[mm.id][k].length < before) ch = 1;
        });
        save(mc.d); renderSeats(); toast(ch ? st.name + ' 今日标记已清除' : st.name + ' 今日无标记', '🧹');
        openStuQuick(i, null); return;
      }
      if (kind === 'cmk') { closeStuQuick(); cmkModal(); return; }
      if (kind === 'grp') {
        var gb = document.querySelector('.mk-btn[data-mk="grp"]');
        if (gb) gb.click();
        closeStuQuick(); toast('分组模式已开启：选小组后点座位加入', '👥'); return;
      }
    });
  }

  /* ---------------- 学生卡 ---------------- */
  function openStuCard(i) {
    var c = cur();
    var s = stuAt(c, i);
    if (!s.name) { toast('这是空位，可在座位表模板中填入姓名', 'ℹ️'); return; }
    var key = sidKey(c, s);
    var hw = c.hw[key] || [], pr = c.pr[key] || [], sc = (c.score[key] || []).slice().sort(function (a, b) {
      var ao = a.o == null ? 1e6 : a.o, bo = b.o == null ? 1e6 : b.o;
      return ao - bo || (String(a.d) < String(b.d) ? -1 : 1);
    });
    var myGrp = grpOf(c, key);

    /* 成绩变动：与上一次比较 */
    var scRows = sc.map(function (r, idx) {
      var delta = idx ? (+r.s) - (+sc[idx - 1].s) : null;
      var arrow = delta === null ? '<i style="font-style:normal;color:#93aec2;">首次</i>'
        : delta > 0 ? '<i style="font-style:normal;color:#3fae7a;">▲ 进步 ' + (Math.round(delta * 10) / 10) + '</i>'
        : delta < 0 ? '<i style="font-style:normal;color:#e0552a;">▼ 退步 ' + (Math.round(-delta * 10) / 10) + '</i>'
        : '<i style="font-style:normal;color:#93aec2;">— 持平</i>';
      return '<div class="sc-it"><span>' + esc(r.label || mdCN(r.d)) + '</span><b>' + r.s + '</b>' +
        (r.r != null ? '<span class="sc-rk">班排 ' + r.r + '</span>' : '') + arrow + '</div>';
    }).reverse().join('');
    var avg = sc.length ? Math.round(sc.reduce(function (a, r) { return a + (+r.s || 0); }, 0) / sc.length * 10) / 10 : null;
    var hi = sc.length ? Math.max.apply(null, sc.map(function (r) { return +r.s || 0; })) : null;
    var lo = sc.length ? Math.min.apply(null, sc.map(function (r) { return +r.s || 0; })) : null;

    var root = $('#readerRoot');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>' + esc(s.name) + ' · 学生卡</h3>' +
      '<div class="meta">' + esc(c.name) + ' · 学号 ' + esc(s.sid || '—') + ' · 座位 ' + (i + 1) + ' 号（第' + (Math.floor(i / COLS) + 1) + '排 第' + (i % COLS + 1) + '列）' +
      (myGrp ? ' · <span class="chip-grp" style="border-color:' + myGrp.color + ';color:' + myGrp.color + ';">👥 ' + esc(myGrp.name) + '</span>' : ' · 未分组') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-scclose="1">关闭 ESC</button></div>' +
      '<div class="reader-body stu-cardbody" style="padding:16px 26px 26px;">' +
      '<div class="sc-cols">' +
      '<div class="sc-col"><div class="sc-h hw">✍ 作业未交 ' + hw.length + ' 次</div>' +
      (hw.length ? '<div class="sc-dates">' + hw.map(function (r) { return '<span class="chip-hw">' + esc(mdCN(r.d)) + '</span>'; }).join('') + '</div>' : '<p class="sc-none">无未交记录 👍</p>') +
      '</div>' +
      '<div class="sc-col"><div class="sc-h pr">🌟 表扬 ' + pr.length + ' 次</div>' +
      (pr.length ? '<div class="sc-dates">' + pr.map(function (r) { return '<span class="chip-pr">' + esc(mdCN(r.d)) + '</span>'; }).join('') + '</div>' : '<p class="sc-none">暂无表扬记录</p>') +
      '</div>' +
      '<div class="sc-col"><div class="sc-h up">📈 待提升标记 ' + (c.up[key] || []).length + ' 次</div>' +
      ((c.up[key] || []).length ? '<div class="sc-dates">' + (c.up[key] || []).map(function (r) { return '<span class="chip-up">' + esc(mdCN(r.d)) + '</span>'; }).join('') + '</div>' : '<p class="sc-none">暂无标记</p>') +
      '</div></div>' +
      (function () {
        ensureCmk(c);
        var hits = c.cmk.map(function (m) {
          var arr = (c.cm[m.id] || {})[key] || [];
          return { m: m, arr: arr };
        }).filter(function (x) { return x.arr.length; });
        if (!hits.length) return '';
        return '<div class="sc-h" style="margin-top:14px;">✒️ 自定义标记</div><div class="cmk-hits">' +
          hits.map(function (x) {
            return '<span class="cmk-hit" style="border-color:' + x.m.color + '55;"><b style="color:' + x.m.color + ';">' + esc(x.m.name) + '</b> × ' + x.arr.length +
              '<span class="cmk-dates">' + x.arr.slice(-4).reverse().map(function (r) { return esc(mdCN(r.d)); }).join('、') + '</span></span>';
          }).join('') + '</div>';
      })() +
      '<div class="sc-h" style="margin-top:14px;">📝 语文成绩' + (avg !== null ? ' · 平均 ' + avg + ' · 最高 ' + hi + ' · 最低 ' + lo : '') + '</div>' +
      scoreCharts(sc, c) +
      (sc.length ? '<div class="sc-list">' + scRows + '</div>' : '<p class="sc-none">暂无成绩——点上方「⬇ 成绩模板」下载填写后「⬆ 上传成绩」</p>') +
      '</div></div></div>';
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    var onKey = function (ev) { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-scclose]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (ev) { if (ev.target.classList.contains('reader')) close(); });
    renderSeats(); /* 刷新座位颜色 */
  }

  /* ---------------- 班级操作 ---------------- */
  function promptModal(title, placeholder, cb) {
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel" style="max-width:380px;">' +
      '<div class="reader-head"><div><h3>' + esc(title) + '</h3></div>' +
      '<button class="btn btn-ghost btn-sm" data-pmclose="1">取消</button></div>' +
      '<div class="reader-body" style="padding:16px 22px 22px;">' +
      '<input id="pmInput" style="width:100%;padding:9px 12px;border:1px solid #d5e6f3;border-radius:8px;font-size:15px;" placeholder="' + esc(placeholder || '') + '">' +
      '<button class="btn btn-primary btn-sm" id="pmOk" style="margin-top:12px;width:100%;">确定</button>' +
      '</div></div></div>';
    var close = function () { root.innerHTML = ''; };
    var inp = $('#pmInput');
    inp.focus();
    $('#pmOk').addEventListener('click', function () { var v = inp.value.trim(); if (!v) { inp.focus(); return; } close(); cb(v); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#pmOk').click(); });
    root.querySelector('[data-pmclose]').addEventListener('click', close);
  }

  function confirmModal(title, msg, cb) {
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel" style="max-width:380px;">' +
      '<div class="reader-head"><div><h3>' + esc(title) + '</h3></div>' +
      '<button class="btn btn-ghost btn-sm" data-pmclose="1">关闭</button></div>' +
      '<div class="reader-body" style="padding:16px 22px 22px;">' +
      '<p style="font-size:14px;line-height:1.7;margin:0 0 12px;">' + esc(msg) + '</p>' +
      '<button class="btn btn-primary btn-sm" id="pmOk" style="width:100%;background:#c0392b;">确认删除</button>' +
      '</div></div></div>';
    var close = function () { root.innerHTML = ''; };
    $('#pmOk').addEventListener('click', function () { close(); cb(); });
    root.querySelector('[data-pmclose]').addEventListener('click', close);
  }

  /* ---------------- 模板与上传 ---------------- */
  function tplSeats() {
    var c = cur(), rows = [['座位号', '姓名', '学号', '班级']];
    var n = Math.max(56, c.seats.length);
    for (var i = 0; i < n; i++) {
      var s = stuAt(c, i);
      rows.push([i + 1, s.name || '', s.sid || '', c.name]);
    }
    downloadCSV('座位表模板-' + c.name + '.csv', rows);
    toast('座位模板已下载（已预填本班现有名单，可在 Excel 里改后另存 CSV 上传）', '⬇');
  }
  function tplScore() {
    var c = cur(), rows = [['学号', '姓名', '日期', '成绩']];
    c.seats.forEach(function (s) { if (s.name) rows.push([s.sid || '', s.name, ymd(), '']); });
    downloadCSV('成绩模板-' + c.name + '.csv', rows);
    toast('成绩模板已下载（已预填本班学生学号姓名，填日期与语文成绩即可）', '⬇');
  }

  function upSeats(txt) {
    var rows = parseCSV(txt);
    if (!rows.length) { toast('文件为空或无法解析', '⚠️'); return; }
    var head = rows[0], m = colIdx(head, ['座位号', '姓名', '学号', '班级']);
    var hasHead = m['座位号'] !== undefined && m['姓名'] !== undefined;
    var d = db();
    var groups = {};   /* className -> [{seat,name,sid}] */
    var added = 0, skipped = 0;
    rows.forEach(function (r, ri) {
      if (hasHead && ri === 0) return;
      var seat = parseInt(hasHead ? r[m['座位号']] : r[0], 10);
      var name = String(hasHead ? r[m['姓名']] : r[1] || '').trim();
      var sid = String(hasHead && m['学号'] !== undefined ? r[m['学号']] : r[2] || '').trim();
      var clsName = hasHead && m['班级'] !== undefined ? String(r[m['班级']] || '').trim() : cur().name;
      if (!clsName) clsName = cur().name;
      if (!seat || seat < 1 || seat > MAXSEAT || !name) { skipped++; return; }
      (groups[clsName] || (groups[clsName] = [])).push({ seat: seat, name: name, sid: sid });
      added++;
    });
    if (!added) { toast('没有解析到有效座位行（需要 座位号+姓名）', '⚠️'); return; }
    Object.keys(groups).forEach(function (cn) {
      var c = d.classes.filter(function (x) { return x.name === cn; })[0];
      if (!c) { c = { id: uid(), name: cn, seats: emptySeats(56), hw: {}, pr: {}, up: {}, score: {} }; d.classes.push(c); }
      groups[cn].forEach(function (r) { while (c.seats.length < r.seat) c.seats.push({ name: '', sid: '' }); c.seats[r.seat - 1] = { name: r.name, sid: r.sid }; });
    });
    d.cur = d.classes.filter(function (x) { return x.name === Object.keys(groups)[0]; })[0].id;
    save(d);
    render();
    syncLobby(true);
    toast('座位表已上传：' + added + ' 名学生入座 · ' + Object.keys(groups).length + ' 个班级' + (skipped ? ' · 跳过 ' + skipped + ' 行无效数据' : ''), '✅');
  }

  function upScore(txt) {
    var mc = mutCur(), c = mc.c;
    var rows = parseCSV(txt);
    if (!rows.length) { toast('文件为空或无法解析', '⚠️'); return; }
    var head = rows[0], m = colIdx(head, ['学号', '姓名', '日期', '成绩']);
    var hasHead = (m['成绩'] !== undefined) || (m['姓名'] !== undefined && m['日期'] !== undefined);
    var ok = 0, miss = 0, n = 0;
    rows.forEach(function (r, ri) {
      if (hasHead && ri === 0) return;
      var sid = String(hasHead && m['学号'] !== undefined ? r[m['学号']] || '' : r[0] || '').trim();
      var name = String(hasHead && m['姓名'] !== undefined ? r[m['姓名']] || '' : r[1] || '').trim();
      var date = String(hasHead && m['日期'] !== undefined ? r[m['日期']] || '' : r[2] || '').trim();
      var score = parseFloat(String(hasHead && m['成绩'] !== undefined ? r[m['成绩']] || '' : r[3] || '').replace(/[^\d.]/g, ''));
      /* 日期归一：支持 2026/12/8、12-08、2026.12.8 */
      if (/^\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}$/.test(date)) {
        var p = date.split(/[\/.\-]/); date = p[0] + '-' + String(+p[1]).padStart(2, '0') + '-' + String(+p[2]).padStart(2, '0');
      } else if (/^\d{1,2}[\/.\-]\d{1,2}$/.test(date)) {
        var p2 = date.split(/[\/.\-]/); date = new Date().getFullYear() + '-' + String(+p2[0]).padStart(2, '0') + '-' + String(+p2[1]).padStart(2, '0');
      } else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { date = ymd(); }
      if (!(score >= 0 && score <= 1000) || isNaN(score)) { miss++; return; }
      var hit = null;
      if (sid) { for (var i = 0; i < c.seats.length; i++) if (c.seats[i].sid && c.seats[i].sid === sid) { hit = c.seats[i]; break; } }
      if (!hit && name) { for (var j = 0; j < c.seats.length; j++) if (c.seats[j].name === name) { hit = c.seats[j]; break; } }
      if (!hit) { miss++; return; }
      var key = sidKey(c, hit);
      var arr = c.score[key] || (c.score[key] = []);
      if (!arr.some(function (x) { return x.d === date && +x.s === score; })) arr.push({ d: date, s: score });
      /* 同步到教师管理系统 · 成绩管理 */
      try { if (window.SCORE_SYNC) SCORE_SYNC.applyStudentScore(c.id, date, sid || (hit && hit.sid), score); } catch (e) { }
      ok++; n++;
    });
    save(mc.d);
    render();
    toast('成绩上传完成：录入 ' + ok + ' 条' + (miss ? ' · 未匹配/无效 ' + miss + ' 条（学号姓名须与本班一致）' : ''), '✅');
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    var grid = $('#stuGrid');
    if (!grid || grid.dataset.bound) return;
    grid.dataset.bound = '1';
    grid.addEventListener('click', function (ev) {
      var seat = ev.target.closest('[data-seat]');
      if (!seat) return;
      var i = +seat.dataset.seat;
      var mc = mutCur(), c = mc.c, s = stuAt(c, i);
      if (!s.name) { toast('空位 · 座位号 ' + (i + 1), 'ℹ️'); return; }
      var key = sidKey(c, s);
      /* 鼠标快捷模式：直接点座位内的小图标打标，无需先选顶部模式 */
      var qm = ev.target.closest('[data-qm]');
      if (qm) {
        var kind = qm.getAttribute('data-qm');
        if (kind === 'hw' || kind === 'up') {
          var on = recToggle(c, kind, key);
          toast(s.name + (on ? ' 已标记' + (kind === 'hw' ? '作业未交' : '待提升') : ' 已取消该标记'), on ? '✍' : '🧹');
        } else if (kind === 'pr') {
          var ok = recAddOnce(c, 'pr', key);
          toast(s.name + (ok ? ' 已表扬 🌟' : ' 今日已表扬过啦'), ok ? '🌟' : 'ℹ️');
        }
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'hw') {
        if (recToggle(c, 'hw', key)) toast(s.name + ' 已登记作业未交（' + mdCN(ymd()) + '）', '✍');
        else toast(s.name + ' 已取消今日作业未交标记', '🧹');
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'pr') {
        if (recAddOnce(c, 'pr', key)) toast(s.name + ' 已表扬 🌟', '🌟');
        else toast(s.name + ' 今日已表扬过啦', 'ℹ️');
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'up') {
        if (recToggle(c, 'up', key)) toast(s.name + ' 已标记待提升', '📈');
        else toast(s.name + ' 已取消待提升标记', '🧹');
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'cmk') {
        ensureCmk(c);
        var m = c.cmk.filter(function (x) { return x.id === cmkSel; })[0];
        if (!m) { toast('请先在「✒️ 自定义」中选择一个标记', '✒️'); return; }
        if (cmkToggle(c, m.id, key)) toast(s.name + ' 已标记「' + m.name + '」（今日）', '✒️');
        else toast(s.name + ' 已取消「' + m.name + '」标记', '🧹');
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'off') {
        var ch = recDel(c, 'hw', key) | recDel(c, 'pr', key) | recDel(c, 'up', key);
        ensureCmk(c);
        c.cmk.forEach(function (m) {
          var sub = c.cm[m.id] || {};
          var arr = sub[key] || [];
          var before = arr.length;
          c.cm[m.id][key] = arr.filter(function (r) { return r.d !== ymd(); });
          if (c.cm[m.id][key].length < before) ch = 1;
        });
        toast(ch ? s.name + ' 今日标记已清除' : s.name + ' 今日无标记', '🧹');
        save(mc.d); renderSeats(); return;
      }
      if (mkMode === 'grp') {
        ensureGroups(c);
        if (!c.groups.length) { toast('请先在下方学习小组区「＋ 新增小组」', '👥'); return; }
        if (!grpSel) { toast('先在上方选择要分配的小组', '👥'); return; }
        var g = grpById(c, grpSel);
        if (!g) { toast('该小组已被删除，请重新选择', '⚠️'); return; }
        if ((c.gmap || {})[key] === grpSel) {
          delete c.gmap[key];
          toast(s.name + ' 已退出 ' + g.name, '👥');
        } else {
          c.gmap[key] = grpSel;
          toast(s.name + ' 已加入 ' + g.name, '👥');
        }
        save(mc.d); renderSeats(); renderGroups(); return;
      }
      openStuQuick(i, seat);
    });

    $('#stuClass').addEventListener('change', function () {
      var d = db(); d.cur = this.value; save(d); render(); syncLobby();
      /* 主体班级联动：广播到文言闯关 / 随堂提问 / 学生画像等视图 */
      try { if (window.CLASS_CTX) CLASS_CTX.emit(); } catch (e) { }
    });
    $('#stuClassNew').addEventListener('click', function () {
      promptModal('新建班级', '输入班级名称，如：高二（3）班', function (v) {
        newClass(v); render(); toast('班级「' + v + '」已创建，请上传该班座位表', '✅');
      });
    });
    $('#stuClassDel').addEventListener('click', function () {
      var c = cur();
      confirmModal('删除班级', '确定删除「' + c.name + '」？该班座位、标记与成绩记录将一并清除，且不可恢复。', function () {
        var d = db();
        d.classes = d.classes.filter(function (x) { return x.id !== c.id; });
        d.cur = d.classes.length ? d.classes[0].id : '';
        save(d);
        if (!d.classes.length) newClass('我的班级');
        render(); syncLobby(true); toast('班级已删除', '🗑');
      });
    });
    var linkBtn = $('#stuSeatLink');
    if (linkBtn) linkBtn.addEventListener('click', function () {
      if (window.SEAT_LINK && SEAT_LINK.align) SEAT_LINK.align();
      paintLink();
    });
    var syncBtn = $('#stuSyncAll');
    if (syncBtn) syncBtn.addEventListener('click', function () {
      if (window.SYNC_HUB && SYNC_HUB.syncAll) SYNC_HUB.syncAll();
      render();
    });
    $('#stuTplSeats').addEventListener('click', tplSeats);
    $('#stuTplScore').addEventListener('click', tplScore);
    $('#stuUpSeats').addEventListener('click', function () { fileMode = 'seats'; $('#stuFile').click(); });
    $('#stuUpScore').addEventListener('click', function () { fileMode = 'score'; $('#stuFile').click(); });
    $('#stuFile').addEventListener('change', function () {
      var f = this.files[0]; this.value = '';
      if (!f) return;
      readText(f, function (txt) {
        if (!txt) { toast('文件读取失败，请另存为 CSV 后重试', '⚠️'); return; }
        if (fileMode === 'seats') upSeats(txt); else if (fileMode === 'score') upScore(txt);
      });
    });
    $$('.mk-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var mk = b.dataset.mk;
        if (mk === 'cmk') { cmkModal(); return; }
        mkMode = (mkMode === mk) ? null : mk;
        $$('.mk-btn').forEach(function (x) { x.classList.remove('active'); });
        if (mkMode) b.classList.add('active');
        if (mkMode === 'grp') { renderGrpPick(); toast('分组模式：先选小组，再点座位把学生分入（再点同座位退出）', '👥'); }
        else if (mkMode === 'mouse') toast('🖱 鼠标模式：每个座位上直接点 ✍/🌟/📈 即可打标，无需反复切换模式', '🖱');
        else toast(mkMode ? (mkMode === 'off' ? '取消标记模式：点座位清除其今日标记' : '标记模式：点座位即可打标（再点按钮退出）') : '已退出标记模式', '🖱');
        renderSeats();
      });
    });
    $('#stuMove').addEventListener('click', seatMoveModal);
    $('#stuPrint').addEventListener('click', stuPrint);

    /* 学习小组：增删改名 / 加减分 / 导出 */
    var bar = $('#grpBar');
    if (bar && !bar.dataset.bound) {
      bar.dataset.bound = '1';
      bar.addEventListener('click', function (ev) {
        var mc = mutCur(), c = mc.c;
        ensureGroups(c);
        var ren = ev.target.closest('[data-gren]');
        var del = ev.target.closest('[data-gdel]');
        var sc = ev.target.closest('[data-gs]');
        if (ren) {
          var g1 = grpById(c, ren.dataset.gren);
          if (!g1) return;
          promptModal('重命名小组', '新的小组名称（当前：' + g1.name + '）', function (v) {
            g1.name = v; save(mc.d); renderGroups(); renderSeats(); toast('已改名为「' + v + '」', '✅');
          });
        } else if (del) {
          var g2 = grpById(c, del.dataset.gdel);
          if (!g2) return;
          var memN = grpMembers(c, g2.id).length;
          confirmModal('删除小组', '确定删除「' + g2.name + '」？组内 ' + memN + ' 名成员将变为未分组，该组加分扣分记录一并清除。', function () {
            c.groups = c.groups.filter(function (x) { return x.id !== g2.id; });
            Object.keys(c.gmap).forEach(function (k) { if (c.gmap[k] === g2.id) delete c.gmap[k]; });
            delete c.glog[g2.id];
            if (grpSel === g2.id) grpSel = null;
            save(mc.d); renderGroups(); renderSeats(); toast('小组「' + g2.name + '」已删除', '🗑');
          });
        } else if (sc) {
          var g3 = grpById(c, sc.dataset.gid);
          var v = +sc.dataset.gs;
          if (!g3) return;
          var arr = c.glog[g3.id] || (c.glog[g3.id] = []);
          arr.push({ d: ymd(), v: v });
          save(mc.d);
          renderGroups();
          toast(g3.name + (v > 0 ? ' ＋1 加分 🎉' : ' −1 扣分'), v > 0 ? '⬆' : '⬇');
        }
      });
    }
    $('#grpNew').addEventListener('click', function () {
      var mc = mutCur(), c = mc.c;
      ensureGroups(c);
      promptModal('新增小组', '输入小组名称，如：第5组 / 青云组', function (v) {
        c.groups.push({ id: 'g' + Date.now().toString(36) + Math.floor(Math.random() * 999).toString(36), name: v, color: nextColor(c) });
        save(mc.d); renderGroups(); renderSeats(); toast('小组「' + v + '」已创建', '✅');
      });
    });
    $('#grpExport').addEventListener('click', function () {
      var c = cur();
      ensureGroups(c);
      var rows = [['小组', '组色', '成员数', '成员名单', '总分', '今日得分', '记录条数']];
      c.groups.forEach(function (g) {
        var st = grpStats(c, g.id);
        rows.push([g.name, g.color, grpMembers(c, g.id).length, grpMembers(c, g.id).join('、'), st.total, st.today, st.n]);
      });
      downloadCSV('学习小组统计-' + c.name + '-' + ymd() + '.csv', rows);
      toast('小组统计已导出', '📊');
    });
  }

  /* ---------------- 打印座位表 ---------------- */
  function stuPrint() {
    var c = cur();
    var now = new Date();
    var dateCN = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日';
    /* 老师视角：前排在下 */
    var R = Math.ceil(c.seats.length / COLS);
    var cells = '';
    for (var rr = R - 1; rr >= 0; rr--) {
      for (var cc = 0; cc < COLS; cc++) {
        var i = rr * COLS + cc;
        if (i >= c.seats.length) { cells += '<div class="pcell empty"></div>'; continue; }
        var s = c.seats[i];
        var key = sidKey(c, s);
        var g = s.name ? grpOf(c, key) : null;
        var cms = s.name ? cmkToday(c, key) : [];
        var st = g ? 'border-top:4px solid ' + g.color + ';' : '';
        var dots = cms.map(function (m) { return '<i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + m.color + ';margin-left:3px;"></i>'; }).join('');
        cells += '<div class="pcell" style="' + st + '">' +
          (g ? '<span class="pnum" style="background:' + g.color + ';">' + (c.groups.indexOf(g) + 1) + '</span>' : '') +
          '<b>' + esc(s.name || '空位') + (dots ? ' ' + dots : '') + '</b>' +
          (s.sid ? '<small>' + esc(s.sid) + '</small>' : '') +
          '<em>' + (i + 1) + '号</em></div>';
      }
    }
    var legend = (c.groups || []).length
      ? '<p class="pleg">' + c.groups.map(function (g) { return '<span><i style="background:' + g.color + ';"></i>' + esc(g.name) + '</span>'; }).join('') + '</p>' : '';
    var doc = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>' + esc(c.name) + ' · 座位表</title><style>' +
      'body{font-family:"Microsoft YaHei",sans-serif;margin:0;padding:12px 16px;color:#22374a;}' +
      'h1{font-size:17px;text-align:center;margin:0 0 2px;letter-spacing:2px;}' +
      '.date{text-align:center;font-size:10.5px;color:#7b96ad;margin-bottom:8px;}' +
      '.grid{display:grid;grid-template-columns:repeat(' + COLS + ',1fr);gap:4px;}' +
      '.pcell{position:relative;border:1px solid #b8cfdf;border-radius:6px;padding:4px 3px;text-align:center;min-height:30px;page-break-inside:avoid;line-height:1.15;}' +
      '.pcell.empty{border-style:dashed;background:repeating-linear-gradient(135deg,#f5f8fb 0 6px,#eef3f8 6px 12px);}' +
      '.pcell b{font-size:11.5px;display:block;line-height:1.2;}' +
      '.pcell small{font-size:8px;color:#8ba3b5;display:block;}' +
      '.pcell em{position:absolute;right:3px;bottom:2px;font-style:normal;font-size:7px;color:#b6c8d6;}' +
      '.pnum{position:absolute;left:3px;top:2px;font-size:8px;color:#fff;padding:0 3px;border-radius:99px;}' +
      '.podium{margin:6px auto 0;width:150px;text-align:center;border:1.5px solid #22374a;border-radius:6px;padding:3px 0;font-size:11px;font-weight:700;letter-spacing:4px;}' +
      '.pleg{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;font-size:9px;color:#42586c;margin-top:5px;}' +
      '.pleg i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:3px;}' +
      '@page{size:A4 landscape;margin:6mm;}' +
      '@media print{html,body{width:100%;height:auto;}body{padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}.grid{gap:3px;}.pcell{min-height:24px;padding:2px;}.pcell b{font-size:10px;}.podium{margin-top:4px;padding:2px 0;}.pleg{margin-top:3px;}}' +
      '</style></head><body>' +
      '<h1>' + esc(c.name) + ' · 座位表</h1><div class="date">' + dateCN + ' · 共 ' + c.seats.filter(function (x) { return x.name; }).length + ' 名学生 · 老师视角（讲台在下方）</div>' +
      '<div class="grid">' + cells + '</div>' +
      '<div class="podium">讲 台</div>' + legend +
      '</body></html>';
    var w = window.open('', '_blank');
    if (!w) { toast('浏览器拦截了打印窗口，请允许弹出窗口后重试', '⚠️'); return; }
    w.document.write(doc);
    w.document.close();
    w.focus();
    setTimeout(function () { w.print(); }, 400);
    toast('打印窗口已打开（含组色与今日标记颜色）', '🖨');
  }

  /* ---------------- 学习大厅便签（v1.9.17 合并到统一接口） ----------------
     页面只剩 #teacherNotes 一块便签，渲染统一由 HOME_NOTES.render() 负责，
     本模块在打标 / 切班 / 进大厅时只需转调，不再单独生成第二块便签。 */
  function renderNotes() {
    if (window.HOME_NOTES && HOME_NOTES.render) HOME_NOTES.render();
  }

  /* ---------------- 导航位置（上方 / 左侧） ---------------- */
  function navSideInit() {
    var btn = $('#btnNavSide');
    function apply(left, persist) {
      document.body.classList.toggle('nav-left', left);
      if (persist) localStorage.setItem('yuwen_nav_side', left ? 'left' : 'top');
      if (btn) btn.title = left ? '导航在左侧 · 点击切换回上方' : '导航在上方 · 点击切换到左侧';
    }
    apply(localStorage.getItem('yuwen_nav_side') === 'left', false);
    if (btn) btn.addEventListener('click', function () {
      var left = !document.body.classList.contains('nav-left');
      apply(left, true);
    });
  }

  /* 主体班级切换：班级下拉 / 座位 / 联动状态 / 大厅便签同步重绘 */
  window.addEventListener('yuwen:class-change', function () {
    try { closeStuQuick(); } catch (e) { }
    setTimeout(function () {
      try { render(); } catch (e) { }
      try { renderNotes(); } catch (e) { }
    }, 50);
  });

  /* ---------------- 注册 ---------------- */
  if (A.renderers) A.renderers.stu = function () { bind(); render(); };
  /* 导航位置 + 学习大厅便签：模块加载即生效（不依赖进入学生管理） */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      navSideInit();
      var R = A.renderers;
      if (R.home) { var h3 = R.home; R.home = function () { h3(); renderNotes(); }; }
      renderNotes();
    });
  } else {
    navSideInit();
    var _R = A.renderers;
    if (_R.home) { var _h = _R.home; _R.home = function () { _h(); renderNotes(); }; }
    renderNotes();
  }
  window.stuMgmt = { tplSeats: tplSeats, tplScore: tplScore, upSeats: upSeats, upScore: upScore, db: db, cur: cur, render: render, stuPrint: stuPrint };
})();
