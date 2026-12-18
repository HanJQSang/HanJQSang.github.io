/* ============================================================
   成绩条下载 · A4 竖版
   - 一页容纳 4 位同学的逐题小题分 + 语文得分 + 班级排名 + 年级排名
   - 生成独立 HTML（含打印样式），浏览器打开即可「打印 / 存为 PDF」
   - 数据与系统内置一致：语文总分来自成绩管理，小题分来自 XIAOTIFEN
   ============================================================ */
(function () {
  'use strict';
  function LS(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function norm(s) { return String(s || '').replace(/（/g, '(').replace(/）/g, ')').replace(/\(/g, '').replace(/\)/g, ''); }

  function build(clsId) {
    var tw = LS('yuwen_tw_v1') || {};
    var stu = LS('yuwen_stu_v1') || {};
    var cls = (stu.classes || []).filter(function (c) { return c.id === clsId; })[0];
    if (!cls) return null;
    var students = (cls.seats || []).filter(function (s) { return s && s.name; });
    // 最近一场考试
    var exams = (tw.exams || []).filter(function (e) { return e.cid === clsId; });
    var ex = exams[exams.length - 1];
    // 内置语文成绩（取该班最近一场）
    var D = window.CHINESE_SCORES, cd = D && D.classes && D.classes.filter(function (c) { return norm(c.name) === norm(cls.name); })[0];
    var builtinExam = cd && cd.exams && cd.exams[cd.exams.length - 1];

    // 小题分表：优先老师上传的数据，其次内置样例
    var X = (window.XTF_DATA && XTF_DATA.get) ? XTF_DATA.get(cls.name) : null;
    var items = X ? (X.items || []) : [];
    var xc = X ? { rows: X.rows } : null;

    // 排名（内置场）
    var scoreRank = {};
    if (builtinExam) {
      (builtinExam.rows || []).forEach(function (r) {
        scoreRank[String(r.sid)] = { s: r.s, r: r.r };
      });
    }
    // 跨班年级排名（同学名）
    function gradeRank(name, score) {
      if (!D) return '—';
      var vals = [];
      D.classes.forEach(function (c) {
        (c.exams || []).forEach(function (e) {
          if (builtinExam && e.name !== builtinExam.name) return;
          (e.rows || []).forEach(function (r) { vals.push(r.s); });
        });
      });
      vals.sort(function (a, b) { return b - a; });
      return vals.filter(function (v) { return v > score; }).length + 1 + ' / ' + vals.length;
    }

    // 生成每人成绩条
    var cards = students.map(function (s) {
      var sr = scoreRank[String(s.sid)] || {};
      var score = sr.s;
      if (score == null && ex) score = ex.scores && ex.scores['S' + s.sid];
      score = score == null ? '—' : score;
      var rank = sr.r || '—';
      var gr = score !== '—' ? gradeRank(s.name, score) : '—';
      // 逐题小题分：每道题一格，含题号 / 满分 / 得分
      var xrow = xc && xc.rows && xc.rows.filter(function (r) { return String(r.sid) === String(s.sid) || r.name === s.name; })[0];
      var itemsHtml = '';
      if (xrow && items.length) {
        var cells = items.map(function (it, i) {
          var v = xrow.items[i], zero = (+v === 0);
          return '<div class="it' + (zero ? ' zero' : '') + '">' +
            '<span class="it-l">' + esc(it.label) + '</span>' +
            '<b>' + esc(v) + '</b><i>/' + esc(it.full) + '</i></div>';
        }).join('');
        itemsHtml = '<div class="it-cap">逐题小题分 <span>共 ' + items.length + ' 题 · 每格为「得分/满分」' + (X.builtin ? ' · 内置样例' : '') + '</span></div>' +
          '<div class="items-grid">' + cells + '</div>' +
          '<div class="sub">Ⅰ卷 ' + esc(xrow.v1) + '　Ⅱ卷 ' + esc(xrow.v2) + '　班排 ' + esc(xrow.rank) + '</div>';
      } else {
        itemsHtml = '<div class="it-cap">逐题小题分</div><div class="sub">（该生暂无小题分明细数据，可在成绩管理上传小题分表格）</div>';
      }
      return '<section class="strip">' +
        '<div class="strip-hd"><span class="seal">语</span><b>' + esc(cls.name) + ' · 语文成绩条</b>' +
        '<span class="exam">' + esc(builtinExam ? builtinExam.name : (ex ? ex.name : '语文考试')) + '</span></div>' +
        '<div class="strip-id"><span>姓名：<b>' + esc(s.name) + '</b></span><span>学号：' + esc(s.sid || '—') + '</span></div>' +
        itemsHtml +
        '<div class="strip-sum"><div><span>语文得分</span><b>' + esc(score) + ' <i>/ 150</i></b></div>' +
        '<div><span>班级排名</span><b>' + esc(rank) + '</b></div>' +
        '<div><span>年级排名</span><b>' + esc(gr) + '</b></div></div>' +
        '<div class="strip-ft">莞启书院 · 东莞市第七高级中学　｜　生成日期 ' + new Date().toLocaleDateString() + '</div>' +
        '</section>';
    }).join('');

    var html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + esc(cls.name) + ' 语文成绩条</title>' +
      '<style>' +
      '@page{size:A4 portrait;margin:10mm}' +
      '*{box-sizing:border-box;margin:0;padding:0}' +
      'body{font-family:"Microsoft YaHei",sans-serif;color:#183247;background:#eef2f6}' +
      '.strip{width:190mm;height:68mm;margin:0 auto 5mm;padding:3mm 8mm;border:1.5px solid #b9cfe2;border-radius:4px;background:#fff;page-break-inside:avoid;overflow:hidden}' +
      '.strip-hd{display:flex;align-items:center;gap:8px;border-bottom:1px solid #dbe7f1;padding-bottom:1.5mm;margin-bottom:1.5mm}' +
      '.strip-hd .seal{width:8mm;height:8mm;display:grid;place-items:center;background:#2f86d6;color:#fff;border-radius:2mm;font-family:KaiTi,serif;font-size:18px}' +
      '.strip-hd b{font-size:14px;}.strip-hd .exam{margin-left:auto;color:#748ea3;font-size:11px}' +
      '.strip-id{display:flex;gap:16mm;font-size:12px;margin-bottom:1.5mm;}.strip-id b{font-size:14px}' +
      '.it-cap{font-size:10px;font-weight:700;color:#1f5f96;margin-bottom:1mm;display:flex;justify-content:space-between}' +
      '.it-cap span{font-weight:400;color:#9aadbd;font-size:8.5px}' +
      '.items-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:.6mm}' +
      '.it{display:flex;align-items:baseline;gap:.4mm;border:1px solid #e2ebf3;border-radius:1mm;' +
      'padding:.4mm .7mm;background:#fbfdff;overflow:hidden;white-space:nowrap}' +
      '.it-l{font-size:8px;color:#6c879c;overflow:hidden;text-overflow:ellipsis;flex:1 1 auto;min-width:0}' +
      '.it b{font-size:10px;color:#1f5f96;flex:none}.it i{font-size:7.5px;color:#a7bac9;font-style:normal;flex:none}' +
      '.it.zero{background:#fff6f4;border-color:#f4d8d2}.it.zero b{color:#d1584a}' +
      '.sub{font-size:9.5px;color:#748ea3;margin-top:1mm}' +
      '.strip-sum{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:4mm;margin-top:1.5mm;padding:1.5mm 0;border-top:1px dashed #cddcea}' +
      '.strip-sum>div{display:flex;flex-direction:column;gap:.5mm}.strip-sum span{font-size:9.5px;color:#8ba1b3}' +
      '.strip-sum b{font-size:15px;color:#1f5f96}.strip-sum b i{font-size:9px;color:#9aadbd;font-style:normal;font-weight:400}' +
      '.strip-ft{font-size:8.5px;color:#b0c0ce;border-top:1px solid #eef3f7;padding-top:.8mm;margin-top:1mm}' +
      '@media print{body{background:#fff}.strip{margin-bottom:0}}' +
      '</style></head><body>' + cards + '</body></html>';
    return { html: html, name: cls.name + '_语文成绩条.html', count: students.length };
  }

  function download(clsId) {
    var r = build(clsId);
    if (!r) { if (window.APP && APP.toast) APP.toast('未找到该班学生数据', '⚠'); return; }
    var blob = new Blob(['\uFEFF' + r.html], { type: 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = r.name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    if (window.APP && APP.toast) APP.toast('已下载 ' + r.count + ' 位同学的成绩条（A4，打开后可打印/存PDF）', '🖨');
  }

  /* v1.9.18：网页内 A4 打印预览（与下载/打印出来的页面完全一致，不再是纯文本界面） */
  function preview(clsId) {
    var r = build(clsId);
    if (!r) { if (window.APP && APP.toast) APP.toast('未找到该班学生数据', '⚠'); return; }
    var root = document.querySelector('#modalRoot');
    if (!root) { download(clsId); return; }
    root.innerHTML =
      '<div class="reader ss2-mask"><div class="reader-panel ss2-panel">' +
      '<div class="reader-head"><div><h3>语文成绩条 · A4 打印预览</h3>' +
      '<div class="meta">' + esc(r.name.replace('.html', '')) + ' · 共 ' + r.count + ' 位同学 · 每页 4 人 · 与打印版式完全一致</div></div>' +
      '<div class="reader-tools"><button class="btn btn-primary btn-sm" id="ss2Print">打印 / 存为 PDF</button>' +
      '<button class="btn btn-soft btn-sm" id="ss2Down">下载 HTML</button>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ✕</button></div></div>' +
      '<div class="ss2-body"><iframe id="ss2Frame" title="成绩条 A4 预览"></iframe></div>' +
      '</div></div>';
    var frame = root.querySelector('#ss2Frame');
    frame.srcdoc = r.html;   /* 同一份 HTML：网页所见即打印所得 */
    root.querySelector('#ss2Print').addEventListener('click', function () {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (e) { if (window.APP && APP.toast) APP.toast('请稍候预览加载完成后再打印', '⚠'); }
    });
    root.querySelector('#ss2Down').addEventListener('click', function () { download(clsId); });
    root.querySelector('[data-close]').addEventListener('click', function () { root.innerHTML = ''; });
    root.querySelector('.ss2-mask').addEventListener('click', function (e) {
      if (e.target.classList.contains('ss2-mask')) root.innerHTML = '';
    });
  }

  window.SCORE_STRIP = { download: download, build: build, preview: preview };
})();
