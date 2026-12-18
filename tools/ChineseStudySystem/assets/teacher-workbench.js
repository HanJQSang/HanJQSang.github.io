/* ============================================================
   教师管理系统 · 内嵌于「学生管理」板块
   参考「教师班主任工作台 v4.0」白色科技感：侧栏 + 面板 + 卡片 + 右栏
   数据全部保存在本机 localStorage: yuwen_tw_v1
   班级与学生名单自动读取学生管理板块: yuwen_stu_v1
   ============================================================ */
(function () {
  'use strict';
  var A = window.APP || {};
  if (!A) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = A.esc || function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var KEY = 'yuwen_tw_v1';
  var TABKEY = 'yuwen_tw_tab';
  var PROFILEKEY = 'yuwen_stu_profile_v1';
  var WK = ['日', '一', '二', '三', '四', '五', '六'];
  var PALETTE = ['#2f7ff0', '#1d9a57', '#f08a1e', '#8e6bd1', '#e0552a', '#0ea5a4', '#c9a227', '#d15c9e'];
  var KINDS = ['正课', '自习', '教研', '值班', '活动'];
  var HWKIND = ['书面作业', '练习册', '预习', '订正', '背诵', '试卷'];
  var PSTATUS = ['未开始', '进行中', '已完成'];
  var DEF_PERIODS = [
    { id: 'p1', name: '第1节', start: '07:30', end: '08:15' },
    { id: 'p2', name: '第2节', start: '08:25', end: '09:10' },
    { id: 'p3', name: '第3节', start: '09:20', end: '10:05' },
    { id: 'p4', name: '第4节', start: '10:25', end: '11:10' },
    { id: 'p5', name: '第5节', start: '11:20', end: '12:05' },
    { id: 'p6', name: '第6节', start: '14:30', end: '15:15' },
    { id: 'p7', name: '第7节', start: '15:25', end: '16:10' },
    { id: 'p8', name: '第8节', start: '16:20', end: '17:05' }
  ];
  var PAGES = [
    { k: 'home', n: '工作台概览', i: '⌂' },
    { k: 'students', n: '学生画像', i: '◉' },
    { k: 'timetable', n: '我的课表', i: '▦' },
    { k: 'progress', n: '教学进度', i: '⚑' },
    { k: 'homework', n: '作业管理', i: '▤' },
    { k: 'scores', n: '成绩管理', i: '◈' },
    { k: 'todos', n: '待办清单', i: '✓' },
    { k: 'profile', n: '教师档案与设置', i: '⚙' }
  ];

  var state = { page: 'home', cls: '', exam: '', scoreCls: '', ttView: 'mine', ttCls: '', hwFilter: '', pgFilter: '', todoFilter: '' };
  var AUTHKEY = 'yuwen_tw_auth_v1';
  var SESSKEY = 'yuwen_tw_session_v1';
  /* 本机重置口令：忘记密码且未设密保时可用（见使用说明） */
  var RESET_CODE = 'YUWEN-RESET-2026';

  /* ---------------- 基础工具 ---------------- */
  function hashPwd(s) {
    var h = 5381; s = String(s || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(36);
  }
  function hasPwd() { var a = LS(AUTHKEY); return !!(a && a.hash); }
  function authed() { try { return sessionStorage.getItem(SESSKEY) === '1'; } catch (e) { return false; } }
  function loginOK() { return hasPwd() && authed(); }
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function md(s) { var p = String(s || '').split('-'); return p.length === 3 ? (+p[1]) + '月' + (+p[2]) + '日' : (s || '—'); }
  function nowTs() { return Date.now(); }
  function toast(msg) {
    var t = $('.tw-toast');
    if (!t) { t = document.createElement('div'); t.className = 'tw-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }
  function fv(root, id) { var el = root && root.querySelector('#' + id); return el ? String(el.value || '').trim() : ''; }
  function selOpts(list, cur, valKey, labKey) {
    return list.map(function (x) {
      var v = valKey ? x[valKey] : x, l = labKey ? x[labKey] : x;
      return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadText(name, text, mime) {
    var blob = new Blob(['\ufeff' + text], { type: mime || 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function parseCSVText(txt) {
    txt = String(txt || '').replace(/^\ufeff/, '');
    var rows = [], row = [], cur = '', quote = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (quote) {
        if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else quote = false; }
        else cur += c;
      } else if (c === '"') quote = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c === '\r') { }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function readCsvFile(file, cb) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var buf = r.result, txt = '';
      try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
      catch (e) { try { txt = new TextDecoder('gbk').decode(buf); } catch (e2) { txt = new TextDecoder('utf-8').decode(buf); } }
      cb(txt);
    };
    r.readAsArrayBuffer(file);
  }

  /* ---------------- 数据层 ---------------- */
  function defaults() {
    return {
      profile: { name: '杨一帆', school: '东莞市第七高级中学', subject: '语文', title: '', years: '', phone: '', motto: '一切为了学生快乐成长' },
      classes: [], /* 班级一律来自「班级学生管理」，不再内置演示班级，避免两处名单不一致 */
      meta: {}, tt: {}, progress: [], homework: [], exams: [], todos: [], certs: [],
      periods: DEF_PERIODS.map(function (p) { return Object.assign({}, p); }), days: 5, seeded: true
    };
  }
  function db() {
    var d = LS(KEY);
    if (!d || typeof d !== 'object') d = defaults();
    var def = defaults();
    Object.keys(def).forEach(function (k) { if (d[k] === undefined) d[k] = def[k]; });
    if (!d.profile) d.profile = def.profile;
    if (!Array.isArray(d.classes)) d.classes = [];
    if (!d.meta) d.meta = {};
    if (!d.tt) d.tt = {};
    ['progress', 'homework', 'exams', 'todos', 'certs'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    d.homework.forEach(function (x) { if (!Array.isArray(x.missing)) x.missing = []; });
    d.exams.forEach(function (e) { if (!e.scores || typeof e.scores !== 'object') e.scores = {}; });
    if (!Array.isArray(d.periods) || !d.periods.length) d.periods = def.periods;
    return d;
  }
  function save(d) { LS(KEY, d || db()); }
  function stuClasses() { try { var s = LS('yuwen_stu_v1'); return (s && Array.isArray(s.classes)) ? s.classes : []; } catch (e) { return []; } }
  var DEMO_CLS = { tw24: 1, tw26: 1, tw326: 1 };
  function isDemoOrphan(d, c) {
    if (!DEMO_CLS[c.id]) return false;
    var m = (d.meta || {})[c.id] || {};
    if (m.head || m.color || m.n) return false;
    var used = Object.keys(d.tt || {}).some(function (k) { return (d.tt[k] || {}).cid === c.id; });
    ['progress', 'homework', 'exams', 'certs'].forEach(function (key) {
      if (used) return;
      used = (d[key] || []).some(function (x) { return x && (x.cid === c.id || x.cls === c.id); });
    });
    return !used;
  }
  function classes() {
    var d = db(), out = [], sc = stuClasses();
    sc.forEach(function (c) {
      if (!c || !c.id) return;
      var n = (c.seats || []).filter(function (s) { return s && s.name; }).length;
      out.push({ id: c.id, name: c.name || '未命名班级', src: 'stu', n: n });
    });
    (d.classes || []).forEach(function (c) {
      if (!c || !c.id) return;
      /* 旧版本遗留的演示班级（无学生、无任何业务数据）不再显示，保证与班级学生管理同步 */
      if (isDemoOrphan(d, c)) return;
      var hit = out.filter(function (x) { return x.id === c.id || x.name === c.name; })[0];
      if (hit) hit.src = 'both';
      else out.push({ id: c.id, name: c.name, src: 'tw', n: 0 });
    });
    out.forEach(function (c) {
      var m = d.meta[c.id] || {};
      c.head = !!m.head; c.color = m.color || PALETTE[out.indexOf(c) % PALETTE.length];
    });
    return out;
  }
  function clsById(id) { return classes().filter(function (c) { return c.id === id; })[0] || null; }
  function clsName(id) { var c = clsById(id); return c ? c.name : '—'; }
  function clsColor(id) { var c = clsById(id); return c ? c.color : '#c9cdd2'; }
  function studentsOf(cid) {
    var c = clsById(cid); if (!c) return [];
    if (c.src === 'tw') return [];
    var sc = stuClasses().filter(function (x) { return x.id === cid; })[0];
    if (!sc) return [];
    return (sc.seats || []).filter(function (s) { return s && s.name; }).map(function (s, i) {
      return { key: 'S' + (s.sid || s.name), name: s.name, sid: s.sid || String(i + 1) };
    });
  }
  function stuKey(st) { return 'S' + (st.sid || st.name); }
  function curCls() {
    var cs = classes();
    if (!cs.length) return '';
    var mid = mainClassId();
    if (mid && cs.some(function (c) { return c.id === mid; })) return mid;
    if (state.cls && cs.some(function (c) { return c.id === state.cls; })) return state.cls;
    return cs[0].id;
  }
  /* 成绩管理 · 按班级查找考试（只列有考试记录的班级） */
  function scoreClasses(d) {
    var all = classes(), used = {};
    (d.exams || []).forEach(function (e) { if (e.cid) used[e.cid] = 1; });
    var hit = all.filter(function (c) { return used[c.id]; });
    return hit.length ? hit : all;
  }
  function scoreCls(d) {
    var cs = scoreClasses(d || db());
    if (state.scoreCls && cs.some(function (c) { return c.id === state.scoreCls; })) return state.scoreCls;
    /* 未手动指定班级时，跟随全局主体班级，避免切班后成绩管理仍停在旧班 */
    var mid = mainClassId();
    if (mid && cs.some(function (c) { return c.id === mid; })) return mid;
    return cs.length ? cs[0].id : '';
  }
  function examCount(d, cid) { return (d.exams || []).filter(function (e) { return e.cid === cid; }).length; }

  function weeklyCount(cid) {
    var d = db(), n = 0;
    Object.keys(d.tt).forEach(function (k) {
      var s = d.tt[k], p = String(k).split('|');
      if (s && s.cid === cid && (+p[0]) <= d.days && s.kind === '正课') n++;
    });
    return n;
  }

  /* ---------------- 弹窗 ---------------- */
  function closeModal() { var m = $('.tw-mask'); if (m) m.remove(); }
  function modal(o) {
    closeModal();
    var acts = o.actions || [];
    var mask = document.createElement('div'); mask.className = 'tw-mask';
    mask.innerHTML = '<div class="tw-dialog' + (o.wide ? ' wide' : '') + '" role="dialog">' +
      '<div class="tw-dh"><b>' + esc(o.title || '') + '</b><span class="x" data-tw-close="1">×</span></div>' +
      '<div class="tw-db">' + (o.html || '') + '</div>' +
      '<div class="tw-df">' + acts.map(function (a, i) {
        return '<button class="tw-btn ' + (a.cls || 'light') + '" data-tw-act="' + i + '">' + esc(a.label) + '</button>';
      }).join('') + '</div></div>';
    document.body.appendChild(mask);
    if (o.mount) o.mount(mask);
    mask.addEventListener('click', function (e) { if (e.target === mask) closeModal(); });
    $('[data-tw-close]', mask).addEventListener('click', closeModal);
    acts.forEach(function (a, i) {
      $('[data-tw-act="' + i + '"]', mask).addEventListener('click', function () {
        var ok = a.fn ? a.fn(mask) : true;
        if (ok !== false && !a.keep) closeModal();
      });
    });
    var f = $('[autofocus]', mask) || $('.tw-inp', mask);
    if (f) setTimeout(function () { try { f.focus(); } catch (e) { } }, 30);
    return mask;
  }
  function confirmBox(title, msg, onOk, danger) {
    modal({
      title: title, html: '<p style="margin:6px 0 10px;color:#5c6570;line-height:1.75">' + msg + '</p>',
      actions: [
        { label: '取消', cls: 'light' },
        { label: '确定', cls: danger ? 'red' : 'dark', fn: onOk }
      ]
    });
  }

  /* ---------------- 登录门禁 ---------------- */
  function renderGate() {
    var pane = $('#stuPaneTeacher'); if (!pane) return;
    var first = !hasPwd();
    pane.innerHTML = '<div class="tw-gate"><div class="tw-gate-card">' +
      '<div class="tw-gate-mark">教</div>' +
      '<h2>' + (first ? '首次使用 · 设置密码' : '教师管理系统') + '</h2>' +
      '<p>' + (first ? '设置一个密码，以后进入教师工作台需先登录。数据仍只保存在本机。' : '请输入密码登录教师工作台。') + '</p>' +
      '<div class="tw-field"><label>密码</label><input class="tw-inp" type="password" id="gatePwd" autocomplete="current-password" placeholder="请输入密码"></div>' +
      (first ? '<div class="tw-field"><label>确认密码</label><input class="tw-inp" type="password" id="gatePwd2" placeholder="再输入一次"></div>' +
        '<div class="tw-field"><label>密保问题（找回密码用，可留空）</label><input class="tw-inp" type="text" id="gateQ" placeholder="例如：我的学校简称"></div>' +
        '<div class="tw-field"><label>密保答案（若填了问题请务必记住）</label><input class="tw-inp" type="text" id="gateA" placeholder="密保答案"></div>' : '') +
      '<button class="tw-btn dark" style="width:100%;" data-tw-act="gate-submit">' + (first ? '设置并进入' : '登录') + '</button>' +
      (first ? '' : '<button class="tw-btn ghost" style="width:100%;margin-top:8px;" data-tw-act="forgot-pwd">忘记密码？</button>') +
      '<div class="tw-gate-foot">本地密码校验 · 不上传任何信息</div>' +
      '</div></div>';
    var input = $('#gatePwd'); if (input) setTimeout(function () { input.focus(); }, 50);
  }

  /* ---------------- 外壳与导航 ---------------- */
  function render() {
    var pane = $('#stuPaneTeacher'); if (!pane) return;
    if (!loginOK()) { renderGate(); return; }
    if (window.HEAD_CORE && HEAD_CORE.mode() === 'head' && window.HEAD_WB) { window.HEAD_WB.render(pane); return; }
    var counts = { todos: db().todos.filter(function (t) { return !t.done; }).length };
    pane.innerHTML = '<div class="tw-app">' +
      '<aside class="tw-side">' +
        '<div class="tw-brand"><span class="mk">教</span><div><b>教师管理系统</b><small>TEACHER WORKBENCH</small></div></div>' +
        modeSwitcher() +
        mainClassPicker() +
        '<div class="tw-navlab">教学工作台</div>' +
        '<nav class="tw-nav">' + PAGES.slice(0, 6).map(function (p) { return navBtn(p); }).join('') + '</nav>' +
        '<div class="tw-navlab">个人事务</div>' +
        '<nav class="tw-nav">' + PAGES.slice(6).map(function (p) {
          return navBtn(p, p.k === 'todos' ? counts.todos : 0);
        }).join('') + '</nav>' +
        '<div class="tw-side-foot">数据仅保存在本机<br>主体班级与「班级学生管理」实时联动</div>' +
      '</aside>' +
      '<div class="tw-main"><div id="twBody"></div></div>' +
      '</div>';
    page();
  }
  function navBtn(p, cnt) {
    return '<button type="button" data-tw-go="' + p.k + '"' + (state.page === p.k ? ' class="on"' : '') + '>' +
      '<span class="ic">' + p.i + '</span><span>' + p.n + '</span>' +
      (cnt ? '<span class="cnt">' + cnt + '</span>' : '') + '</button>';
  }
  /* 主体班级：设在教师管理系统内，切换后全站（大厅座位/后台/闯关/提问/成绩）联动 */
  function mainClassId() {
    try { if (window.CLASS_CTX) { var c = CLASS_CTX.current(); if (c && c.clsId) return c.clsId; } } catch (e) { }
    return '';
  }
  function mainClassPicker() {
    var cs = classes(), mid = mainClassId();
    if (!mid || !cs.some(function (c) { return c.id === mid; })) mid = cs.length ? cs[0].id : '';
    var cur = cs.filter(function (c) { return c.id === mid; })[0];
    return '<div class="tw-maincls">' +
      '<div class="tw-maincls-t"><span>主体班级</span><em>' + (cur ? cur.n + ' 人' : '全站联动') + '</em></div>' +
      '<select class="tw-maincls-sel" data-tw-maincls="1" aria-label="选择主体班级" title="选择主体班级">' +
      (cs.length ? cs.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === mid ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') : '<option value="">暂无班级</option>') +
      '</select>' +
      '<div class="tw-maincls-hint">切换后主页、后台、闯关与点名同步更新</div>' +
      '</div>';
  }
  /* 模式切换器：科任 / 班主任共用同一处外壳，切换只换内部菜单与数据口径 */
  function modeSwitcher() {
    var m = window.HEAD_CORE ? HEAD_CORE.mode() : 'subject';
    var id = m === 'head'
      ? (window.HEAD_CORE ? HEAD_CORE.clsName(HEAD_CORE.headClass()) : '班主任')
      : ((db().profile && db().profile.subject) || '语文');
    return '<div class="tw-modesw">' +
      '<div class="tw-modesw-b">' +
      '<button type="button" data-tw-mode="subject"' + (m === 'subject' ? ' class="on"' : '') + '>科任老师</button>' +
      '<button type="button" data-tw-mode="head"' + (m === 'head' ? ' class="on"' : '') + '>班主任</button>' +
      '</div><div class="tw-modesw-id">' + esc(id) + ' · ' + (m === 'head' ? '班主任' : '科任') + '</div>' +
      '</div>';
  }
  function go(k) {
    if (!PAGES.some(function (p) { return p.k === k; })) return;
    state.page = k; render();
    try { $('#view-stu').scrollTop = 0; window.scrollTo(0, 0); } catch (e) { }
  }
  function page() {
    var body = $('#twBody'); if (!body) return;
    var fn = {
      home: pageHome, students: pageStudents, timetable: pageTimetable, progress: pageProgress,
      homework: pageHomework, scores: pageScores, todos: pageTodos, profile: pageProfile
    }[state.page] || pageHome;
    body.innerHTML = fn();
  }
  function rerender() { render(); }
  function head(title, desc, actions) {
    /* 每页统一展示当前主体班级，明确本页数据的统计口径 */
    var ctxTag = '';
    try {
      if (window.CLASS_CTX) {
        var cc = CLASS_CTX.current();
        if (cc && cc.clsName) ctxTag = '<span class="tw-head-cls" title="主体班级：' + esc(cc.clsName) + '">' + esc(cc.grade) + ' · ' + esc(cc.clsName) + '</span>';
      }
    } catch (e) { }
    return '<div class="tw-pagehead"><div class="tw-head-txt"><h2>' + esc(title) + '</h2><div class="d">' + ctxTag + esc(desc) + '</div></div>' +
      (actions ? '<div class="tw-head-acts">' + actions + '</div>' : '') + '</div>';
  }

  /* ---------------- 学生画像 ---------------- */
  function pageStudents() {
    if (window.STU_PROFILE && STU_PROFILE.html) return STU_PROFILE.html();
    return '<div class="tw-panel"><div class="tw-empty">学生画像模块未加载</div></div>';
  }
  /* 供学生画像模块复用的弹窗与重绘接口 */
  window.TW_RERENDER = function () { rerender(); };
  window.TW_MODAL = {
    custom: modal,
    open: function (o) {
      modal({
        title: o.title, html: o.html,
        actions: [
          { label: '取消' },
          { label: '保存', cls: 'dark', fn: function (m) { if (o.onOk) o.onOk(m); } }
        ]
      });
    }
  };

  /* ---------------- 概览 ---------------- */
  function pageHome() {
    var d = db(), cs = classes();
    /* 概览统计口径统一为「当前主体班级」，全局合计仅作为对照说明 */
    var mid = mainClassId() || curCls();
    var mCls = clsById(mid) || cs[0] || null;
    var mId = mCls ? mCls.id : '';
    var mStu = mCls ? (mCls.n || 0) : 0;
    var mWeek = mId ? weeklyCount(mId) : 0;
    var mExam = mId ? examCount(d, mId) : 0;
    var stuN = cs.reduce(function (a, c) { return a + c.n; }, 0);
    var open = d.todos.filter(function (t) { return !t.done; }).length;
    var day = new Date().getDay();
    var todayList = [];
    if (day >= 1 && day <= d.days) {
      d.periods.forEach(function (p) {
        var s = d.tt[day + '|' + p.id];
        if (s && s.cid && (!mId || s.cid === mId)) todayList.push({ p: p, s: s });
      });
    }
    var hwSoon = d.homework.slice().sort(function (a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : 1; })
      .filter(function (h) { return h.status !== '已批改' && (!mId || h.cid === mId); }).slice(0, 5);
    var pgRecent = d.progress.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); })
      .filter(function (x) { return !mId || x.cid === mId; }).slice(0, 5);

    var h = head('教师工作台 · 概览', ymd() + ' 星期' + WK[day] + ' · 教学事务一屏总览',
      '<button class="tw-btn light" data-tw-act="sync-class">同步班级</button>' +
      '<button class="tw-btn dark" data-tw-go="todos">记一笔待办</button>');

    h += '<div class="tw-kpis">' +
      kpi('本班学生', mStu, '人', '共 ' + stuN + ' 人 · ' + cs.length + ' 个班') +
      kpi('本班周课时', mWeek, '节', '按当前课表统计') +
      kpi('本班考试', mExam, '场', '语文成绩记录') +
      kpi('待办未完成', open, '项', open ? '记得处理哦' : '已全部完成') +
      '</div>';

    h += '<div class="tw-main-grid"><div>' +
      '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">今日课程</b><span class="tw-tag ' + (todayList.length ? 'blue' : 'gray') + '">' + (todayList.length ? todayList.length + ' 节' : '周末 / 无课') + '</span><span class="grow"></span><button class="tw-btn ghost xs" data-tw-go="timetable">查看课表</button></div>' +
      (todayList.length ? todayList.map(function (x) {
        return '<div class="row" style="padding:8px 2px;border-bottom:1px solid #f3f4f5;">' +
          '<span class="tw-tag gray">' + esc(x.p.name) + '</span><span class="tw-dot" style="background:' + clsColor(x.s.cid) + '"></span>' +
          '<b style="min-width:92px;">' + esc(clsName(x.s.cid)) + '</b>' +
          '<span class="sub" style="font-size:12.5px;">' + esc(x.p.start) + '–' + esc(x.p.end) + '</span>' +
          '<span class="grow muted" style="font-size:12px;">' + esc(x.s.note || x.s.kind || '') + '</span></div>';
      }).join('') : '<div class="tw-empty">今天没有排课。点「查看课表」安排课程。</div>') + '</div>' +

      '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">近期作业</b><span class="grow"></span><button class="tw-btn ghost xs" data-tw-go="homework">全部作业</button></div>' +
      (hwSoon.length ? '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th>作业</th><th>班级</th><th>截止</th><th>提交</th><th>状态</th></tr></thead><tbody>' +
        hwSoon.map(function (x) {
          return '<tr><td><b>' + esc(x.title) + '</b></td><td>' + esc(clsName(x.cid)) + '</td><td>' + esc(md(x.due)) + '</td>' +
            '<td class="num">' + (x.done || 0) + '/' + (x.total || 0) + '</td><td>' + hwTag(x) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="tw-empty">还没有作业记录</div>') + '</div>' +

      '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">教学进度</b><span class="grow"></span><button class="tw-btn ghost xs" data-tw-go="progress">全部进度</button></div>' +
      (pgRecent.length ? pgRecent.map(function (x) {
        return '<div class="row" style="padding:7px 2px;border-bottom:1px solid #f3f4f5;">' +
          '<span class="tw-dot" style="background:' + clsColor(x.cid) + '"></span><b>' + esc(x.title) + '</b>' +
          '<span class="muted" style="font-size:12px;">' + esc(clsName(x.cid)) + '</span><span class="grow"></span>' + pgTag(x.status) + '</div>';
      }).join('') : '<div class="tw-empty">还没有设置教学进度</div>') + '</div>' +
      '</div><div>' + profileCard() + todoCard() + quickCard() + '</div></div>';
    return h;
  }
  function kpi(k, v, unit, d) {
    return '<div class="tw-kpi"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '<small>' + esc(unit) + '</small></div><div class="d">' + esc(d) + '</div></div>';
  }
  function profileCard() {
    var p = db().profile;
    return '<div class="tw-profile"><div class="tw-ava">' + esc((p.name || '师').slice(0, 1)) + '</div>' +
      '<div class="grow"><div class="nm">' + esc(p.name) + '</div><div class="meta">' + esc(p.subject) + '教师 · ' + esc(p.school) + '</div></div>' +
      '<button class="tw-btn xs ghost" data-tw-act="edit-profile">编辑</button></div>';
  }
  function todoCard() {
    var d = db(), list = d.todos.slice().sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0); }).slice(0, 7);
    return '<div class="tw-panel"><div class="tw-rk"><b>待办清单</b><a data-tw-go="todos">全部</a></div>' +
      (list.length ? list.map(function (t) {
        return '<label class="tw-todo' + (t.done ? ' done' : '') + '"><input type="checkbox" data-tw-todo="' + t.id + '"' + (t.done ? ' checked' : '') + '><span>' + esc(t.text) + '</span></label>';
      }).join('') : '<div class="tw-empty" style="padding:14px;">暂无待办</div>') +
      '<div class="tw-todoadd"><input class="tw-inp" id="twQuickTodo" placeholder="添加待办，回车保存"><button class="tw-btn dark sm" data-tw-act="quick-todo">＋</button></div></div>';
  }
  function quickCard() {
    return '<div class="tw-panel"><div class="tw-rk"><b>快捷入口</b></div><div class="tw-quick">' +
      '<button data-tw-go="timetable">排课 / 调课</button><button data-tw-go="scores">录入成绩</button>' +
      '<button data-tw-go="homework">布置作业</button><button data-tw-go="progress">设置进度</button>' +
      '</div></div>';
  }

  /* ---------------- 课表 ---------------- */
  function pageTimetable() {
    var d = db(), cs = classes();
    var my = state.ttView === 'mine';
    /* 班级课表默认跟随主体班级，切班后即时刷新 */
    var ttCid = state.ttCls || mainClassId() || (cs[0] && cs[0].id) || '';
    var h = head('课表', '点击格子安排课程 · ' + (my ? '我的课表' : clsName(ttCid) + ' · 班级课表'),
      '<div class="tw-seg"><button data-tw-ttview="mine"' + (my ? ' class="on"' : '') + '>我的课表</button>' +
      '<button data-tw-ttview="class"' + (!my ? ' class="on"' : '') + '>班级课表</button></div>' +
      (!my ? '<select class="tw-sel" style="width:auto;height:34px;" data-tw-chg="ttCls">' + selOpts(cs, ttCid, 'id', 'name') + '</select>' : '') +
      '<button class="tw-btn light" data-tw-act="tt-clear">清空课表</button>');

    if (!cs.length) return h + '<div class="tw-panel"><div class="tw-empty">还没有班级，请先到「教师档案与设置」添加班级。</div></div>';

    h += '<div class="tw-main-grid"><div><div class="tw-panel">' +
      '<table class="tw-tt"><thead><tr><th class="pc">时间</th>' +
      Array.apply(null, { length: d.days }).map(function (_, i) {
        var dt = new Date(); dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7) + i);
        return '<th>周' + WK[i + 1] + '<small>' + md(ymd(dt)) + '</small></th>';
      }).join('') + '</tr></thead><tbody>';
    d.periods.forEach(function (p) {
      h += '<tr><th>' + esc(p.name) + '<small>' + esc(p.start) + '–' + esc(p.end) + '</small></th>';
      for (var i = 1; i <= d.days; i++) {
        var s = d.tt[i + '|' + p.id];
        var show = s && s.cid && (my || s.cid === ttCid);
        h += '<td data-tw-cell="' + i + '|' + p.id + '"><div class="tw-slot' + (show ? '' : ' empty') + '"' +
          (show ? ' style="border-left-color:' + clsColor(s.cid) + ';background:' + clsColor(s.cid) + '12"' : '') + '>' +
          '<b>' + (show ? esc(clsName(s.cid)) : '＋ 添加') + '</b>' +
          '<span>' + (show ? esc((s.kind && s.kind !== '正课' ? s.kind + ' · ' : '') + (s.note || '')) : esc(p.start)) + '</span></div></td>';
      }
      h += '</tr>';
    });
    h += '</tbody></table></div></div><div>' + ttStat() + '</div></div>';
    return h;
  }
  function ttStat() {
    var d = db(), cs = classes();
    var h = '<div class="tw-panel"><div class="tw-pt">课时统计</div><div class="tw-ps">每周固定正课节数</div>';
    if (!cs.length) h += '<div class="tw-empty">暂无班级</div>';
    else {
      h += '<div class="tw-tblwrap"><table class="tw-tbl tw-tbl-sm"><tbody>' + cs.map(function (c) {
        return '<tr><td><span class="tw-dot" style="background:' + c.color + '"></span>' + esc(c.name) + '</td><td class="r num"><b>' + weeklyCount(c.id) + '</b> 节</td></tr>';
      }).join('') + '<tr><td class="muted">合计</td><td class="r num"><b>' + cs.reduce(function (a, c) { return a + weeklyCount(c.id); }, 0) + '</b> 节</td></tr></tbody></table></div>';
    }
    h += '</div><div class="tw-panel"><div class="tw-pt">课表说明</div><p style="font-size:12.5px;color:#5c6570;line-height:1.8;margin:6px 0 0;">点任意格子填写课程；选择「空」可清除该节。班级课表视图可快速查看某个班的全部课程安排。</p></div>';
    return h;
  }
  function editSlot(key) {
    var d = db(), s = d.tt[key] || { cid: '', kind: '正课', note: '' };
    var cs = classes();
    var html = '<div class="tw-field"><label>安排班级 / 类型</label><select class="tw-sel" id="ttCid">' +
      '<option value=""' + (!s.cid ? ' selected' : '') + '>空（无课）</option>' +
      cs.map(function (c) { return '<option value="' + c.id + '"' + (s.cid === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      '<option value="__other"' + (s.cid === '__other' ? ' selected' : '') + '>教研 / 值班等事务</option></select></div>' +
      '<div class="tw-field"><label>课程类型</label><div class="tw-chips" id="ttKind">' + KINDS.map(function (k) {
        return '<button type="button" data-tw-kind="' + k + '" class="' + ((s.kind || '正课') === k ? 'on' : '') + '">' + k + '</button>';
      }).join('') + '</div></div>' +
      '<div class="tw-field"><label>备注（课题 / 地点）</label><input class="tw-inp" id="ttNote" value="' + esc(s.note || '') + '" placeholder="如：古诗文复习 · 阶梯教室"></div>';
    modal({
      title: '编排课程', html: html,
      actions: [
        { label: '取消', cls: 'light' },
        { label: '清空本节', cls: 'ghost', fn: function () { delete d.tt[key]; save(d); rerender(); toast('已清空'); } },
        { label: '保存', cls: 'dark', fn: function (m) {
          var cid = fv(m, 'ttCid'), kindEl = $('.tw-chips button.on', m);
          var kind = kindEl ? kindEl.getAttribute('data-tw-kind') : '正课';
          if (!cid) { delete d.tt[key]; }
          else d.tt[key] = { cid: cid === '__other' ? '' : cid, kind: kind, note: fv(m, 'ttNote'), other: cid === '__other' };
          save(d); rerender(); toast('课表已更新');
        } }
      ],
      mount: function (m) {
        $$('#ttKind button', m).forEach(function (b) {
          b.addEventListener('click', function () { $$('#ttKind button', m).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); });
        });
      }
    });
    if (modal._last) { /* noop */ }
  }

  /* ---------------- 教学进度 ---------------- */
  function pgTag(s) {
    var c = s === '已完成' ? 'green' : s === '进行中' ? 'blue' : 'gray';
    return '<span class="tw-tag ' + c + '">' + esc(s || '未开始') + '</span>';
  }
  function pageProgress() {
    var d = db(), cs = classes(), cid = state.pgFilter || curCls();
    var list = d.progress.filter(function (x) { return !cid || x.cid === cid; })
      .sort(function (a, b) { return (a.date || '9999') < (b.date || '9999') ? -1 : 1; });
    var h = head('教学进度', '按班级记录章节进度，点状态即可切换',
      '<select class="tw-sel" style="width:auto;height:34px;" data-tw-chg="pgFilter"><option value="">全部班级</option>' + selOpts(cs, cid, 'id', 'name') + '</select>' +
      '<button class="tw-btn dark" data-tw-act="pg-new">新增进度</button>');
    h += '<div class="tw-panel">' + (list.length ? '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th>章节 / 课题</th><th>班级</th><th>计划日期</th><th>状态</th><th>备注</th><th>操作</th></tr></thead><tbody>' +
      list.map(function (x) {
        return '<tr><td><b>' + esc(x.title) + '</b></td><td><span class="tw-dot" style="background:' + clsColor(x.cid) + '"></span>' + esc(clsName(x.cid)) + '</td>' +
          '<td>' + esc(md(x.date)) + '</td><td><span data-tw-pgstat="' + x.id + '" style="cursor:pointer;">' + pgTag(x.status) + '</span></td>' +
          '<td class="muted">' + esc(x.note || '—') + '</td><td><span class="ops"><button class="tw-btn xs ghost" data-tw-pgedit="' + x.id + '">编辑</button>' +
          '<button class="tw-btn xs ghost" data-tw-pgdel="' + x.id + '" style="color:#c23a2e;">删除</button></span></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="tw-empty">还没有进度记录。点「新增进度」开始规划教学。</div>') + '</div>';
    return h;
  }
  function progressForm(id) {
    var d = db(), x = d.progress.filter(function (p) { return p.id === id; })[0] || { cid: curCls(), status: '未开始', date: ymd() };
    var cs = classes();
    modal({
      title: id ? '编辑教学进度' : '新增教学进度',
      html: '<div class="tw-field"><label>章节 / 课题 <span style="color:#e5483b">*</span></label><input class="tw-inp" id="pgTitle" autofocus value="' + esc(x.title || '') + '" placeholder="如：必修上册 · 第三单元 古诗词鉴赏"></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>班级</label><select class="tw-sel" id="pgCid">' + selOpts(cs, x.cid, 'id', 'name') + '</select></div>' +
        '<div class="tw-field"><label>计划日期</label><input class="tw-inp" type="date" id="pgDate" value="' + esc(x.date || ymd()) + '"></div></div>' +
        '<div class="tw-field"><label>状态</label><div class="tw-chips" id="pgStatus">' + PSTATUS.map(function (s) {
          return '<button type="button" data-tw-pstatus="' + s + '" class="' + ((x.status || '未开始') === s ? 'on' : '') + '">' + s + '</button>';
        }).join('') + '</div></div>' +
        '<div class="tw-field"><label>备注</label><textarea class="tw-ta" id="pgNote" placeholder="教学目标、重难点、作业安排…">' + esc(x.note || '') + '</textarea></div>',
      actions: [{ label: '取消', cls: 'light' }, { label: '保存', cls: 'dark', fn: function (m) {
        var t = fv(m, 'pgTitle'); if (!t) { toast('请填写课题'); return false; }
        var st = $('.tw-chips button.on', m);
        var o = { id: x.id || uid('pg'), title: t, cid: fv(m, 'pgCid'), date: fv(m, 'pgDate'), status: st ? st.getAttribute('data-tw-pstatus') : '未开始', note: fv(m, 'pgNote'), ts: nowTs() };
        if (id) d.progress = d.progress.map(function (p) { return p.id === id ? o : p; });
        else d.progress.push(o);
        save(d); rerender(); toast('已保存');
      } }],
      mount: function (m) {
        $$('#pgStatus button', m).forEach(function (b) {
          b.addEventListener('click', function () { $$('#pgStatus button', m).forEach(function (y) { y.classList.remove('on'); }); b.classList.add('on'); });
        });
      }
    });
  }

  /* ---------------- 作业管理 ---------------- */
  function hwTag(x) {
    if (x.status === '已批改') return '<span class="tw-tag green">已批改</span>';
    if (x.due && x.due < ymd()) return '<span class="tw-tag red">已逾期</span>';
    return '<span class="tw-tag amber">进行中</span>';
  }
  function pageHomework() {
    var d = db(), cs = classes(), cid = state.hwFilter || curCls();
    var list = d.homework.filter(function (x) { return !cid || x.cid === cid; })
      .sort(function (a, b) { return (b.assign || '') < (a.assign || '') ? -1 : 1; });
    var undone = d.homework.filter(function (x) { return x.status !== '已批改'; }).length;
    var overdue = d.homework.filter(function (x) { return x.status !== '已批改' && x.due && x.due < ymd(); }).length;
    var h = head('作业管理', '布置 · 收交 · 批改，一键掌握各班作业情况',
      '<select class="tw-sel" style="width:auto;height:34px;" data-tw-chg="hwFilter"><option value="">全部班级</option>' + selOpts(cs, cid, 'id', 'name') + '</select>' +
      '<button class="tw-btn dark" data-tw-act="hw-new">布置作业</button>');
    h += '<div class="tw-kpis">' + kpi('进行中作业', undone, '项', '尚未批改') + kpi('逾期未批', overdue, '项', overdue ? '请尽快处理' : '一切正常') +
      kpi('累计作业', d.homework.length, '项', '全部记录') + kpi('任教班级', cs.length, '个', '可按班筛选') + '</div>';
    h += '<div class="tw-panel">' + (list.length ? '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th>作业内容</th><th>班级</th><th>类型</th><th>布置 / 截止</th><th>提交情况</th><th>缺交名单</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      list.map(function (x) {
        var pct = x.total ? Math.min(100, Math.round((x.done || 0) / x.total * 100)) : 0;
        var missNames = (x.missing || []).map(function (k) { return String(k).replace(/^S/, ''); });
        return '<tr><td><b>' + esc(x.title) + '</b>' + (x.note ? '<div class="muted" style="font-size:11.5px;">' + esc(x.note) + '</div>' : '') + '</td>' +
          '<td><span class="tw-dot" style="background:' + clsColor(x.cid) + '"></span>' + esc(clsName(x.cid)) + '</td><td><span class="tw-tag gray">' + esc(x.kind || '书面作业') + '</span></td>' +
          '<td>' + esc(md(x.assign)) + ' → ' + esc(md(x.due)) + '</td>' +
          '<td><div class="num" style="font-size:12.5px;">' + (x.done || 0) + ' / ' + (x.total || 0) + '</div><div class="tw-bar" style="width:88px;"><i style="width:' + pct + '%;background:' + (pct >= 90 ? '#1d9a57' : '#2f7ff0') + '"></i></div></td>' +
          '<td>' + (missNames.length ? '<span class="tw-tag red" title="' + esc(missNames.join('、')) + '">缺交 ' + missNames.length + ' 人</span><div class="muted" style="font-size:11px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(missNames.join('、')) + '</div>' : '<span class="muted">—</span>') + '</td>' +
          '<td>' + hwTag(x) + '</td><td><span class="ops">' +
          '<button class="tw-btn xs ghost" data-tw-hwdone="' + x.id + '">收交</button>' +
          '<button class="tw-btn xs ghost" data-tw-hwok="' + x.id + '">批完</button>' +
          '<button class="tw-btn xs ghost" data-tw-hwedit="' + x.id + '">编辑</button>' +
          '<button class="tw-btn xs ghost" data-tw-hwdel="' + x.id + '" style="color:#c23a2e;">删</button></span></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="tw-empty">还没有作业记录。点「布置作业」添加。</div>') + '</div>';
    return h;
  }
  function matchStudent(stus, q) {
    q = String(q || '').trim(); if (!q) return null;
    var clean = q.replace(/^S/i, '');
    var hit = stus.filter(function (s) { return s.sid === q || s.name === q || stuKey(s) === q || s.sid === clean; })[0];
    if (!hit && clean.length >= 2) {
      var fuzzy = stus.filter(function (s) { return s.name.indexOf(clean) >= 0 || s.sid.indexOf(clean) >= 0; });
      if (fuzzy.length === 1) hit = fuzzy[0];
    }
    return hit || null;
  }
  function missLabels(list) {
    return (list || []).map(function (x) { return typeof x === 'string' ? String(x).replace(/^S/, '') : (x.n || x.k || ''); });
  }
  function paintMissList(m, arr) {
    var box = $('#hwMissList', m); if (!box) return;
    box.innerHTML = arr.length ? arr.map(function (it, i) {
      var matched = !!it.k;
      return '<button type="button" class="tw-chips ' + (matched ? '' : '') + '" data-miss-i="' + i + '" title="点击移除" style="height:28px;padding:0 10px;border-radius:999px;background:' + (matched ? '#eaf2ff' : '#fdecea') + ';color:' + (matched ? '#1f63c7' : '#c23a2e') + ';font-size:12.5px;">' +
        esc(it.n || it.k) + ' ×</button>';
    }).join('') : '<span class="muted" style="font-size:12px;">暂无缺交人员</span>';
    $$('[data-miss-i]', box).forEach(function (b) {
      b.addEventListener('click', function () { arr.splice(+b.getAttribute('data-miss-i'), 1); paintMissList(m, arr); });
    });
  }
  function homeworkForm(id) {
    var d = db(), x = d.homework.filter(function (h) { return h.id === id; })[0] || { cid: curCls(), kind: '书面作业', assign: ymd(), due: ymd(), done: 0, total: 0 };
    var cs = classes(), stus = studentsOf(x.cid);
    var misses = (x.missing || []).map(function (v) { return typeof v === 'string' ? { k: v, n: v.replace(/^S/, '') } : { k: v.k || '', n: v.n || '' }; });
    modal({
      title: id ? '编辑作业' : '布置作业', wide: true,
      html: '<div class="tw-field"><label>作业内容 <span style="color:#e5483b">*</span></label><input class="tw-inp" id="hwTitle" autofocus value="' + esc(x.title || '') + '" placeholder="如：必修三 第2单元 文言翻译练习"></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>班级</label><select class="tw-sel" id="hwCid">' + selOpts(cs, x.cid, 'id', 'name') + '</select></div>' +
        '<div class="tw-field"><label>类型</label><select class="tw-sel" id="hwKind">' + selOpts(HWKIND, x.kind || '书面作业') + '</select></div></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>布置日期</label><input class="tw-inp" type="date" id="hwAssign" value="' + esc(x.assign || ymd()) + '"></div>' +
        '<div class="tw-field"><label>截止日期</label><input class="tw-inp" type="date" id="hwDue" value="' + esc(x.due || ymd()) + '"></div></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>已交人数</label><input class="tw-inp" type="number" min="0" id="hwDone" value="' + (x.done || 0) + '"></div>' +
        '<div class="tw-field"><label>应交人数 <span class="hint">' + (stus.length ? '（名单 ' + stus.length + ' 人）' : '') + '</span></label><input class="tw-inp" type="number" min="0" id="hwTotal" value="' + (x.total || stus.length || 0) + '"></div></div>' +
        '<div class="tw-field"><label>缺交人员名单 <span class="hint">输入姓名或学号，自动匹配名单中的学生</span></label>' +
        '<div class="row" style="gap:6px;"><input class="tw-inp grow" id="hwMissInput" placeholder="如：张三 / 20240101，回车添加"><button type="button" class="tw-btn light sm" data-tw-miss-add>添加</button></div>' +
        '<div class="tw-chips" id="hwMissList" style="margin-top:8px;"></div><div class="hint" id="hwMissHint" style="margin-top:5px;"></div></div>' +
        '<div class="tw-field"><label>备注</label><input class="tw-inp" id="hwNote" value="' + esc(x.note || '') + '" placeholder="选填"></div>',
      actions: [{ label: '取消', cls: 'light' }, { label: '保存', cls: 'dark', fn: function (m) {
        var t = fv(m, 'hwTitle'); if (!t) { toast('请填写作业内容'); return false; }
        var nowStus = studentsOf(fv(m, 'hwCid'));
        var finalMiss = misses.map(function (it) {
          var s = matchStudent(nowStus, it.n || it.k);
          return s ? { k: stuKey(s), n: s.name } : { k: '', n: it.n || it.k };
        });
        var o = { id: x.id || uid('hw'), title: t, cid: fv(m, 'hwCid'), kind: fv(m, 'hwKind'), assign: fv(m, 'hwAssign'), due: fv(m, 'hwDue'),
          done: Math.max(0, parseInt(fv(m, 'hwDone'), 10) || 0), total: Math.max(0, parseInt(fv(m, 'hwTotal'), 10) || 0), note: fv(m, 'hwNote'), status: x.status || '进行中', missing: finalMiss };
        if (id) d.homework = d.homework.map(function (h) { return h.id === id ? o : h; });
        else d.homework.push(o);
        save(d); rerender(); toast('已保存');
      } }],
      mount: function (m) {
        paintMissList(m, misses);
        function addOne() {
          var raw = fv(m, 'hwMissInput'); if (!raw) return;
          raw.split(/[,，、\s]+/).filter(Boolean).forEach(function (q) {
            var s = matchStudent(stus, q);
            misses.push(s ? { k: stuKey(s), n: s.name } : { k: '', n: q });
          });
          $('#hwMissInput', m).value = '';
          paintMissList(m, misses);
          var un = misses.filter(function (it) { return !it.k; }).length;
          $('#hwMissHint', m).textContent = un ? '有 ' + un + ' 人未在名单中匹配到，将以手输姓名保存' : '已全部匹配学生名单';
        }
        $('[data-tw-miss-add]', m).addEventListener('click', addOne);
        $('#hwMissInput', m).addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addOne(); } });
      }
    });
  }

  /* ---------------- 成绩管理 ---------------- */
  function pageScores() {
    var d = db(), clsId = scoreCls(d), cs = scoreClasses(d);
    /* 先按班级收窄范围，再在该班内挑考试 */
    var list = d.exams.filter(function (e) { return e.cid === clsId; });
    var ex = list.filter(function (e) { return e.id === state.exam; })[0] || list[list.length - 1];
    state.exam = ex ? ex.id : '';
    var h = head('成绩管理', '语文成绩 · 按班级查找考试 · 主页显示语文总分 · 支持下载 A4 成绩条',
      '<button class="tw-btn light" data-tw-act="score-tpl">下载模板</button>' +
      '<button class="tw-btn light" data-tw-act="score-strip">成绩条预览</button>' +
      '<button class="tw-btn light" data-tw-act="score-upload" title="以文件为准覆盖本场成绩">上传成绩（覆盖）</button>' +
      '<button class="tw-btn light" data-tw-act="xf-upload">上传小题分</button>' +
      '<button class="tw-btn dark" data-tw-act="ex-new">新建考试</button>');
    h += '<div class="tw-main-grid"><div>' +
      (ex ? examDetail(ex) : '<div class="tw-panel"><div class="tw-empty">该班还没有考试记录。<br>点「新建考试」开始录入成绩。</div></div>') +
      '</div><div>' +
      '<div class="tw-panel"><div class="tw-pt">按班级查找</div><p class="tw-ps">先选班级，再挑该班的考试</p>' +
      '<div class="tw-cls-chips">' + cs.map(function (c) {
        return '<button type="button" data-tw-scorecls="' + esc(c.id) + '" class="' + (c.id === clsId ? 'on' : '') + '">' +
          '<b>' + esc(c.name) + '</b><em>' + examCount(d, c.id) + ' 场</em></button>';
      }).join('') + '</div></div>' +
      '<div class="tw-panel"><div class="tw-rk"><b>『' + esc(clsName(clsId)) + '』考试</b><span>' + list.length + ' 场</span></div>' +
      (list.length ? '<div class="tw-exam">' + list.slice().reverse().map(function (e) {
        var n = Object.keys(e.scores || {}).length;
        return '<button data-tw-ex="' + esc(e.id) + '" class="' + (ex && ex.id === e.id ? 'on' : '') + '">' +
          '<b>' + esc(e.name) + '</b><small>满分 ' + esc(e.full) + ' · ' + n + ' 人</small></button>';
      }).join('') + '</div>' : '<div class="tw-empty" style="padding:14px;">该班暂无考试</div>') + '</div>' +
      '<div class="tw-panel"><div class="tw-pt">使用提示</div><p style="font-size:12.5px;color:#5c6570;line-height:1.75;margin:6px 0 0;">学生名单与语文成绩来自「班级学生管理」的座位表，两处自动同步；点开学生卡可看成绩与班排曲线。及格线按满分 60% 计算。</p>' +
      '<div class="xtf-status' + ((window.XTF_DATA && XTF_DATA.status().up) ? ' up' : '') + '">小题分数据源：' +
      esc(window.XTF_DATA ? XTF_DATA.status().text : '模块未加载') + '</div>' +
      '<button class="tw-btn light" style="margin-top:10px;" data-tw-act="xf-upload">上传 / 管理小题分</button> ' +
      '<button class="tw-btn light" style="margin-top:10px;" data-tw-act="score-resync">重新同步内置语文成绩</button></div>' +
      '</div></div>';
    return h;
  }
  function examDetail(ex) {
    var stus = studentsOf(ex.cid), vals = [];
    stus.forEach(function (s) { var v = ex.scores[stuKey(s)]; if (v !== undefined && v !== '' && !isNaN(+v)) vals.push(+v); });
    var avg = vals.length ? (vals.reduce(function (a, b) { return a + b; }, 0) / vals.length).toFixed(1) : '—';
    var max = vals.length ? Math.max.apply(null, vals) : '—';
    var min = vals.length ? Math.min.apply(null, vals) : '—';
    var pass = vals.length ? Math.round(vals.filter(function (v) { return v >= ex.full * .6; }).length / vals.length * 100) + '%' : '—';
    var h = '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">' + esc(ex.name) + '</b>' +
      '<span class="tw-tag blue">' + esc(clsName(ex.cid)) + '</span><span class="muted" style="font-size:12px;">' + esc(md(ex.date)) + ' · 满分 ' + esc(ex.full) + '</span>' +
      '<span class="grow"></span><button class="tw-btn xs ghost" data-tw-exedit="' + ex.id + '">编辑</button>' +
      '<button class="tw-btn xs ghost" data-tw-exclear="' + ex.id + '">清空成绩</button>' +
      '<button class="tw-btn xs ghost" data-tw-exdel="' + ex.id + '" style="color:#c23a2e;">删除</button></div>' +
      '<div class="tw-kpis">' +
      kpi('平均分', avg, '', vals.length + ' 人参考') + kpi('最高分', max, '', '') + kpi('最低分', min, '', '') + kpi('及格率', pass, '', '≥ ' + Math.round(ex.full * .6) + ' 分') + '</div>';
    if (!stus.length) h += '<div class="tw-empty">该班还没有学生名单，请先在「班级学生管理」上传座位表。</div>';
    else {
      // 班级排名 / 年级排名：按该场全体分数降序计算
      var rankMap = {}, allVals = [];
      stus.forEach(function (s) { var v = ex.scores[stuKey(s)]; if (v !== undefined && v !== '' && !isNaN(+v)) allVals.push(+v); });
      var sortedVals = allVals.slice().sort(function (a, b) { return b - a; });
      stus.forEach(function (s) {
        var v = ex.scores[stuKey(s)];
        if (v !== undefined && v !== '' && !isNaN(+v)) rankMap[stuKey(s)] = sortedVals.filter(function (x) { return x > +v; }).length + 1;
      });
      var graderankOf = function (v) { return v == null ? '—' : (sortedVals.filter(function (x) { return x > v; }).length + 1) + '/' + sortedVals.length; };
      h += '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th>#</th><th>姓名</th><th>学号</th><th>语文总分</th><th>班级排名</th><th>年级排名</th><th>等级</th></tr></thead><tbody>' +
        stus.map(function (s, i) {
          var v = ex.scores[stuKey(s)];
          var lvl = (v === undefined || v === '') ? '<span class="muted">—</span>' :
            (+v >= ex.full * .85 ? '<span class="tw-tag green">优秀</span>' : +v >= ex.full * .6 ? '<span class="tw-tag blue">及格</span>' : '<span class="tw-tag red">待提升</span>');
          return '<tr><td class="muted">' + (i + 1) + '</td><td><b>' + esc(s.name) + '</b></td><td class="muted">' + esc(s.sid) + '</td>' +
            '<td><input class="tw-inp" type="number" min="0" max="' + ex.full + '" style="width:84px;height:30px;" data-tw-score="' + esc(stuKey(s)) + '" value="' + esc(v == null ? '' : v) + '" placeholder="—"></td>' +
            '<td class="num">' + (rankMap[stuKey(s)] || '—') + '</td><td class="num">' + (v != null && v !== '' ? graderankOf(+v) : '—') + '</td>' +
            '<td>' + lvl + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return h + '</div>';
  }
  function examForm(id) {
    var d = db(), e = d.exams.filter(function (x) { return x.id === id; })[0] || { cid: scoreCls(d) || curCls(), date: ymd(), full: 150, name: '' };
    var cs = classes();
    modal({
      title: id ? '编辑考试' : '新建考试',
      html: '<div class="tw-field"><label>考试名称 <span style="color:#e5483b">*</span></label><input class="tw-inp" id="exName" autofocus value="' + esc(e.name || '') + '" placeholder="如：高三10月月考"></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>班级</label><select class="tw-sel" id="exCid">' + selOpts(cs, e.cid, 'id', 'name') + '</select></div>' +
        '<div class="tw-field"><label>考试日期</label><input class="tw-inp" type="date" id="exDate" value="' + esc(e.date || ymd()) + '"></div></div>' +
        '<div class="tw-field"><label>满分</label><input class="tw-inp" type="number" min="1" id="exFull" value="' + esc(e.full || 150) + '"></div>',
      actions: [{ label: '取消', cls: 'light' }, { label: '保存', cls: 'dark', fn: function (m) {
        var n = fv(m, 'exName'); if (!n) { toast('请填写考试名称'); return false; }
        var full = parseInt(fv(m, 'exFull'), 10) || 150;
        if (id) { e.name = n; e.cid = fv(m, 'exCid'); e.date = fv(m, 'exDate'); e.full = full; }
        else { e = { id: uid('ex'), name: n, cid: fv(m, 'exCid'), date: fv(m, 'exDate'), full: full, scores: {} }; d.exams.push(e); }
        state.scoreCls = e.cid; state.exam = e.id; save(d); rerender(); toast('已保存');
      } }]
    });
  }

  /* ---------------- 待办 ---------------- */
  function pageTodos() {
    var d = db(), f = state.todoFilter;
    var list = d.todos.filter(function (t) { return f === 'all' || (f === 'open' ? !t.done : t.done); })
      .sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.ts || 0) - (a.ts || 0); });
    var h = head('待办清单', '教学琐事、班主任事务、青蓝工程进度，随手记下来',
      '<div class="tw-seg">' + [['open', '未完成'], ['done', '已完成'], ['all', '全部']].map(function (x) {
        return '<button data-tw-tfilter="' + x[0] + '"' + (f === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>';
      }).join('') + '</div>' +
      (d.todos.some(function (t) { return t.done; }) ? '<button class="tw-btn light" data-tw-act="todo-clear">清除已完成</button>' : ''));
    h += '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><input class="tw-inp grow" id="twTodoInput" placeholder="添加一条待办，回车即可保存" autofocus>' +
      '<button class="tw-btn dark" data-tw-act="todo-add">添加</button></div>' +
      (list.length ? list.map(function (t) {
        return '<div class="tw-todo' + (t.done ? ' done' : '') + '" style="font-size:14px;padding:10px 8px;border-bottom:1px solid #f3f4f5;">' +
          '<input type="checkbox" data-tw-todo="' + t.id + '"' + (t.done ? ' checked' : '') + '><span>' + esc(t.text) + '</span>' +
          '<span class="muted" style="font-size:11.5px;margin-left:10px;">' + esc(md(t.date)) + '</span>' +
          '<span class="x" data-tw-tododel="' + t.id + '">×</span></div>';
      }).join('') : '<div class="tw-empty">这里空空如也，添加一条吧</div>') + '</div>';
    return h;
  }

  /* ---------------- 奖状留存 ---------------- */
  function downloadCert(c) {
    if (!c || !c.dataUrl) { toast('这条记录没有附件'); return; }
    var a = document.createElement('a'); a.href = c.dataUrl;
    a.download = c.fileName || (c.name || '奖状') + '.dat';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function certForm(id) {
    var d = db(), c = d.certs.filter(function (x) { return x.id === id; })[0] || { date: ymd() };
    function saveCert(m) {
      var name = fv(m, 'certName'), title = fv(m, 'certTitle');
      if (!name || !title) { toast('请填写名称和奖状名称'); return false; }
      var file = $('#certFile', m) && $('#certFile', m).files[0];
      function finish(dataUrl, fileName) {
        var o = { id: c.id || uid('ct'), name: name, title: title, date: fv(m, 'certDate'), org: fv(m, 'certOrg'), content: fv(m, 'certContent'), dataUrl: dataUrl || c.dataUrl || '', fileName: fileName || c.fileName || '' };
        if (id) d.certs = d.certs.map(function (x) { return x.id === id ? o : x; });
        else d.certs.push(o);
        save(d); closeModal(); rerender(); toast('奖状已留存');
      }
      if (file) {
        if (file.size > 3 * 1024 * 1024) toast('附件较大，浏览器本地存储可能不足');
        var fr = new FileReader(); fr.onload = function () { finish(fr.result, file.name); }; fr.readAsDataURL(file);
      } else finish('', '');
      return false;
    }
    modal({
      title: id ? '编辑奖状记录' : '登记奖状', wide: true,
      html: '<div class="tw-row2"><div class="tw-field"><label>名称（登记名称） <span style="color:#e5483b">*</span></label><input class="tw-inp" id="certName" autofocus value="' + esc(c.name || '') + '" placeholder="如：校级优秀教师"></div>' +
        '<div class="tw-field"><label>奖状名称 <span style="color:#e5483b">*</span></label><input class="tw-inp" id="certTitle" value="' + esc(c.title || '') + '" placeholder="如：教学比武一等奖"></div></div>' +
        '<div class="tw-row2"><div class="tw-field"><label>颁发时间</label><input class="tw-inp" type="date" id="certDate" value="' + esc(c.date || ymd()) + '"></div>' +
        '<div class="tw-field"><label>颁发单位</label><input class="tw-inp" id="certOrg" value="' + esc(c.org || '') + '" placeholder="如：东莞市第七高级中学"></div></div>' +
        '<div class="tw-field"><label>内容</label><textarea class="tw-ta" id="certContent" placeholder="奖项说明、获奖感言、用途备注…">' + esc(c.content || '') + '</textarea></div>' +
        '<div class="tw-field"><label>奖状附件 <span class="hint">图片 / PDF / Word 等任意格式，可留空后补</span></label>' +
        '<input class="tw-inp" type="file" id="certFile" style="height:auto;padding:9px 12px;">' +
        (c.dataUrl ? '<div class="hint" style="margin-top:5px;">当前附件：' + esc(c.fileName || '已上传') + ' · <button class="tw-link" data-tw-cert-remove="1">移除附件</button></div>' : '') + '</div>',
      actions: [{ label: '取消', cls: 'light' }, { label: '保存', cls: 'dark', fn: saveCert }],
      mount: function (m) {
        var rm = $('[data-tw-cert-remove]', m);
        if (rm) rm.addEventListener('click', function () { c.dataUrl = ''; c.fileName = ''; toast('保存后附件将被移除'); });
      }
    });
  }

  /* ---------------- 教师档案与设置 ---------------- */
  /* 数据联动 · 同步页：把五条链路的接口与实时数值摆在一起，便于核验与一键对齐 */
  function syncPanel() {
    var s = (window.SYNC_HUB && SYNC_HUB.status) ? SYNC_HUB.status() : null;
    var ready = s && s.apis.seat === 'object' && s.apis.score === 'object' && s.apis.rank === 'object';
    var rows = s ? [
      ['座位联动', '学习大厅 ↔ 班级学生管理', s.link ? '联动 ' + s.link + ' · 在座 ' + s.lobby + ' 人' : '未建立'],
      ['语文成绩', '内置成绩 → 学生卡 / 成绩管理', s.exams + ' 场 · ' + s.classes + ' 个班'],
      ['学子名单', '班级学生管理 → 文言闯关选人 / 金榜', s.students + ' 人 · 金榜 ' + s.rank + ' 人'],
      ['同源题库', '以文入道 ↔ 笔阵争锋', s.questions + ' 题'],
      ['接口中枢', 'SEAT_LINK · SCORE_SYNC · WY_RANK', ready ? '全部就绪' : '待就绪']
    ] : [['数据联动', '同步中枢尚未加载', '—']];
    return '<div class="tw-panel"><div class="row" style="margin-bottom:8px;"><b class="tw-pt">数据联动</b>' +
      '<span class="tw-tag ' + (ready ? 'blue' : 'gray') + '">同步页</span></div>' +
      '<div class="tw-ps" style="margin-bottom:10px;">五条联动链路的接口状态与实时数据，可一键对齐</div>' +
      '<div class="tw-lk">' + rows.map(function (r) {
        return '<div class="tw-lk-it"><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span><em>' + esc(r[2]) + '</em></div>';
      }).join('') + '</div>' +
      '<button class="tw-btn light sm" style="margin-top:10px;width:100%;" data-tw-act="sync-all">一键全量同步</button></div>';
  }

  function pageProfile() {
    var d = db(), cs = classes(), p = d.profile;
    var h = head('教师档案与设置', '个人信息 · 奖状留存 · 班级管理 · 作息时间 · 数据备份',
      '<button class="tw-btn light" data-tw-act="cert-download">下载选中</button>' +
      '<button class="tw-btn dark" data-tw-act="cert-add">登记奖状</button>' +
      '<button class="tw-btn light" data-tw-act="export">导出备份</button>' +
      '<button class="tw-btn light" data-tw-act="import">导入备份</button>' +
      '<button class="tw-btn dark" data-tw-act="profile-save">保存档案</button>');

    h += '<div class="tw-main-grid"><div>' +
      '<div class="tw-panel"><div class="tw-pt">基本信息</div><div class="tw-ps">用于工作台顶部展示</div>' +
      '<div class="tw-row2">' +
      '<div class="tw-field"><label>姓名</label><input class="tw-inp" id="pfName" value="' + esc(p.name) + '"></div>' +
      '<div class="tw-field"><label>任教学科</label><input class="tw-inp" id="pfSubject" value="' + esc(p.subject) + '"></div></div>' +
      '<div class="tw-row2">' +
      '<div class="tw-field"><label>学校</label><input class="tw-inp" id="pfSchool" value="' + esc(p.school) + '"></div>' +
      '<div class="tw-field"><label>职称 / 教龄</label><input class="tw-inp" id="pfTitle" value="' + esc(p.title || '') + '" placeholder="如：中小学二级 · 第三年"></div></div>' +
      '<div class="tw-row2">' +
      '<div class="tw-field"><label>联系电话</label><input class="tw-inp" id="pfPhone" value="' + esc(p.phone || '') + '"></div>' +
      '<div class="tw-field"><label>座右铭</label><input class="tw-inp" id="pfMotto" value="' + esc(p.motto || '') + '"></div></div>' +
      '</div>' +

      '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">📜 奖状留存</b><span class="muted" style="font-size:12px;">支持任意格式 · 可单张或勾选批量下载</span><span class="grow"></span>' +
      '<button class="tw-btn light sm" data-tw-act="cert-download">下载选中</button><button class="tw-btn dark sm" data-tw-act="cert-add">登记奖状</button></div>' +
      (d.certs.length ? '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th style="width:32px;">选</th><th>名称</th><th>奖状名称</th><th>颁发时间</th><th>颁发单位</th><th>内容</th><th>附件</th><th>操作</th></tr></thead><tbody>' +
        d.certs.map(function (c) {
          return '<tr><td><input type="checkbox" data-tw-certsel="' + c.id + '" style="accent-color:#2f7ff0;"></td>' +
            '<td><b>' + esc(c.name) + '</b></td><td>' + esc(c.title) + '</td><td>' + esc(md(c.date)) + '</td><td>' + esc(c.org || '—') + '</td>' +
            '<td><span title="' + esc(c.content || '') + '">' + esc((c.content || '—').slice(0, 22)) + ((c.content || '').length > 22 ? '…' : '') + '</span></td>' +
            '<td>' + (c.dataUrl ? '<button class="tw-link" data-tw-cert-dl="' + c.id + '">' + esc(c.fileName || '下载') + '</button>' : '<span class="muted">未上传</span>') + '</td>' +
            '<td><span class="ops"><button class="tw-btn xs ghost" data-tw-certedit="' + c.id + '">编辑</button>' +
            '<button class="tw-btn xs ghost" data-tw-certshare="' + c.id + '" style="color:#c23a2e;">删除</button></span></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="tw-empty">还没有奖状记录。点「登记奖状」上传并留存。</div>') + '</div>' +

      '<div class="tw-panel"><div class="row" style="margin-bottom:12px;"><b class="tw-pt">班级管理</b><span class="grow"></span>' +
      '<button class="tw-btn light sm" data-tw-act="sync-class">↻ 同步学生管理班级</button><button class="tw-btn dark sm" data-tw-act="cls-new">＋ 新增班级</button></div>' +
      (cs.length ? '<div class="tw-tblwrap"><table class="tw-tbl"><thead><tr><th>班级</th><th>来源</th><th>学生数</th><th>班主任班</th><th>标识色</th><th>操作</th></tr></thead><tbody>' +
        cs.map(function (c) {
          return '<tr><td><b>' + esc(c.name) + '</b></td><td><span class="tw-tag ' + (c.src === 'tw' ? 'gray' : 'blue') + '">' + (c.src === 'tw' ? '本模块' : '学生管理') + '</span></td>' +
            '<td class="num">' + c.n + '</td><td><input type="checkbox" data-tw-head="' + c.id + '"' + (c.head ? ' checked' : '') + ' style="accent-color:#2f7ff0;width:16px;height:16px;"></td>' +
            '<td><span class="tw-color-wrap"><input type="color" data-tw-color="' + c.id + '" value="' + esc(/^#[\da-fA-F]{6}$/.test(c.color) ? c.color : '#3f92d8') + '" title="点击选择标识色" class="tw-color-inp"><span class="tw-color-code">' + esc(c.color || '') + '</span></span></td>' +
            '<td><button class="tw-btn xs ghost" data-tw-clsren="' + esc(c.id) + '" title="修改班级名称">改名</button>' +
            (c.src === 'tw' ? ' <button class="tw-btn xs ghost" data-tw-clsdel="' + c.id + '" style="color:#c23a2e;">删除</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="tw-empty">还没有班级</div>') + '</div>' +

      '<div class="tw-panel"><div class="tw-pt">作息时间</div><div class="tw-ps">课表左侧显示的时间段</div>' +
      '<div class="tw-periods">' + d.periods.map(function (p, i) {
        return '<div class="tw-period-row"><span class="tw-period-name">' + esc(p.name) + '</span>' +
          '<input class="tw-inp" type="time" data-tw-ps="' + i + '" data-k="start" value="' + esc(p.start) + '">' +
          '<span class="tw-period-sep">至</span>' +
          '<input class="tw-inp" type="time" data-tw-ps="' + i + '" data-k="end" value="' + esc(p.end) + '"></div>';
      }).join('') + '</div>' +
      '<div class="row tw-schedule-row"><label class="tw-formlabel">每周上课天数</label>' +
      '<select class="tw-sel tw-sel-auto" data-tw-chg="days">' + [5, 6, 7].map(function (n) {
        return '<option value="' + n + '"' + (d.days === n ? ' selected' : '') + '>' + n + ' 天</option>';
      }).join('') + '</select><button class="tw-btn light sm" data-tw-act="period-save">保存作息</button></div></div>' +
      '</div><div>' + syncPanel() +
      '<div class="tw-panel"><div class="tw-pt">数据备份</div><div class="tw-ps">数据只存本机浏览器，建议定期导出</div>' +
      '<div class="tw-quick" style="grid-template-columns:1fr;gap:8px;"><button data-tw-act="pwd-change">🔒 修改登录密码</button><button data-tw-act="export">⇩ 导出 JSON 备份</button><button data-tw-act="import">⇧ 从备份恢复</button></div>' +
      '<div class="hr"></div><button class="tw-btn light sm" data-tw-act="game-wipe">🎮 清空游戏数据</button> <button class="tw-btn red sm" data-tw-act="wipe">清空本模块全部数据</button></div>' +
      '<div class="tw-panel"><div class="tw-pt">游戏数据</div><div class="tw-ps">星星、关卡、错题本、金榜积分、以文入道、笔阵争锋、随堂提问、成语与早读打卡等学生学习进度</div>' +
      '<p class="tw-ps" style="color:#c23a2e;">仅清空学生游戏进度，不影响班级名单、成绩、待办、早读配置与班主任数据。</p>' +
      '<button class="tw-btn light sm" data-tw-act="game-wipe">清空全部游戏进度</button></div>' +
      '<div class="tw-panel"><div class="tw-pt">模块说明</div><p style="font-size:12.5px;color:#5c6570;line-height:1.8;margin:6px 0 0;">教师管理系统与「班级学生管理」共用班级与学生名单：在班级板块上传座位表后，成绩管理会自动读取名单。课表、进度、作业、成绩、待办均独立保存在本机。</p></div>' +
      '</div></div>';
    return h;
  }

  /* ---------------- 事件 ---------------- */
  function closeMenus() {
    var bg = $('#navBg'), mk = $('#mkMenu');
    if (bg) { bg.classList.remove('open'); var b = $('[data-bg-toggle]', bg); if (b) b.setAttribute('aria-expanded', 'false'); }
    if (mk) { mk.classList.remove('open'); var t = $('[data-mk-toggle]', mk); if (t) t.setAttribute('aria-expanded', 'false'); }
  }
  document.addEventListener('click', function (e) {
    /* 一级菜单下拉 */
    var bgt = e.target.closest('[data-bg-toggle]');
    if (bgt) {
      var bg = $('#navBg'); if (bg) {
        var open = !bg.classList.contains('open'); closeMenus(); bg.classList.toggle('open', open); bgt.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      return;
    }
    var mkt = e.target.closest('[data-mk-toggle]');
    if (mkt) {
      var mk = $('#mkMenu'); if (mk) {
        var open2 = !mk.classList.contains('open'); closeMenus(); mk.classList.toggle('open', open2); mkt.setAttribute('aria-expanded', open2 ? 'true' : 'false');
      }
      return;
    }
    if (e.target.closest('.mk-panel .mk-btn') || e.target.closest('.bg-menu button')) closeMenus();
    else if (!e.target.closest('#mkMenu') && !e.target.closest('#navBg')) closeMenus();
    /* 板块切换 */
    var tab = e.target.closest('[data-stu-tab]');
    if (tab) { setTab(tab.getAttribute('data-stu-tab')); return; }
    /* 模式切换（科任 / 班主任） */
    var md = e.target.closest('[data-tw-mode]');
    if (md) { if (window.HEAD_CORE) HEAD_CORE.setMode(md.getAttribute('data-tw-mode')); render(); return; }
    /* 本模块导航 */
    var nav = e.target.closest('[data-tw-go]');
    if (nav) { go(nav.getAttribute('data-tw-go')); return; }
    var scl = e.target.closest('[data-tw-scorecls]');
    if (scl) { state.scoreCls = scl.getAttribute('data-tw-scorecls'); state.exam = ''; rerender(); return; }
    var act = e.target.closest('[data-tw-act]');
    if (act) { handleAct(act.getAttribute('data-tw-act'), act); return; }
    var cell = e.target.closest('[data-tw-cell]');
    if (cell) { editSlot(cell.getAttribute('data-tw-cell')); return; }
    var st = e.target.closest('[data-tw-pgstat]');
    if (st) {
      var d = db(), x = d.progress.filter(function (p) { return p.id === st.getAttribute('data-tw-pgstat'); })[0];
      if (x) { x.status = PSTATUS[(PSTATUS.indexOf(x.status) + 1) % PSTATUS.length]; save(d); rerender(); }
      return;
    }
    var id;
    if ((id = attr(e, 'data-tw-pgedit'))) { progressForm(id); return; }
    if ((id = attr(e, 'data-tw-pgdel'))) { confirmBox('删除进度', '确定删除这条教学进度吗？', function () { var d = db(); d.progress = d.progress.filter(function (x) { return x.id !== id; }); save(d); rerender(); }, true); return; }
    if ((id = attr(e, 'data-tw-hwedit'))) { homeworkForm(id); return; }
    if ((id = attr(e, 'data-tw-hwdone'))) { hwSet(id, 'done'); return; }
    if ((id = attr(e, 'data-tw-hwok'))) { hwSet(id, 'ok'); return; }
    if ((id = attr(e, 'data-tw-hwdel'))) { confirmBox('删除作业', '确定删除这条作业记录吗？', function () { var d = db(); d.homework = d.homework.filter(function (x) { return x.id !== id; }); save(d); rerender(); }, true); return; }
    if ((id = attr(e, 'data-tw-certedit'))) { certForm(id); return; }
    if ((id = attr(e, 'data-tw-certshare'))) { confirmBox('删除奖状', '确定删除这条奖状记录及其附件吗？', function () { var d = db(); d.certs = d.certs.filter(function (x) { return x.id !== id; }); save(d); rerender(); }, true); return; }
    if ((id = attr(e, 'data-tw-cert-dl'))) { var cc = db().certs.filter(function (x) { return x.id === id; })[0]; if (cc) downloadCert(cc); return; }
    if ((id = attr(e, 'data-tw-ex'))) {
      var ex2 = db().exams.filter(function (x) { return x.id === id; })[0];
      if (ex2) state.scoreCls = ex2.cid;
      state.exam = id; rerender(); return;
    }
    if ((id = attr(e, 'data-tw-exedit'))) { examForm(id); return; }
    if ((id = attr(e, 'data-tw-exclear'))) {
      confirmBox('清空本场成绩', '将清空该场考试的全部学生分数，考试本身与考试名称、日期、满分保留。确定继续吗？', function () {
        var d = db(), ex = d.exams.filter(function (x) { return x.id === id; })[0];
        if (!ex) return;
        ex.scores = {}; save(d); rerender(); toast('本场成绩已清空');
      }, true); return;
    }
    if ((id = attr(e, 'data-tw-exdel'))) { confirmBox('删除考试', '删除考试会同时清除该场所有成绩，确定继续吗？', function () { var d = db(); d.exams = d.exams.filter(function (x) { return x.id !== id; }); state.exam = ''; save(d); rerender(); }, true); return; }
    if ((id = attr(e, 'data-tw-tododel'))) { var d = db(); d.todos = d.todos.filter(function (t) { return t.id !== id; }); save(d); rerender(); return; }
    if ((id = attr(e, 'data-tw-clsdel'))) { confirmBox('删除班级', '仅删除本模块新增的班级，不影响学生管理数据。确定吗？', function () { var d = db(); d.classes = d.classes.filter(function (c) { return c.id !== id; }); save(d); rerender(); }, true); return; }
    if ((id = attr(e, 'data-tw-clsren'))) {
      var cd = classes().filter(function (c) { return c.id === id; })[0];
      modal({
        title: '修改班级名称',
        html: '<div class="tw-field"><label>新的班级名称 <span style="color:#e5483b">*</span></label>' +
          '<input class="tw-inp" id="clsRenName" autofocus value="' + esc(cd ? cd.name : '') + '" placeholder="如：高三（26）班"></div>' +
          '<p class="tw-ps">改名会同步到「班级学生管理」与全站班级选择器。</p>',
        actions: [
          { label: '取消' },
          { label: '保存', cls: 'dark', fn: function (m) {
            var name = fv(m, 'clsRenName');
            if (!name) { toast('班级名称不能为空'); return false; }
            // 同步本模块 meta
            var d = db();
            if (!d.meta[id]) d.meta[id] = {};
            d.meta[id].name = name; save(d);
            // 同步学生管理班级
            try {
              var s = LS('yuwen_stu_v1');
              if (s && s.classes) {
                var sc = s.classes.filter(function (c) { return c.id === id; })[0];
                if (sc) { sc.name = name; LS('yuwen_stu_v1', s); }
              }
            } catch (er) { }
            // 同步班级上下文
            try { if (window.CLASS_CTX && CLASS_CTX.current().clsId === id) {
              var cc = CLASS_CTX.current(); cc.clsName = name;
              localStorage.setItem('yuwen_class_v1', JSON.stringify(cc));
              CLASS_CTX.emit();
            } } catch (er2) { }
            toast('班级已更名为「' + name + '」');
            rerender();
          } }
        ]
      });
      return;
    }
    var tv = e.target.closest('[data-tw-ttview]');
    if (tv) {
      state.ttView = tv.getAttribute('data-tw-ttview');
      if (state.ttView === 'class' && !state.ttCls) state.ttCls = curCls();
      rerender(); return;
    }
    var tf = e.target.closest('[data-tw-tfilter]');
    if (tf) { state.todoFilter = tf.getAttribute('data-tw-tfilter'); rerender(); return; }
  });
  function attr(e, name) { var el = e.target.closest('[' + name + ']'); return el ? el.getAttribute(name) : ''; }

  document.addEventListener('change', function (e) {
    var el = e.target, d = db();
    if (el.hasAttribute('data-tw-maincls')) {
      var cid = el.value, c = clsById(cid);
      if (c && window.CLASS_CTX) {
        CLASS_CTX.setClass(CLASS_CTX.gradeOf(c.name), c.name);
        state.cls = cid; state.exam = ''; state.scoreCls = '';
        try { if (window.STU_PROFILE) STU_PROFILE.setState({ cls: cid }); } catch (err) { }
      }
      render(); return;
    }
    if (el.hasAttribute('data-tw-todo')) {
      var t = d.todos.filter(function (x) { return x.id === el.getAttribute('data-tw-todo'); })[0];
      if (t) { t.done = el.checked; save(d); rerender(); }
      return;
    }
    if (el.hasAttribute('data-tw-chg')) {
      var k = el.getAttribute('data-tw-chg');
      if (k === 'days') { d.days = +el.value || 5; save(d); }
      else state[k] = el.value;
      rerender(); return;
    }
    if (el.hasAttribute('data-tw-head')) {
      var cid = el.getAttribute('data-tw-head');
      if (!d.meta[cid]) d.meta[cid] = {};
      d.meta[cid].head = el.checked; save(d); rerender(); return;
    }
    if (el.hasAttribute('data-tw-color')) {
      var cid2 = el.getAttribute('data-tw-color');
      if (!d.meta[cid2]) d.meta[cid2] = {};
      d.meta[cid2].color = el.value; save(d);
      var codeEl = el.parentNode && el.parentNode.querySelector('.tw-color-code');
      if (codeEl) codeEl.textContent = el.value;
      return; // 不重绘，保持颜色选择器体验
    }
    if (el.hasAttribute('data-tw-score')) {
      var ex = d.exams.filter(function (x) { return x.id === state.exam; })[0] || d.exams[0];
      if (!ex) return;
      var v = el.value.trim(), k = el.getAttribute('data-tw-score');
      if (v === '') delete ex.scores[k];
      else ex.scores[k] = Math.max(0, +v || 0);
      save(d);
      /* 同步到班级学生管理 · 学生卡语文成绩曲线 */
      try { if (window.SCORE_SYNC) SCORE_SYNC.applyTeacherScore(ex.id, String(k).replace(/^S/, ''), v === '' ? null : ex.scores[k]); } catch (e) { }
      rerender(); toast('成绩已保存并同步到学生卡'); return;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'twQuickTodo') { addTodo(fv(document, 'twQuickTodo')); return; }
    if (e.target.id === 'twTodoInput') { addTodo(fv(document, 'twTodoInput')); return; }
  });

  function handleAct(a, el) {
    var d = db();
    if (a === 'gate-submit') {
      var p1 = fv(document, 'gatePwd');
      if (!p1) { toast('请输入密码'); return; }
      if (!hasPwd()) {
        var p2 = fv(document, 'gatePwd2');
        if (p1 !== p2) { toast('两次输入的密码不一致'); return; }
        var gq = fv(document, 'gateQ'), ga = fv(document, 'gateA');
        LS(AUTHKEY, { hash: hashPwd(p1), set: ymd(), q: gq, qa: ga ? hashPwd(ga) : '' });
      } else if (LS(AUTHKEY).hash !== hashPwd(p1)) {
        toast('密码不正确'); return;
      }
      try { sessionStorage.setItem(SESSKEY, '1'); } catch (e) { }
      render(); toast('已进入教师管理系统'); return;
    }
    if (a === 'forgot-pwd') {
      var auth = LS(AUTHKEY) || {};
      var qhtml = '<p style="font-size:12.5px;color:#5c6570;line-height:1.7;margin:0 0 12px;">密码仅保存在本机、无法直接查看。请通过以下任一方式重设密码（教学数据不受影响）。</p>';
      if (auth.q) qhtml += '<div class="tw-field"><label>密保问题：' + esc(auth.q) + '</label><input class="tw-inp" type="text" id="fpAnswer" placeholder="输入密保答案"></div>';
      qhtml += '<div class="tw-field"><label>或输入本机重置口令</label><input class="tw-inp" type="password" id="fpCode" placeholder="见使用说明"></div>' +
        '<div class="tw-field"><label>新密码</label><input class="tw-inp" type="password" id="fpNew" placeholder="设置新密码"></div>' +
        '<div class="tw-field"><label>确认新密码</label><input class="tw-inp" type="password" id="fpNew2" placeholder="再输入一次"></div>';
      modal({
        title: '忘记密码 · 重设', html: qhtml,
        actions: [{ label: '取消', cls: 'light' }, { label: '重设密码', cls: 'dark', fn: function (m) {
          var np1 = fv(m, 'fpNew'), np2 = fv(m, 'fpNew2');
          if (!np1 || np1 !== np2) { toast('两次新密码不一致'); return false; }
          var ans = fv(m, 'fpAnswer'), code = fv(m, 'fpCode'), okReset = false;
          if (auth.qa && ans && hashPwd(ans) === auth.qa) okReset = true;
          if (code === RESET_CODE) okReset = true;
          if (!okReset) { toast('密保答案或重置口令不正确'); return false; }
          LS(AUTHKEY, { hash: hashPwd(np1), set: ymd(), q: auth.q || '', qa: auth.qa || '' });
          toast('密码已重设，请用新密码登录'); return true;
        } }]
      }); return;
    }
    if (a === 'pwd-change') {
      modal({
        title: '修改登录密码',
        html: '<div class="tw-field"><label>当前密码</label><input class="tw-inp" type="password" id="pwdOld"></div>' +
          '<div class="tw-field"><label>新密码</label><input class="tw-inp" type="password" id="pwdNew"></div>' +
          '<div class="tw-field"><label>确认新密码</label><input class="tw-inp" type="password" id="pwdNew2"></div>' +
          '<div class="tw-field"><label>密保问题（可留空，不改动则沿用原设置）</label><input class="tw-inp" type="text" id="pwdQ" placeholder="' + esc((LS(AUTHKEY) || {}).q || '') + '"></div>' +
          '<div class="tw-field"><label>密保答案（填写问题后请一并填写答案）</label><input class="tw-inp" type="text" id="pwdA" placeholder="留空则不修改密保答案"></div>',
        actions: [{ label: '取消', cls: 'light' }, { label: '保存', cls: 'dark', fn: function (m) {
          var a1 = LS(AUTHKEY) || {};
          if (a1.hash !== hashPwd(fv(m, 'pwdOld'))) { toast('当前密码不正确'); return false; }
          var n1 = fv(m, 'pwdNew'), n2 = fv(m, 'pwdNew2');
          if (!n1 || n1 !== n2) { toast('两次新密码不一致'); return false; }
          var nq = fv(m, 'pwdQ'), na = fv(m, 'pwdA');
          var finalQ = nq || a1.q || '', finalQA = na ? hashPwd(na) : (a1.qa || '');
          LS(AUTHKEY, { hash: hashPwd(n1), set: ymd(), q: finalQ, qa: finalQA }); toast('密码已修改');
        } }]
      }); return;
    }
    if (a === 'quick-todo') { addTodo(fv(document, 'twQuickTodo')); return; }
    if (a === 'todo-add') { addTodo(fv(document, 'twTodoInput')); return; }
    if (a === 'todo-clear') {
      confirmBox('清除已完成', '确定清除所有已完成的待办吗？', function () { var d = db(); d.todos = d.todos.filter(function (t) { return !t.done; }); save(d); rerender(); }, true); return;
    }
    if (a === 'pg-new') { progressForm(''); return; }
    if (a === 'hw-new') { homeworkForm(''); return; }
    if (a === 'ex-new') { examForm(''); return; }
    if (a === 'score-resync') {
      try { if (window.SCORE_SYNC) SCORE_SYNC.sync(); } catch (e) { }
      rerender(); return;
    }
    if (a === 'sync-all') {
      try { if (window.SYNC_HUB) SYNC_HUB.syncAll(); } catch (e) { }
      rerender(); return;
    }
    if (a === 'score-tpl') {
      var ex0 = d.exams.filter(function (e) { return e.id === state.exam; })[0] || d.exams[0];
      if (!ex0) { toast('请先新建一场考试'); return; }
      var stus0 = studentsOf(ex0.cid).sort(function (x, y) { return String(x.sid).localeCompare(String(y.sid), 'zh-CN', { numeric: true }); });
      if (!stus0.length) { toast('该班还没有学生名单，请先在班级学生管理上传座位表'); return; }
      var rows = [['学号', '姓名', '成绩']];
      stus0.forEach(function (s) { rows.push([s.sid, s.name, ex0.scores[stuKey(s)] == null ? '' : ex0.scores[stuKey(s)]]); });
      downloadText('成绩上传模板-' + clsName(ex0.cid) + '-' + ex0.name + '.csv', rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'));
      toast('模板已下载（按学号排序，填好成绩后上传即可）'); return;
    }
    if (a === 'score-strip') {
      var cid = scoreCls(d) || curCls();
      if (window.SCORE_STRIP && SCORE_STRIP.preview) SCORE_STRIP.preview(cid);
      else if (window.SCORE_STRIP && SCORE_STRIP.download) SCORE_STRIP.download(cid);
      else toast('成绩条模块未加载');
      return;
    }
    if (a === 'xf-upload') {
      if (window.XTF_IMPORT && XTF_IMPORT.open) XTF_IMPORT.open(scoreCls(d) || curCls(), state.exam);
      else toast('小题分上传模块未加载', '⚠');
      return;
    }
    if (a === 'score-upload') {
      var ex1 = d.exams.filter(function (e) { return e.id === state.exam; })[0] || d.exams[0];
      if (!ex1) { toast('请先新建一场考试'); return; }
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,.txt,text/csv';
      /* 挂载到 DOM 再触发 click，避免离线/本地环境下动态 input 被浏览器拦截 */
      inp.style.display = 'none'; document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var picked = inp.files[0]; inp.remove();
        readCsvFile(picked, function (txt) {
          var rows = parseCSVText(txt); if (!rows.length) { toast('文件为空或无法解析'); return; }
          var head = rows[0].map(function (x) { return String(x).trim(); });
          var hasHead = head.indexOf('成绩') >= 0 || (head.indexOf('学号') >= 0 && head.indexOf('姓名') >= 0);
          var ci = { sid: hasHead ? head.indexOf('学号') : 0, name: hasHead ? head.indexOf('姓名') : 1, score: hasHead ? head.indexOf('成绩') : 2 };
          if (hasHead && ci.score < 0) { toast('模板需包含「成绩」列'); return; }
          var stus1 = studentsOf(ex1.cid), ok = 0, miss = 0, fresh = {};
          /* 覆盖式重传：以本次文件为准，先清空该场旧成绩，避免删掉的学生残留旧分 */
          rows.forEach(function (r, i) {
            if (hasHead && i === 0) return;
            var sid = String(r[ci.sid] || '').trim(), nm = String(r[ci.name] || '').trim();
            var score = parseFloat(String(r[ci.score] || '').replace(/[^\d.\-]/g, ''));
            if (isNaN(score) || score < 0) { miss++; return; }
            var s = matchStudent(stus1, sid || nm);
            if (!s) { miss++; return; }
            fresh[stuKey(s)] = score; ok++;
          });
          if (!ok && rows.length > (hasHead ? 1 : 0)) { toast('没有匹配到任何学生，未改动原有成绩'); return; }
          ex1.scores = fresh;
          save(d); rerender(); toast('成绩已覆盖导入：' + ok + ' 人' + (miss ? ' · ' + miss + ' 行未匹配' : ''));
        });
      });
      inp.click(); return;
    }
    if (a === 'edit-profile') { go('profile'); return; }
    if (a === 'sync-class') {
      var sc = stuClasses(), added = 0;
      sc.forEach(function (c) {
        if (!d.classes.some(function (x) { return x.id === c.id || x.name === c.name; })) { d.classes.push({ id: c.id, name: c.name }); added++; }
      });
      save(d); rerender(); toast(added ? '已同步 ' + added + ' 个班级' : '班级已是最新'); return;
    }
    if (a === 'cls-new') {
      modal({
        title: '新增班级', html: '<div class="tw-field"><label>班级名称 <span style="color:#e5483b">*</span></label><input class="tw-inp" id="clName" autofocus placeholder="如：高二27班"></div>',
        actions: [{ label: '取消', cls: 'light' }, { label: '添加', cls: 'dark', fn: function (m) {
          var n = fv(m, 'clName'); if (!n) { toast('请输入班级名称'); return false; }
          d.classes.push({ id: uid('cl'), name: n }); save(d); rerender(); toast('已添加');
        } }]
      }); return;
    }
    if (a === 'profile-save') {
      d.profile = { name: fv(document, 'pfName') || '教师', subject: fv(document, 'pfSubject'), school: fv(document, 'pfSchool'), title: fv(document, 'pfTitle'), phone: fv(document, 'pfPhone'), motto: fv(document, 'pfMotto') };
      save(d); toast('档案已保存'); return;
    }
    if (a === 'cert-add') { certForm(''); return; }
    if (a === 'cert-download') {
      var picked = $$('[data-tw-certsel]:checked').map(function (x) { return x.getAttribute('data-tw-certsel'); });
      if (!picked.length) { toast('请先勾选要下载的奖状'); return; }
      var certs = d.certs.filter(function (c) { return picked.indexOf(c.id) >= 0 && c.dataUrl; });
      if (!certs.length) { toast('所选记录没有可下载的附件'); return; }
      certs.forEach(function (c, i) { setTimeout(function () { downloadCert(c); }, i * 250); });
      toast('开始下载 ' + certs.length + ' 个附件'); return;
    }
    if (a === 'period-save') {
      $$('[data-tw-ps]').forEach(function (inp) {
        var i = +inp.getAttribute('data-tw-ps'), k = inp.getAttribute('data-k');
        if (d.periods[i]) d.periods[i][k] = inp.value;
      });
      save(d); toast('作息时间已保存'); return;
    }
    if (a === 'tt-clear') {
      confirmBox('清空课表', '确定清空全部排课吗？此操作不可撤销。', function () { var d = db(); d.tt = {}; save(d); rerender(); toast('课表已清空'); }, true); return;
    }
    if (a === 'export') {
      var blob = new Blob([JSON.stringify(db(), null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = '教师管理系统备份_' + ymd() + '.json'; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000); toast('备份已导出'); return;
    }
    if (a === 'import') {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
      inp.style.display = 'none'; document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var f = inp.files[0]; inp.remove(); if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var o = JSON.parse(r.result);
            if (!o || typeof o !== 'object') throw new Error('bad');
            LS(KEY, o); state.page = 'home'; render(); toast('备份已恢复');
          } catch (err) { toast('文件格式不正确'); }
        };
        r.readAsText(f);
      });
      inp.click(); return;
    }
    if (a === 'wipe') {
      confirmBox('清空数据', '将删除教师管理系统的全部数据（课表、进度、作业、成绩、待办、档案），不可恢复。确定继续吗？', function () {
        localStorage.removeItem(KEY); state = { page: 'home', cls: '', exam: '', ttView: 'mine', ttCls: '', hwFilter: '', pgFilter: '', todoFilter: '' }; render(); toast('已清空');
      }, true); return;
    }
    if (a === 'game-wipe') {
      confirmBox('清空游戏数据', '将清空全部学生学习进度（星星、关卡、错题本、金榜积分、以文入道、笔阵争锋、随堂提问、成语每日、早读打卡）。<br><br>不影响：班级名单、语文/小题分成绩、教师待办、早读配置、班主任数据。<br><br>此操作不可恢复，确定继续吗？', function () {
        var KEYS = ['yuwen_learning_system_v1', 'keju_xiuxian_v1', 'yuwen_wy_rank_v1',
          'yuwen_wy_student_v1', 'yuwen_bt_students_v1', 'yuwen_wy_qibase_v1',
          'wq_ask_v1', 'yuwen_chengyu_daily_v1'];
        KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { } });
        // 按日期存储的早读打卡键：wq_zaodu_done_YYYY-MM-DD[_cid]
        try {
          Object.keys(localStorage).filter(function (k) { return k.indexOf('wq_zaodu_done_') === 0; })
            .forEach(function (k) { localStorage.removeItem(k); });
        } catch (e) { }
        // 同步重置内存态，避免当前页仍显示旧进度
        try { if (window.APP && APP.resetState) APP.resetState(); } catch (e) { }
        toast('游戏数据已清空');
      }, true); return;
    }
  }
  function addTodo(text) {
    if (!text) { toast('请输入待办内容'); return; }
    var d = db(); d.todos.unshift({ id: uid('td'), text: text, done: false, date: ymd(), ts: nowTs(),
      scope: (window.HEAD_CORE && HEAD_CORE.mode() === 'head') ? 'class' : 'teach' });
    save(d); rerender(); toast('已添加');
  }
  function hwSet(id, what) {
    var d = db(), x = d.homework.filter(function (h) { return h.id === id; })[0]; if (!x) return;
    if (what === 'done') { x.done = x.total || 0; }
    else { x.done = x.total || 0; x.status = '已批改'; }
    save(d); rerender(); toast(what === 'done' ? '已标记全部收齐' : '已标记批改完成');
  }

  /* ---------------- 板块切换 / 注册 ---------------- */
  function setTab(k, persist) {
    var pc = $('#stuPaneClass'), pt = $('#stuPaneTeacher');
    if (!pc || !pt) return;
    k = (k === 'teacher') ? 'teacher' : 'class';
    $$('#stuTabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-stu-tab') === k); });
    pc.classList.toggle('hidden', k !== 'class');
    pt.classList.toggle('hidden', k !== 'teacher');
    if (persist !== false) LS(TABKEY, k);
    if (k === 'teacher') { if (loginOK()) render(); else renderGate(); }
  }
  var origStu = A.renderers && A.renderers.stu;
  if (A.renderers) {
    A.renderers.stu = function () { if (origStu) origStu(); setTab(LS(TABKEY) || 'class', false); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTab(LS(TABKEY) || 'class', false); });
  else setTab(LS(TABKEY) || 'class', false);

  /* ---------------- 主体班级联动 ----------------
     切换主体班级后，清空各页的班级/考试筛选态并重绘，避免成绩管理、
     课表班级视图、进度/作业筛选仍停留在上一个班级，造成口径不一致。 */
  window.addEventListener('yuwen:class-change', function () {
    state.cls = ''; state.scoreCls = ''; state.exam = '';
    state.ttCls = ''; state.hwFilter = ''; state.pgFilter = '';
    try {
      if (window.STU_PROFILE && STU_PROFILE.setState) {
        STU_PROFILE.setState({ grade: '', cls: '', sid: '', examOpen: null });
      }
    } catch (e) { }
    var pane = $('#stuPaneTeacher');
    if (pane && !pane.classList.contains('hidden') && loginOK()) render();
  });
  /* 待办在「班级学生管理便签」与教师系统之间双向同步 */
  window.addEventListener('yuwen:todo-change', function () {
    if (loginOK() && (state.page === 'todos' || state.page === 'home')) {
      var pane = $('#stuPaneTeacher');
      if (pane && !pane.classList.contains('hidden')) render();
    }
  });
  window.addEventListener('storage', function (e) {
    if (e.key === 'yuwen_tw_v1' && loginOK()) {
      var pane = $('#stuPaneTeacher');
      if (pane && !pane.classList.contains('hidden')) render();
    }
  });

  window.teacherWB = { render: render, go: go, db: db, classes: classes, modeSwitcher: modeSwitcher };
})();
