/* ============================================================
   小题分上传与数据源管理 · v1.9.17
   ------------------------------------------------------------
   解决「小题分上传不了」：
     - 支持直接选原始 Excel 97-2003 .xls（离线 BIFF8 解析，见 xls-import.js）
       以及 Excel 另存的 CSV / TSV / TXT
     - 上传入口在「教师管理系统 → 成绩管理 → 上传小题分」
     - 上传数据存 yuwen_xtf_upload_v1（新增 key，不改原有数据结构）
     - 学生画像 / 成绩条优先使用上传数据，内置样例可被覆盖或隐藏
   内置样例（第一次小题分(语文).xls）明确标注来源，不再冒充上传数据；
   提供「只看上传数据」「删除上传数据」两个开关清理示例数据。
   ============================================================ */
(function () {
  'use strict';
  var UPKEY = 'yuwen_xtf_upload_v1';
  var HIDEKEY = 'yuwen_xtf_hide_builtin_v1';
  var TWKEY = 'yuwen_tw_v1', STUKEY = 'yuwen_stu_v1';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function LS(k, v) {
    if (v === undefined) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }
    return v;
  }
  function toast(msg, icon) { try { if (window.APP && APP.toast) APP.toast(msg, icon || '📊'); } catch (e) { } }
  function norm(s) { return String(s || '').replace(/（/g, '(').replace(/）/g, ')').replace(/\(/g, '').replace(/\)/g, '').replace(/\s/g, ''); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isNaN(n) ? 0 : n; }

  /* ---------------- 数据源 ---------------- */
  function builtin() { return window.XIAOTIFEN || null; }
  function uploaded() { var d = LS(UPKEY); return (d && d.items && d.classes) ? d : null; }
  function hideBuiltin() { return localStorage.getItem(HIDEKEY) === '1'; }
  function setHide(v) { localStorage.setItem(HIDEKEY, v ? '1' : '0'); }
  function clearUpload() { localStorage.removeItem(UPKEY); }
  /* 取某班的小题分数据：上传优先，内置样例兜底 */
  function get(clsName) {
    var up = uploaded(), bi = hideBuiltin() ? null : builtin();
    var pick = function (src, tag) {
      if (!src) return null;
      var c = (src.classes || []).filter(function (x) { return norm(x.name) === norm(clsName); })[0];
      if (!c) return null;
      return { items: src.items || [], rows: c.rows || [], exam: src.exam || '语文小题分', src: src.src || '', builtin: tag === 'bi', full: src.full || 150 };
    };
    return pick(up, 'up') || pick(bi, 'bi');
  }
  function status() {
    var up = uploaded();
    if (up) return { text: '当前使用：已上传《' + (up.src || '小题分表') + '》· ' + (up.items || []).length + ' 题 · ' +
      (up.classes || []).reduce(function (a, c) { return a + (c.rows || []).length; }, 0) + ' 人', up: true, bi: !hideBuiltin() };
    if (hideBuiltin()) return { text: '已隐藏内置样例，等待上传小题分表', up: false, bi: false };
    return { text: '内置样例：第一次小题分(语文).xls（示例数据，可被上传覆盖）', up: false, bi: true };
  }

  /* ---------------- 表格解析 ---------------- */
  function parseCSV(txt) {
    var delim = (function () {
      var l = String(txt).split(/\r?\n/)[0] || '';
      return (l.split('\t').length > l.split(',').length) ? '\t' : ',';
    })();
    var rows = [], cur = [], val = '', q = false;
    txt = String(txt).replace(/^\uFEFF/, '');
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { val += '"'; i++; } else q = false; } else val += c; }
      else if (c === '"') q = true;
      else if (c === delim) { cur.push(val); val = ''; }
      else if (c === '\n') { cur.push(val); rows.push(cur); cur = []; val = ''; }
      else if (c !== '\r') val += c;
    }
    if (val !== '' || cur.length) { cur.push(val); rows.push(cur); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function readFile(file, cb) {
    var r = new FileReader();
    r.onload = function () {
      try {
        if (/\.xls$/i.test(file.name)) {
          cb(null, window.XLS_READ.read(r.result).sheets.map(function (s) { return { name: s.name, rows: s.rows }; }), file.name);
        } else {
          var txt = (function () {
            var buf = r.result;
            try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
            catch (e) { try { return new TextDecoder('gbk').decode(buf); } catch (e2) { return new TextDecoder('utf-8').decode(buf); } }
          })();
          cb(null, [{ name: file.name, rows: parseCSV(txt) }], file.name);
        }
      } catch (e) { cb(e.message || '文件解析失败'); }
    };
    r.onerror = function () { cb('文件读取失败'); };
    if (/\.xls$/i.test(file.name)) r.readAsArrayBuffer(file); else r.readAsArrayBuffer(file);
  }
  /* 把若干 sheet 的二维表转成标准小题分结构 */
  function parseSheets(sheets, srcName, clsFallback) {
    var items = [], classes = [], exam = '';
    sheets.forEach(function (sh) {
      var rows = sh.rows || [], hi = -1;
      for (var i = 0; i < Math.min(6, rows.length); i++) {
        var line = (rows[i] || []).join('|');
        if (/（\s*[\d.]+\s*分\s*）/.test(line) || /_答案/.test(line)) { hi = i; break; }
        if (i === 0 && /学号|姓名|考号/.test(line)) hi = i;
      }
      if (hi < 0) return;
      var head = (rows[hi] || []).map(function (x) { return String(x == null ? '' : x).trim(); });
      var cSid = -1, cName = -1, cTotal = -1, cV1 = -1, cV2 = -1, cCls = -1;
      var cols = [];
      head.forEach(function (h, j) {
        if (cSid < 0 && /学号|考号/.test(h)) cSid = j;
        else if (cName < 0 && /姓名|名字/.test(h)) cName = j;
        else if (cCls < 0 && /班级|行政班/.test(h)) cCls = j;
        else if (cTotal < 0 && /全卷|总分|语文得分|语文成绩/.test(h)) cTotal = j;
        else if (cV1 < 0 && /1卷|Ⅰ卷|一卷/.test(h)) cV1 = j;
        else if (cV2 < 0 && /2卷|Ⅱ卷|二卷/.test(h)) cV2 = j;
        /* 教师实际模板：题号列是纯数字 1/2/3…，无「（X分）」标注 */
        if ((/^\d{1,2}$/.test(h) || /^(写作|作文)$/.test(h)) && j > 8 && !/_答案/.test(h)) cols.push({ j: j, label: /^\d+$/.test(h) ? '第' + h + '题' : h, full: 3, ans: '' });
        var m = h.match(/^(.*?)（\s*([\d.]+)\s*分\s*）$/);
        if (m && !/_答案/.test(h)) cols.push({ j: j, label: m[1], full: parseFloat(m[2]) });
      });
      if (cName < 0) {
        /* 没有表头姓名列时按常见列位兜底：学号 / 姓名 / 班级 */
        cSid = 0; cName = 2; cCls = 3;
      }
      /* 答案列：紧跟得分列的「_答案（X）」 */
      cols.forEach(function (c) {
        var nx = head[c.j + 1] || '', am = nx.match(/_答案（?\s*([A-Za-z]+)/);
        c.ans = am ? am[1] : '';
      });
      if (!items.length && cols.length) items = cols.map(function (c) { return { label: c.label, full: c.full, ans: c.ans || '' }; });
      var byCls = {};
      for (var r = hi + 1; r < rows.length; r++) {
        var row = rows[r] || [], nm = String(row[cName] == null ? '' : row[cName]).trim();
        if (!nm || /^[—\-]+$/.test(nm)) continue;
        var sid = cSid >= 0 ? String(row[cSid] == null ? '' : row[cSid]).trim() : '';
        if (!sid && !/[\u4e00-\u9fa5]/.test(nm)) continue;
        var cn = cCls >= 0 ? String(row[cCls] || '').trim() : '';
        if (!cn) cn = /24/.test(sh.name) ? '高三24班' : (/26/.test(sh.name) ? '高三26班' : (clsFallback || sh.name));
        var it = cols.map(function (c) { return num(row[c.j]); });
        var total = cTotal >= 0 && row[cTotal] !== '' && row[cTotal] != null ? num(row[cTotal]) : it.reduce(function (a, b) { return a + b; }, 0);
        (byCls[cn] = byCls[cn] || []).push({
          sid: sid, name: nm, total: total,
          v1: cV1 >= 0 ? num(row[cV1]) : 0, v2: cV2 >= 0 ? num(row[cV2]) : 0,
          items: it
        });
      }
      Object.keys(byCls).forEach(function (cn) {
        var arr = byCls[cn].sort(function (a, b) { return b.total - a.total; });
        var last = null, rk = 0;
        arr.forEach(function (x, i) { if (last === null || x.total !== last) { rk = i + 1; last = x.total; } x.rank = rk; });
        classes.push({ name: cn, rows: arr });
      });
      if (!exam) exam = String(srcName || '').replace(/\.(xls|csv|txt|tsv)$/i, '') || '语文小题分';
    });
    /* 同名班级合并 */
    var merged = [];
    classes.forEach(function (c) {
      var hit = merged.filter(function (x) { return norm(x.name) === norm(c.name); })[0];
      if (hit) hit.rows = hit.rows.concat(c.rows); else merged.push(c);
    });
    return { exam: exam, full: 150, src: srcName, items: items, classes: merged, t: Date.now() };
  }

  /* ---------------- 模板 / 保存 / 同步 ---------------- */
  function template(cid) {
    /* 优先下载教师提供的《小题分模板》原格式（.xls）；缺失时回退按班级名单生成的 CSV */
    fetch('templates/科任-小题分模板.xls').then(function (r) {
      if (!r.ok) throw new Error('missing');
      return r.blob();
    }).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '科任-小题分模板.xls';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      toast('已下载《科任-小题分模板.xls》：按表头填好每题得分后上传');
    }).catch(function () { csvTemplate(cid); });
  }
  function csvTemplate(cid) {
    var sd = LS(STUKEY) || {}, cls = (sd.classes || []).filter(function (c) { return c.id === cid; })[0] || (sd.classes || [])[0];
    if (!cls) { toast('请先在班级学生管理建立班级'); return; }
    var up = uploaded(), bi = builtin();
    var items = (up && up.items) || (bi && bi.items) || [];
    var head = ['学号', '姓名', '班级', '全卷', '1卷', '2卷'].concat(items.map(function (it) { return it.label + '（' + it.full + '分）'; }));
    var rows = (cls.seats || []).filter(function (s) { return s && s.name; }).map(function (s) {
      return [s.sid || '', s.name, cls.name, '', '', ''].concat(items.map(function () { return ''; }));
    });
    var csv = '\uFEFF' + [head].concat(rows).map(function (r) {
      return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '小题分空白模板-' + cls.name + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('空白模板已下载：填好每题得分后另存为 CSV，或直接上传原始 .xls');
  }
  function syncScores(data, examId) {
    var td = LS(TWKEY) || {}, ex = null;
    if (!Array.isArray(td.exams)) td.exams = [];
    if (examId) ex = td.exams.filter(function (x) { return x.id === examId; })[0];
    if (!ex) {
      ex = { id: 'xtf-' + Date.now().toString(36), name: data.exam, cid: '', date: '', full: 150, scores: {} };
      td.exams.push(ex);
    }
    if (!ex.scores) ex.scores = {};
    var sd = LS(STUKEY) || {}, n = 0;
    data.classes.forEach(function (c) {
      var cls = (sd.classes || []).filter(function (x) { return norm(x.name) === norm(c.name); })[0];
      if (!cls) return;
      if (!ex.cid) ex.cid = cls.id;
      c.rows.forEach(function (r) {
        if (!r.sid) return;
        ex.scores['S' + r.sid] = r.total; n++;
        try { if (window.SCORE_SYNC && SCORE_SYNC.applyTeacherScore) SCORE_SYNC.applyTeacherScore(ex.id, r.sid, r.total); } catch (e) { }
      });
    });
    LS(TWKEY, td);
    return n;
  }

  /* ---------------- 弹窗 ---------------- */
  function open(cid, examId) {
    var root = $('#modalRoot');
    if (!root) return;
    var st = status();
    var html =
      '<div class="reader"><div class="reader-panel xtf-panel">' +
      '<div class="reader-head"><div><h3>上传小题分 · 逐题成绩</h3>' +
      '<div class="meta">支持原始 .xls / CSV / TSV · 离线解析，不上传网络</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭</button></div>' +
      '<div class="reader-body" style="padding:18px 24px 24px;">' +
      '<div class="xtf-src ' + (st.up ? 'up' : 'bi') + '"><span class="xtf-src-ic">' + (st.up ? '✓' : '例') + '</span>' +
      '<div><b>当前数据源</b><p>' + esc(st.text) + '</p></div></div>' +
      '<div class="xtf-steps">' +
      '<div class="xtf-step"><b>01</b><div><h4>下载小题分模板</h4><p>按《科任-小题分模板.xls》填写：年级 / 班级 / 姓名 / 学号 / 总分 / 客观题 / 主观题 + 1…23 题号列。</p>' +
      '<button class="tw-btn light" id="xtfTpl">下载小题分模板（.xls）</button></div></div>' +
      '<div class="xtf-step"><b>02</b><div><h4>选择小题分表</h4><p>直接上传填好的《科任-小题分模板.xls》，也兼容「（X分）」表头与 CSV；这里只收逐题小题分，不收班级总分成绩单。</p>' +
      '<button class="tw-btn dark" id="xtfPick">选择文件…</button>' +
      '<input type="file" id="xtfFile" accept=".xls,.csv,.txt,.tsv" style="display:none;">' +
      '<div class="xtf-preview" id="xtfPrev"></div></div></div>' +
      '<div class="xtf-step"><b>03</b><div><h4>导入并同步</h4><p>导入后学生画像、成绩条、成绩管理的语文分数均优先采用上传数据。</p>' +
      '<button class="tw-btn dark" id="xtfSave" disabled>确认导入</button></div></div></div>' +
      '<div class="xtf-clean"><b>示例数据管理</b>' +
      '<button class="tw-btn light" id="xtfHide">' + (hideBuiltin() ? '恢复内置样例' : '只看上传数据（隐藏内置样例）') + '</button>' +
      '<button class="tw-btn light" id="xtfDel"' + (st.up ? '' : ' disabled') + '>删除已上传数据</button>' +
      '<p>系统内置的「第一次小题分(语文).xls」是示例数据；上传真实表格后会被自动覆盖。</p></div>' +
      '</div></div></div>';
    root.innerHTML = html;
    var pending = null;
    function close() { root.innerHTML = ''; document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    $('[data-close]', root).addEventListener('click', close);
    $('.reader', root).addEventListener('click', function (e) { if (e.target.classList.contains('reader')) close(); });
    $('#xtfTpl', root).addEventListener('click', function () { template(cid); });
    var file = $('#xtfFile', root);
    $('#xtfPick', root).addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      $('#xtfPrev', root).textContent = '正在解析 ' + f.name + ' …';
      readFile(f, function (err, sheets, name) {
        if (err) { $('#xtfPrev', root).textContent = '✕ ' + err; pending = null; return; }
        try { pending = parseSheets(sheets, name, className(cid)); }
        catch (e) { pending = null; $('#xtfPrev', root).textContent = '✕ 表格结构无法识别：' + e.message; return; }
        var p = pending, n = (p.classes || []).reduce(function (a, c) { return a + (c.rows || []).length; }, 0);
        if (!n) { $('#xtfPrev', root).textContent = '✕ 未识别到学生成绩行，请检查表头是否包含「姓名」与「xx（x分）」列'; pending = null; return; }
        $('#xtfPrev', root).innerHTML = '<div class="xtf-ok">✓ 识别成功：<b>' + esc(p.exam) + '</b> · ' + (p.items || []).length + ' 道题 · ' +
          p.classes.length + ' 个班 · ' + n + ' 名学生</div>' +
          '<div class="xtf-cls">' + p.classes.map(function (c) { return '<span>' + esc(c.name) + ' <b>' + c.rows.length + '</b> 人</span>'; }).join('') + '</div>';
        $('#xtfSave', root).disabled = false;
      });
    });
    $('#xtfSave', root).addEventListener('click', function () {
      if (!pending) return;
      LS(UPKEY, pending);
      var n = syncScores(pending, examId);
      toast('小题分已导入：' + (pending.items || []).length + ' 题 · 同步 ' + n + ' 条语文总分');
      try { if (window.teacherWB && teacherWB.render) teacherWB.render(); } catch (e) { }
      try { window.dispatchEvent(new CustomEvent('yuwen:sync')); } catch (e) { }
      close();
    });
    $('#xtfHide', root).addEventListener('click', function () { setHide(!hideBuiltin()); open(cid, examId); toast(hideBuiltin() ? '已隐藏内置样例' : '已恢复内置样例'); });
    $('#xtfDel', root).addEventListener('click', function () { clearUpload(); open(cid, examId); toast('已删除上传的小题分数据'); });
  }
  function className(cid) {
    var sd = LS(STUKEY) || {}, c = (sd.classes || []).filter(function (x) { return x.id === cid; })[0];
    return c ? c.name : '';
  }

  window.XTF_DATA = { get: get, status: status, uploaded: uploaded, builtin: builtin, hideBuiltin: hideBuiltin };
  window.XTF_IMPORT = { open: open, template: template, parseSheets: parseSheets, parseCSV: parseCSV };
})();
