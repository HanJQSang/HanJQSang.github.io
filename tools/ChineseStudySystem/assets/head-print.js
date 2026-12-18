/* ============================================================
   班主任模式 · A4 打印 / 成绩导入复核 / 考试参数 / 学生成绩单
   v2.0
   每生严格 2 个 A4 版面；全部勾选合成一份 A4 文档
   ============================================================ */
(function () {
  'use strict';
  var C = window.HEAD_CORE; if (!C) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = C.esc;
  var A4CSS = '@page{size:A4;margin:12mm}' +
    '*{box-sizing:border-box}' +
    'body{margin:0;font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:#222;font-size:10pt;background:#eef0f3}' +
    '.bar{position:sticky;top:0;background:#fff;padding:10px 16px;border-bottom:1px solid #dfe3e8;display:flex;gap:10px;align-items:center;z-index:9}' +
    '.bar b{font-size:13px}.bar span{color:#667;font-size:12px;flex:1}' +
    '.bar button{padding:6px 14px;border:1px solid #c8ced6;background:#fff;border-radius:6px;cursor:pointer;font-size:12px}' +
    '.bar button.p{background:#2f7ff0;color:#fff;border-color:#2f7ff0}' +
    '.sheets{padding:16px 0 40px;display:flex;flex-direction:column;align-items:center;gap:16px}' +
    '.sheet{width:210mm;height:297mm;padding:12mm;background:#fff;position:relative;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.12);page-break-after:always;break-after:page}' +
    '.sheet:last-child{page-break-after:auto;break-after:auto}' +
    '.sh{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5px solid #2f7ff0;padding-bottom:6px;margin-bottom:8px}' +
    '.sh b{font-size:15pt}.sh span{font-size:9pt;color:#667}' +
    '.blk{border:1px solid #dfe3e8;border-radius:6px;padding:8px 10px;margin-bottom:8px;overflow:hidden}' +
    '.blk>h4{margin:0 0 6px;font-size:10.5pt;color:#2f7ff0;font-weight:600}' +
    '.kv{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 10px;font-size:9.5pt}' +
    '.kv div{display:flex;flex-direction:column;border-left:2px solid #e8eef8;padding-left:6px}' +
    '.kv span{color:#8a94a0;font-size:8pt}.kv b{font-size:12pt;font-weight:600}' +
    'table{width:100%;border-collapse:collapse;font-size:9pt}' +
    'th,td{border:1px solid #e2e6ec;padding:4px 6px;text-align:center}' +
    'th{background:#f3f6fb;font-weight:600;color:#445}' +
    '.note{font-size:9pt;line-height:1.7;color:#445}' +
    '.note em{color:#c0392b;font-style:normal;font-weight:600}' +
    '.blank{border:1px dashed #d5dbe3;border-radius:6px;height:30mm;padding:8px;font-size:9pt;color:#98a2ae}' +
    'svg{display:block;width:100%}' +
    '@media print{body{background:#fff}.bar{display:none}.sheets{padding:0;gap:0;display:block}.sheet{box-shadow:none;margin:0;break-inside:avoid}}';

  function pageHead(left, right) { return '<div class="sh"><b>' + esc(left) + '</b><span>' + esc(right || '') + '</span></div>'; }
  function sheet(html) { return '<section class="sheet">' + html + '</section>'; }
  function doc(title, sheets, hint) {
    return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + A4CSS + '</style></head><body>' +
      '<div class="bar"><b>' + esc(title) + '</b><span>' + esc(hint || '') + '</span>' +
      '<button class="p" onclick="window.print()">打印 / 另存为 PDF</button></div>' +
      '<div class="sheets">' + sheets.join('') + '</div></body></html>';
  }
  function view(title, html, hint, filename) {
    var M = window.TW_MODAL;
    if (!M || !M.custom) { C.downloadText(filename, html, 'text/html;charset=utf-8'); return; }
    var mask = M.custom({ title: title, wide: true, html: '<iframe id="hpFrame" style="width:100%;height:70vh;border:1px solid #dfe3e8;border-radius:8px;background:#fff"></iframe>', actions: [
      { label: '关闭' },
      { label: '下载文件', cls: 'light', fn: function () { C.downloadText(filename, html, 'text/html;charset=utf-8'); return false; }, keep: false },
      { label: '打印', cls: 'dark', fn: function (m) { var f = $('#hpFrame', m); try { f.contentWindow.print(); } catch (e) { } return false; }, keep: true }
    ] });
    if (mask) { var f = $('#hpFrame', mask); if (f) f.srcdoc = html; }
  }

  /* ---------------- 导入失败：明确两条通道，拒绝空提示 ---------------- */
  function downloadTemplate(which) {
    var url = which === 'xtf' ? 'templates/科任-小题分模板.xls' : 'templates/班主任-班级成绩单模板.csv';
    var name = which === 'xtf' ? '科任-小题分模板.xls' : '班主任-班级成绩单模板.csv';
    fetch(url).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); }).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      C.toast('模板已下载：' + name);
    }).catch(function () { C.toast('模板文件缺失，请检查 templates 目录'); });
  }
  function importFail(res, cid, fileName) {
    var M = window.TW_MODAL; if (!M || !M.custom) { C.toast('未识别到成绩表，请检查表头'); return; }
    M.custom({ title: '未识别到成绩表 · 请确认导入通道',
      html: '<p class="hw-tip">文件 <b>' + esc(fileName || '（未命名）') + '</b> 没有按「班级成绩单」表头识别。需要包含：姓名、考号/学号、总分，以及语文 / 数学 / 英语… 等科目名（每科后跟班级排名、年级排名）。</p>' +
        '<div class="hw-subhd">班主任模式 → 只做班级学生成绩分析</div>' +
        '<p class="hw-tip">请上传学校下发的「总分成绩单」（.xls / .csv），一份文件可含多场考试；或先下载下面的模板，按表头填写后上传。</p>' +
        '<div class="hw-subhd">科任老师 → 上传的是小题分</div>' +
        '<p class="hw-tip">逐题得分请切到「科任老师」模式，在「成绩管理 → 上传小题分」里按《科任-小题分模板.xls》上传。班主任导入器不接收小题分表，两条数据互不覆盖。</p>',
      actions: [{ label: '关闭' },
        { label: '下载成绩单模板', cls: 'light', fn: function () { downloadTemplate('score'); return false; } },
        { label: '下载小题分模板', cls: 'dark', fn: function () { downloadTemplate('xtf'); return false; } }]
    });
  }

  /* ---------------- 导入复核 ---------------- */
  function importReview(res, cid) {
    var M = window.TW_MODAL; if (!M || !M.custom) return;
    var rows = res.exams.map(function (e, i) {
      return '<tr><td>' + esc(e.name) + '</td><td>' + e.rows.length + '</td><td>' + e.subjects.length + ' 科</td>' +
        '<td><input class="tw-inp sm" type="date" data-hr-date="' + i + '" value="' + C.ymd() + '"></td>' +
        '<td><input type="checkbox" data-hr-keep="' + i + '" checked></td></tr>';
    }).join('');
    M.custom({ title: '导入复核 · 识别到 ' + res.exams.length + ' 场考试', wide: true,
      html: '<p class="hw-tip">共 ' + res.sheetCount + ' 个工作表，' + res.exams.length + ' 张含有效成绩表头。按表头自动识别科目与排名列，勾选需要导入的场次。</p>' +
        '<div class="hw-table"><table><thead><tr><th>考试名称（工作表名）</th><th>人数</th><th>科目</th><th>考试日期</th><th>导入</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="tw-field"><label>归属班级</label><select class="tw-inp" id="hrCls">' + C.classes().map(function (c) {
          return '<option value="' + esc(c.id) + '"' + (c.id === cid ? ' selected' : '') + '>' + esc(c.name) + '</option>';
        }).join('') + '</select></div>',
      actions: [{ label: '取消' }, { label: '确认导入', cls: 'dark', fn: function (m) {
        var picked = [], cc = $('#hrCls', m).value;
        res.exams.forEach(function (e, i) {
          var k = $('[data-hr-keep="' + i + '"]', m); if (!k || !k.checked) return;
          var d = $('[data-hr-date="' + i + '"]', m); e.date = d ? d.value : ''; e.cid = cc; picked.push(e);
        });
        if (!picked.length) { C.toast('未勾选任何场次'); return false; }
        C.commitExams(picked); C.toast('已导入 ' + picked.length + ' 场考试');
        setTimeout(examParams, 120);
      } }] });
  }

  /* ---------------- 考试参数：7 格年级均分 + 三条线 ---------------- */
  function examParams() {
    var ex = C.examsFor(C.headClass());
    if (!ex.length) { C.toast('请先导入成绩单'); return; }
    var M = window.TW_MODAL; if (!M || !M.custom) return;
    function form(e) {
      var p = e.params || {}, ga = p.gradeAvg || {}, subs = e.subjects || [];
      var ins = subs.map(function (s) {
        return '<label>' + esc(s) + '年级均<input class="tw-inp sm" type="number" step="0.1" data-hp-avg="' + esc(s) + '" value="' + (ga[s] == null ? '' : ga[s]) + '"></label>';
      }).join('');
      return '<div class="tw-field"><label>选择考试</label><select class="tw-inp" id="hpExam">' + ex.map(function (x) {
        return '<option value="' + esc(x.id) + '"' + (x.id === e.id ? ' selected' : '') + '>' + esc(x.name) + '（' + x.rows.length + ' 人）</option>';
      }).join('') + '</select></div>' +
        '<div class="hw-subhd">年级平均分（总分 + 单科，留空则图中显示「—」）</div>' +
        '<div class="hw-paramgrid"><label>总分年级均<input class="tw-inp sm" type="number" step="0.1" data-hp-avg="total" value="' + (ga.total == null ? '' : ga.total) + '"></label>' + ins + '</div>' +
        '<div class="hw-subhd">参考线（留空则对应临界生层不判定）</div>' +
        '<div class="hw-paramgrid">' +
        '<label>本科线<input class="tw-inp sm" type="number" step="0.5" data-hp-line="undergrad" value="' + (p.undergrad == null ? '' : p.undergrad) + '"></label>' +
        '<label>特控线<input class="tw-inp sm" type="number" step="0.5" data-hp-line="special" value="' + (p.special == null ? '' : p.special) + '"></label>' +
        '<label>211 线<input class="tw-inp sm" type="number" step="0.5" data-hp-line="line211" value="' + (p.line211 == null ? '' : p.line211) + '"></label></div>' +
        '<p class="hw-tip">班均由本场成绩自动计算；年级均与三条线按学校公布数据手动录入。</p>';
    }
    var m = M.custom({ title: '本场考试参数', wide: true, html: form(ex[ex.length - 1]),
      actions: [{ label: '关闭' }, { label: '保存参数', cls: 'dark', fn: function (mm) {
        var id = $('#hpExam', mm).value, s = C.scores(), e = s.exams.filter(function (x) { return x.id === id; })[0]; if (!e) return;
        e.params = e.params || {}; e.params.gradeAvg = {};
        $$('[data-hp-avg]', mm).forEach(function (i) { var v = C.num(i.value); if (v != null) e.params.gradeAvg[i.getAttribute('data-hp-avg')] = v; });
        $$('[data-hp-line]', mm).forEach(function (i) { e.params[i.getAttribute('data-hp-line')] = C.num(i.value); });
        C.saveScores(s); C.toast('参数已保存'); if (window.HEAD_WB) HEAD_WB.rerender();
      } }] });
    if (m) {
      var sel = $('#hpExam', m);
      if (sel) sel.addEventListener('change', function () {
        var e = ex.filter(function (x) { return x.id === sel.value; })[0]; if (e) $('.tw-db', m).innerHTML = form(e);
      });
    }
  }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }

  /* ---------------- SVG 图表（固定尺寸，保证不超版） ----------------
     big=true 为投屏 / 网页展示版：放大字号、每个数据点直接标数字。
     默认参数保持 A4 打印版式完全不变。 */
  function trendSvg(pts, big) {
    if (big) return trendSvgBig(pts);
    var W = 620, H = 210, L = 46, R = 14, T = 18, B = 34;
    if (!pts.length) return '<svg viewBox="0 0 ' + W + ' ' + H + '"></svg>';
    var vs = []; pts.forEach(function (p) { if (p.cls != null) vs.push(p.cls); if (p.grade != null) vs.push(p.grade); });
    var hi = Math.max.apply(null, vs.concat([10])), span = hi - 1 || 1;
    var X = function (i) { return L + (pts.length > 1 ? i * (W - L - R) / (pts.length - 1) : (W - L - R) / 2); };
    var Y = function (v) { return T + (v - 1) / span * (H - T - B); };
    var fs = 11;
    var g = '', ticks = [1, Math.round(hi / 2), hi];
    ticks.forEach(function (t) { var y = Y(t); g += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="#e6eaf0" stroke-width="1"/>' +
      '<text x="' + (L - 6) + '" y="' + (y + 4) + '" font-size="' + fs + '" fill="#8a94a0" text-anchor="end">' + t + '</text>'; });
    function line(key, color, dash) {
      var seg = '', prev = null;
      pts.forEach(function (p, i) {
        var v = p[key]; if (v == null) { prev = null; return; }
        var x = X(i), y = Y(v);
        if (prev) seg += 'M' + prev + ' L' + x + ',' + y + ' ';
        prev = x + ',' + y;
      });
      return '<path d="' + seg + '" fill="none" stroke="' + color + '" stroke-width="2.4" ' + (dash ? 'stroke-dasharray="6 4"' : '') + '/>';
    }
    var dots = ''; pts.forEach(function (p, i) {
      var x = X(i);
      ['cls', 'grade'].forEach(function (k) {
        if (p[k] == null) return;
        var y = Y(p[k]), col = k === 'cls' ? '#2f7ff0' : '#e08a1e';
        dots += '<circle cx="' + x + '" cy="' + y + '" r="3.4" fill="' + col + '"/>';
      });
      dots += '<text x="' + x + '" y="' + (H - 16) + '" font-size="10" fill="#667" text-anchor="middle">' + esc(String(p.name || '').slice(0, 6)) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="班级年级排名双曲线">' + g +
      line('cls', '#2f7ff0', false) + line('grade', '#e08a1e', true) + dots +
      '<text x="' + (W - R) + '" y="12" font-size="11" fill="#2f7ff0" text-anchor="end">— 班级排名　　</text>' +
      '<text x="' + (W - R) + '" y="26" font-size="11" fill="#e08a1e" text-anchor="end">-- 年级排名</text></svg>';
  }

  /* 网页投屏版：班级 / 年级双轴独立刻度。
     班排名次通常远小于年级名次，共用单轴会把班级曲线压在顶部、起伏看不出来；
     这里班级走左轴、年级走右轴，并加粗加面积、白色描边，让班级曲线成为主视觉。 */
  function trendSvgBig(pts) {
    var W = 720, H = 300, L = 58, R = 68, T = 58, B = 52;
    var plotW = W - L - R, plotH = H - T - B, bottom = T + plotH;
    if (!pts.length) return '<svg viewBox="0 0 ' + W + ' ' + H + '"></svg>';
    var clsVals = [], grVals = [];
    pts.forEach(function (p) {
      if (p.cls != null) clsVals.push(p.cls);
      if (p.grade != null) grVals.push(p.grade);
    });
    var clsMax = Math.max.apply(null, clsVals.concat([1]));
    var grMax = Math.max.apply(null, grVals.concat([1]));
    var clsSpan = Math.max(1, clsMax - 1), grSpan = Math.max(1, grMax - 1);
    var X = function (i) { return L + (pts.length > 1 ? i * plotW / (pts.length - 1) : plotW / 2); };
    var Yc = function (v) { return T + (v - 1) / clsSpan * plotH; };
    var Yg = function (v) { return T + (v - 1) / grSpan * plotH; };
    var g = '<rect x="' + L + '" y="' + T + '" width="' + plotW + '" height="' + plotH + '" rx="8" fill="#fbfcfe"/>';
    // 顶部图例：班级曲线明确标为「重点」，与年级虚线区分
    g += '<line x1="' + L + '" y1="20" x2="' + (L + 32) + '" y2="20" stroke="#1f6feb" stroke-width="5" stroke-linecap="round"/>' +
      '<text x="' + (L + 40) + '" y="25" font-size="14" font-weight="800" fill="#1f6feb">班级排名 · 左轴（重点）</text>' +
      '<line x1="' + (L + 238) + '" y1="20" x2="' + (L + 270) + '" y2="20" stroke="#e08a1e" stroke-width="3" stroke-dasharray="7 5" stroke-linecap="round"/>' +
      '<text x="' + (L + 278) + '" y="25" font-size="13" fill="#b96f12">年级排名 · 右轴</text>' +
      '<text x="' + (W - R) + '" y="25" font-size="12" fill="#7a8695" text-anchor="end">双轴独立刻度 · 越靠上名次越前</text>';
    g += '<text x="' + (L - 8) + '" y="' + (T - 12) + '" font-size="13" font-weight="700" fill="#1f6feb" text-anchor="end">班级</text>' +
      '<text x="' + (W - R + 8) + '" y="' + (T - 12) + '" font-size="13" font-weight="700" fill="#b96f12">年级</text>';
    [0, 0.5, 1].forEach(function (t) {
      var y = T + t * plotH;
      var cl = Math.round(1 + t * clsSpan), gr = Math.round(1 + t * grSpan);
      g += '<line x1="' + L + '" y1="' + y + '" x2="' + (W - R) + '" y2="' + y + '" stroke="#e6eaf0" stroke-width="1"/>' +
        '<text x="' + (L - 8) + '" y="' + (y + 4) + '" font-size="13" fill="#1f6feb" text-anchor="end">第' + cl + '</text>' +
        '<text x="' + (W - R + 8) + '" y="' + (y + 4) + '" font-size="13" fill="#b96f12">第' + gr + '</text>';
    });
    function segments(key, Y) {
      var out = [], cur = [];
      pts.forEach(function (p, i) {
        var v = p[key];
        if (v == null) { if (cur.length) out.push(cur); cur = []; return; }
        cur.push({ x: X(i), y: Y(v), v: v });
      });
      if (cur.length) out.push(cur);
      return out;
    }
    function pathOf(arr) {
      return arr.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    }
    var grSegs = segments('grade', Yg), clSegs = segments('cls', Yc), lines = '', labels = '';
    // 年级虚线在下、班级实线在上；班级线先铺浅色面积，再叠白色描边，确保起伏最醒目
    grSegs.forEach(function (s) {
      if (s.length > 1) lines += '<path d="' + pathOf(s) + '" fill="none" stroke="#e08a1e" stroke-width="3" stroke-dasharray="7 5" stroke-linecap="round" opacity=".85"/>';
    });
    clSegs.forEach(function (s) {
      if (s.length > 1) {
        var d = pathOf(s);
        lines += '<path d="' + d + ' L' + s[s.length - 1].x.toFixed(1) + ',' + bottom + ' L' + s[0].x.toFixed(1) + ',' + bottom + ' Z" fill="#2f7ff0" opacity=".09"/>' +
          '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>' +
          '<path d="' + d + '" fill="none" stroke="#1f6feb" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
      }
    });
    grSegs.forEach(function (s) { s.forEach(function (p) {
      var ly = p.y + 22; if (ly > bottom + 14) ly = p.y - 14;
      labels += '<circle cx="' + p.x + '" cy="' + p.y + '" r="5" fill="#e08a1e" stroke="#fff" stroke-width="2"/>' +
        '<text x="' + p.x + '" y="' + ly + '" font-size="13" font-weight="700" fill="#b96f12" text-anchor="middle" stroke="#fff" stroke-width="3" paint-order="stroke">' + p.v + '</text>';
    }); });
    clSegs.forEach(function (s) { s.forEach(function (p) {
      var ly = p.y - 16; if (ly < T + 14) ly = p.y + 25;
      labels += '<circle cx="' + p.x + '" cy="' + p.y + '" r="7" fill="#1f6feb" stroke="#fff" stroke-width="2.5"/>' +
        '<text x="' + p.x + '" y="' + ly + '" font-size="15" font-weight="800" fill="#1f6feb" text-anchor="middle" stroke="#fff" stroke-width="3.5" paint-order="stroke">' + p.v + '</text>';
    }); });
    pts.forEach(function (p, i) {
      var nameMax = pts.length > 8 ? 3 : (pts.length > 5 ? 5 : 8);
      labels += '<text x="' + X(i) + '" y="' + (H - 16) + '" font-size="13" fill="#445" text-anchor="middle">' + esc(String(p.name || '').slice(0, nameMax)) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="班级年级排名双曲线，双轴独立刻度，班级左轴，年级右轴">' + g + lines + labels + '</svg>';
  }
  function radarSvg(data, big) {
    var W = big ? 720 : 620, H = big ? 320 : 260, cx = W / 2, cy = H / 2 + 6, R = big ? 120 : 96;
    if (!data.length) return '<svg viewBox="0 0 ' + W + ' ' + H + '"></svg>';
    var n = data.length, ang = function (i) { return -Math.PI / 2 + i * 2 * Math.PI / n; };
    var pt = function (i, r) { return [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r]; };
    var g = '';
    [40, 70, 100, 130, 160].forEach(function (v) {
      var p = data.map(function (_, i) { return pt(i, R * v / 160).join(','); }).join(' ');
      g += '<polygon points="' + p + '" fill="none" stroke="' + (v === 100 ? '#e08a1e' : '#e2e6ec') + '" stroke-width="' + (v === 100 ? '1.8' : '1') + '" ' + (v === 100 ? 'stroke-dasharray="5 4"' : '') + '/>';
    });
    data.forEach(function (_, i) { var p = pt(i, R); g += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '" stroke="#e2e6ec"/>'; });
    var poly = data.map(function (d, i) { return pt(i, R * Math.min(160, d.value) / 160).join(','); }).join(' ');
    g += '<polygon points="' + poly + '" fill="rgba(47,127,240,.16)" stroke="#2f7ff0" stroke-width="2.2"/>';
    data.forEach(function (d, i) {
      var p = pt(i, R * Math.min(160, d.value) / 160), t = pt(i, R + (big ? 30 : 24));
      g += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (big ? 5 : 3.2) + '" fill="#2f7ff0"/>' +
        '<text x="' + t[0] + '" y="' + (t[1] + 4) + '" font-size="' + (big ? 16 : 12) + '" font-weight="' + (big ? '600' : '400') + '" fill="#445" text-anchor="middle">' + esc(d.label) + ' ' + d.value + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="个人能力六维图">' + g +
      '<text x="14" y="18" font-size="' + (big ? 14 : 11) + '" fill="#8a94a0">虚线圈 = 班均（100）· 数值为达标度</text></svg>';
  }
  function barSvg(exam, row, big) {
    var W = big ? 720 : 620, H = big ? 350 : 300, L = big ? 96 : 74, R = big ? 26 : 20, T = big ? 34 : 26;
    var subs = (exam.subjects || []).slice(0, 6), av = C.avgs(exam), ga = C.gradeAvgs(exam);
    var rowh = (H - T - 16) / Math.max(1, subs.length), bw = (W - L - R) * 0.86;
    var lfs = big ? 14 : 11;
    var g = '<text x="' + L + '" y="14" font-size="' + lfs + '" fill="#2f7ff0">■ 本人</text>' +
      '<text x="' + (L + (big ? 92 : 70)) + '" y="14" font-size="' + lfs + '" fill="#1d9a57">■ 班均</text>' +
      '<text x="' + (L + (big ? 184 : 140)) + '" y="14" font-size="' + lfs + '" fill="#e08a1e">■ 年级均</text>';
    subs.forEach(function (s, i) {
      var full = C.FULLMARK[s] || 100, y0 = T + i * rowh;
      var v = row.scores[s], a = av[s], b = ga[s];
      g += '<text x="' + (L - 8) + '" y="' + (y0 + rowh / 2) + '" font-size="' + (big ? 16 : 12) + '" fill="#445" text-anchor="end">' + esc(s) + '</text>';
      [[v, '#2f7ff0', 0], [a, '#1d9a57', 1], [b, '#e08a1e', 2]].forEach(function (q) {
        var val = q[0], yy = y0 + 4 + q[2] * (rowh - 12) / 3, hh = (rowh - 12) / 3 - 2;
        if (val == null) { g += '<text x="' + (L + 4) + '" y="' + (yy + hh - 1) + '" font-size="' + (big ? 13 : 10) + '" fill="#a8b0ba">—</text>'; return; }
        var w = Math.max(1, Math.min(1, val / full) * bw);
        g += '<rect x="' + L + '" y="' + yy + '" width="' + w + '" height="' + hh + '" fill="' + q[1] + '" rx="2"/>' +
          '<text x="' + (L + w + 5) + '" y="' + (yy + hh - 1) + '" font-size="' + (big ? 14 : 10) + '" font-weight="' + (big ? '600' : '400') + '" fill="#445">' + val + '</text>';
      });
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="单科成绩与班均年级均对比">' + g + '</svg>';
  }

  /* ---------------- 学生个人成绩单：每生严格 2 页 ---------------- */
  function reportSheets(exam, row, cname) {
    var av = C.avgs(exam), ga = C.gradeAvgs(exam), st = C.db().settings;
    var bands = C.nearBand(exam, row.total), weak = C.weakSubjects(exam, row);
    var hd = pageHead(row.name + ' · 学生个人成绩单', cname + '　|　学号 ' + row.sid + '　|　' + exam.name + '　|　' + (exam.date || ''));
    var p1 = hd;
    p1 += '<div class="blk"><h4>① 本次考试成绩汇总</h4><div class="kv">' +
      kv('总分', row.total == null ? '—' : row.total) + kv('班级排名', row.classRank == null ? '—' : '第 ' + row.classRank) +
      kv('年级排名', row.gradeRank == null ? '—' : '第 ' + row.gradeRank) +
      kv('班级进退步', row.classDelta == null ? '—' : (row.classDelta > 0 ? '+' : '') + row.classDelta) +
      kv('年级进退步', row.gradeDelta == null ? '—' : (row.gradeDelta > 0 ? '+' : '') + row.gradeDelta) +
      kv('总分班均', av.total == null ? '—' : av.total) + kv('总分年级均', ga.total == null ? '—' : ga.total) +
      kv('临界层次', bands.length ? bands.join('/') : '—') + '</div></div>';
    var lines = [['本科线', C.lineOf(exam, 'undergrad')], ['特控线', C.lineOf(exam, 'special')], ['211 线', C.lineOf(exam, 'line211')]];
    p1 += '<div class="blk"><h4>距各参考线</h4><div class="note">' + lines.map(function (l) {
      return l[0] + ' ' + (l[1] == null ? '未录入' : l[1] + '，' + (row.total == null ? '—' : (row.total - l[1] >= 0 ? '高出 ' : '差 ') + Math.abs(row.total - l[1]).toFixed(1) + ' 分'));
    }).join('　·　') + '</div></div>';
    p1 += '<div class="blk"><h4>③ 班级 / 年级排名双曲线（名次越小越靠上）</h4>' + trendSvg(C.trendOf(row.sid, exam.cid)) + '</div>';
    p1 += '<div class="blk"><h4>④ 个人能力六维图（六科相对班均达标度）</h4>' + radarSvg(C.radarData(exam, row)) + '</div>';
    p1 += '<div class="blk"><h4>考试记录</h4><div class="note">共 ' + C.examsFor(exam.cid).length + ' 场考试已导入；双曲线与六维图基于本场数据生成。</div></div>';

    var p2 = hd;
    p2 += '<div class="blk"><h4>② 单科成绩 vs 班均 / 年级均（按得分率归一，条上为原始分）</h4>' + barSvg(exam, row) + '</div>';
    p2 += '<div class="blk"><h4>六科明细</h4><table><thead><tr><th>科目</th><th>得分</th><th>满分</th><th>班均</th><th>年级均</th><th>班排</th><th>级排</th></tr></thead><tbody>' +
      (exam.subjects || []).slice(0, 6).map(function (s) {
        var r = row.subjectRanks[s] || {};
        return '<tr><td>' + esc(s) + '</td><td>' + (row.scores[s] == null ? '—' : row.scores[s]) + '</td><td>' + (C.FULLMARK[s] || 100) + '</td>' +
          '<td>' + (av[s] == null ? '—' : av[s]) + '</td><td>' + (ga[s] == null ? '—' : ga[s]) + '</td>' +
          '<td>' + (r.cls == null ? '—' : r.cls) + '</td><td>' + (r.grade == null ? '—' : r.grade) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    p2 += '<div class="blk"><h4>自动解读</h4><div class="note">' +
      '优势科：<b>' + (bestSubjects(exam, row, av).join('、') || '暂无') + '</b>；' +
      (weak.length ? '薄弱科（低于班均 ' + (+st.weak || 5) + ' 分以上）：<em>' + weak.join('、') + '</em>；' : '无明显偏科；') +
      (bands.length ? '当前处于 <em>' + bands.join(' / ') + '</em> 区间。' : '') +
      '</div></div>';
    p2 += '<div class="blank">教师备注（可选）</div>';
    return [sheet(p1), sheet(p2)];
  }
  function kv(k, v) { return '<div><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }
  function bestSubjects(exam, row, av) {
    return (exam.subjects || []).slice(0, 6).filter(function (s) {
      return av[s] != null && row.scores[s] != null && row.scores[s] > av[s] + 5;
    }).slice(0, 3);
  }
  function latestExam() {
    var a = C.examsFor(C.headClass()); return a.length ? a[a.length - 1] : null;
  }
  function reportDoc(sids) {
    var ex = latestExam(); if (!ex) return null;
    var cname = C.clsName(C.headClass()), sheets = [];
    sids.forEach(function (sid) {
      var r = ex.rows.filter(function (x) { return x.sid === sid; })[0];
      if (r) sheets = sheets.concat(reportSheets(ex, r, cname));
    });
    return doc('学生个人成绩单 · ' + ex.name, sheets, '共 ' + sids.length + ' 名学生 · ' + sheets.length + ' 页（每生 2 页）',
      '学生个人成绩单_' + ex.name + '.html');
  }
  function oneReport(sid) {
    var h = reportDoc([sid]); if (!h) { C.toast('请先导入成绩单'); return; }
    var ex = latestExam();
    C.downloadText('学生个人成绩单_' + ex.name + '_' + sid + '.html', h, 'text/html;charset=utf-8');
    C.toast('已下载该生 2 页成绩单');
  }
  function reportPicker() {
    var ex = latestExam();
    if (!ex) { C.toast('请先导入成绩单'); return; }
    var M = window.TW_MODAL; if (!M || !M.custom) return;
    var stus = C.studentsOf(C.headClass()), known = {}; ex.rows.forEach(function (r) { known[r.sid] = 1; });
    var rows = stus.map(function (s) {
      return '<label class="hw-pick"><input type="checkbox" data-hp-sid="' + esc(s.sid) + '"' + (known[s.sid] ? ' checked' : ' disabled') + '>' +
        '<span>' + esc(s.name) + '</span><small>' + esc(s.sid) + (known[s.sid] ? '' : ' · 无成绩') + '</small>' +
        '<button type="button" class="tw-btn light sm" data-hp-one="' + esc(s.sid) + '"' + (known[s.sid] ? '' : ' disabled') + '>单独下载</button></label>';
    }).join('');
    var m = M.custom({ title: '学生个人成绩单 · ' + ex.name, wide: true,
      html: '<p class="hw-tip">每生严格 2 个 A4 版面。可单独下载，也可全部勾选合成一份 A4 文档一次打印。</p>' +
        '<div class="hw-pickbar"><button type="button" class="tw-btn light sm" id="hpAll">全选</button>' +
        '<button type="button" class="tw-btn light sm" id="hpNone">清空</button><span id="hpCount">已选 0 人</span></div>' +
        '<div class="hw-picklist">' + rows + '</div>',
      actions: [{ label: '关闭' }, { label: '下载选中（合成一份）', cls: 'dark', fn: function (mm) {
        var ids = $$('[data-hp-sid]:checked', mm).map(function (i) { return i.getAttribute('data-hp-sid'); });
        if (!ids.length) { C.toast('请先勾选学生'); return false; }
        var h = reportDoc(ids);
        C.downloadText('学生个人成绩单_' + ex.name + '_' + ids.length + '人.html', h, 'text/html;charset=utf-8');
        C.toast('已合成 ' + ids.length + ' 人 / ' + (ids.length * 2) + ' 页');
        return false;
      }, keep: true }] });
    if (!m) return;
    function upd() { var n = $$('[data-hp-sid]:checked', m).length, el = $('#hpCount', m); if (el) el.textContent = '已选 ' + n + ' 人 / ' + (n * 2) + ' 页'; }
    $('#hpAll', m).addEventListener('click', function () { $$('[data-hp-sid]', m).forEach(function (i) { if (!i.disabled) i.checked = true; }); upd(); });
    $('#hpNone', m).addEventListener('click', function () { $$('[data-hp-sid]', m).forEach(function (i) { i.checked = false; }); upd(); });
    m.addEventListener('change', upd);
    m.addEventListener('click', function (e) { var b = e.target.closest('[data-hp-one]'); if (b) oneReport(b.getAttribute('data-hp-one')); });
    upd();
  }

  /* ---------------- A4《班主任工作手册》 ---------------- */
  function handbook() {
    var d = C.db(), cid = C.headClass(), cname = C.clsName(cid);
    var logs = d.logs.filter(function (l) { return l.cid === cid; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var contacts = d.contacts.filter(function (c) { return c.cid === cid; });
    var att = d.attendance.filter(function (a) { return a.cid === cid; });
    var sheets = [];
    var cover = pageHead('班主任工作手册', cname) +
      '<div class="blk" style="margin-top:30mm"><h4>基本信息</h4><div class="kv">' +
      kv('班级', cname) + kv('学生人数', C.studentsOf(cid).length) +
      kv('记录起始', logs.length ? logs[0].date : '—') + kv('记录截止', logs.length ? logs[logs.length - 1].date : '—') +
      kv('班务日志', logs.length + ' 条') + kv('家校沟通', contacts.length + ' 条') +
      kv('考勤记录', att.length + ' 条') + kv('生成日期', C.ymd()) + '</div></div>' +
      '<div class="note" style="margin-top:14mm">本手册由「语文学习系统 · 班主任模式」离线生成，数据仅保存在本机。</div>';
    sheets.push(sheet(cover));
    var per = 14;
    if (!logs.length) sheets.push(sheet(pageHead('班务日志', cname) + '<p class="note">暂无班务日志记录。</p>'));
    for (var i = 0; i < logs.length; i += per) {
      var h = pageHead('班务日志（' + (i / per + 1) + '）', cname);
      h += '<table><thead><tr><th style="width:14%">日期</th><th style="width:12%">类别</th><th>内容</th><th style="width:12%">关联学生</th><th style="width:10%">跟进</th></tr></thead><tbody>' +
        logs.slice(i, i + per).map(function (l) {
          return '<tr><td>' + esc(l.date) + '</td><td>' + esc(l.category) + '</td><td style="text-align:left">' + esc(l.text) + '</td>' +
            '<td>' + esc(l.sidName || '—') + '</td><td>' + (l.followUp ? '待跟进' : '—') + '</td></tr>';
        }).join('') + '</tbody></table>';
      sheets.push(sheet(h));
    }
    sheets.push(sheet(pageHead('家校沟通记录', cname) + (contacts.length ?
      '<table><thead><tr><th style="width:14%">日期</th><th style="width:12%">方式</th><th>内容</th><th style="width:12%">学生</th></tr></thead><tbody>' +
      contacts.map(function (c) { return '<tr><td>' + esc(c.date) + '</td><td>' + esc(c.kind || '沟通') + '</td><td style="text-align:left">' + esc(c.text) + '</td><td>' + esc(c.sidName || '—') + '</td></tr>'; }).join('') + '</tbody></table>'
      : '<p class="note">暂无家校沟通记录。</p>')));
    var cnt = {}; ATT_ST().forEach(function (s) { cnt[s] = 0; });
    att.forEach(function (a) { cnt[a.status] = (cnt[a.status] || 0) + 1; });
    sheets.push(sheet(pageHead('考勤汇总', cname) + '<div class="blk"><h4>全期考勤统计</h4><div class="kv">' +
      ATT_ST().map(function (s) { return kv(s, cnt[s] || 0); }).join('') + '</div></div>' +
      '<div class="blank">备注</div>'));
    view('班主任工作手册 · ' + cname, doc('班主任工作手册 · ' + cname, sheets, '共 ' + sheets.length + ' 页', '班主任工作手册_' + cname + '.html'), '共 ' + sheets.length + ' 页', '班主任工作手册_' + cname + '.html');
  }
  function ATT_ST() { return ['出勤', '迟到', '请假', '病假', '旷课']; }

  window.HEAD_PRINT = { importReview: importReview, importFail: importFail, downloadTemplate: downloadTemplate, examParams: examParams, reportPicker: reportPicker, oneReport: oneReport,
    handbook: handbook, view: view, doc: doc, reportDoc: reportDoc, trendSvg: trendSvg, radarSvg: radarSvg, barSvg: barSvg };
})();
