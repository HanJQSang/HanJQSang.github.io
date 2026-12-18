/* ============================================================
   座位联动中枢
   ------------------------------------------------------------
   学习大厅「学生座位管理」  ↔  后台管理「班级学生管理」
     · 大厅存储 yuwen_seats_v1 : [{name,sid,role,empty}]（含职务徽章）
     · 后台存储 yuwen_stu_v1  : classes[].seats = [{name,sid}]
     · 联动班级 yuwen_seat_link_v1 : 当前与大厅绑定的班级 id
   规则：
     ① 大厅的编辑 / 拖拽换位 / 随机排座 / 规律轮座 / 恢复默认 → 回写后台班级
     ② 后台的上传 / 座位挪动 / 新建删除班级 / 切换班级 → 推送到大厅
     ③ 大厅无数据时，用联动班级的名单初始化，避免两边开局不一致
     ④ 后台始终跟随联动班级（d.cur = 联动班级 id）
   职务徽章只在大厅侧保留，推送时按学号 / 姓名匹配回挂。
   ============================================================ */
(function () {
  'use strict';
  var STUKEY = 'yuwen_stu_v1', LOBKEY = 'yuwen_seats_v1', LINKKEY = 'yuwen_seat_link_v1';
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function toast(msg, icon) { try { if (window.APP && APP.toast) APP.toast(msg, icon || '🔗'); } catch (e) { } }

  /* 找出与大厅名单最像的班级：学号命中权重 2，姓名命中权重 1 */
  function pickLink(d) {
    if (!d || !Array.isArray(d.classes) || !d.classes.length) return null;
    var lid = LS(LINKKEY);
    var byId = d.classes.filter(function (c) { return c.id === lid; })[0];
    if (byId) return byId;
    var lob = LS(LOBKEY), lp = (lob && Array.isArray(lob.seats)) ? lob.seats : [];
    var names = {}, sids = {};
    lp.forEach(function (s) { if (s && s.name) names[s.name] = 1; if (s && s.sid) sids[s.sid] = 1; });
    var best = null, bh = -1;
    d.classes.forEach(function (c) {
      var hit = 0;
      (c.seats || []).forEach(function (s) {
        if (!s) return;
        if (s.sid && sids[s.sid]) hit += 2;
        else if (s.name && names[s.name]) hit += 1;
      });
      if (hit > bh) { bh = hit; best = c; }
    });
    if (best && bh > 0) return best;
    return d.classes.filter(function (c) { return c.id === d.cur; })[0] || d.classes[0];
  }

  function linkInfo() {
    var d = LS(STUKEY), c = pickLink(d);
    return c ? { id: c.id, name: c.name || '未命名班级' } : null;
  }
  function setLink(id) { if (id) LS(LINKKEY, id); }

  /* 大厅座位格式 → 后台班级座位格式 */
  function toStuSeats(lob) {
    return (lob || []).map(function (s) {
      return { name: s && !s.empty ? (s.name || '') : '', sid: (s && s.sid) || '' };
    });
  }
  /* 后台班级座位格式 → 大厅座位格式（回挂职务） */
  function toLobbySeats(c) {
    var lob = LS(LOBKEY), old = (lob && Array.isArray(lob.seats)) ? lob.seats : [];
    return (c.seats || []).map(function (s) {
      var role = '';
      for (var i = 0; i < old.length; i++) {
        var o = old[i];
        if (!o) continue;
        if ((s && s.sid && o.sid && o.sid === s.sid) || (s && s.name && o.name === s.name)) { role = o.role || ''; break; }
      }
      return { name: (s && s.name) || '', sid: (s && s.sid) || '', role: role, empty: s && s.name ? 0 : 1 };
    });
  }

  /* ① 大厅 → 后台 */
  function toStu(lob, silent) {
    var d = LS(STUKEY);
    if (!d || !Array.isArray(d.classes) || !d.classes.length) return false;
    var c = pickLink(d);
    if (!c) return false;
    c.seats = toStuSeats(lob);
    d.cur = c.id;                 /* 后台班级跟随大厅联动班级 */
    LS(STUKEY, d);
    LS(LINKKEY, c.id);
    try { if (window.stuMgmt && stuMgmt.render) stuMgmt.render(); } catch (e) { }
    try { if (window.SEAT_LINK_UI) SEAT_LINK_UI(); } catch (e) { }
    if (!silent) toast('座位已同步到「班级学生管理」', '🔗');
    return true;
  }

  /* ② 后台 → 大厅 */
  function toLobby(c, silent) {
    if (!c) return false;
    LS(LOBKEY, { v: 1, seats: toLobbySeats(c) });
    LS(LINKKEY, c.id);
    try { if (window.APP && APP.resyncSeats) APP.resyncSeats(); } catch (e) { }
    try { if (window.SEAT_LINK_UI) SEAT_LINK_UI(); } catch (e) { }
    if (!silent) toast('座位表已同步到「学习大厅」', '🔄');
    return true;
  }

  /* 内置默认名单：优先取联动班级在语文成绩内置数据中的名单，否则用 SEATS_DEFAULT */
  function defaultLobby() {
    var d = LS(STUKEY), c = pickLink(d);
    var D = window.CHINESE_SCORES;
    var cd = (D && Array.isArray(D.classes) && c)
      ? D.classes.filter(function (x) { return x.name === c.name; })[0] : null;
    var seats;
    if (cd && cd.students && cd.students.length) {
      seats = cd.students.slice().sort(function (a, b) { return String(a.sid) < String(b.sid) ? -1 : 1; })
        .map(function (s) { return { name: s.name || '', sid: s.sid || '', role: '', empty: 0 }; });
    } else {
      seats = (window.SEATS_DEFAULT || []).map(function (s) {
        return { name: s.name || '', sid: s.sid || '', role: s.role || '', empty: s.empty || 0 };
      });
    }
    while (seats.length < 56) seats.push({ name: '', sid: '', role: '', empty: 1 });
    return seats;
  }
  /* ③ 大厅首次加载：无存储时用内置默认名单初始化（不写存储，交给 saveSeats） */
  function initialLobby() {
    var lob = LS(LOBKEY);
    if (lob && Array.isArray(lob.seats) && lob.seats.length) return null;
    var d = LS(STUKEY), c = pickLink(d);
    if (!c) return null;
    LS(LINKKEY, c.id);
    return defaultLobby();
  }

  /* 数据就绪后的开局引导：把大厅座位初始化为联动班级名单并落盘
     仅在大厅还没有自己的座位数据时执行，不覆盖老师后来手动排的座位 */
  function bootstrap() {
    var d = LS(STUKEY), c = pickLink(d);
    if (!c) return false;
    var lob = LS(LOBKEY);
    if (lob && Array.isArray(lob.seats) && lob.seats.length) {
      var known = {};
      (c.seats || []).forEach(function (s) { if (s && s.sid) known[s.sid] = 1; if (s && s.name) known['n' + s.name] = 1; });
      var hit = lob.seats.filter(function (s) {
        return s && ((s.sid && known[s.sid]) || (s.name && known['n' + s.name]));
      }).length;
      /* 与联动班级名单有交集 = 老师自己排的有效座位，保留 */
      if (hit > 0) { LS(LINKKEY, c.id); return false; }
      /* 无任何交集 = 旧版内置默认名单 / 孤儿数据，按内置名单重新对齐 */
    }
    var seats = defaultLobby();
    LS(LINKKEY, c.id);
    LS(LOBKEY, { v: 1, seats: seats });
    try { if (window.APP && APP.resyncSeats) APP.resyncSeats(); } catch (e) { }
    try { if (window.SEAT_LINK_UI) SEAT_LINK_UI(); } catch (e) { }
    try { window.dispatchEvent(new CustomEvent('yuwen:sync')); } catch (e) { }
    return true;
  }

  /* 手动：以后台当前班级为准，双向对齐一次 */
  function align(silent) {
    var d = LS(STUKEY);
    var c = d && d.classes.filter(function (x) { return x.id === d.cur; })[0];
    if (!c) { toast('请先在「班级学生管理」建立班级', '⚠'); return false; }
    var ok = toLobby(c, true);
    if (!silent) toast('已与「学习大厅」座位联动：' + (c.name || '当前班级'), '🔗');
    return ok;
  }

  window.SEAT_LINK = {
    pickLink: pickLink, linkInfo: linkInfo, setLink: setLink,
    toStu: toStu, toLobby: toLobby, initialLobby: initialLobby, defaultLobby: defaultLobby,
    align: align, bootstrap: bootstrap, toStuSeats: toStuSeats, toLobbySeats: toLobbySeats
  };
})();
