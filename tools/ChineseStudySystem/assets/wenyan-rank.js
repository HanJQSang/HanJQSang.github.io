/* ============================================================
   文言闯关 · 学子选择 / 科举金榜（v1.9.9）
   - 名单同步「后台管理 · 班级学生管理」(yuwen_stu_v1)
   - 「以文入道」单人游戏：选 1 名学子，分数算个人
   - 「笔阵争锋」双人对战：左阵 / 右阵各选 1 名学子，两人分别计个人分
   - 「文阵攻城」双人对决（独立题库）：左路 / 右路各选 1 名学子，按各局答对数计个人分
   - 完成游戏按答对题数加分（答对 1 题 = 1 分）
   - 前十排行榜；前三授 状元 / 榜眼 / 探花，满 100 分授 进士
   ============================================================ */
(function () {
  'use strict';
  var STU_KEY = 'yuwen_stu_v1';        /* 班级学生管理数据 */
  var RANK_KEY = 'yuwen_wy_rank_v1';   /* 积分榜 */
  var SEL_KEY = 'yuwen_wy_student_v1'; /* 以文入道 · 当前学子 id */
  var BT_KEY = 'yuwen_bt_students_v1'; /* 笔阵争锋 · 两阵学子 {a:id,b:id} */
  var WZ_KEY = 'yuwen_wz_students_v1'; /* 文阵攻城 · 两路学子 {a:id,b:id} */
  var BASE_KEY = 'yuwen_wy_qibase_v1'; /* 以文入道累计答对数基线 */
  var QI_KEY = 'keju_xiuxian_v1';      /* 以文入道存档 */

  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
  }
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function toast(msg) { try { if (window.APP && APP.toast) APP.toast(msg, '🏅'); } catch (e) { } }

  /* ---------------- 学生名单（同步班级学生管理） ---------------- */
  function students() {
    var d = LS(STU_KEY);
    var out = [], seen = {};
    if (d && Array.isArray(d.classes)) {
      d.classes.forEach(function (c) {
        (c.seats || []).forEach(function (s) {
          var name = String(s && s.name || '').trim();
          if (!name) return;
          var sid = String(s && s.sid || '').trim();
          var id = c.id + '|' + (sid ? 'S' + sid : 'N' + name);
          if (seen[id]) return;
          seen[id] = 1;
          out.push({ id: id, name: name, sid: sid, cls: c.name || '' });
        });
      });
    }
    return out;
  }
  /* 下拉选人：只列当前导航栏所选班级的学子（先选班 → 再选人） */
  function pickStudents() {
    var all = students();
    var cls = (window.CLASS_CTX && CLASS_CTX.current().clsName) || '';
    if (!cls) return all;
    var norm = function (s) { return String(s).replace(/（/g, '(').replace(/）/g, ')').replace(/\(/g, '').replace(/\)/g, '').trim(); };
    var hit = all.filter(function (x) { return norm(x.cls) === norm(cls); });
    return hit.length ? hit : all;
  }
  function findStu(id) {
    if (!id) return null;
    return students().filter(function (x) { return x.id === id; })[0] || null;
  }

  /* ---------------- 积分榜 ---------------- */
  function rankDB() { var d = LS(RANK_KEY); return (d && typeof d === 'object') ? d : {}; }
  function saveDB(d) { LS(RANK_KEY, d); }

  function decorate(s) {
    if (!s) return null;
    var r = rankDB()[s.id] || {};
    return { id: s.id, name: s.name, sid: s.sid, cls: s.cls,
      score: r.score || 0, correct: r.correct || 0, games: r.games || 0 };
  }
  function currentStudent() { return decorate(findStu(LS(SEL_KEY))); }

  function btIds() {
    var d = LS(BT_KEY);
    return (d && typeof d === 'object') ? { a: d.a || '', b: d.b || '' } : { a: '', b: '' };
  }
  function battlePair() {
    var d = btIds(), list = students();
    var a = list.filter(function (x) { return x.id === d.a; })[0];
    var b = list.filter(function (x) { return x.id === d.b; })[0];
    if (d.a && !a) { d.a = ''; LS(BT_KEY, d); }
    if (d.b && !b) { d.b = ''; LS(BT_KEY, d); }
    return { a: decorate(a), b: decorate(b) };
  }
  /* 给游戏 iframe 用：只回名字 */
  function battleStudents() {
    var p = battlePair();
    return { a: p.a ? { id: p.a.id, name: p.a.name } : null, b: p.b ? { id: p.b.id, name: p.b.name } : null };
  }
  function wzIds() {
    var d = LS(WZ_KEY);
    return (d && typeof d === 'object') ? { a: d.a || '', b: d.b || '' } : { a: '', b: '' };
  }
  function wenzhenPair() {
    var d = wzIds(), list = students();
    var a = list.filter(function (x) { return x.id === d.a; })[0];
    var b = list.filter(function (x) { return x.id === d.b; })[0];
    if (d.a && !a) { d.a = ''; LS(WZ_KEY, d); }
    if (d.b && !b) { d.b = ''; LS(WZ_KEY, d); }
    return { a: decorate(a), b: decorate(b) };
  }
  function wenzhenStudents() {
    var p = wenzhenPair();
    return { a: p.a ? { id: p.a.id, name: p.a.name } : null, b: p.b ? { id: p.b.id, name: p.b.name } : null };
  }

  /* 头衔：名次优先（前三），其后按分数 */
  function titleOf(score, rank) {
    if (rank === 1) return '状元';
    if (rank === 2) return '榜眼';
    if (rank === 3) return '探花';
    if (score >= 100) return '进士';
    if (score >= 50) return '举人';
    if (score >= 20) return '秀才';
    return '童生';
  }

  function sorted() {
    var db = rankDB();
    return Object.keys(db).map(function (k) {
      var r = db[k] || {};
      return { id: k, name: r.name || k.split('|').pop(), cls: r.cls || '',
        score: r.score || 0, correct: r.correct || 0, games: r.games || 0, updated: r.updated || 0 };
    }).filter(function (x) { return x.games > 0 || x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || b.correct - a.correct || a.updated - b.updated; });
  }

  /* 按答对题数给指定学子加分；sid 省略时用「以文入道」当前学子 */
  function award(correct, source, sid) {
    var n = Math.max(0, parseInt(correct, 10) || 0);
    var s = sid ? findStu(sid) : findStu(LS(SEL_KEY));
    if (!s || !n) return false;
    var db = rankDB(), r = db[s.id] || {};
    db[s.id] = {
      name: s.name, cls: s.cls, sid: s.sid,
      score: (r.score || 0) + n, correct: (r.correct || 0) + n,
      games: (r.games || 0) + 1, updated: Date.now()
    };
    saveDB(db); render();
    toast(s.name + ' · ' + source + '答对 ' + n + ' 题，积分 +' + n);
    return true;
  }

  /* ---------------- 以文入道：按累计答对数增量计分（单人） ---------------- */
  function qiOk() {
    try {
      var s = JSON.parse(localStorage.getItem(QI_KEY));
      return (s && s.stat && s.stat.t && s.stat.t.ok) || 0;
    } catch (e) { return 0; }
  }
  function ensureBase() { if (LS(BASE_KEY) == null) LS(BASE_KEY, qiOk()); }
  function onWenyanSessionEnd() {
    var cur = qiOk(), base = LS(BASE_KEY) || 0;
    if (cur > base) { award(cur - base, '以文入道'); LS(BASE_KEY, cur); }
    else LS(BASE_KEY, cur);
  }

  /* ---------------- 渲染 ---------------- */
  function optsHtml(list, cur) {
    var html = '<option value="">— 请选择学子 —</option>';
    list.forEach(function (s) {
      html += '<option value="' + esc(s.id) + '"' + (s.id === cur ? ' selected' : '') + '>' +
        esc(s.name) + (s.cls ? '（' + esc(s.cls) + '）' : '') + '</option>';
    });
    return html;
  }
  function renderSelect() {
    var list = pickStudents(), cur = LS(SEL_KEY), bt = btIds(), wz = wzIds();
    /* 面板顶部显示当前班级，强化「先选班再选人」 */
    var clabel = $('#krCurClass');
    if (clabel && window.CLASS_CTX) clabel.textContent = CLASS_CTX.current().grade + ' · ' + CLASS_CTX.current().clsName;
    var sel = $('#wyStuSel');
    if (sel) {
      sel.innerHTML = optsHtml(list, cur);
      if (cur && !list.some(function (s) { return s.id === cur; })) { LS(SEL_KEY, ''); sel.value = ''; }
    }
    ['a', 'b'].forEach(function (k) {
      var el = $(k === 'a' ? '#btStuA' : '#btStuB');
      if (!el) return;
      el.innerHTML = optsHtml(list, bt[k]);
      if (bt[k] && !list.some(function (s) { return s.id === bt[k]; })) {
        bt[k] = ''; LS(BT_KEY, bt); el.value = '';
      }
    });
    ['a', 'b'].forEach(function (k) {
      var el = $(k === 'a' ? '#wzStuA' : '#wzStuB');
      if (!el) return;
      el.innerHTML = optsHtml(list, wz[k]);
      if (wz[k] && !list.some(function (s) { return s.id === wz[k]; })) {
        wz[k] = ''; LS(WZ_KEY, wz); el.value = '';
      }
    });
  }

  function rankAndTitle(cs, list) {
    var idx = -1;
    list.forEach(function (x, i) { if (cs && x.id === cs.id && idx < 0) idx = i; });
    return { rank: idx >= 0 ? idx + 1 : 0, title: cs ? titleOf(cs.score, idx >= 0 ? idx + 1 : 0) : '白身' };
  }
  function miniCard(id, cs, list, label) {
    var box = $(id); if (!box) return;
    var rt = rankAndTitle(cs, list);
    box.innerHTML = '<div class="kr-mini-top"><span>' + esc(label) + '</span><b>' + (cs ? esc(cs.name) : '未选学子') + '</b></div>' +
      '<div class="kr-mini-row"><span>头衔 <b>' + esc(rt.title) + '</b></span><span>积分 <b>' + (cs ? cs.score : 0) + '</b></span>' +
      '<span>答对 <b>' + (cs ? cs.correct : 0) + '</b> 题</span></div>';
  }

  function render() {
    var list = sorted(), cs = currentStudent(), pair = battlePair(), wz = wenzhenPair();
    var myIdx = -1;
    list.forEach(function (x, i) { if (cs && x.id === cs.id && myIdx < 0) myIdx = i; });
    /* 以文入道 · 当前学子卡 */
    var nm = $('#wyCurName'), tt = $('#wyCurTitle'), sc = $('#wyCurScore'), rt = $('#wyCurRight'), hint = $('#wyCurHint');
    if (nm) nm.textContent = cs ? cs.name : (students().length ? '尚未选择' : '暂无学子名单');
    if (tt) tt.textContent = cs ? titleOf(cs.score, myIdx >= 0 ? myIdx + 1 : 0) : '白身';
    if (sc) sc.textContent = cs ? cs.score : 0;
    if (rt) rt.textContent = cs ? cs.correct : 0;
    if (hint) hint.textContent = cs
      ? ('单人修行 · 已参加 ' + cs.games + ' 局 · 名次 ' + (myIdx >= 0 ? myIdx + 1 : '榜外'))
      : (students().length ? '选中学子后，完成以文入道按答对题数加分' : '请先在「后台管理 · 班级学生管理」上传座位表');
    /* 笔阵争锋 · 两阵学子卡 */
    miniCard('#btCurA', pair.a, list, '左阵 · 玩家 1');
    miniCard('#btCurB', pair.b, list, '右阵 · 玩家 2');
    /* 文阵攻城 · 两路学子卡 */
    miniCard('#wzCurA', wz.a, list, '左路 · 玩家 1');
    miniCard('#wzCurB', wz.b, list, '右路 · 玩家 2');
    /* 前十金榜 */
    var box = $('#wyRankList'); if (!box) return;
    var top = list.slice(0, 10);
    if (!top.length) { box.innerHTML = '<li class="kr-empty">金榜尚空<br>选中学子完成一局游戏即可题名</li>'; return; }
    var mine = {};
    [cs, pair.a, pair.b, wz.a, wz.b].forEach(function (x) { if (x) mine[x.id] = 1; });
    box.innerHTML = top.map(function (x, i) {
      var r = i + 1, t = titleOf(x.score, r);
      return '<li class="kr-li' + (r <= 3 ? ' top' : '') + (mine[x.id] ? ' me' : '') + '">' +
        '<span class="no">' + r + '</span>' +
        '<span class="nm">' + esc(x.name) + '<small>' + esc(x.cls || '') + ' · ' + esc(t) + '</small></span>' +
        '<span class="sc">' + x.score + '<em>' + x.correct + ' 题 / ' + x.games + ' 局</em></span>' +
        '</li>';
    }).join('');
    /* 入口卡题数 */
    var cnt = $('#btQCount');
    if (cnt && window.BATTLE_QUESTIONS && window.BATTLE_QUESTIONS.length) cnt.textContent = window.BATTLE_QUESTIONS.length;
  }

  function refresh() { renderSelect(); ensureBase(); render(); }

  /* ---------------- 事件 ---------------- */
  function notifyIframes() {
    var cs = currentStudent(), p = battleStudents();
    var bt = $('#btFrame');
    try { if (bt && bt.contentWindow) bt.contentWindow.postMessage({ __bt: 'stu', a: p.a ? p.a.name : '', b: p.b ? p.b.name : '' }, '*'); } catch (e) { }
    var wy = $('#wyFrame');
    try { if (wy && wy.contentWindow) wy.contentWindow.postMessage({ __bt: 'stu', name: cs ? cs.name : '' }, '*'); } catch (e) { }
  }

  function init() {
    var sel = $('#wyStuSel');
    if (sel) sel.addEventListener('change', function () {
      LS(SEL_KEY, sel.value || '');
      ensureBase(); render(); notifyIframes();
      var cs = currentStudent();
      if (cs) toast('以文入道当前学子：' + cs.name + ' · 单人修行计个人分');
    });
    ['a', 'b'].forEach(function (k) {
      var el = $(k === 'a' ? '#btStuA' : '#btStuB');
      if (!el) return;
      el.addEventListener('change', function () {
        var d = btIds(); d[k] = el.value || ''; LS(BT_KEY, d);
        render(); notifyIframes();
        var p = battlePair(), s = k === 'a' ? p.a : p.b;
        if (s) toast((k === 'a' ? '左阵 · 玩家 1' : '右阵 · 玩家 2') + '：' + s.name + ' · 本阵答对题数计入其个人积分');
      });
    });
    ['a', 'b'].forEach(function (k) {
      var el = $(k === 'a' ? '#wzStuA' : '#wzStuB');
      if (!el) return;
      el.addEventListener('change', function () {
        var d = wzIds(); d[k] = el.value || ''; LS(WZ_KEY, d);
        render(); notifyIframes();
        var p = wenzhenPair(), s = k === 'a' ? p.a : p.b;
        if (s) toast((k === 'a' ? '左路 · 玩家 1' : '右路 · 玩家 2') + '：' + s.name + ' · 本路答对题数计入其个人积分');
      });
    });
    refresh();
    /* 切换到文言闯关时刷新名单（座位表可能刚改过） */
    var nav = document.getElementById('nav');
    if (nav) nav.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-view]');
      if (b && b.dataset.view === 'wenyan') setTimeout(refresh, 80);
    });
    window.addEventListener('hashchange', function () { if ((location.hash || '') === '#wenyan') setTimeout(refresh, 80); });
    /* 统一联动接口：视图切换 / 全站数据同步后重读名单 */
    window.addEventListener('yuwen:view', function (e) { if (e && e.detail === 'wenyan') setTimeout(refresh, 30); });
    window.addEventListener('yuwen:sync', refresh);
    /* 导航栏切换班级：先选班再选人，名单即时收窄到该班 */
    window.addEventListener('yuwen:class-change', function () { setTimeout(refresh, 40); });
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', function (e) { if (e.key === STU_KEY || e.key === RANK_KEY || e.key === BT_KEY || e.key === WZ_KEY) refresh(); });
    /* 以文入道一局结束（由 wenyan-portal.js 派发）：单人计分 */
    window.addEventListener('wy:session-end', onWenyanSessionEnd);
    /* 笔阵争锋 / 文阵攻城结算上报：两阵（路）各计各的分 */
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d) return;
      /* 文阵攻城（独立题库）；教师演示模式右侧 AI 不计分 */
      if (d.__wz === 'result' && d.game === 'wenzhen') {
        var w = wenzhenPair();
        var c0 = Math.max(0, parseInt(d.right0, 10) || 0);
        var c1 = Math.max(0, parseInt(d.right1, 10) || 0);
        if (w.a) award(c0, '文阵攻城·左路', w.a.id);
        if (w.b && !d.demo) award(c1, '文阵攻城·右路', w.b.id);
        return;
      }
      if (d.__bt !== 'result') return;
      var p = battlePair();
      var r0 = d.right0 != null ? d.right0 : (d.correct || 0);
      var r1 = d.right1 != null ? d.right1 : 0;
      /* 兼容旧版单学子上报：学子名不一致则不计 */
      if (d.student && p.a && d.student !== p.a.name && (d.students || []).length < 2) return;
      if (p.a) award(r0, '笔阵争锋·左阵', p.a.id);
      if (p.b) award(r1, '笔阵争锋·右阵', p.b.id);
    });
  }

  /* 对外接口（battle-portal.js / 游戏 iframe 使用） */
  window.WY_RANK = {
    currentStudent: currentStudent, battleStudents: battleStudents, battlePair: battlePair,
    wenzhenStudents: wenzhenStudents, wenzhenPair: wenzhenPair,
    award: award, refresh: refresh, students: students
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
