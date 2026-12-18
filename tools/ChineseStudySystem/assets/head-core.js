/* ============================================================
   班主任模式 · 核心数据层 / 认证 / 多科成绩导入 / 统计
   v2.0
   新增 key：yuwen_tw_mode、yuwen_head_v1、yuwen_head_scores_v1、yuwen_head_auth_v1
   既有 yuwen_tw_v1 / yuwen_stu_v1 / CHINESE_SCORES 一律只读不改
   ============================================================ */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function num(v) { if (v == null || v === '') return null; var n = +v; return isFinite(n) ? n : null; }
  function toast(msg) {
    var t = $('.hw-toast'); if (!t) { t = document.createElement('div'); t.className = 'hw-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }

  var MODEKEY = 'yuwen_tw_mode';
  var HKEY = 'yuwen_head_v1';
  var SKEY = 'yuwen_head_scores_v1';
  var AKEY = 'yuwen_head_auth_v1';
  var SESSKEY = 'yuwen_head_session_v1';

  var SUBJECTS = ['语文', '数学', '英语', '生物', '政治', '历史', '物理', '化学', '地理'];
  var FULLMARK = { 语文: 150, 数学: 150, 英语: 150, 物理: 100, 化学: 100, 生物: 100, 政治: 100, 历史: 100, 地理: 100 };
  var QUESTIONS = [
    '我入职的年份（四位数字）',
    '我第一所任教学校的名称',
    '我教的第一届学生届别',
    '我最常去的那座城市',
    '我母亲的生日（如 0315）',
    '我大学就读的专业',
    '我最喜欢的一本教育类书籍',
    '我第一次带班主任的年份',
    '我的座右铭（四个字）',
    '我出生地的县/区名称'
  ];
  var DEF_CATEGORY = ['思想教育', '纪律管理', '卫生两操', '学习指导', '心理关怀', '家校联系', '突发事件', '其他'];

  function mode() { return LS(MODEKEY) === 'head' ? 'head' : 'subject'; }
  function setMode(m) { LS(MODEKEY, m === 'head' ? 'head' : 'subject'); }
  function hash(s) { var h = 5381; s = String(s || ''); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'h' + h.toString(36); }
  function normAns(s) { return String(s || '').replace(/\s|[\u3000]/g, '').replace(/[，,。．.、；;：:！!？?（）()【】\[\]"'"'’‘]/g, '').toLowerCase(); }
  function auth() { var a = LS(AKEY); return a && typeof a === 'object' ? a : {}; }
  function hasPwd() { return !!auth().hash; }
  function authed() { try { return sessionStorage.getItem(SESSKEY) === '1'; } catch (e) { return false; } }
  function masterOK(pwd) {
    var a = LS('yuwen_tw_auth_v1'); return !!(a && a.hash && hash(pwd) === a.hash);
  }
  function verifyPwd(pwd) { var a = auth(); if (a.hash && hash(pwd) === a.hash) { try { sessionStorage.setItem(SESSKEY, '1'); } catch (e) { } return true; } return false; }
  function verifyAnswer(ans) { var a = auth(); return !!(a.answerHash && hash(normAns(ans)) === a.answerHash); }
  function questionText() { var a = auth(); return a.qCustom || QUESTIONS[a.qIndex == null ? 0 : a.qIndex] || QUESTIONS[0]; }
  function setAuth(o) { var a = auth(); Object.keys(o).forEach(function (k) { a[k] = o[k]; }); LS(AKEY, a); }
  function resetPwdOnly(newPwd) { setAuth({ hash: hash(newPwd) }); toast('密码已重置，班务数据未改动'); }

  function defaults() {
    return {
      headClass: '', attendance: [], logs: [], contacts: [], stuExtra: {},
      categoryDict: DEF_CATEGORY.map(function (x) { return x; }),
      settings: { undergrad: null, special: null, line211: null, near: 10, weak: 5 },
      seeded: true
    };
  }
  function db() {
    var d = LS(HKEY); if (!d || typeof d !== 'object') d = defaults();
    var def = defaults();
    Object.keys(def).forEach(function (k) { if (d[k] === undefined) d[k] = def[k]; });
    ['attendance', 'logs', 'contacts', 'categoryDict'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = def[k]; });
    if (!d.stuExtra || typeof d.stuExtra !== 'object') d.stuExtra = {};
    if (!d.settings || typeof d.settings !== 'object') d.settings = def.settings;
    Object.keys(def.settings).forEach(function (k) { if (d.settings[k] === undefined) d.settings[k] = def.settings[k]; });
    d.logs.forEach(function (x) { if (!x.ext) x.ext = {}; });
    d.contacts.forEach(function (x) { if (!x.ext) x.ext = {}; });
    Object.keys(d.stuExtra).forEach(function (k) {
      var e = d.stuExtra[k]; if (!Array.isArray(e.tags)) e.tags = []; if (!Array.isArray(e.assess)) e.assess = [];
      if (!Array.isArray(e.quant)) e.quant = []; if (!e.ext) e.ext = {};
    });
    return d;
  }
  function save(d) { LS(HKEY, d || db()); }
  function scores() { var d = LS(SKEY); return d && Array.isArray(d.exams) ? d : { exams: [] }; }
  function saveScores(d) { LS(SKEY, d || scores()); }

  /* ---- 班级 / 学生：只读既有名单 ---- */
  function classes() {
    try { if (window.teacherWB && teacherWB.classes) return teacherWB.classes(); } catch (e) { }
    var s = LS('yuwen_stu_v1'); return (s && Array.isArray(s.classes)) ? s.classes.map(function (c) { return { id: c.id, name: c.name, n: (c.seats || []).filter(function (x) { return x && x.name; }).length }; }) : [];
  }
  function headClass() {
    var d = db(), cs = classes(), tw = LS('yuwen_tw_v1') || {}, meta = tw.meta || {};
    var marked = cs.filter(function (c) { return meta[c.id] && meta[c.id].head; });
    if (d.headClass && cs.some(function (c) { return c.id === d.headClass; })) return d.headClass;
    if (marked.length) return marked[0].id;
    return cs.length ? cs[0].id : '';
  }
  function clsName(cid) { var c = classes().filter(function (x) { return x.id === cid; })[0]; return c ? c.name : '—'; }
  function studentsOf(cid) {
    var s = LS('yuwen_stu_v1') || {}, c = (s.classes || []).filter(function (x) { return x.id === cid; })[0];
    if (!c) return [];
    return (c.seats || []).filter(function (x) { return x && x.name; }).map(function (x, i) {
      return { sid: String(x.sid || (i + 1)).replace(/\.0$/, ''), name: x.name, duty: x.duty || '' };
    });
  }
  function stuKey(st) { return 'S' + (st.sid || st.name); }
  function extraOf(sid) { var d = db(); return d.stuExtra['S' + sid] || { live: '', home: '', tags: [], assess: [], quant: [], ext: {} }; }

  /* ============================================================
     多科 .xls 导入：按表头识别 + 列分组，绝不固定列号
     ============================================================ */
  function headerRow(rows) {
    for (var i = 0; i < Math.min(6, rows.length); i++) {
      var r = rows[i] || [], flat = r.map(function (x) { return String(x == null ? '' : x).trim(); });
      if (flat.indexOf('姓名') >= 0 && (flat.indexOf('考号') >= 0 || flat.indexOf('学号') >= 0)) return { i: i, h: flat };
    }
    return null;
  }
  function mapColumns(h) {
    var m = { name: h.indexOf('姓名'), sid: -1, total: -1, gradeRank: -1, classRank: -1, classDelta: -1, gradeDelta: -1, subjects: [] };
    ['考号', '学号'].some(function (k) { var i = h.indexOf(k); if (i >= 0) { m.sid = i; return true; } return false; });
    h.forEach(function (t, i) { if (m.total < 0 && /^总分/.test(t)) m.total = i; });
    // 总分区之后的排名/进退步（限定在第一个科目列之前）
    var firstSub = -1;
    h.forEach(function (t, i) { if (firstSub < 0 && SUBJECTS.indexOf(t) >= 0) firstSub = i; });
    if (firstSub < 0) firstSub = h.length;
    for (var i = 0; i < firstSub; i++) {
      if (h[i] === '年级排名' && m.gradeRank < 0) m.gradeRank = i;
      if (h[i] === '班级排名' && m.classRank < 0) m.classRank = i;
      if (/班级进退步|班排进退/.test(h[i]) && m.classDelta < 0) m.classDelta = i;
      if (/年级进退步|级排进退/.test(h[i]) && m.gradeDelta < 0) m.gradeDelta = i;
    }
    // 科目分组：从科目名起，收集其后的 赋分 / 班级排名 / 年级排名，遇下一个科目名终止
    var subIdx = [];
    h.forEach(function (t, i) { if (SUBJECTS.indexOf(t) >= 0) subIdx.push({ name: t, col: i }); });
    subIdx.forEach(function (s, k) {
      var end = k + 1 < subIdx.length ? subIdx[k + 1].col : h.length;
      var g = { name: s.name, col: s.col, assign: -1, classRank: -1, gradeRank: -1 };
      for (var j = s.col + 1; j < end; j++) {
        if (/赋分/.test(h[j]) && g.assign < 0) g.assign = j;
        else if (h[j] === '班级排名' && g.classRank < 0) g.classRank = j;
        else if (h[j] === '年级排名' && g.gradeRank < 0) g.gradeRank = j;
      }
      m.subjects.push(g);
    });
    return m;
  }
  function cellNum(row, col) { return col >= 0 ? num(row[col]) : null; }
  function parseSheet(sh) {
    var hr = headerRow(sh.rows || []); if (!hr) return null;
    var m = mapColumns(hr.h); if (m.name < 0 || m.sid < 0 || !m.subjects.length) return null;
    var out = [];
    for (var i = hr.i + 1; i < sh.rows.length; i++) {
      var row = sh.rows[i] || [];
      var name = String(row[m.name] == null ? '' : row[m.name]).trim();
      var sid = String(row[m.sid] == null ? '' : row[m.sid]).trim().replace(/\.0$/, '');
      if (!name || !/^\d+$/.test(sid)) continue;
      var sub = {}, sr = {}, assign = {};
      m.subjects.forEach(function (g) {
        var v = cellNum(row, g.col); if (v != null) sub[g.name] = v;
        var cr = cellNum(row, g.classRank), gr = cellNum(row, g.gradeRank);
        sr[g.name] = { cls: cr, grade: gr };
        var av = cellNum(row, g.assign); if (av != null) assign[g.name] = av;
      });
      var total = cellNum(row, m.total);
      if (total == null && !Object.keys(sub).length) continue;
      out.push({
        sid: sid, name: name, total: total, scores: sub, subjectRanks: sr, assign: assign,
        classRank: cellNum(row, m.classRank), gradeRank: cellNum(row, m.gradeRank),
        classDelta: cellNum(row, m.classDelta), gradeDelta: cellNum(row, m.gradeDelta)
      });
    }
    if (!out.length) return null;
    return { name: String(sh.name || '').trim(), cid: '', date: '', rows: out, subjects: m.subjects.map(function (g) { return g.name; }),
      params: { gradeAvg: {}, undergrad: null, special: null, line211: null } };
  }
  function examsFromSheets(sheets) {
    var exams = [];
    (sheets || []).forEach(function (sh) { var e = parseSheet(sh); if (e) { e.id = uid('hex'); exams.push(e); } });
    return { exams: exams, total: exams.reduce(function (n, e) { return n + e.rows.length; }, 0), sheetCount: (sheets || []).length };
  }
  function importWorkbook(ab) {
    var wb = window.XLS_READ ? XLS_READ.read(ab) : null;
    if (!wb || !wb.sheets) return { exams: [], total: 0, sheetCount: 0 };
    return examsFromSheets(wb.sheets);
  }
  function csvLine(s) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '"') { if (q && s.charAt(i + 1) === '"') { cur += '"'; i++; } else q = !q; }
      else if (c === ',' && !q) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur); return out;
  }
  function importCsv(text) {
    var rows = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(csvLine)
      .filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
    return examsFromSheets([{ name: '导入成绩单', rows: rows }]);
  }
  function commitExams(exams) {
    var s = scores();
    exams.forEach(function (e) {
      var old = s.exams.filter(function (x) { return x.id === e.id; })[0];
      if (old) { Object.keys(e).forEach(function (k) { old[k] = e[k]; }); }
      else s.exams.push(e);
    });
    s.exams.sort(function (a, b) { return String(a.date || a.name).localeCompare(String(b.date || b.name)); });
    saveScores(s);
    try { window.dispatchEvent(new CustomEvent('yuwen:head-scores-change')); } catch (e) { }
  }
  /* ---- 成绩维护：删除单场 / 清空全部 / 逐生编辑或删除分数 ---- */
  function broadcastScores() { try { window.dispatchEvent(new CustomEvent('yuwen:head-scores-change')); } catch (e) { } }
  function delExam(id) {
    var s = scores(), before = s.exams.length;
    s.exams = s.exams.filter(function (x) { return x.id !== id; });
    if (s.exams.length !== before) { saveScores(s); broadcastScores(); }
    return before - s.exams.length;
  }
  function clearScores(cid) {
    var s = scores(), before = s.exams.length;
    s.exams = cid ? s.exams.filter(function (x) { return x.cid !== cid; }) : [];
    var n = before - s.exams.length;
    if (n) { saveScores(s); broadcastScores(); }
    return n;
  }
  function findRow(ex, sid) {
    return (ex.rows || []).filter(function (r) { return String(r.sid) === String(sid); })[0] || null;
  }
  /* patch: { total:Number|null, scores:{科目:Number|null}, classRank, gradeRank }；null 表示删除该值 */
  function setRowScore(examId, sid, patch) {
    var s = scores(), ex = s.exams.filter(function (x) { return x.id === examId; })[0];
    if (!ex) return false;
    var row = findRow(ex, sid); if (!row) return false;
    if (patch.total !== undefined) {
      if (patch.total == null) delete row.total; else row.total = patch.total;
    }
    if (patch.scores) {
      row.scores = row.scores || {};
      Object.keys(patch.scores).forEach(function (sub) {
        var v = patch.scores[sub];
        if (v == null) delete row.scores[sub]; else row.scores[sub] = v;
      });
    }
    ['classRank', 'gradeRank'].forEach(function (k) {
      if (patch[k] !== undefined) { if (patch[k] == null) delete row[k]; else row[k] = patch[k]; }
    });
    saveScores(s); broadcastScores(); return true;
  }
  function delRow(examId, sid) {
    var s = scores(), ex = s.exams.filter(function (x) { return x.id === examId; })[0];
    if (!ex) return false;
    var before = (ex.rows || []).length;
    ex.rows = (ex.rows || []).filter(function (r) { return String(r.sid) !== String(sid); });
    if (ex.rows.length !== before) { saveScores(s); broadcastScores(); }
    return before - ex.rows.length;
  }
  function examsFor(cid) { return scores().exams.filter(function (e) { return !cid || e.cid === cid; }); }
  function latestExam(cid) { var a = examsFor(cid); return a.length ? a[a.length - 1] : null; }

  /* ---- 统计 ---- */
  function avgs(exam) {
    var out = {}, subs = exam.subjects || [], n = exam.rows.length;
    subs.forEach(function (s) {
      var v = exam.rows.map(function (r) { return r.scores[s]; }).filter(function (x) { return x != null; });
      out[s] = v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * 10) / 10 : null;
    });
    var tv = exam.rows.map(function (r) { return r.total; }).filter(function (x) { return x != null; });
    out.total = tv.length ? Math.round(tv.reduce(function (a, b) { return a + b; }, 0) / tv.length * 10) / 10 : null;
    return out;
  }
  function gradeAvgs(exam) { return (exam.params && exam.params.gradeAvg) || {}; }
  function lineOf(exam, key) { return num(exam.params && exam.params[key]); }
  function nearBand(exam, total) {
    var st = db().settings, near = +st.near || 10, out = [];
    [['line211', '冲 211'], ['special', '特控临界'], ['undergrad', '本科临界']].forEach(function (p) {
      var v = lineOf(exam, p[0]); if (v == null || total == null) return;
      if (Math.abs(total - v) <= near) out.push(p[1]);
    });
    return out;
  }
  function weakSubjects(exam, row) {
    var a = avgs(exam), st = db().settings, w = +st.weak || 5;
    return Object.keys(row.scores || {}).filter(function (s) { return a[s] != null && row.scores[s] < a[s] - w; });
  }
  /* 六科相对班均达标度：得分率 ÷ 班均得分率 × 100，满分按学科默认表 */
  function radarData(exam, row) {
    var a = avgs(exam), subs = (exam.subjects || []).slice(0, 6);
    return subs.map(function (s) {
      var full = FULLMARK[s] || 100, v = row.scores[s], av = a[s];
      if (v == null || !av) return { label: s, value: 0 };
      return { label: s, value: Math.max(0, Math.min(160, Math.round((v / full) / (av / full) * 100))) };
    });
  }
  function trendOf(sid, cid, name) {
    var out = [];
    examsFor(cid).forEach(function (e) {
      var r = e.rows.filter(function (x) {
        return (sid != null && String(x.sid) === String(sid)) || (name && x.name === name);
      })[0]; if (!r) return;
      out.push({ name: e.name, date: e.date || '', cls: r.classRank, grade: r.gradeRank });
    });
    return out;
  }
  function coverage(cid) {
    var st = studentsOf(cid), d = LS('wq_ask_v1'), asked = {};
    try {
      var rec = d && (d.history || d.records || d.asked || []);
      if (Array.isArray(rec)) rec.forEach(function (x) { if (x && (x.name || x.sid)) asked[String(x.sid || x.name)] = 1; });
      else if (d && typeof d === 'object') Object.keys(d).forEach(function (k) { if (/^S?\d|^N/.test(k)) asked[k] = 1; });
    } catch (e) { }
    var n = st.filter(function (s) { return asked['S' + s.sid] || asked[s.sid] || asked[s.name]; }).length;
    return { n: n, total: st.length, pct: st.length ? Math.round(n / st.length * 100) : 0 };
  }

  /* ---- 二次密码门：通过后才执行 cb ---- */
  function guard(cb, title) {
    if (!hasPwd()) { setupGuard(cb, title); return; }
    if (authed()) { cb(); return; }
    var M = window.TW_MODAL;
    if (!M || !M.custom) { if (window.confirm('需要二次密码')) cb(); return; }
    M.custom({
      title: title || '敏感信息 · 二次验证',
      html: '<p class="hw-tip">此页含家庭情况、谈话与家校沟通记录，需再次验证身份。</p>' +
        '<div class="tw-field"><label>二次密码</label><input class="tw-inp" type="password" id="hgPwd" autofocus placeholder="请输入二次密码"></div>' +
        '<div class="hw-link"><a href="javascript:;" id="hgForget">忘记密码？用密保问题重置</a></div>',
      actions: [
        { label: '取消' },
        { label: '验证', cls: 'dark', fn: function (m) { if (verifyPwd($('#hgPwd', m).value)) { cb(); return true; } toast('密码不对'); return false; }, keep: false }
      ],
      mount: function (m) {
        var a = $('#hgForget', m); if (a) a.addEventListener('click', function () { $('.tw-mask').remove(); forgetGuard(cb, title); });
      }
    });
  }
  function setupGuard(cb, title) {
    var M = window.TW_MODAL; if (!M || !M.custom) { cb(); return; }
    var opts = QUESTIONS.map(function (q, i) { return '<option value="' + i + '">' + esc(q) + '</option>'; }).join('') + '<option value="custom">自定义问题…</option>';
    M.custom({
      title: '首次使用 · 设置二次密码',
      html: '<p class="hw-tip">班级档案里的家庭情况、谈话记录属于敏感信息。设一道独立的门，防的是教室电脑上被顺手翻看；数据仍只在本机。</p>' +
        '<div class="tw-field"><label>二次密码</label><input class="tw-inp" type="password" id="hsPwd" autofocus></div>' +
        '<div class="tw-field"><label>确认密码</label><input class="tw-inp" type="password" id="hsPwd2"></div>' +
        '<div class="tw-field"><label>密保问题</label><select class="tw-inp" id="hsQ">' + opts + '</select></div>' +
        '<div class="tw-field" id="hsQCustomWrap" style="display:none"><label>自定义问题</label><input class="tw-inp" id="hsQCustom"></div>' +
        '<div class="tw-field"><label>密保答案</label><input class="tw-inp" id="hsAns" placeholder="用于忘记密码时重置"></div>',
      actions: [{ label: '取消' }, { label: '设置并进入', cls: 'dark', fn: function (m) {
        var p = $('#hsPwd', m).value.trim(), p2 = $('#hsPwd2', m).value.trim(), q = $('#hsQ', m).value, ans = $('#hsAns', m).value.trim();
        if (!p || p !== p2) { toast('两次密码不一致'); return false; }
        if (!ans) { toast('请填密保答案'); return false; }
        var o = { hash: hash(p), qIndex: q === 'custom' ? null : +q, qCustom: q === 'custom' ? $('#hsQCustom', m).value.trim() : '', answerHash: hash(normAns(ans)) };
        if (q === 'custom' && !o.qCustom) { toast('请填自定义问题'); return false; }
        setAuth(o); try { sessionStorage.setItem(SESSKEY, '1'); } catch (e) { } cb(); return true;
      } }],
      mount: function (m) {
        var s = $('#hsQ', m), w = $('#hsQCustomWrap', m);
        s.addEventListener('change', function () { w.style.display = s.value === 'custom' ? '' : 'none'; });
      }
    });
  }
  function forgetGuard(cb, title) {
    var M = window.TW_MODAL; if (!M || !M.custom) return;
    M.custom({
      title: '重置二次密码 · 只清密码，不清数据',
      html: '<p class="hw-tip">密保问题：' + esc(questionText()) + '</p>' +
        '<div class="tw-field"><label>密保答案</label><input class="tw-inp" id="hfAns" autofocus></div>' +
        '<div class="tw-field"><label>新二次密码</label><input class="tw-inp" type="password" id="hfPwd"></div>' +
        '<div class="hr"></div>' +
        '<p class="hw-tip">答案也忘了？可用教师系统主密码强制重置。</p>' +
        '<div class="tw-field"><label>教师系统主密码</label><input class="tw-inp" type="password" id="hfMaster"></div>',
      actions: [{ label: '取消' }, { label: '重置', cls: 'dark', fn: function (m) {
        var ok = verifyAnswer($('#hfAns', m).value) || masterOK($('#hfMaster', m).value);
        if (!ok) { toast('答案或主密码不对'); return false; }
        var p = $('#hfPwd', m).value.trim(); if (!p) { toast('请填新密码'); return false; }
        resetPwdOnly(p); try { sessionStorage.setItem(SESSKEY, '1'); } catch (e) { } cb(); return true;
      } }]
    });
  }

  /* ---- 整包 JSON 导出 / 导入 ---- */
  function exportJson() {
    var o = { app: '语文学习系统·班主任模式', version: '2.0', exportedAt: new Date().toISOString(),
      head: db(), scores: scores(), auth: auth(), mode: mode() };
    return JSON.stringify(o, null, 2);
  }
  function importJson(text) {
    var o = JSON.parse(text);
    if (!o || !o.head) throw new Error('不是有效的班务备份文件');
    LS(HKEY, o.head); if (o.scores) LS(SKEY, o.scores); if (o.auth) LS(AKEY, o.auth);
    return { exams: (o.scores && o.scores.exams || []).length, logs: (o.head.logs || []).length };
  }
  function downloadText(name, text, mime) {
    var blob = new Blob(['\ufeff' + text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  window.HEAD_CORE = {
    MODEKEY: MODEKEY, HKEY: HKEY, SKEY: SKEY, AKEY: AKEY, SESSKEY: SESSKEY,
    SUBJECTS: SUBJECTS, FULLMARK: FULLMARK, QUESTIONS: QUESTIONS,
    mode: mode, setMode: setMode, esc: esc, LS: LS, uid: uid, ymd: ymd, num: num, toast: toast,
    db: db, save: save, scores: scores, saveScores: saveScores,
    classes: classes, headClass: headClass, clsName: clsName, studentsOf: studentsOf, stuKey: stuKey, extraOf: extraOf,
    hash: hash, hasPwd: hasPwd, authed: authed, verifyPwd: verifyPwd, masterOK: masterOK, questionText: questionText, setAuth: setAuth,
    guard: guard, setupGuard: setupGuard, forgetGuard: forgetGuard,
    importWorkbook: importWorkbook, importCsv: importCsv, commitExams: commitExams, examsFor: examsFor, latestExam: latestExam,
    delExam: delExam, clearScores: clearScores, setRowScore: setRowScore, delRow: delRow, findRow: findRow,
    avgs: avgs, gradeAvgs: gradeAvgs, lineOf: lineOf, nearBand: nearBand, weakSubjects: weakSubjects,
    radarData: radarData, trendOf: trendOf, coverage: coverage,
    exportJson: exportJson, importJson: importJson, downloadText: downloadText
  };
})();
