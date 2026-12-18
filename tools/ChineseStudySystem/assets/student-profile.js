/* ============================================================
   教师管理系统 · 学生画像（独立模块）· v2.0
   - 导航栏选「年级 / 班级 / 学生」→ 展示该生画像
   - v2.0：宿舍楼栋号 / 宿舍号 / 床位 / 父母姓名与联系方式，支持模板整班上传
   - 画像：生日、电话、班级职务、父母信息（可编辑，存本机）
   - 语文每次考试成绩：点击任一场 → 弹出该次小题分小窗
   - 小题分格式与上传模板一致（第一次小题分(语文).xls）
   依赖：teacher-workbench 内部数据均从 localStorage 读取
   ============================================================ */
(function () {
  'use strict';
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function norm(v) { return String(v == null ? '' : v).replace(/\.0$/, '').trim(); }

  var PKEY = 'yuwen_stu_profile_v1';
  /* ---- 学生信息自主上传：宿舍 + 家长联系方式（v2.0）---- */
  var INFO_FIELDS = [
    { key: 'dormBuilding', label: '宿舍楼栋号', cols: ['宿舍楼栋号', '楼栋号', '宿舍楼', '楼栋'] },
    { key: 'dormRoom', label: '宿舍号', cols: ['宿舍号', '宿舍', '寝室号'] },
    { key: 'bed', label: '床位', cols: ['床位', '床位号'] },
    { key: 'fatherName', label: '父亲姓名', cols: ['父亲姓名', '父亲', '家长一姓名'] },
    { key: 'fatherPhone', label: '父亲联系方式', cols: ['父亲联系方式', '父亲电话', '家长一联系方式'] },
    { key: 'motherName', label: '母亲姓名', cols: ['母亲姓名', '母亲', '家长二姓名'] },
    { key: 'motherPhone', label: '母亲联系方式', cols: ['母亲联系方式', '母亲电话', '家长二联系方式'] }
  ];
  var INFO_HEADERS = ['姓名', '学号', '班级'].concat(INFO_FIELDS.map(function (f) { return f.cols[0]; }))
    .concat(['生日', '联系电话', '班级职务', '备注']);
  var state = { grade: '', cls: '', sid: '', examOpen: null, spfExam: '', spfFold: {}, spSearch: '' };

  function gradeOf(name) {
    var m = String(name || '').match(/(高一|高二|高三|初一|初二|初三)/);
    return m ? m[1] : '其他';
  }
  function classes() {
    var s = LS('yuwen_stu_v1') || {};
    return (s.classes || []).map(function (c) {
      return { id: c.id, name: c.name || '', n: (c.seats || []).filter(function (x) { return x && x.name; }).length, seats: c.seats || [] };
    });
  }
  function studentsOf(cid) {
    var c = classes().filter(function (x) { return x.id === cid; })[0];
    return c ? c.seats.filter(function (s) { return s && s.name; }) : [];
  }
  function grades() {
    var seen = {}, out = [];
    classes().forEach(function (c) { var g = gradeOf(c.name); if (!seen[g]) { seen[g] = 1; out.push(g); } });
    var order = ['高一', '高二', '高三', '初一', '初二', '初三', '其他'];
    out.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return out;
  }
  function profileDB() { var d = LS(PKEY); return d && typeof d === 'object' ? d : {}; }
  function pkey(stu) { return stu.sid ? ('S' + stu.sid) : ('N' + stu.name); }
  function allStudents() {
    var out = [];
    classes().forEach(function (c) { (c.seats || []).forEach(function (s) { if (s && s.name) out.push(s); }); });
    return out;
  }
  function infoOf(stu) { return profileDB()[pkey(stu)] || {}; }
  function infoValue(pf, key) {
    var v = pf && pf[key];
    if (!v && key === 'fatherName') v = pf && pf.father;
    if (!v && key === 'motherName') v = pf && pf.mother;
    return v || '';
  }
  function broadcastInfoChange() {
    try { window.dispatchEvent(new CustomEvent('yuwen:stu-info-change')); } catch (e) { }
    try { document.dispatchEvent(new CustomEvent('yuwen:stu-info-change')); } catch (e) { }
  }
  function downloadText(name, text, mime) {
    var blob = new Blob(['\ufeff' + text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function downloadInfoTemplate() {
    downloadText('学生信息导入模板.csv', INFO_HEADERS.join(','), 'text/csv;charset=utf-8');
    toast('模板已下载：按表头填写后从同一入口上传');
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
  function findCol(h, names) {
    var found = -1;
    (names || []).some(function (n) { var i = h.indexOf(n); if (i >= 0) { found = i; return true; } return false; });
    return found;
  }
  function parseInfoRows(rows) {
    var list = (rows || []).filter(function (r) { return Array.isArray(r); });
    var hi = -1, h = null;
    for (var i = 0; i < Math.min(8, list.length); i++) {
      var hh = (list[i] || []).map(norm);
      var hasKey = findCol(hh, ['姓名']) >= 0 &&
        (findCol(hh, ['学号', '考号']) >= 0 || INFO_FIELDS.some(function (f) { return findCol(hh, f.cols) >= 0; }));
      if (hasKey) { hi = i; h = hh; break; }
    }
    if (!h) return { error: '未识别到表头。请下载模板，保留「姓名」及宿舍/家长字段表头后再上传。' };
    var m = {
      name: findCol(h, ['姓名']), sid: findCol(h, ['学号', '考号']), cls: findCol(h, ['班级', '行政班级']),
      birth: findCol(h, ['生日', '出生日期']), phone: findCol(h, ['联系电话', '学生电话', '手机号']),
      duty: findCol(h, ['班级职务', '职务']), note: findCol(h, ['备注'])
    };
    INFO_FIELDS.forEach(function (f) { m[f.key] = findCol(h, f.cols); });
    var out = [];
    for (var j = hi + 1; j < list.length; j++) {
      var row = list[j] || [];
      var name = m.name >= 0 ? norm(row[m.name]) : '';
      if (!name || name === '姓名' || name === '示例学生') continue;
      var rec = { name: name, sid: m.sid >= 0 ? norm(row[m.sid]) : '', cls: m.cls >= 0 ? norm(row[m.cls]) : '' };
      INFO_FIELDS.forEach(function (f) { rec[f.key] = m[f.key] >= 0 ? norm(row[m[f.key]]) : ''; });
      rec.birth = m.birth >= 0 ? norm(row[m.birth]) : '';
      rec.phone = m.phone >= 0 ? norm(row[m.phone]) : '';
      rec.duty = m.duty >= 0 ? norm(row[m.duty]) : '';
      rec.note = m.note >= 0 ? norm(row[m.note]) : '';
      out.push(rec);
    }
    if (!out.length) return { error: '表头识别成功，但没有可用数据行。姓名不能为空。' };
    return { rows: out };
  }
  function parseInfoCsv(text) {
    var rows = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(csvLine)
      .filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
    return parseInfoRows(rows);
  }
  function parseInfoWorkbook(ab) {
    var wb = window.XLS_READ ? XLS_READ.read(ab) : null;
    if (!wb || !wb.sheets || !wb.sheets.length) return { error: '无法读取该 .xls 文件，请改用模板导出的 .csv。' };
    return parseInfoRows(wb.sheets[0].rows || []);
  }
  function commitInfoRows(parsed, cid) {
    var d = profileDB(), pool = cid ? studentsOf(cid) : allStudents();
    var cls = cid ? (classes().filter(function (c) { return c.id === cid; })[0] || {}) : {};
    var clsName = norm(cls.name);
    var updated = 0, skipped = 0, unmatched = [];
    (parsed.rows || []).forEach(function (r) {
      if (clsName && r.cls && norm(r.cls) !== clsName) { skipped++; return; }
      var match = null;
      if (r.sid) match = pool.filter(function (s) { return norm(s.sid) === norm(r.sid); })[0];
      if (!match && r.name) match = pool.filter(function (s) { return s.name === r.name; })[0];
      if (!match) { skipped++; unmatched.push(r.name || r.sid); return; }
      var key = pkey(match), rec = d[key] = d[key] || {};
      INFO_FIELDS.forEach(function (f) { if (r[f.key]) rec[f.key] = r[f.key]; });
      if (r.birth) rec.birth = r.birth;
      if (r.phone) rec.phone = r.phone;
      if (r.duty) rec.duty = r.duty;
      if (r.note) rec.note = r.note;
      if (rec.fatherName) rec.father = rec.fatherName;
      if (rec.motherName) rec.mother = rec.motherName;
      rec.infoUpdatedAt = new Date().toISOString();
      updated++;
    });
    LS(PKEY, d);
    if (updated) broadcastInfoChange();
    return { updated: updated, skipped: skipped, unmatched: unmatched };
  }
  function importStudentInfoFile(file, cid, cb) {
    var done = cb || function () { };
    if (!file) return;
    var isCsv = /\.(csv|txt)$/i.test(file.name), isXls = /\.xls$/i.test(file.name);
    if (!isCsv && !isXls) { done({ ok: false, msg: '只支持 .xls 或 .csv 模板文件。' }); return; }
    var r = new FileReader();
    r.onload = function () {
      try {
        var parsed = isCsv ? parseInfoCsv(r.result) : parseInfoWorkbook(r.result);
        if (parsed.error) { done({ ok: false, msg: parsed.error }); return; }
        var res = commitInfoRows(parsed, cid);
        var msg = '已更新 ' + res.updated + ' 名学生信息';
        if (res.skipped) msg += '，跳过 ' + res.skipped + ' 行（班级不符或未匹配）';
        done({ ok: true, updated: res.updated, skipped: res.skipped, unmatched: res.unmatched, msg: msg });
      } catch (err) { done({ ok: false, msg: '解析失败：' + (err && err.message ? err.message : err) }); }
    };
    if (isCsv) r.readAsText(file, 'utf-8'); else r.readAsArrayBuffer(file);
  }

  /* ---- 该生语文成绩：合并「教师录入考试」与「内置语文成绩」---- */
  function examsOfStudent(stu) {
    var out = [];
    // 教师录入
    var tw = LS('yuwen_tw_v1') || {};
    (tw.exams || []).forEach(function (e) {
      var k = (stu.sid ? 'S' + stu.sid : 'N' + stu.name);
      var v = e.scores && e.scores[k] !== undefined ? e.scores[k] : null;
      if (v === null && e.scores) {
        Object.keys(e.scores).forEach(function (kk) { if (kk.replace(/^S/, '') === String(stu.sid) && v == null) v = e.scores[kk]; });
      }
      if (v != null && v !== '') out.push({ name: e.name, date: e.date, full: e.full || 150, score: +v, cls: e.cid, src: 'tw' });
    });
    // 内置语文成绩（含班级排名）— 按名字/学号匹配
    var D = window.CHINESE_SCORES;
    (D && D.classes || []).forEach(function (cd) {
      (cd.exams || []).forEach(function (ex) {
        var row = (ex.rows || []).filter(function (r) {
          return (stu.sid && String(r.sid) === String(stu.sid)) || (r.name && r.name === stu.name);
        })[0];
        if (row) out.push({ name: ex.name, date: '', full: D.full || 150, score: row.s, rank: row.r, cls: cd.name, src: 'builtin' });
      });
    });
    // 去重（同名同分）
    var seen = {}, uniq = [];
    out.forEach(function (x) {
      var k = x.name + '|' + x.score;
      if (!seen[k]) { seen[k] = 1; uniq.push(x); }
    });
    return uniq;
  }

  /* ---- 年级排名（跨班按同场分数）---- */
  function gradeRank(exName, score) {
    var D = window.CHINESE_SCORES, vals = [];
    (D && D.classes || []).forEach(function (cd) {
      (cd.exams || []).forEach(function (ex) {
        if (ex.name !== exName) return;
        (ex.rows || []).forEach(function (r) { vals.push(r.s); });
      });
    });
    if (!vals.length) return '—';
    vals.sort(function (a, b) { return b - a; });
    var r = vals.filter(function (v) { return v > score; }).length + 1;
    return r + ' / ' + vals.length;
  }

  /* ---- 小题分：优先已上传数据，其次内置样例（XTF_DATA 统一数据源） ---- */
  function xiaoFen(stu, clsName) {
    var X = (window.XTF_DATA && XTF_DATA.get) ? XTF_DATA.get(clsName) : null;
    if (!X) {
      var B = window.XIAOTIFEN; if (!B) return null;
      var norm0 = function (s) { return String(s).replace(/（/g, '(').replace(/）/g, ')').replace(/\(/g, '').replace(/\)/g, ''); };
      var cd0 = (B.classes || []).filter(function (c) { return norm0(c.name) === norm0(clsName); })[0];
      if (!cd0) return null;
      X = { items: B.items || [], rows: cd0.rows || [], exam: B.exam, src: B.src, builtin: true };
    }
    var row = (X.rows || []).filter(function (r) {
      return (stu.sid && String(r.sid) === String(stu.sid)) || (r.name && r.name === stu.name);
    })[0];
    return row ? { row: row, items: X.items || [], exam: X.exam, src: X.src, builtin: X.builtin } : null;
  }

  function html() {
    var gs = grades(), cs = classes();
    if (!state.grade || gs.indexOf(state.grade) < 0) state.grade = gs[0] || '';
    var clsList = cs.filter(function (c) { return gradeOf(c.name) === state.grade; });
    if (!clsList.some(function (c) { return c.id === state.cls; })) state.cls = clsList.length ? clsList[0].id : '';
    var stus = studentsOf(state.cls);
    if (!stus.some(function (s) { return pkey(s) === state.sid; })) state.sid = stus.length ? pkey(stus[0]) : '';
    var stu = stus.filter(function (s) { return pkey(s) === state.sid; })[0];
    var clsName = clsList.filter(function (c) { return c.id === state.cls; })[0];
    clsName = clsName ? clsName.name : '';
    var pf = profileDB()[state.sid] || {};

    var h = '<div class="tw-pagehead"><div class="tw-head-txt"><h2>学生画像</h2>' +
      '<div class="d">年级 → 班级 → 学生 · 个人信息与语文成绩一览 · 点击成绩看小题分</div></div>' +
      '<div class="tw-head-acts">' +
      '<button class="tw-btn light sm" data-sp-info-template="1">下载信息模板</button>' +
      '<button class="tw-btn dark sm" data-sp-info-upload="1">上传学生信息</button>' +
      '<input type="file" id="spInfoFile" accept=".xls,.csv,.txt" style="display:none">' +
      '</div></div>';
    h += '<div class="sp-layout"><div class="sp-picker">' +
      '<div class="tw-panel"><div class="tw-pt">① 选择年级</div><div class="sp-chips">' +
      gs.map(function (g) { return '<button data-sp-grade="' + esc(g) + '" class="' + (g === state.grade ? 'on' : '') + '">' + esc(g) + '</button>'; }).join('') +
      '</div><div class="tw-pt" style="margin-top:12px;">② 选择班级</div><div class="sp-chips">' +
      clsList.map(function (c) { return '<button data-sp-cls="' + esc(c.id) + '" class="' + (c.id === state.cls ? 'on' : '') + '">' + esc(c.name) + '<em>' + c.n + '人</em></button>'; }).join('') +
      '</div><div class="tw-pt" style="margin-top:12px;">③ 选择学生</div>' +
      '<div class="sp-search"><input type="search" class="tw-inp sp-search-inp" data-sp-search placeholder="搜索姓名 / 学号" value="' + esc(state.spSearch || '') + '"><span class="sp-search-clear" data-sp-search-clear role="button" title="清空"' + (state.spSearch ? '' : ' hidden') + '>×</span></div>' +
      '<div class="sp-stulist">' +
      (stus.length ? stus.map(function (s) {
        var sk = (String(s.name || '') + ' ' + String(s.sid || '')).toLowerCase();
        var hid = state.spSearch && sk.indexOf(state.spSearch.toLowerCase().trim()) < 0;
        return '<button data-sp-stu="' + esc(pkey(s)) + '" data-sk="' + esc(sk) + '" class="' + (pkey(s) === state.sid ? 'on' : '') + (hid ? ' is-hid' : '') + '"><span>' + esc(s.name) + '</span><small>' + esc(s.sid || '') + '</small></button>';
      }).join('') : '<div class="tw-empty">该班暂无学生</div>') +
      '<div class="sp-search-none" hidden>未找到匹配的学生</div>' +
      '</div></div></div>';

    h += '<div class="sp-main">';
    if (stu) {
      var exams = examsOfStudent(stu);
      h += '<div class="tw-panel sp-card"><div class="sp-card-hd">' +
        '<div class="sp-avatar">' + esc(stu.name.slice(0, 1)) + '</div>' +
        '<div><h3>' + esc(stu.name) + '</h3><div class="sp-meta">' + esc(clsName) + ' · 学号 ' + esc(stu.sid || '—') + (stu.role ? ' · ' + esc(stu.role) : '') + '</div></div>' +
        '<span class="grow"></span><button class="tw-btn light sm" data-sp-edit="1">✎ 编辑画像</button></div>';
      h += '<div class="sp-grid">' +
        spField('生日', pf.birth, 'birth') + spField('联系电话', pf.phone, 'phone') +
        spField('班级职务', pf.duty || stu.role, 'duty') +
        spField('备注', pf.note, 'note') +
        '</div>';
      h += '<div class="sp-subhd">住宿与家长信息 <span class="hw-inline-tip">可点右上「上传学生信息」整班导入</span></div>';
      h += '<div class="sp-grid sp-info-grid">' + INFO_FIELDS.map(function (f) {
        return spField(f.label, infoValue(pf, f.key), f.key);
      }).join('') + '</div></div>';
      if (state.examOpen === null) state.examOpen = defaultExamIdx(exams);
      if (state.examOpen >= exams.length) state.examOpen = exams.length - 1;
      h += '<div class="tw-panel"><div class="tw-pt">语文考试成绩 <span class="sp-hint">点击任一场展开该次逐题小题分</span></div>' +
        (exams.length ? '<div class="sp-exams">' + exams.map(function (e, i) {
          var on = i === state.examOpen;
          return '<div class="sp-exam-wrap' + (on ? ' open' : '') + '">' +
            '<button class="sp-exam" data-sp-exam="' + i + '">' +
            '<span class="sp-exam-name">' + esc(e.name) + '</span>' +
            '<span class="sp-exam-score">' + esc(e.score) + '<small> / ' + esc(e.full) + '</small></span>' +
            '<span class="sp-exam-rank">班排 ' + esc(e.rank || '—') + ' · 年级排 ' + esc(gradeRank(e.name, e.score)) + '</span>' +
            '<span class="sp-exam-go">' + (on ? '收起 ▲' : '小题分 ▼') + '</span></button>' +
            (on ? xiaoFenTable(e, stu, clsName) : '') +
            '</div>';
        }).join('') + '</div>' : '<div class="tw-empty">暂无该生语文成绩记录</div>') + '</div>';
      h += fullView(stu, clsName);
      // 缓存，供点击小题分使用
      _cache = { stu: stu, clsName: clsName, exams: exams };
    } else {
      h += '<div class="tw-panel"><div class="tw-empty">请先在上方选择班级与学生</div></div>';
    }
    h += '</div></div>';
    return h;
  }
  /* ---- 全科成绩视图（v2.0 重做：考试切换 + 全部考试总表 + 模块化可折叠） ----
     - 学生画像与育人档案共用本函数；默认全部展开，点标题栏收起/展开。
     - 图表用 big 版：数据点直接标数字、字号放大，适合教室投屏。
     - A4 打印仍走 HEAD_PRINT 默认尺寸，互不影响。 */
  function fullView(stu, clsName) {
    var C = window.HEAD_CORE, HP = window.HEAD_PRINT;
    if (!C || !HP) return '';
    var sid = String(stu.sid || '');
    // 成绩单里是考号、学生名单里是学号，两者常不一致；与语文成绩口径保持一致：学号优先、姓名兜底
    var matchStu = function (r) {
      return (sid && String(r.sid) === sid) || (stu.name && r.name === stu.name);
    };
    var exams = C.scores().exams.filter(function (e) {
      return e.rows.some(matchStu);
    });
    var h = '<div class="tw-panel spf"><div class="tw-pt">全科成绩视图 <span class="sp-hint">学生档案 = 学生画像 · 两模式共用一页</span></div>';
    if (!exams.length) return h + '<div class="tw-empty">导入多科成绩单后，这里显示：全部考试总表、成绩汇总、单科对比、班级年级排名双曲线、个人能力六维图。</div></div>';

    // 选中考试：按 id 记住切换，学生/班级变化导致失效时回落到最新一场
    var ex = exams.filter(function (e) { return e.id === state.spfExam; })[0] || exams[exams.length - 1];
    state.spfExam = ex.id;
    var row = ex.rows.filter(matchStu)[0];
    var av = C.avgs(ex), ga = C.gradeAvgs(ex), bands = C.nearBand(ex, row.total), weak = C.weakSubjects(ex, row);

    // ① 考试下拉切换 + 全部考试总表（解决"只显示单次上传"，下拉更美观省空间）
    h += '<div class="spf-exam-bar"><span class="spf-tabs-label">切换考试</span>' +
      '<select class="tw-sel spf-exam-sel" data-spf-exam-select>' +
      exams.slice().reverse().map(function (e) {
        return '<option value="' + esc(e.id) + '"' + (e.id === ex.id ? ' selected' : '') + '>' +
          esc(e.name) + (e.date ? '（' + esc(e.date) + '）' : '') + '</option>';
      }).join('') + '</select>' +
      '<span class="spf-exam-count">共 ' + exams.length + ' 场 · 下方图表随选择更新</span></div>';
    h += spfMod('table', '① 全部考试总表', '<span class="spf-mod-sub">共 ' + exams.length + ' 场 · 用上方下拉框切换下方图表</span>',
      '<div class="spf-tablewrap"><table class="spf-table"><thead><tr><th>考试</th><th>日期</th><th>总分</th><th>班排</th><th>级排</th><th>班均</th><th>年级均</th></tr></thead><tbody>' +
      exams.slice().reverse().map(function (e) {
        var r = e.rows.filter(matchStu)[0] || {}, a = C.avgs(e), g = C.gradeAvgs(e);
        return '<tr class="' + (e.id === ex.id ? 'on' : '') + '"><td>' + esc(e.name) + '</td><td>' + esc(e.date || '—') + '</td>' +
          '<td><b>' + esc(r.total == null ? '—' : r.total) + '</b></td><td>' + esc(r.classRank == null ? '—' : r.classRank) + '</td>' +
          '<td>' + esc(r.gradeRank == null ? '—' : r.gradeRank) + '</td><td>' + esc(a.total == null ? '—' : a.total) + '</td>' +
          '<td>' + esc(g.total == null ? '—' : g.total) + '</td></tr>';
      }).join('') + '</tbody></table></div>');

    // ② 成绩汇总
    h += spfMod('sum', '② 本次考试汇总', '<span class="spf-mod-sub">' + esc(ex.name) + (ex.date ? ' · ' + esc(ex.date) : '') + ' · ' + esc(clsName) + '</span>',
      '<div class="spf-kv">' + spfKv('总分', row.total) + spfKv('班级排名', row.classRank == null ? '—' : '第 ' + row.classRank) +
      spfKv('年级排名', row.gradeRank == null ? '—' : '第 ' + row.gradeRank) + spfKv('总分班均', av.total == null ? '—' : av.total) +
      spfKv('总分年级均', ga.total == null ? '—' : ga.total) +
      spfKv('临界层次', bands.length ? bands.join(' / ') : '—') + '</div>' +
      '<div class="spf-note">' + ['本科线', '特控线', '211 线'].map(function (k, i) {
        var v = C.lineOf(ex, ['undergrad', 'special', 'line211'][i]);
        return k + ' ' + (v == null ? '未录入' : v + '（' + (row.total == null ? '—' : (row.total - v >= 0 ? '高出 ' : '差 ') + Math.abs(row.total - v).toFixed(1)) + '）');
      }).join('　·　') + (weak.length ? '<br>偏科提示：低于班均的科目 ' + esc(weak.join('、')) : '<br>暂无明显偏科') + '</div>');

    // ③ 单科对比（大图 + 明细表，条上直接标数字）
    h += spfMod('bar', '③ 单科成绩 vs 班均 / 年级均', '<span class="spf-mod-sub">条上数字为原始分</span>',
      '<div class="spf-chart">' + HP.barSvg(ex, row, true) + '</div>' + subjTable(C, ex, row));

    // ④ 排名双曲线：班级走左轴、年级走右轴，避免班排被大量程压平
    h += spfMod('trend', '④ 班级 / 年级排名双曲线', '<span class="spf-mod-sub">双轴独立刻度 · <b style="color:#1f6feb">蓝色实线（左轴）= 班级排名，重点突出</b> · <b style="color:#b96f12">橙色虚线（右轴）= 年级排名</b> · 越小越靠上</span>',
      '<div class="spf-chart">' + HP.trendSvg(C.trendOf(sid, ex.cid, stu.name), true) + '</div>');

    // ⑤ 六维图
    h += spfMod('radar', '⑤ 个人能力六维图', '<span class="spf-mod-sub">相对班均达标度，100 = 班均</span>',
      '<div class="spf-chart">' + HP.radarSvg(C.radarData(ex, row), true) + '</div>');

    h += '</div>';
    return h;
  }
  /* 可折叠模块：默认展开，点标题栏切换；状态记在 state.spfFold */
  function spfMod(key, title, sub, body) {
    var open = state.spfFold[key] !== false;
    return '<section class="spf-mod' + (open ? ' open' : ' folded') + '" data-spf-mod="' + esc(key) + '">' +
      '<button type="button" class="spf-mod-hd" data-spf-fold="' + esc(key) + '">' +
      '<span class="spf-mod-arrow">' + (open ? '▾' : '▸') + '</span><b>' + esc(title) + '</b>' + (sub || '') +
      '<span class="spf-mod-state">' + (open ? '收起' : '展开') + '</span></button>' +
      '<div class="spf-mod-b">' + (open ? body : '') + '</div></section>';
  }
  function subjTable(C, ex, row) {
    var av = C.avgs(ex), ga = C.gradeAvgs(ex);
    return '<div class="spf-tablewrap"><table class="spf-table"><thead><tr><th>科目</th><th>本人</th><th>满分</th><th>班均</th><th>年级均</th><th>班排</th><th>级排</th></tr></thead><tbody>' +
      (ex.subjects || []).slice(0, 6).map(function (s) {
        var r = row.subjectRanks[s] || {};
        return '<tr><td>' + esc(s) + '</td><td><b>' + esc(row.scores[s] == null ? '—' : row.scores[s]) + '</b></td>' +
          '<td>' + esc(C.FULLMARK[s] || 100) + '</td><td>' + esc(av[s] == null ? '—' : av[s]) + '</td>' +
          '<td>' + esc(ga[s] == null ? '—' : ga[s]) + '</td><td>' + esc(r.cls == null ? '—' : r.cls) + '</td>' +
          '<td>' + esc(r.grade == null ? '—' : r.grade) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function spfKv(k, v) { return '<div><span>' + esc(k) + '</span><b>' + esc(v == null ? '—' : v) + '</b></div>'; }

  function spField(label, val, key) {
    return '<div class="sp-field"><span>' + esc(label) + '</span><b>' + esc(val || '—') + '</b>' + (val ? '' : '<i data-sp-fill="' + key + '">填写</i>') + '</div>';
  }

  var _cache = null;

  /* 默认展开：优先定位到已有逐题小题分数据的那一场 */
  function defaultExamIdx(exams) {
    var X = (window.XTF_DATA && XTF_DATA.uploaded && XTF_DATA.uploaded()) || window.XIAOTIFEN;
    var target = X && X.exam ? String(X.exam).replace(/[（(]语文[）)]/g, '').replace(/\s/g, '') : '';
    if (target) {
      for (var i = 0; i < exams.length; i++) {
        var n = String(exams[i].name || '').replace(/\s/g, '');
        if (n && (target.indexOf(n) >= 0 || n.indexOf(target) >= 0)) return i;
      }
    }
    return 0;
  }

  /* ---- 逐题小题分表格（学生画像内联展开） ---- */
  function xiaoFenTable(ex, stu, clsName) {
    var xf = xiaoFen(stu, clsName);
    if (!xf) {
      return '<div class="sp-xf sp-xf-empty">' +
        '<span>该场暂无逐题小题分数据</span>' +
        '<small>可在「成绩管理」按班级上传小题分表格后，此处自动显示每道题的满分与得分</small></div>';
    }
    var rows = xf.items.map(function (it, i) {
      var v = xf.row.items[i], zero = (+v === 0);
      return '<tr><td class="n">' + (i + 1) + '</td>' +
        '<td class="lab">' + esc(it.label) + '</td>' +
        '<td class="f">' + esc(it.full) + '</td>' +
        '<td class="v' + (zero ? ' zero' : '') + '">' + esc(v) + '</td>' +
        '<td class="ans">' + esc(it.ans || '—') + '</td></tr>';
    }).join('');
    return '<div class="sp-xf">' +
      '<div class="sp-xf-hd"><b>逐题小题分</b>' +
      '<span>语文得分 ' + esc(xf.row.total) + ' / 150</span>' +
      '<span>Ⅰ卷 ' + esc(xf.row.v1) + ' · Ⅱ卷 ' + esc(xf.row.v2) + '</span>' +
      '<span>班排 ' + esc(xf.row.rank) + '</span>' +
      '<span class="grow"></span>' +
      '<button class="tw-btn light xs" data-sp-xfwin="1">独立窗口查看</button></div>' +
      '<div class="sp-xf-src">数据来源：' + esc(xf.exam || '小题分表') + (xf.builtin ? ' · 内置样例' : ' · 老师上传') + '　·　' + esc(clsName) + '</div>' +
      '<div class="sp-xf-scroll"><table class="sp-xf-tbl"><thead><tr>' +
      '<th>#</th><th>题目</th><th>满分</th><th>得分</th><th>答案</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '</div>';
  }

  /* ---- 编辑画像弹窗 ---- */
  function editProfile() {
    if (!_cache) return;
    var pf = profileDB()[state.sid] || {};
    var fields = [
      ['birth', '生日'], ['phone', '联系电话'], ['duty', '班级职务'],
      ['dormBuilding', '宿舍楼栋号'], ['dormRoom', '宿舍号'], ['bed', '床位'],
      ['fatherName', '父亲姓名'], ['fatherPhone', '父亲联系方式'],
      ['motherName', '母亲姓名'], ['motherPhone', '母亲联系方式'],
      ['note', '备注']
    ];
    var htmlf = '<div class="tw-row2">' + fields.map(function (f) {
      return '<div class="tw-field"><label>' + esc(f[1]) + '</label><input class="tw-inp" data-pf="' + f[0] + '" value="' + esc(infoValue(pf, f[0])) + '" placeholder="' + esc(f[1]) + '"></div>';
    }).join('') + '</div>';
    // 复用 teacher-workbench 的 modal（若可用）
    if (window.TW_MODAL && TW_MODAL.open) {
      TW_MODAL.open({ title: '编辑学生画像 · ' + _cache.stu.name, html: htmlf, onOk: function (root) {
        var d = profileDB(); var rec = d[state.sid] = d[state.sid] || {};
        $$('[data-pf]', root).forEach(function (inp) { rec[inp.getAttribute('data-pf')] = inp.value.trim(); });
        rec.father = rec.fatherName || ''; rec.mother = rec.motherName || '';
        rec.infoUpdatedAt = new Date().toISOString();
        LS(PKEY, d); broadcastInfoChange(); rerender(); toast('画像已保存');
      }});
    } else {
      // 降级：简单 prompt 逐个填写
      var d = profileDB(); var rec = d[state.sid] = d[state.sid] || {};
      fields.forEach(function (f) { var v = window.prompt(f[1], infoValue(rec, f[0])); if (v != null) rec[f[0]] = v.trim(); });
      rec.father = rec.fatherName || ''; rec.mother = rec.motherName || '';
      LS(PKEY, d); broadcastInfoChange(); rerender();
    }
  }
  function toast(m) { try { if (window.APP && APP.toast) APP.toast(m, '◉'); } catch (e) { } }

  /* ---- 点击场次：展开该场逐题小题分 ---- */
  function showXiaoFen(idx) {
    if (!_cache || !_cache.exams[idx]) return;
    state.examOpen = (state.examOpen === idx) ? -1 : idx;
    rerender();
  }

  /* ---- 独立窗口查看小题分（保留原能力） ---- */
  function openXiaoFenWindow() {
    if (!_cache) return;
    var idx = (state.examOpen != null && state.examOpen >= 0) ? state.examOpen : 0;
    var ex = _cache.exams[idx];
    if (!ex) return;
    var xf = xiaoFen(_cache.stu, _cache.clsName);
    var lines = [];
    if (xf) {
      lines.push('考试：' + (xf.exam || ex.name));
      lines.push('姓名：' + _cache.stu.name + '　学号：' + (_cache.stu.sid || '—'));
      lines.push('语文得分：' + xf.row.total + ' / 150　　班级排名：' + xf.row.rank);
      lines.push('Ⅰ卷 ' + xf.row.v1 + '　Ⅱ卷 ' + xf.row.v2);
      lines.push('──────────── 小题分 ────────────');
      xf.items.forEach(function (it, i) {
        var v = xf.row.items[i];
        lines.push((i + 1) + '. ' + it.label + '（满分 ' + it.full + '）　得分 ' + v + (it.ans ? '　标准答案 ' + it.ans : ''));
      });
    } else {
      lines.push('考试：' + ex.name);
      lines.push('姓名：' + _cache.stu.name + '　学号：' + (_cache.stu.sid || '—'));
      lines.push('语文得分：' + ex.score + ' / ' + ex.full);
      lines.push('');
      lines.push('（该场暂无逐题小题分数据。上传与该生匹配的「小题分」表格后即可在此展示。）');
    }
    if (window.FLOATWIN) {
      FLOATWIN.open({ title: '小题分 · ' + _cache.stu.name, meta: ex.name, lines: lines, size: 16, min: 12, max: 34 });
    } else if (window.APP) {
      APP.openReader && APP.openReader({ title: '小题分 · ' + _cache.stu.name, lines: lines });
    }
  }

  function rerender() {
    if (window.TW_RERENDER) TW_RERENDER();
  }

  /* ---- 学生列表即时过滤（纯 DOM，不重绘、不丢焦点） ----
     listRoot 为 .sp-stulist 或 .hw-arch-list；按钮上带 data-sk 搜索键。 */
  function filterStuList(q, listRoot) {
    if (!listRoot) return;
    var kw = String(q || '').toLowerCase().trim(), shown = 0;
    $$('button[data-sk]', listRoot).forEach(function (btn) {
      var ok = !kw || (btn.getAttribute('data-sk') || '').indexOf(kw) >= 0;
      btn.classList.toggle('is-hid', !ok);
      if (ok) shown++;
    });
    var none = $('.sp-search-none', listRoot) || $('.hw-search-none', listRoot);
    if (none) none.hidden = !(kw && shown === 0);
  }

  /* ---- 事件委托 ---- */
  document.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-sp-info-template]'))) { downloadInfoTemplate(); return; }
    if ((b = e.target.closest('[data-sp-info-upload]'))) { var inf = $('#spInfoFile'); if (inf) inf.click(); return; }
    if ((b = e.target.closest('[data-sp-grade]'))) { state.grade = b.getAttribute('data-sp-grade'); state.cls = ''; state.sid = ''; state.examOpen = null; state.spSearch = ''; rerender(); return; }
    if ((b = e.target.closest('[data-sp-cls]'))) { state.cls = b.getAttribute('data-sp-cls'); state.sid = ''; state.examOpen = null; state.spSearch = ''; rerender(); return; }
    if ((b = e.target.closest('[data-sp-stu]'))) { state.sid = b.getAttribute('data-sp-stu'); state.examOpen = null; rerender(); return; }
    if ((b = e.target.closest('[data-sp-edit]'))) { editProfile(); return; }
    if ((b = e.target.closest('[data-sp-exam]'))) { showXiaoFen(Number(b.getAttribute('data-sp-exam'))); return; }
    if ((b = e.target.closest('[data-sp-xfwin]'))) { openXiaoFenWindow(); return; }
    if ((b = e.target.closest('[data-sp-search-clear]'))) {
      var si = $('.sp-search-inp'); if (si) { si.value = ''; state.spSearch = ''; filterStuList('', $('.sp-stulist')); var cl = $('.sp-search-clear'); if (cl) cl.hidden = true; si.focus(); }
      return;
    }
    // 全科成绩视图：折叠模块（考试切换走下方 change 事件，支持下拉框）
    if ((b = e.target.closest('[data-spf-fold]'))) {
      var fk = b.getAttribute('data-spf-fold'); state.spfFold[fk] = state.spfFold[fk] === false; rerender(); return;
    }
  });
  /* 画像字段快捷填写 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sp-fill]');
    if (b) { editProfile(); }
  });
  /* 全科成绩视图：下拉框切换考试（学生画像与育人档案共用 DOM） */
  document.addEventListener('change', function (e) {
    var sel = e.target && e.target.closest && e.target.closest('[data-spf-exam-select]');
    if (sel) { state.spfExam = sel.value; rerender(); return; }
  });
  /* 学生画像：学生列表即时搜索（科任模式；班主任模式用 head-workbench 的独立搜索框） */
  document.addEventListener('input', function (e) {
    if (!e.target || !e.target.matches || !e.target.matches('[data-sp-search]')) return;
    var q = e.target.value;
    state.spSearch = q;
    filterStuList(q, $('.sp-stulist'));
    var cl = $('.sp-search-clear'); if (cl) cl.hidden = !q;
  });
  /* 学生信息整班上传（学生画像入口） */
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'spInfoFile') return;
    var input = e.target, file = input.files && input.files[0];
    if (!file) return;
    importStudentInfoFile(file, state.cls, function (res) {
      toast(res.msg);
      input.value = '';
      if (res.ok) rerender();
    });
  });
  window.addEventListener('yuwen:stu-info-change', function () { try { rerender(); } catch (e) { } });

  window.STU_PROFILE = {
    html: html,
    fullViewHtml: fullView,
    setState: function (s) { Object.keys(s).forEach(function (k) { state[k] = s[k]; }); },
    infoOf: infoOf,
    filterStuList: filterStuList,
    downloadInfoTemplate: downloadInfoTemplate,
    importStudentInfoFile: importStudentInfoFile,
    INFO_FIELDS: INFO_FIELDS
  };
})();
