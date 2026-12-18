/* ============================================================
   语文成绩同步中枢
   ------------------------------------------------------------
   数据源：assets/data-chinese-scores.js（window.CHINESE_SCORES，仅语文）
   首次打开自动同步到所有与成绩有关的板块：
     ① 班级学生管理 yuwen_stu_v1 → 各班名单 + 每名学子的语文成绩明细
        c.score['S'+学号] = [{ d:考试名, s:语文分, r:语文班排, o:场序 }]
     ② 教师管理系统 yuwen_tw_v1.exams → 每场语文考试（满分 150，按学号存分）
   成绩模板下载 / 上传、学生卡成绩曲线、教师成绩管理共用这几份数据。
   同步采用「按考试名合并」，不会覆盖老师手工录入的其他成绩。
   ============================================================ */
(function () {
  'use strict';
  var D = window.CHINESE_SCORES;
  var IMPKEY = 'yuwen_cs_import_v1';
  var STUKEY = 'yuwen_stu_v1', TWKEY = 'yuwen_tw_v1';
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function toast(msg) { try { if (window.APP && APP.toast) APP.toast(msg, '📈'); } catch (e) { } }

  function ensure(force) {
    if (!D || !D.classes || !D.classes.length) return null;
    if (!force && LS(IMPKEY)) return LS(IMPKEY);
    var FULL = D.full || 150;
    var sd = LS(STUKEY) || { classes: [], cur: '' };
    if (!Array.isArray(sd.classes)) sd.classes = [];
    var td = LS(TWKEY) || {};
    if (!Array.isArray(td.exams)) td.exams = [];
    var made = 0, added = 0;

    D.classes.forEach(function (cd, ci) {
      var known = {};
      (cd.students || []).forEach(function (s) { known[s.sid] = 1; });
      /* 优先复用学号能大面积匹配的已有班级 */
      var cls = sd.classes.filter(function (c) {
        var hit = (c.seats || []).filter(function (s) { return s && s.sid && known[s.sid]; }).length;
        return hit >= Math.min(10, Math.ceil((cd.students || []).length * .5));
      })[0];
      if (!cls) {
        var cn = String(cd.name || '').replace(/\s/g, '');
        cls = sd.classes.filter(function (c) { return String(c.name || '').replace(/\s/g, '') === cn; })[0];
      }
      if (!cls) {
        var seats = (cd.students || []).slice().sort(function (a, b) { return a.sid < b.sid ? -1 : 1; })
          .map(function (s) { return { name: s.name, sid: s.sid }; });
        while (seats.length < 56) seats.push({ name: '', sid: '' });
        cls = { id: 'c' + Date.now().toString(36) + ci, name: cd.name, seats: seats,
          hw: {}, pr: {}, up: {}, score: {} };
        sd.classes.push(cls); made++;
      }
      if (!cls.score) cls.score = {};
      if (!Array.isArray(cls.seats)) cls.seats = [];
      /* 补齐名单中不存在的学子（避免原班名单缺人导致成绩无处可归） */
      (cd.students || []).forEach(function (st) {
        if (!(cls.seats || []).some(function (s) { return s && s.sid === st.sid; })) {
          var blank = (cls.seats || []).filter(function (s) { return !s || !s.name; })[0];
          if (blank) { blank.name = st.name; blank.sid = st.sid; }
          else cls.seats.push({ name: st.name, sid: st.sid });
        } else {
          (cls.seats || []).forEach(function (s) { if (s && s.sid === st.sid && !s.name) s.name = st.name; });
        }
      });

      /* ① 学生卡语文成绩明细（含语文班排，供曲线使用） */
      (cd.students || []).forEach(function (st) {
        var key = 'S' + st.sid;
        var arr = cls.score[key] || (cls.score[key] = []);
        (cd.exams || []).forEach(function (e, ei) {
          var row = (e.rows || []).filter(function (r) { return r.sid === st.sid; })[0];
          if (!row) return;
          var hit = arr.filter(function (x) { return x.d === e.name; })[0];
          if (hit) { hit.s = row.s; hit.r = row.r; hit.o = ei + 1; hit.tag = '语文'; }
          else { arr.push({ d: e.name, s: row.s, r: row.r, o: ei + 1, tag: '语文' }); added++; }
        });
      });

      /* ② 教师管理系统成绩管理：一场考试一条记录 */
      (cd.exams || []).forEach(function (e) {
        var id = 'cs-' + ci + '-' + e.id;
        var scores = {};
        (e.rows || []).forEach(function (r) { scores['S' + r.sid] = r.s; });
        var hit = td.exams.filter(function (x) { return x.id === id; })[0];
        if (hit) { hit.name = e.name; hit.cid = cls.id; hit.full = FULL; hit.scores = scores; }
        else { td.exams.push({ id: id, name: e.name, cid: cls.id, date: '', full: FULL, scores: scores }); }
      });
    });

    LS(STUKEY, sd);
    LS(TWKEY, td);
    var info = { t: Date.now(), made: made, rows: added, cls: D.classes.length,
      exams: D.classes.reduce(function (a, c) { return a + (c.exams || []).length; }, 0) };
    LS(IMPKEY, info);
    return info;
  }

  function syncNow(silent) {
    var r = ensure(true);
    if (!r) { toast('未找到内置语文成绩数据'); return r; }
    try { if (window.SYNC_HUB && SYNC_HUB.refresh) SYNC_HUB.refresh(); }
    catch (e) {
      try { if (window.stuMgmt && stuMgmt.render) stuMgmt.render(); } catch (e2) { }
      try { if (window.teacherWB && teacherWB.render) teacherWB.render(); } catch (e2) { }
      try { if (window.WY_RANK && WY_RANK.refresh) WY_RANK.refresh(); } catch (e2) { }
    }
    if (!silent) toast('语文成绩已同步：' + r.cls + ' 个班 · ' + r.exams + ' 场考试' + (r.made ? ' · 新建 ' + r.made + ' 个班级名单' : ''));
    return r;
  }

  /* ---------------- 双向同步：两处成绩改动互通 ---------------- */
  function examOrder(name) {
    var o = 1e6 - 1;
    (D.classes || []).forEach(function (cd) {
      (cd.exams || []).forEach(function (e, i) { if (e.name === name) o = i + 1; });
    });
    return o;
  }
  /* 按某场考试的语文分重算全班语文班排（并列同名次） */
  function recalcRanks(c, label) {
    if (!c || !c.score) return;
    var vals = [];
    Object.keys(c.score).forEach(function (k) {
      var hit = (c.score[k] || []).filter(function (x) { return x.d === label; })[0];
      if (hit && hit.s != null && hit.s !== '') vals.push({ k: k, s: +hit.s });
    });
    vals.sort(function (a, b) { return b.s - a.s; });
    var last = null, rk = 0;
    vals.forEach(function (v, i) {
      if (last === null || v.s !== last) { rk = i + 1; last = v.s; }
      var hit = c.score[v.k].filter(function (x) { return x.d === label; })[0];
      if (hit) hit.r = rk;
    });
  }
  /* 教师管理系统改动单科分 → 同步到班级学生卡 */
  function applyTeacherScore(exId, sid, v) {
    var td = LS(TWKEY), ex = (td && Array.isArray(td.exams) ? td.exams : []).filter(function (x) { return x.id === exId; })[0];
    if (!ex) return;
    var sd = LS(STUKEY);
    if (!sd || !Array.isArray(sd.classes)) return;
    var c = sd.classes.filter(function (x) { return x.id === ex.cid; })[0];
    if (!c) return;
    if (!c.score) c.score = {};
    var key = 'S' + sid, arr = c.score[key] || (c.score[key] = []);
    var hit = arr.filter(function (x) { return x.d === ex.name; })[0];
    if (v === null || v === '') {
      if (hit) arr.splice(arr.indexOf(hit), 1);
    } else if (hit) hit.s = v;
    else arr.push({ d: ex.name, s: v, o: examOrder(ex.name), tag: '语文' });
    recalcRanks(c, ex.name);
    LS(STUKEY, sd);
  }
  /* 班级学生管理上传成绩 → 同步到教师成绩管理（按考试名/日期匹配） */
  function applyStudentScore(cid, label, sid, v) {
    var td = LS(TWKEY);
    if (!td || !Array.isArray(td.exams)) return;
    var n = 0;
    td.exams.forEach(function (ex) {
      if (ex.cid !== cid) return;
      if (ex.name !== label && !(ex.date && ex.date === label)) return;
      if (!ex.scores) ex.scores = {};
      ex.scores['S' + sid] = v; n++;
    });
    if (n) LS(TWKEY, td);
  }

  window.SCORE_SYNC = { sync: syncNow, ensure: ensure, data: D,
    applyTeacherScore: applyTeacherScore, applyStudentScore: applyStudentScore,
    recalc: recalcRanks };

  function init() {
    var had = !!LS(IMPKEY);
    ensure(false);
    /* 数据就绪后统一引导：刷新两处成绩板块、文言闯关选人名单、并把大厅座位对齐联动班级 */
    setTimeout(function () {
      try { if (window.SYNC_HUB && SYNC_HUB.bootstrap) SYNC_HUB.bootstrap(); return; } catch (e) { }
      try { if (window.stuMgmt && stuMgmt.render) stuMgmt.render(); } catch (e) { }
      try { if (window.teacherWB && teacherWB.render) teacherWB.render(); } catch (e) { }
      try { if (window.WY_RANK && WY_RANK.refresh) WY_RANK.refresh(); } catch (e) { }
    }, 0);
    if (!had) {
      setTimeout(function () { toast('已导入语文成绩：高三（26）班 7 场 · 高三24班 1 场'); }, 600);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
