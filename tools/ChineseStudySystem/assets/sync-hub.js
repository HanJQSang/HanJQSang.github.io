/* ============================================================
   全站数据联动中枢 / 同步页
   ------------------------------------------------------------
   把各条联动链路收在一个统一接口里，供页面与同步状态卡调用：
     ① 座位   学习大厅 yuwen_seats_v1 ↔ 班级学生管理 yuwen_stu_v1（SEAT_LINK）
     ② 成绩   内置语文成绩 → 学生卡明细 / 教师成绩管理（SCORE_SYNC）
     ③ 名单   班级学生管理 → 文言闯关选人 / 科举金榜（WY_RANK）
     ④ 题库   以文入道 WENYAN_BANK ↔ 笔阵争锋 BATTLE_QUESTIONS（同源生成）
     ⑤ 视图   切换板块时广播 yuwen:view，让联动模块即时刷新
   对外：window.SYNC_HUB { status, syncAll, bootstrap, refresh, emit }
   事件：yuwen:sync（数据已同步）、yuwen:view（视图切换，detail=视图名）
   ============================================================ */
(function () {
  'use strict';
  function LS(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function toast(msg) { try { if (window.APP && APP.toast) APP.toast(msg, '🔗'); } catch (e) { } }

  function emit() {
    try { window.dispatchEvent(new CustomEvent('yuwen:sync')); } catch (e) { }
  }

  /* 通知所有已初始化的板块重读数据（不写存储，天然无环） */
  function refresh() {
    try { if (window.WY_RANK && WY_RANK.refresh) WY_RANK.refresh(); } catch (e) { }
    try { if (window.stuMgmt && stuMgmt.render) stuMgmt.render(); } catch (e) { }
    try { if (window.teacherWB && teacherWB.render) teacherWB.render(); } catch (e) { }
    try { if (window.APP && APP.resyncSeats) APP.resyncSeats(); } catch (e) { }
    emit();
  }

  /* 页面启动：成绩导入完成后，把大厅座位与联动班级对齐一次 */
  function bootstrap() {
    try { if (window.SEAT_LINK && SEAT_LINK.bootstrap) SEAT_LINK.bootstrap(); } catch (e) { }
    refresh();
  }

  /* 一键全量同步：内置成绩 → 两处成绩板块；后台当前班级 → 大厅座位；刷新名单/金榜 */
  function syncAll(silent) {
    try { if (window.SCORE_SYNC && SCORE_SYNC.sync) SCORE_SYNC.sync(true); } catch (e) { }
    try { if (window.SEAT_LINK && SEAT_LINK.align) SEAT_LINK.align(true); } catch (e) { }
    refresh();
    if (!silent) toast('全站数据已同步：座位 · 语文成绩 · 学子名单 · 金榜');
    return status();
  }

  /* 各链路的实时状态，供「数据联动」状态卡展示 */
  function status() {
    var sd = LS('yuwen_stu_v1'), td = LS('yuwen_tw_v1'), lob = LS('yuwen_seats_v1');
    var rank = LS('yuwen_wy_rank_v1');
    var link = (window.SEAT_LINK && SEAT_LINK.linkInfo) ? SEAT_LINK.linkInfo() : null;
    var list = (window.WY_RANK && WY_RANK.students) ? WY_RANK.students() : [];
    var exams = (td && Array.isArray(td.exams)) ? td.exams : [];
    var classes = (sd && Array.isArray(sd.classes)) ? sd.classes : [];
    var rankN = rank ? Object.keys(rank).filter(function (k) {
      var r = rank[k] || {}; return (r.score || 0) > 0 || (r.games || 0) > 0;
    }).length : 0;
    return {
      classes: classes.length,
      students: list.length,
      exams: exams.length,
      questions: (window.BATTLE_QUESTIONS || []).length,
      rank: rankN,
      link: link ? link.name : '',
      linkId: link ? link.id : '',
      lobby: (lob && Array.isArray(lob.seats)) ? lob.seats.filter(function (s) { return s && s.name; }).length : 0,
      imported: !!LS('yuwen_cs_import_v1'),
      apis: {
        seat: typeof window.SEAT_LINK, score: typeof window.SCORE_SYNC,
        rank: typeof window.WY_RANK, teacher: typeof window.teacherWB,
        stu: typeof window.stuMgmt, lobby: typeof (window.APP && APP.resyncSeats)
      }
    };
  }

  window.SYNC_HUB = { status: status, syncAll: syncAll, bootstrap: bootstrap, refresh: refresh, emit: emit };

  /* 各中枢写入后统一广播，保证「是否搭好接口」可验证 */
  window.addEventListener('yuwen:view', function (e) {
    if (e && e.detail === 'wenyan') setTimeout(refresh, 30);
    if (e && e.detail === 'stu') setTimeout(function () {
      try { if (window.SEAT_LINK_UI) SEAT_LINK_UI(); } catch (er) { }
    }, 30);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(bootstrap, 60); });
  else setTimeout(bootstrap, 60);
})();
