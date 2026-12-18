/* ============================================================
   班主任模式 · 工作台 UI（P0 五页）v2.0
   复用 teacher-workbench.js 的 .tw-* 外壳与 ui-v3.css tokens
   只在教师管理系统内部生效，全站导航与教学动作一律不动
   ============================================================ */
(function () {
  'use strict';
  var C = window.HEAD_CORE;
  if (!C) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = C.esc;
  var PAGES = [
    { k: 'dash', n: '班级驾驶舱', i: '⌂' },
    { k: 'archive', n: '育人档案', i: '◉' },
    { k: 'logs', n: '班务日志台账', i: '▤' },
    { k: 'attendance', n: '考勤与请假', i: '✓' },
    { k: 'settings', n: '班主任设置', i: '⚙' }
  ];
  var S = { page: 'dash', date: C.ymd(), logFilter: '', stu: '', teachOpen: false, stuSearch: '' };
  var ATT_ST = ['出勤', '迟到', '请假', '病假', '旷课'];

  function classes() { return C.classes(); }
  function cid() { return C.headClass(); }
  function cname() { return C.clsName(cid()); }
  function stus() { return C.studentsOf(cid()); }
  function twdb() { try { return window.teacherWB ? teacherWB.db() : {}; } catch (e) { return {}; } }
  function rerender() { render($('#stuPaneTeacher')); }
  /* 育人档案学生列表即时搜索（纯 DOM 过滤，不重绘、不丢焦点） */
  function applyArchSearch(q) {
    var root = $('.hw-arch-list'); if (!root) return;
    var kw = String(q || '').toLowerCase().trim(), shown = 0;
    $$('button[data-sk]', root).forEach(function (btn) {
      var ok = !kw || (btn.getAttribute('data-sk') || '').indexOf(kw) >= 0;
      btn.classList.toggle('is-hid', !ok);
      if (ok) shown++;
    });
    var none = $('.hw-search-none', root); if (none) none.hidden = !(kw && shown === 0);
  }

  function head(title, desc, actions) {
    return '<div class="hw-head"><div><h2>' + esc(title) + '</h2><p>' + esc(desc || '') + '</p></div>' +
      '<div class="hw-head-acts">' + (actions || '') + '</div></div>' +
      '<div class="hw-clstag"><span>责任班</span><b>' + esc(cname()) + '</b><em>' + stus().length + ' 人</em></div>';
  }
  function navBtn(p, cnt) {
    return '<button type="button" data-hw-go="' + p.k + '"' + (S.page === p.k ? ' class="on"' : '') + '>' +
      '<span class="ic">' + p.i + '</span><span>' + p.n + '</span>' + (cnt ? '<span class="cnt">' + cnt + '</span>' : '') + '</button>';
  }
  function render(pane) {
    if (!pane) return;
    var d = C.db(), badge = d.logs.filter(function (x) { return x.followUp; }).length;
    var sw = (window.teacherWB && teacherWB.modeSwitcher) ? teacherWB.modeSwitcher() : '';
    pane.innerHTML = '<div class="tw-app hw-app">' +
      '<aside class="tw-side">' +
        '<div class="tw-brand"><span class="mk">班</span><div><b>教师管理系统</b><small>HEAD TEACHER WORKBENCH</small></div></div>' +
        sw +
        '<div class="hw-resp"><span>我的责任班</span><b>' + esc(cname()) + '</b><em>单班锁定 · 全站联动不受影响</em></div>' +
        '<div class="tw-navlab">班级治理</div>' +
        '<nav class="tw-nav">' + PAGES.map(function (p) { return navBtn(p, p.k === 'logs' ? badge : 0); }).join('') + '</nav>' +
        '<div class="tw-navlab">教学视图（只读）</div>' +
        '<button type="button" class="hw-teachbtn" data-hw-act="teach-toggle">' + (S.teachOpen ? '▾' : '▸') + ' 课表 / 作业 / 成绩</button>' +
        (S.teachOpen ? '<div class="hw-teachlist">' +
          '<span>我的课表</span><span>教学进度</span><span>作业管理</span><span>语文成绩</span>' +
          '<button type="button" class="tw-btn light sm" data-hw-act="teach-back">切回科任模式编辑 →</button></div>' : '') +
        '<div class="tw-side-foot">数据仅保存在本机<br>班务与教学数据分表存储</div>' +
      '</aside>' +
      '<div class="tw-main"><div id="hwBody">' + page() + '</div></div>' +
      '</div>';
  }
  function page() {
    return ({ dash: pageDash, archive: pageArchive, logs: pageLogs, attendance: pageAttendance, settings: pageSettings }[S.page] || pageDash)();
  }
  function go(k) { if (PAGES.some(function (p) { return p.k === k; })) { S.page = k; rerender(); try { $('#view-stu').scrollTop = 0; } catch (e) { } } }

  /* ---------------- 1. 班级驾驶舱 ---------------- */
  function pageDash() {
    var d = C.db(), tw = twdb(), list = stus(), date = S.date;
    var at = d.attendance.filter(function (a) { return a.date === date && a.cid === cid(); });
    var abnormal = at.filter(function (a) { return a.status !== '出勤'; });
    var miss = (tw.homework || []).filter(function (h) { return h.cid === cid(); })
      .reduce(function (n, h) { return n + ((h.missing || []).length || 0); }, 0);
    var zp = null; try { if (window.ZAODU_STATE) zp = ZAODU_STATE.progress(); } catch (e) { }
    var cov = C.coverage(cid());
    var todos = (tw.todos || []).filter(function (t) { return !t.done; });
    var follow = d.logs.filter(function (l) { return l.followUp && l.cid === cid(); }).slice(-8).reverse();
    function card(label, val, sub, tone) {
      return '<div class="hw-card ' + (tone || '') + '"><span>' + esc(label) + '</span><b>' + esc(val) + '</b><em>' + esc(sub) + '</em></div>';
    }
    var h = head('班级驾驶舱', '一屏看班情 · 教学数据只读引用，不重复录入',
      '<input class="tw-inp sm" type="date" id="hwDashDate" value="' + esc(date) + '" data-hw-date="1">');
    h += '<div class="hw-cards">' +
      card('今日出勤', abnormal.length ? abnormal.length + ' 人异常' : '全勤', date + ' · 已登记 ' + at.length + '/' + list.length + ' 人', abnormal.length ? 'warn' : 'ok') +
      card('未交作业汇总', miss + ' 人次', '来自「作业管理」只读引用', miss ? 'warn' : '') +
      card('早读完成度', zp ? (zp.doneCount + '/' + zp.total) : '—', zp ? '来自早读任务进度' : '暂无早读数据', '') +
      card('提问覆盖率', cov.pct + '%', cov.n + '/' + cov.total + ' 人本学期被点到', '') +
      '</div>';
    h += '<div class="hw-follow"><div class="hw-follow-h"><b>待跟进</b><span>班务标签待办 + 需跟进日志</span>' +
      '<button class="tw-btn light sm" data-hw-act="todo-add">＋ 班务待办</button></div>';
    var items = todos.slice(0, 6).map(function (t) {
      return '<div class="hw-fitem"><span class="hw-chip ' + (t.scope === 'class' ? 'cls' : 'teach') + '">' + (t.scope === 'class' ? '班务' : '教学') + '</span>' +
        '<span>' + esc(t.text) + '</span></div>';
    }).concat(follow.map(function (l) {
      return '<div class="hw-fitem"><span class="hw-chip log">跟进</span><span>' + esc(l.date) + ' · ' + esc(l.category) + ' · ' + esc(l.text) + '</span></div>';
    }));
    h += (items.length ? items.join('') : '<p class="hw-empty">暂无待跟进事项</p>') + '</div>';
    return h;
  }

  /* ---------------- 2. 育人档案 ---------------- */
  function pageArchive() {
    var list = stus(), cur = list.filter(function (s) { return s.sid === S.stu; })[0];
    var h = head('育人档案', '名单继承「班级学生管理」· 敏感字段受二次密码保护',
      '<button class="tw-btn light" data-hw-act="archive-export">导出档案</button>' +
      '<button class="tw-btn light" data-hw-act="archive-info-template">下载信息模板</button>' +
      '<button class="tw-btn dark" data-hw-act="archive-info-upload">上传学生信息</button>');
    h += '<input type="file" id="hwStuInfoFile" accept=".xls,.csv,.txt" style="display:none">';
    var q = String(S.stuSearch || '').toLowerCase().trim();
    h += '<div class="hw-arch"><div class="hw-arch-left">' +
      '<div class="hw-search"><input type="search" class="tw-inp hw-search-inp" data-hw-stu-search placeholder="搜索姓名 / 学号" value="' + esc(S.stuSearch || '') + '">' +
      '<span class="hw-search-clear" data-hw-search-clear role="button" title="清空"' + (S.stuSearch ? '' : ' hidden') + '>×</span></div>' +
      '<div class="hw-arch-list">' +
      (list.length ? list.map(function (s) {
        var sk = (String(s.name || '') + ' ' + String(s.sid || '')).toLowerCase();
        var hid = q && sk.indexOf(q) < 0;
        return '<button type="button" data-hw-stu="' + esc(s.sid) + '" data-sk="' + esc(sk) + '" class="' + (s.sid === S.stu ? 'on' : '') + (hid ? ' is-hid' : '') + '">' +
          '<b>' + esc(s.name) + '</b><small>学号 ' + esc(s.sid) + (s.duty ? ' · ' + esc(s.duty) : '') + '</small></button>';
      }).join('') : '<p class="hw-empty">暂无学生名单</p>') +
      '<div class="hw-search-none" hidden>未找到匹配的学生</div>' +
      '</div></div>';
    h += '<div class="hw-arch-body">';
    if (!cur) h += '<p class="hw-empty">从左侧选择一名学生查看档案</p>';
    else {
      var e = C.extraOf(cur.sid), d = C.db();
      var pf = (window.STU_PROFILE && STU_PROFILE.infoOf) ? STU_PROFILE.infoOf(cur) : {};
      var infoVal = function (k, legacy) { return pf[k] || (legacy ? pf[legacy] : '') || '未填写'; };
      var mine = d.logs.filter(function (l) { return l.sid === cur.sid; }).concat(d.contacts.filter(function (c) { return c.sid === cur.sid; }));
      h += '<div class="hw-arch-hd"><span class="hw-seal">' + esc(cur.name.slice(0, 1)) + '</span><div><b>' + esc(cur.name) + '</b>' +
        '<small>' + esc(cname()) + ' · 学号 ' + esc(cur.sid) + (cur.duty ? ' · ' + esc(cur.duty) : '') + '</small></div>' +
        '<button class="tw-btn light sm" data-hw-act="archive-edit">编辑档案</button></div>';
      h += '<div class="hw-subhd">学生基础信息 <span class="hw-inline-tip">住宿与家长联系方式可与「学生画像」共用，支持模板整班上传</span></div>';
      h += '<div class="hw-fields">' +
        fld('宿舍楼栋号', infoVal('dormBuilding')) + fld('宿舍号', infoVal('dormRoom')) +
        fld('床位', infoVal('bed')) +
        fld('父亲姓名', infoVal('fatherName', 'father')) + fld('父亲联系方式', infoVal('fatherPhone')) +
        fld('母亲姓名', infoVal('motherName', 'mother')) + fld('母亲联系方式', infoVal('motherPhone')) +
        '</div>';
      h += '<div class="hw-fields" style="margin-top:var(--ds-sp-3)">' +
        fld('住宿情况', e.live || '未填写') + fld('家庭情况', e.home || '未填写') +
        fld('帮扶标签', (e.tags || []).length ? e.tags.join('、') : '无') +
        fld('关联记录', mine.length + ' 条') + '</div>';
      h += '<div class="hw-subhd">关联记录</div>';
      h += mine.length ? '<div class="hw-reclist">' + mine.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 12).map(function (r) {
        return '<div class="hw-rec"><span>' + esc(r.date) + '</span><em>' + esc(r.category || r.kind || '记录') + '</em><p>' + esc(r.text) + '</p></div>';
      }).join('') + '</div>' : '<p class="hw-empty">还没有关联记录</p>';
      // 班级学生成绩分析：导入总分成绩单后，在此显示成绩汇总 / 单科对比 / 双曲线 / 六维图
      h += '<div class="hw-subhd">成绩分析 <span class="hw-inline-tip">班主任导入班级成绩单后自动同步</span></div>';
      if (window.STU_PROFILE && STU_PROFILE.fullViewHtml) {
        h += STU_PROFILE.fullViewHtml(cur, cname());
      } else {
        h += '<p class="hw-empty">成绩视图模块未加载</p>';
      }
    }
    h += '</div></div>';
    return h;
  }
  function fld(k, v) { return '<div class="hw-fld"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }

  /* ---------------- 3. 班务日志台账 ---------------- */
  function pageLogs() {
    var d = C.db(), cats = d.categoryDict;
    var all = d.logs.filter(function (l) { return l.cid === cid(); }).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || (b.ts || 0) - (a.ts || 0); });
    var rows = S.logFilter ? all.filter(function (l) { return l.category === S.logFilter; }) : all;
    var h = head('班务日志台账', '按日留痕 · 可导出 A4《班主任工作手册》',
      '<button class="tw-btn light" data-hw-act="handbook">打印 / 下载手册</button>' +
      '<button class="tw-btn dark" data-hw-act="log-new">＋ 记一笔</button>');
    h += '<div class="hw-filter"><button type="button" data-hw-logf=""' + (!S.logFilter ? ' class="on"' : '') + '>全部 ' + all.length + '</button>' +
      cats.map(function (c) { return '<button type="button" data-hw-logf="' + esc(c) + '"' + (S.logFilter === c ? ' class="on"' : '') + '>' + esc(c) + '</button>'; }).join('') +
      '<button type="button" class="hw-addcat" data-hw-act="cat-add">＋ 类别</button></div>';
    h += '<div class="hw-table"><table><thead><tr><th>日期</th><th>类别</th><th>内容</th><th>关联学生</th><th>跟进</th><th></th></tr></thead><tbody>';
    h += rows.length ? rows.map(function (l) {
      return '<tr><td>' + esc(l.date) + '</td><td><span class="hw-chip log">' + esc(l.category) + '</span></td>' +
        '<td>' + esc(l.text) + '</td><td>' + esc(l.sidName || l.sid || '—') + '</td>' +
        '<td>' + (l.followUp ? '<span class="hw-chip cls">待跟进</span>' : '—') + '</td>' +
        '<td><button class="hw-x" data-hw-logdel="' + esc(l.id) + '" title="删除">×</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="hw-empty">还没有班务记录</td></tr>';
    h += '</tbody></table></div>';
    return h;
  }

  /* ---------------- 4. 考勤与请假 ---------------- */
  function pageAttendance() {
    var d = C.db(), date = S.date, list = stus();
    var rec = {}; d.attendance.filter(function (a) { return a.date === date && a.cid === cid(); }).forEach(function (a) { rec[a.sid] = a; });
    var cnt = {}; ATT_ST.forEach(function (s) { cnt[s] = 0; });
    list.forEach(function (s) { var a = rec[s.sid]; cnt[a ? a.status : '出勤']++; });
    var h = head('考勤与请假', '日考勤登记 · 迟到 / 请假 / 病假 / 旷课',
      '<input class="tw-inp sm" type="date" id="hwAttDate" value="' + esc(date) + '" data-hw-date="1">');
    h += '<div class="hw-attstat">' + ATT_ST.map(function (s) { return '<span>' + s + ' <b>' + cnt[s] + '</b></span>'; }).join('') + '</div>';
    h += '<div class="hw-attgrid">' + (list.length ? list.map(function (s) {
      var a = rec[s.sid], cur = a ? a.status : '出勤';
      return '<div class="hw-attcard"><div><b>' + esc(s.name) + '</b><small>' + esc(s.sid) + '</small></div>' +
        '<div class="hw-attopts">' + ATT_ST.map(function (t) {
          return '<button type="button" data-hw-att="' + esc(s.sid) + '" data-hw-st="' + t + '"' + (cur === t ? ' class="on ' + (t === '出勤' ? 'ok' : 'bad') + '"' : '') + '>' + t + '</button>';
        }).join('') + '</div></div>';
    }).join('') : '<p class="hw-empty">暂无学生名单</p>') + '</div>';
    var leave = d.attendance.filter(function (a) { return a.cid === cid() && a.status !== '出勤' && a.status !== '迟到'; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 10);
    h += '<div class="hw-subhd">近期请假 / 异常</div>' + (leave.length ? '<div class="hw-reclist">' + leave.map(function (a) {
      return '<div class="hw-rec"><span>' + esc(a.date) + '</span><em>' + esc(a.status) + '</em><p>' + esc(a.sidName || a.sid) + (a.note ? ' · ' + esc(a.note) : '') + '</p></div>';
    }).join('') + '</div>' : '<p class="hw-empty">近期无请假记录</p>');
    return h;
  }

  /* ---------------- 5. 班主任设置 ---------------- */
  function pageSettings() {
    var d = C.db(), st = d.settings, exams = C.examsFor(cid());
    var h = head('班主任设置', '责任班 · 成绩导入 · 考试参数 · 二次密码 · 阈值 · 备份');
    h += '<div class="hw-setgrid">';
    h += '<div class="hw-set"><div class="hw-set-h"><b>责任班</b><span>单班锁定</span></div>' +
      '<div class="hw-set-b"><select class="tw-inp" id="hwHeadCls">' + classes().map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === cid() ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') + '</select><button class="tw-btn light sm" data-hw-act="headcls-save">保存</button>' +
      '<p class="hw-tip">由教师档案 meta.head 自动带出；此处调整不影响全站主体班级。</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>班级成绩分析导入</b><span>' + exams.length + ' 场考试</span></div>' +
      '<div class="hw-set-b"><input type="file" id="hwXlsFile" accept=".xls,.csv" style="display:none">' +
      '<button class="tw-btn dark sm" data-hw-act="xls-pick">上传班级成绩单</button> ' +
      '<button class="tw-btn light sm" data-hw-act="score-template">下载成绩单模板</button> ' +
      '<button class="tw-btn light sm" data-hw-act="exam-params">本场考试参数</button> ' +
      '<button class="tw-btn light sm" data-hw-act="report-download">成绩单下载</button>' +
      '<p class="hw-tip">仅接收班级总分成绩单（.xls / .csv），用于班级学生成绩分析；逐题小题分请到「科任老师 → 成绩管理 → 上传小题分」。导入后补录年级均分与三条线。</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>已导入成绩管理</b><span>' + exams.length + ' 场 · 改动即时同步育人档案</span></div>' +
      '<div class="hw-set-b">' +
      (exams.length ? '<div class="hw-exam-list">' + exams.slice().reverse().map(function (e) {
        return '<div class="hw-exam-it"><span><b>' + esc(e.name) + '</b> · ' + (e.rows || []).length + ' 人' + (e.date ? ' · ' + esc(e.date) : '') + '</span>' +
          '<button class="tw-btn light sm" data-hw-exedit="' + esc(e.id) + '">编辑 / 删除分数</button>' +
          '<button class="tw-btn light sm" data-hw-exdel="' + esc(e.id) + '" style="color:#c23a2e;">删除本场</button></div>';
      }).join('') + '</div>' : '<p class="hw-tip">该班暂无已导入成绩。</p>') +
      '<button class="tw-btn red sm" data-hw-act="score-clearall"' + (exams.length ? '' : ' disabled') + '>清空本班全部成绩</button>' +
      '<p class="hw-tip">删除整场与清空全部需二次密码验证；逐生改分无需二次密码。所有改动会即时反映到育人档案的四视图。</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>阈值配置</b><span>默认可改</span></div>' +
      '<div class="hw-set-b"><div class="hw-row2">' +
      '<label>临界带 ±<input class="tw-inp sm" id="hwNear" type="number" value="' + (+st.near || 10) + '"></label>' +
      '<label>偏科低于班均<input class="tw-inp sm" id="hwWeak" type="number" value="' + (+st.weak || 5) + '"></label></div>' +
      '<button class="tw-btn light sm" data-hw-act="set-save">保存阈值</button>' +
      '<p class="hw-tip">临界生按 211 / 特控 / 本科三条线各 ±' + (+st.near || 10) + ' 分判定。</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>二次密码</b><span>' + (C.hasPwd() ? '已设置' : '未设置') + '</span></div>' +
      '<div class="hw-set-b"><button class="tw-btn light sm" data-hw-act="pwd-setup">' + (C.hasPwd() ? '验证 / 修改' : '立即设置') + '</button> ' +
      '<button class="tw-btn light sm" data-hw-act="pwd-forget">忘记密码</button>' +
      '<p class="hw-tip">密保问题：' + esc(C.hasPwd() ? C.questionText() : '设置时选择预设或自定义') + '</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>A4 打印</b><span>班务手册 / 成绩单</span></div>' +
      '<div class="hw-set-b"><button class="tw-btn light sm" data-hw-act="handbook">班主任工作手册</button> ' +
      '<button class="tw-btn light sm" data-hw-act="report-download">学生个人成绩单</button>' +
      '<p class="hw-tip">成绩单每生严格 2 页；全部勾选合成一份 A4 文档。</p></div></div>';
    h += '<div class="hw-set"><div class="hw-set-h"><b>数据备份</b><span>整包 JSON</span></div>' +
      '<div class="hw-set-b"><button class="tw-btn light sm" data-hw-act="json-export">导出备份</button> ' +
      '<button class="tw-btn light sm" data-hw-act="json-import">从备份恢复</button>' +
      '<input type="file" id="hwJsonFile" accept=".json" style="display:none">' +
      '<p class="hw-tip">含班务台账、成绩与认证哈希，请妥善保管。</p></div></div>';
    h += '</div>';
    return h;
  }

  /* ---------------- 动作 ---------------- */
  function modal(o) { return window.TW_MODAL && TW_MODAL.custom ? TW_MODAL.custom(o) : null; }
  function fv(m, id) { var e = $('#' + id, m); return e ? String(e.value || '').trim() : ''; }
  function infoFail(msg) {
    modal({ title: '学生信息导入未成功',
      html: '<p class="hw-tip">' + esc(msg) + '</p>' +
        '<p class="hw-tip">请下载模板，保留「姓名」及宿舍/家长字段表头，按学号或姓名填写后重新上传。</p>',
      actions: [{ label: '知道了' }, { label: '下载模板', cls: 'dark', fn: function () {
        if (window.STU_PROFILE && STU_PROFILE.downloadInfoTemplate) STU_PROFILE.downloadInfoTemplate();
      } }] });
  }
  function stuOpts(sel) {
    return '<option value="">不关联</option>' + stus().map(function (s) {
      return '<option value="' + esc(s.sid) + '"' + (sel === s.sid ? ' selected' : '') + '>' + esc(s.name) + '（' + esc(s.sid) + '）</option>';
    }).join('');
  }

  /* ---- 逐生编辑 / 删除分数（无需二次密码，改动即时同步育人档案） ---- */
  function scoreEditor(examId) {
    var s = C.scores(), ex = s.exams.filter(function (x) { return x.id === examId; })[0];
    if (!ex) { C.toast('该场考试不存在'); return; }
    var subs = ex.subjects || [], rows = ex.rows || [];
    if (!rows.length) { C.toast('该场考试没有学生成绩'); return; }
    var html = '<p class="hw-tip">考试：<b>' + esc(ex.name) + '</b> · ' + rows.length + ' 人。直接修改分数，留空即删除该分数；勾选「删」并保存可移除该生本场记录。改动即时同步育人档案。</p>' +
      '<div class="hw-table hw-edit-table"><table><thead><tr><th>姓名</th><th>学号/考号</th><th>总分</th>' +
      subs.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '<th>班排</th><th>级排</th><th>删</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        return '<tr data-er="' + i + '"><td>' + esc(r.name) + '</td><td>' + esc(r.sid) + '</td>' +
          '<td><input class="tw-inp sm" style="width:70px;" data-hs-total="' + i + '" value="' + esc(r.total == null ? '' : r.total) + '"></td>' +
          subs.map(function (x) {
            return '<td><input class="tw-inp sm" style="width:62px;" data-hs-sub="' + esc(x) + '" data-hs-i="' + i + '" value="' + esc((r.scores && r.scores[x] != null) ? r.scores[x] : '') + '"></td>';
          }).join('') +
          '<td><input class="tw-inp sm" style="width:56px;" data-hs-cr="' + i + '" value="' + esc(r.classRank == null ? '' : r.classRank) + '"></td>' +
          '<td><input class="tw-inp sm" style="width:56px;" data-hs-gr="' + i + '" value="' + esc(r.gradeRank == null ? '' : r.gradeRank) + '"></td>' +
          '<td><input type="checkbox" data-hs-del="' + i + '" style="accent-color:#c23a2e;"></td></tr>';
      }).join('') + '</tbody></table></div>';
    modal({ title: '编辑分数 · ' + ex.name, wide: true, html: html,
      actions: [{ label: '取消' }, { label: '保存修改', cls: 'dark', fn: function (m) {
        var s2 = C.scores(), ex2 = s2.exams.filter(function (x) { return x.id === examId; })[0];
        if (!ex2) return;
        var nEdit = 0, nDel = 0;
        // 先处理逐生分数
        ex2.rows.slice().forEach(function (r, i) {
          var delBox = $('[data-hs-del="' + i + '"]', m);
          if (delBox && delBox.checked) {
            if (C.delRow(examId, r.sid)) nDel++;
            return;
          }
          var t = $('[data-hs-total="' + i + '"]', m), cr = $('[data-hs-cr="' + i + '"]', m), gr = $('[data-hs-gr="' + i + '"]', m);
          var patch = { scores: {} };
          patch.total = C.num(t ? t.value : '');
          patch.classRank = C.num(cr ? cr.value : '');
          patch.gradeRank = C.num(gr ? gr.value : '');
          subs.forEach(function (x) {
            var inp = $('[data-hs-sub="' + x + '"][data-hs-i="' + i + '"]', m);
            patch.scores[x] = C.num(inp ? inp.value : '');
          });
          if (C.setRowScore(examId, r.sid, patch)) nEdit++;
        });
        C.toast('已保存 ' + nEdit + ' 人' + (nDel ? ' · 删除 ' + nDel + ' 人' : ''));
        rerender();
      } }] });
  }

  /* ---- 删除整场 / 清空全部：均经二次密码 ---- */
  function confirmScoreDanger(title, msg, onOk) {
    modal({ title: title, html: '<p class="hw-tip">' + msg + '</p>',
      actions: [{ label: '取消' }, { label: '确定', cls: 'red', fn: function () { onOk(); } }] });
  }
  function delExamGuard(id) {
    C.guard(function () {
      var s = C.scores(), ex = s.exams.filter(function (x) { return x.id === id; })[0];
      if (!ex) return;
      confirmScoreDanger('删除整场考试', '确定删除「' + esc(ex.name) + '」及其全部成绩吗？此操作不可恢复，且会同步更新育人档案。', function () {
        var n = C.delExam(id); rerender(); C.toast('已删除 ' + n + ' 场考试');
      });
    }, '删除整场考试 · 二次验证');
  }
  var ACTS = {
    'todo-add': function () {
      modal({ title: '添加班务待办', html: '<div class="tw-field"><label>内容</label><input class="tw-inp" id="htTodo" autofocus placeholder="如：周五前收齐回执"></div>',
        actions: [{ label: '取消' }, { label: '添加', cls: 'dark', fn: function (m) {
          var v = fv(m, 'htTodo'); if (!v) return false;
          var d = twdb(); if (!Array.isArray(d.todos)) d.todos = [];
          d.todos.unshift({ id: C.uid('td'), text: v, done: false, date: C.ymd(), ts: Date.now(), scope: 'class' });
          try { localStorage.setItem('yuwen_tw_v1', JSON.stringify(d)); } catch (e) { }
          try { window.dispatchEvent(new CustomEvent('yuwen:todo-change')); } catch (e) { }
          rerender(); C.toast('班务待办已添加');
        } }] });
    },
    'teach-toggle': function () { S.teachOpen = !S.teachOpen; rerender(); },
    'teach-back': function () { C.setMode('subject'); if (window.teacherWB) teacherWB.render(); },
    'archive-export': function () {
      var lines = [['姓名', '学号', '职务', '住宿', '家庭情况', '帮扶标签', '宿舍楼栋号', '宿舍号', '床位', '父亲姓名', '父亲联系方式', '母亲姓名', '母亲联系方式'].join(',')];
      stus().forEach(function (s) {
        var e = C.extraOf(s.sid), pf = (window.STU_PROFILE && STU_PROFILE.infoOf) ? STU_PROFILE.infoOf(s) : {};
        lines.push([s.name, s.sid, s.duty, e.live, e.home, (e.tags || []).join(' '),
          pf.dormBuilding || '', pf.dormRoom || '', pf.bed || '',
          pf.fatherName || pf.father || '', pf.fatherPhone || '', pf.motherName || pf.mother || '', pf.motherPhone || ''].join(','));
      });
      C.downloadText('育人档案_' + cname() + '.csv', lines.join('\n'), 'text/csv;charset=utf-8'); C.toast('档案已导出');
    },
    'archive-info-template': function () {
      if (window.STU_PROFILE && STU_PROFILE.downloadInfoTemplate) STU_PROFILE.downloadInfoTemplate();
      else C.toast('学生画像模块未加载');
    },
    'archive-info-upload': function () {
      C.guard(function () { var f = $('#hwStuInfoFile'); if (f) f.click(); }, '上传学生信息');
    },
    'archive-edit': function () {
      if (!S.stu) return; var sid = S.stu, e = C.extraOf(sid);
      C.guard(function () {
        modal({ title: '编辑档案 · ' + (stus().filter(function (x) { return x.sid === sid; })[0] || {}).name,
          html: '<div class="tw-field"><label>住宿情况</label><input class="tw-inp" id="heLive" value="' + esc(e.live || '') + '" placeholder="走读 / 住校"></div>' +
            '<div class="tw-field"><label>家庭情况</label><textarea class="tw-inp" id="heHome" rows="3">' + esc(e.home || '') + '</textarea></div>' +
            '<div class="tw-field"><label>帮扶标签（顿号分隔）</label><input class="tw-inp" id="heTags" value="' + esc((e.tags || []).join('、')) + '"></div>',
          actions: [{ label: '取消' }, { label: '保存', cls: 'dark', fn: function (m) {
            var d = C.db(), k = 'S' + sid;
            d.stuExtra[k] = { live: fv(m, 'heLive'), home: fv(m, 'heHome'),
              tags: fv(m, 'heTags').split(/[、,，]/).filter(Boolean), assess: (e.assess || []), quant: (e.quant || []), ext: e.ext || {} };
            C.save(d); rerender(); C.toast('档案已保存');
          } }] });
      }, '编辑学生档案');
    },
    'log-new': function () {
      var d = C.db();
      modal({ title: '记一笔班务日志', html:
        '<div class="tw-row2"><div class="tw-field"><label>日期</label><input class="tw-inp" type="date" id="hlDate" value="' + C.ymd() + '"></div>' +
        '<div class="tw-field"><label>类别</label><select class="tw-inp" id="hlCat">' + d.categoryDict.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="tw-field"><label>内容</label><textarea class="tw-inp" id="hlText" rows="3" autofocus placeholder="如：晚自习纪律、宿舍卫生、个别谈话…"></textarea></div>' +
        '<div class="tw-field"><label>关联学生</label><select class="tw-inp" id="hlSid">' + stuOpts('') + '</select></div>' +
        '<label class="hw-check"><input type="checkbox" id="hlFollow"> 标记为待跟进</label>',
        actions: [{ label: '取消' }, { label: '保存', cls: 'dark', fn: function (m) {
          var t = fv(m, 'hlText'); if (!t) { C.toast('请填内容'); return false; }
          var dd = C.db(), sid = fv(m, 'hlSid');
          dd.logs.push({ id: C.uid('lg'), date: fv(m, 'hlDate') || C.ymd(), cid: cid(), category: fv(m, 'hlCat') || '其他',
            text: t, sid: sid, sidName: sid ? (stus().filter(function (x) { return x.sid === sid; })[0] || {}).name : '',
            followUp: !!$('#hlFollow', m).checked, ts: Date.now(), ext: {} });
          C.save(dd); rerender(); C.toast('已记入台账');
        } }] });
    },
    'cat-add': function () {
      modal({ title: '新增日志类别', html: '<div class="tw-field"><label>类别名称</label><input class="tw-inp" id="hcName" autofocus></div>',
        actions: [{ label: '取消' }, { label: '添加', cls: 'dark', fn: function (m) {
          var v = fv(m, 'hcName'); if (!v) return false;
          var d = C.db(); if (d.categoryDict.indexOf(v) < 0) d.categoryDict.push(v); C.save(d); rerender();
        } }] });
    },
    'headcls-save': function () {
      var v = $('#hwHeadCls').value; var d = C.db(); d.headClass = v; C.save(d); rerender(); C.toast('责任班已更新');
    },
    'set-save': function () {
      var d = C.db(); d.settings.near = C.num($('#hwNear').value) || 10; d.settings.weak = C.num($('#hwWeak').value) || 5;
      C.save(d); rerender(); C.toast('阈值已保存');
    },
    'pwd-setup': function () { C.guard(function () { C.toast('二次验证已通过'); }, '验证二次密码'); },
    'pwd-forget': function () { C.forgetGuard(function () { rerender(); }, '重置二次密码'); },
    'json-export': function () { C.downloadText('班主任模式备份_' + C.ymd() + '.json', C.exportJson(), 'application/json;charset=utf-8'); C.toast('备份已导出'); },
    'json-import': function () { $('#hwJsonFile').click(); },
    'xls-pick': function () { $('#hwXlsFile').click(); },
    'score-template': function () { if (window.HEAD_PRINT) HEAD_PRINT.downloadTemplate('score'); },
    'exam-params': function () { window.HEAD_PRINT && HEAD_PRINT.examParams(); },
    'score-clearall': function () {
      C.guard(function () {
        var n = C.examsFor(cid()).length;
        if (!n) { C.toast('该班暂无成绩'); return; }
        confirmScoreDanger('清空全部成绩', '确定清空「' + esc(cname()) + '」全部 ' + n + ' 场已导入成绩吗？此操作不可恢复，且会同步更新育人档案。', function () {
          var removed = C.clearScores(cid()); rerender(); C.toast('已清空 ' + removed + ' 场考试');
        });
      }, '清空全部成绩 · 二次验证');
    },
    'report-download': function () { window.HEAD_PRINT && HEAD_PRINT.reportPicker(); },
    'handbook': function () { window.HEAD_PRINT && HEAD_PRINT.handbook(); }
  };

  document.addEventListener('click', function (e) {
    if (C.mode() !== 'head') return;
    var g = e.target.closest('[data-hw-go]'); if (g) { go(g.getAttribute('data-hw-go')); return; }
    var st = e.target.closest('[data-hw-stu]');
    if (st) { C.guard(function () { S.stu = st.getAttribute('data-hw-stu'); rerender(); }, '查看育人档案'); return; }
    var sc = e.target.closest('[data-hw-search-clear]');
    if (sc) {
      var inp = $('.hw-search-inp');
      if (inp) { inp.value = ''; S.stuSearch = ''; applyArchSearch(''); inp.focus(); }
      sc.hidden = true;
      return;
    }
    var f = e.target.closest('[data-hw-logf]'); if (f) { S.logFilter = f.getAttribute('data-hw-logf'); rerender(); return; }
    var del = e.target.closest('[data-hw-logdel]');
    if (del) { var id = del.getAttribute('data-hw-logdel'), d = C.db(); d.logs = d.logs.filter(function (x) { return x.id !== id; }); C.save(d); rerender(); return; }
    var ee = e.target.closest('[data-hw-exedit]');
    if (ee) { scoreEditor(ee.getAttribute('data-hw-exedit')); return; }
    var ed = e.target.closest('[data-hw-exdel]');
    if (ed) { delExamGuard(ed.getAttribute('data-hw-exdel')); return; }
    var at = e.target.closest('[data-hw-att]');
    if (at) {
      var sid = at.getAttribute('data-hw-att'), s = at.getAttribute('data-hw-st'), dd = C.db();
      dd.attendance = dd.attendance.filter(function (a) { return !(a.date === S.date && a.cid === cid() && a.sid === sid); });
      if (s !== '出勤' || true) dd.attendance.push({ id: C.uid('at'), date: S.date, cid: cid(), sid: sid,
        sidName: (stus().filter(function (x) { return x.sid === sid; })[0] || {}).name, status: s, note: '', ts: Date.now() });
      C.save(dd); rerender(); return;
    }
    var a = e.target.closest('[data-hw-act]'); if (a) { var fn = ACTS[a.getAttribute('data-hw-act')]; if (fn) fn(); return; }
  });
  document.addEventListener('input', function (e) {
    if (C.mode() !== 'head') return;
    if (!e.target || !e.target.matches || !e.target.matches('[data-hw-stu-search]')) return;
    var q = e.target.value;
    S.stuSearch = q;
    applyArchSearch(q);
    var cl = $('.hw-search-clear'); if (cl) cl.hidden = !q;
  });
  document.addEventListener('change', function (e) {
    if (C.mode() !== 'head') return;
    var dt = e.target.closest('[data-hw-date]');
    if (dt) { S.date = dt.value || C.ymd(); rerender(); return; }
    if (e.target.id === 'hwXlsFile') {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var isCsv = /\.csv$/i.test(f.name), r = new FileReader();
      r.onload = function () {
        try {
          var res = isCsv ? C.importCsv(r.result) : C.importWorkbook(r.result);
          if (!res.exams.length) { window.HEAD_PRINT && HEAD_PRINT.importFail(res, cid(), f.name); return; }
          window.HEAD_PRINT && HEAD_PRINT.importReview(res, cid());
        } catch (err) { C.toast('解析失败：' + err.message); }
      };
      if (isCsv) r.readAsText(f, 'utf-8'); else r.readAsArrayBuffer(f);
      e.target.value = ''; return;
    }
    if (e.target.id === 'hwStuInfoFile') {
      var sf = e.target.files && e.target.files[0]; if (!sf) return;
      if (!window.STU_PROFILE || !STU_PROFILE.importStudentInfoFile) { C.toast('学生画像模块未加载'); e.target.value = ''; return; }
      STU_PROFILE.importStudentInfoFile(sf, cid(), function (res) {
        e.target.value = '';
        if (!res.ok) { infoFail(res.msg); return; }
        C.toast(res.msg + (res.unmatched && res.unmatched.length ? '：' + res.unmatched.slice(0, 3).join('、') : ''));
      });
      return;
    }
    if (e.target.id === 'hwJsonFile') {
      var jf = e.target.files && e.target.files[0]; if (!jf) return;
      var rr = new FileReader();
      rr.onload = function () { try { var o = C.importJson(rr.result); rerender(); C.toast('已恢复 ' + o.exams + ' 场考试 / ' + o.logs + ' 条日志'); } catch (err) { C.toast('恢复失败：' + err.message); } };
      rr.readAsText(jf, 'utf-8'); e.target.value = ''; return;
    }
  });

  // 导入 / 恢复成绩后即时同步育人档案：数据变则从 localStorage 重读并重绘当前页
  window.addEventListener('yuwen:head-scores-change', function () {
    if (C.mode() !== 'head') return;
    try { rerender(); } catch (e) { }
  });
  // 学生信息模板上传后同步育人档案中的住宿与家长字段
  window.addEventListener('yuwen:stu-info-change', function () {
    if (C.mode() !== 'head') return;
    try { rerender(); } catch (e) { }
  });

  window.HEAD_WB = { render: render, go: go, rerender: rerender, pages: PAGES };
})();
