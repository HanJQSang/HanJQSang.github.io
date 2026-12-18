/* ============================================================
   全局班级上下文 · 莞启书院
   ------------------------------------------------------------
   在「教师管理系统」设置主体班级后，全站统一展示该班级的数据：
     · 学习大厅座位  · 后台班级学生管理  · 学生画像
     · 文言闯关学子选择  · 随堂提问点名名单  · 成绩管理
   班级清单来源：yuwen_stu_v1.classes（后台/座位名单）与
   CHINESE_SCORES.classes（内置语文成绩），自动合并去重。
   存储键：yuwen_class_v1 = { grade, clsId, clsName }
   切换时广播 CustomEvent('yuwen:class-change', { detail })，
   各联动模块据此刷新；并同步 SEAT_LINK 的联动班级。
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'yuwen_class_v1';
  var LS = function (k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  };
  function toast(msg, icon) {
    try { if (window.APP && APP.toast) APP.toast(msg, icon || '🏫'); } catch (e) { }
  }

  /* ---------- 班级清单 ---------- */
  function allClasses() {
    var map = {}, out = [];
    function add(name, sid) {
      name = String(name || '').trim();
      if (!name) return;
      var key = name;
      if (!map[key]) {
        var g = gradeOf(name);
        map[key] = { name: name, grade: g, id: sid || '', count: 0 };
        out.push(map[key]);
      }
      if (sid) map[key].id = map[key].id || sid;
    }
    try {
      var s = LS('yuwen_stu_v1');
      (s && s.classes || []).forEach(function (c) {
        var n = (c.seats || []).filter(function (x) { return x && x.name; }).length;
        var name = String(c.name || '').trim();
        if (!name) return;
        var key = normCls(name);
        if (!map[key]) {
          map[key] = { name: name, grade: gradeOf(name), id: c.id, count: 0 };
          out.push(map[key]);
        }
        map[key].count = Math.max(map[key].count, n);
        map[key].id = map[key].id || c.id;
      });
    } catch (e) { }
    try {
      var D = window.CHINESE_SCORES;
      (D && D.classes || []).forEach(function (c) {
        var name = String(c.name || '').trim();
        var n = (c.students || []).length;
        var key = normCls(name);
        var hit = map[key];
        if (hit) { hit.count = Math.max(hit.count, n); }
        else { map[key] = { name: name, grade: gradeOf(name), id: '', count: n }; out.push(map[key]); }
      });
    } catch (e) { }
    return out;
  }

  function gradeOf(name) {
    var m = String(name || '').match(/(高一|高二|高三|初一|初二|初三)/);
    return m ? m[1] : '其他';
  }
  /* 班级名归一化（全角/半角括号统一），避免「高三（26）班」与「高三(26)班」重复建档 */
  function normCls(name) {
    return String(name || '').replace(/（/g, '(').replace(/）/g, ')').replace(/\(/g, '').replace(/\)/g, '').replace(/\s/g, '');
  }
  function grades() {
    var list = allClasses(), seen = {}, out = [];
    var order = ['高一', '高二', '高三', '初一', '初二', '初三', '其他'];
    list.forEach(function (c) { if (!seen[c.grade]) { seen[c.grade] = 1; out.push(c.grade); } });
    out.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return out;
  }
  function classesOfGrade(g) {
    return allClasses().filter(function (c) { return c.grade === g; });
  }

  /* ---------- 当前选择 ---------- */
  function current() {
    var c = LS(KEY);
    var list = allClasses();
    if (!c || !c.clsName) {
      // 默认取联动班级 / 第一个
      var linkId = null;
      try { linkId = (LS('yuwen_seat_link_v1') || {}); } catch (e) { }
      var linked = list.filter(function (x) { return x.id && x.id === linkId; })[0];
      var def = linked || list[0] || { name: '高三26班', grade: '高三', id: '' };
      c = { grade: def.grade, clsName: def.name, clsId: def.id };
      LS(KEY, c);
    }
    // 校验班级是否仍存在
    var exists = list.filter(function (x) { return normCls(x.name) === normCls(c.clsName); })[0];
    if (!exists && list.length) {
      c.clsName = list[0].name; c.grade = list[0].grade; c.clsId = list[0].id; LS(KEY, c);
    }
    /* 双向联动：后台「班级学生管理」切换班级（yuwen_stu_v1.cur）时，
       主体班级要跟着变，避免两处各选各的。 */
    try {
      var sd = LS('yuwen_stu_v1');
      var sc = (sd && sd.classes || []).filter(function (x) { return x.id && x.id === sd.cur; })[0];
      if (sc && sc.id !== c.clsId) {
        c.clsId = sc.id; c.clsName = sc.name; c.grade = gradeOf(sc.name); LS(KEY, c);
      }
    } catch (e) { }
    c.grade = c.grade || gradeOf(c.clsName);
    return c;
  }

  function students() {
    var c = current();
    var out = [], seen = {};
    // 优先后台座位名单
    try {
      var s = LS('yuwen_stu_v1');
      var stuCls = (s && s.classes || []).filter(function (x) { return normCls(x.name) === normCls(c.clsName); })[0];
      (stuCls && stuCls.seats || []).forEach(function (st) {
        if (st && st.name && !seen[st.name]) {
          seen[st.name] = 1;
          out.push({ name: st.name, sid: st.sid || '', role: st.role || '' });
        }
      });
    } catch (e) { }
    if (!out.length) {
      var D = window.CHINESE_SCORES;
      var cd = D && D.classes && D.classes.filter(function (x) {
        return normCls(x.name) === normCls(c.clsName);
      })[0];
      (cd && cd.students || []).forEach(function (st) {
        if (st && st.name) out.push({ name: st.name, sid: st.sid || '', role: '' });
      });
    }
    return out;
  }

  function names() { return students().map(function (s) { return s.name; }); }

  /* ---------- 切换 ---------- */
  function setClass(grade, clsName) {
    var list = classesOfGrade(grade);
    var hit = list.filter(function (x) { return normCls(x.name) === normCls(clsName); })[0] || list[0];
    if (!hit) { toast('该年级暂无班级', '⚠'); return false; }
    var prev = current();
    // 若所选班级在「后台座位」还不存在，按内置语文成绩名单自动建档，
    // 保证主页 / 后台 / 随堂提问 / 画像 都切到同一个班（先选班→全站联动）。
    var d = LS('yuwen_stu_v1') || { classes: [], cur: '' };
    d.classes = Array.isArray(d.classes) ? d.classes : [];
    var clsObj = d.classes.filter(function (x) { return normCls(x.name) === normCls(hit.name); })[0];
    if (clsObj) {
      // 已存在：以 stu 中的规范名为准，避免重复建档
      hit.name = clsObj.name;
    }
    if (!clsObj) {
      var D = window.CHINESE_SCORES;
      var cd = D && D.classes && D.classes.filter(function (x) {
        return normCls(x.name) === normCls(hit.name);
      })[0];
      var seats = (cd && cd.students || []).map(function (s) { return { name: s.name || '', sid: s.sid || '' }; });
      while (seats.length < 56) seats.push({ name: '', sid: '' });
      clsObj = { id: 'c' + Date.now().toString(36), name: hit.name, seats: seats, hw: {}, pr: {}, up: {}, cmk: [], cm: {}, groups: [], score: {} };
      d.classes.push(clsObj);
      hit.id = clsObj.id;
    }
    d.cur = clsObj.id;
    LS('yuwen_stu_v1', d);
    var c = { grade: hit.grade, clsName: hit.name, clsId: clsObj.id };
    LS(KEY, c);
    // 后台学生管理重绘（cur() 会读取刚写入的 d.cur）+ 大厅座位同步
    try {
      if (window.stuMgmt && stuMgmt.render) stuMgmt.render();
    } catch (e) { }
    try {
      if (window.SEAT_LINK) {
        SEAT_LINK.setLink(clsObj.id);
        SEAT_LINK.toLobby(clsObj, true);
      }
    } catch (e) { }
    toast('已切换到 ' + c.grade + ' · ' + c.clsName + '，全站数据已联动', '🏫');
    emit();
    return true;
  }

  function emit() {
    var c = current();
    var detail = { grade: c.grade, clsName: c.clsName, clsId: c.clsId, students: students() };
    try { window.dispatchEvent(new CustomEvent('yuwen:class-change', { detail: detail })); } catch (e) { }
    try { window.dispatchEvent(new CustomEvent('yuwen:sync')); } catch (e) { }
    // 触发各视图重绘
    try {
      if (window.APP && APP.currentView && APP.renderers && APP.renderers[APP.currentView]) {
        APP.renderers[APP.currentView]();
      }
    } catch (e) { }
  }

  /* ---------- 顶部导航栏不再放班级选择器 ----------
     主体班级统一由「教师管理系统」内的选择器设定；此处仅保留空实现，
     兼容旧代码里对 CLASS_CTX.refreshNav() 的调用。 */
  function injectNav() {
    var old = document.getElementById('classPicker');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 初始化 ---------- */
  function init() {
    injectNav();
    current();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.CLASS_CTX = {
    allClasses: allClasses, grades: grades, classesOfGrade: classesOfGrade,
    current: current, students: students, names: names,
    setClass: setClass, emit: emit, gradeOf: gradeOf, refreshNav: injectNav
  };
})();
