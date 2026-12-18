/* ============================================================
   学习大厅 · 教师便签栏（v1.9.17 合并版）
   ------------------------------------------------------------
   统一入口：原来的「教师便签 · 待办提醒」与页面最下方
   「便签 · 今日需要关注」合并为同一块、同一渲染接口：
     ① yuwen_tw_v1.todos        → 教师管理系统待办（未完成）
     ② yuwen_stu_v1 各班 cmk    → 今日自定义标记且勾选「大厅便签提示」
   页面容器只剩 #teacherNotes，对外只暴露 window.HOME_NOTES.render()；
   班级学生管理模块的 renderNotes() 也转调本接口，不再单独出一块。
   ============================================================ */
(function () {
  'use strict';
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function LS(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } }
  function ymd() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function mdCN(iso) { var p = String(iso).split('-'); return p.length === 3 ? (+p[1]) + '月' + (+p[2]) + '日' : iso; }

  /* ① 教师待办 */
  function todos() {
    var d = LS('yuwen_tw_v1');
    var list = (Array.isArray(d.todos) ? d.todos : []).filter(function (t) { return !t.done; });
    list.sort(function (a, b) { var da = a.due || '9999', db = b.due || '9999'; return da < db ? -1 : da > db ? 1 : 0; });
    return list;
  }
  /* ② 今日需要关注（自定义标记 + 大厅便签提示） */
  function marks() {
    var d = LS('yuwen_stu_v1'), t = ymd(), out = [];
    (d.classes || []).forEach(function (c) {
      (c.cmk || []).forEach(function (m) {
        if (!m.lobby) return;
        var sub = (c.cm || {})[m.id] || {};
        Object.keys(sub).forEach(function (key) {
          (sub[key] || []).forEach(function (r) {
            if (r.d !== t) return;
            var st = null;
            for (var i = 0; i < (c.seats || []).length; i++) {
              var s = c.seats[i];
              if (s && (s.sid ? 'S' + s.sid : 'N' + s.name) === key) { st = s; break; }
            }
            if (st && st.name) out.push({ cls: c.name, name: st.name, mark: m, d: r.d });
          });
        });
      });
    });
    out.sort(function (a, b) { return a.cls === b.cls ? 0 : (a.cls < b.cls ? -1 : 1); });
    return out;
  }

  function todoHtml(list) {
    if (!list.length) return '<div class="tn-empty">✓ 暂无待办，一切井然有序。</div>';
    return list.slice(0, 6).map(function (t) {
      var due = '';
      if (t.due) { var p = String(t.due).split('-'); due = p.length === 3 ? (+p[1]) + '月' + (+p[2]) + '日' : esc(t.due); }
      var pri = t.pri || '普通', pc = pri === '紧急' || pri === '高' ? 'hi' : (pri === '低' ? 'lo' : '');
      var sp = t.scope === 'class' ? '<span class="tn-scope cls">班务</span>' : (t.scope === 'teach' ? '<span class="tn-scope">教学</span>' : '');
      return '<div class="tn-item"><span class="tn-dot ' + pc + '"></span>' +
        '<span class="tn-txt">' + sp + esc(t.title || t.text || '未命名待办') + '</span>' +
        (due ? '<span class="tn-due">' + esc(due) + '</span>' : '') +
        (pc ? '<span class="tn-pri ' + pc + '">' + esc(pri) + '</span>' : '') + '</div>';
    }).join('') + (list.length > 6 ? '<div class="tn-more">还有 ' + (list.length - 6) + ' 项，去待办清单查看 →</div>' : '');
  }
  function markHtml(list) {
    if (!list.length) return '<div class="tn-empty">今日暂无学生标记提示。</div>';
    return '<div class="tn-marks">' + list.map(function (it) {
      return '<div class="note-it"><span class="cmk-dot" style="background:' + esc(it.mark.color || '#2f86d6') + ';"></span>' +
        '<b>' + esc(it.name) + '</b><span class="note-mark" style="color:' + esc(it.mark.color || '#2f86d6') + ';">' + esc(it.mark.name) + '</span>' +
        '<span class="note-date">' + esc(mdCN(it.d)) + '</span><span class="note-cls">' + esc(it.cls) + '</span></div>';
    }).join('') + '</div>';
  }

  function render() {
    var box = $('#teacherNotesBody');
    if (!box) return;
    var td = todos(), mk = marks();
    var count = $('#teacherNotesCount');
    if (count) count.textContent = (td.length + mk.length) ? (td.length + mk.length) + ' 项' : '已清空';
    box.innerHTML =
      '<div class="tn-groups">' +
      '<div class="tn-col"><div class="tn-col-hd"><span class="tn-col-ic blue">✓</span><b>教师待办</b><span class="tn-col-n">' + td.length + ' 项未完成</span></div>' +
      todoHtml(td) + '</div>' +
      '<div class="tn-col"><div class="tn-col-hd"><span class="tn-col-ic orange">✒</span><b>今日需要关注</b><span class="tn-col-n">' + mk.length + ' 条学生标记</span></div>' +
      markHtml(mk) + '</div></div>';
  }

  function boot() {
    render();
    /* 挂到首页渲染之后，进入大厅即刷新 */
    if (window.APP && APP.renderers) {
      var old = APP.renderers.home;
      APP.renderers.home = function () { if (old) old(); render(); };
    }
    window.addEventListener('yuwen:sync', render);
    window.addEventListener('yuwen:todo-change', render);
    window.addEventListener('yuwen:class-change', render);
    window.addEventListener('yuwen:view', function (e) { if (e && e.detail === 'home') setTimeout(render, 30); });
    window.addEventListener('storage', function (e) {
      if (e.key === 'yuwen_tw_v1' || e.key === 'yuwen_stu_v1') render();
    });
  }
  window.HOME_NOTES = { render: render, todos: todos, marks: marks };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
