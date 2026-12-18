/* ============================================================
   学习系统增强模块：
   1. 必背篇目详解弹窗（原文/翻译/注释/赏析/情境默写）
   2. 早读篇目库 / 诗词雅集 注入「详解」按钮
   3. 情境默写独立小窗（字号 20-30 可调 · 题目答案可编辑并保存）
   4. 学习大厅 · 每日成语速记
   5. 学生座位管理（编辑 / 拖拽换位 / 随机排座 / 投屏）
   依赖：data-bs60.js(BS60/bs60Find) · data-seats.js(SEATS_DEFAULT)
         data-keju.js(CHENGYU/PIAN) · window.APP
   ============================================================ */
(function () {
  'use strict';
  if (!window.APP) return;
  var A = window.APP;
  var $ = A.$, $$ = A.$$, esc = A.esc, toast = A.toast, save = A.save;
  var LS = function (k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  };

  /* ============================================================
     一、必背篇目详解弹窗（复用 .reader 版式，标签页切换）
     ============================================================ */
  var bsSize = 21, bsTab = 0;
  /* 题面：＿＿/{} 占位 + 连续空格占位（旧题库，全角/半角 ≥3 个）→ 统一渲染为下划线样式 */
  function mxQHTML(q) {
    return esc(q)
      .replace(/＿+|\{\}+/g, '<u class="mx-blank">　　　</u>')
      .replace(/[ \u3000]{3,}/g, '<u class="mx-blank">　　　</u>');
  }
  /* 答案：多组以 / 分隔，每组句子以空格分隔 → 展示分组 */
  function mxAnsHTML(a) {
    return esc(a).replace(/^示例：/, '').split('/').map(function (g) {
      return '<span class="bs-ans-g">' + g.trim() + '</span>';
    }).join('');
  }
  /* 答案归一化（判分用）：仅保留汉字/字母/数字 */
  function normAns(s) {
    return String(s).replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
  }
  /* 判分：学生输入 vs 参考答案（多组/多句/备选 alt）。返回 {ok, got, total, detail} */
  function checkMxAnswer(input, ref) {
    var refs = Array.isArray(ref) ? ref : [ref];
    var groups = [];
    refs.forEach(function (a) {
      if (!a) return;
      a = String(a).replace(/^示例：/, '');
      a.split('/').forEach(function (g) {
        var g2 = g.split(/[\s\u3000，,；;。]+/).map(normAns).filter(Boolean);
        if (g2.length) groups.push(g2);
      });
    });
    var got = String(input || '').split(/[\s\u3000，,；;。]+/).map(normAns).filter(Boolean);
    if (!got.length) return { ok: false, got: 0, total: (groups[0] || []).length, detail: '请先填写答案' };
    var best = null;
    groups.forEach(function (g) {
      var hit = g.filter(function (s) { return got.indexOf(s) >= 0; }).length;
      if (!best || hit > best.hit) best = { hit: hit, g: g };
    });
    var g = best ? best.g : [];
    var miss = g.filter(function (s) { return got.indexOf(s) < 0; });
    return {
      ok: g.length > 0 && miss.length === 0,
      got: g.length - miss.length,
      total: g.length,
      detail: miss.length ? '还缺：' + miss.join(' / ') : '全部正确'
    };
  }
  window.APP.checkMxAnswer = checkMxAnswer;
  window.APP.mxQHTML = mxQHTML;
  window.APP.mxAnsHTML = mxAnsHTML;
  /* 学生管理上传座位表后调用：重读存储并刷新大厅座位 */
  window.APP.resyncSeats = function () { loadSeats(); renderSeats(); };
  function openBS(docTitle) {
    var e = window.bs60Find ? window.bs60Find(docTitle) : null;
    if (!e) { toast('该篇暂无详解数据', 'ℹ'); return; }
    var root = $('#readerRoot');
    var tabs = ['原文', '翻译', '注释', '赏析', '情境默写'];
    var hasBS = !!e.app, hasItems = e.items && e.items.length;
    if (!hasBS && bsTab === 3) bsTab = 0;
    if (!hasItems && bsTab === 4) bsTab = 0;
    var paras = function (arr, cls) {
      return (arr || []).map(function (l) { return '<p class="' + (cls || '') + '">' + esc(l) + '</p>'; }).join('');
    };
    var body = '';
    if (bsTab === 0) body = paras(e.orig, 'bs-orig');
    else if (bsTab === 1) body = e.trans.length ? paras(e.trans, 'bs-trans') : '<p class="bs-empty">本篇暂无翻译</p>';
    else if (bsTab === 2) body = e.notes.length
      ? '<div class="bs-notes">' + e.notes.map(function (n) {
          var p = n.split('：');
          return '<div class="bs-note"><b>' + esc(p.shift()) + '：</b>' + esc(p.join('：')) + '</div>';
        }).join('') + '</div>'
      : '<p class="bs-empty">本篇暂无注释</p>';
    else if (bsTab === 3) body = paras((e.app || '').split('\n'), 'bs-app');
    else body = (e.items || []).length
      ? '<div class="bs-mxbar"><button class="btn btn-blue btn-sm" id="bsMxAll">显示全部答案</button><span class="hint">先自行作答，再点「显示答案」核对</span></div>' +
        e.items.map(function (it, i) {
          return '<div class="bs-mx"><div class="bs-q"><b>' + (i + 1) + '.</b>' + mxQHTML(it.q) + '</div>' +
            '<div class="bs-a" hidden><b>答案：</b>' + mxAnsHTML(it.a) + '</div>' +
            '<button class="mx-show" data-mxshow="' + i + '">显示答案</button></div>';
        }).join('')
      : '<p class="bs-empty">本篇暂无默写题</p>';

    root.innerHTML =
      '<div class="reader"><div class="reader-panel bs-reader">' +
      '<div class="reader-head"><div><h3>' + esc(e.t) + ' · 详解</h3>' +
      '<div class="meta">原文 / 翻译 / 注释 / 赏析 / 情境默写 · 字号可调</div></div>' +
      '<div class="reader-tools"><div class="font-ctrl fs-slider-wrap"><span class="fs-ic">A</span><input type="range" class="fs-slider" id="bsFsRange" min="20" max="40" step="1" value="' + bsSize + '" aria-label="拖动调整字号"><span class="fs-val" id="bsFs">' + bsSize + ' 号</span></div>' +
      '<button class="btn btn-ghost btn-sm" data-bsclose="1">关闭 ESC</button></div></div>' +
      '<div class="bs-tabs">' + tabs.map(function (t, i) {
        var dis = (i === 3 && !hasBS) || (i === 4 && !hasItems);
        return '<button data-bstab="' + i + '"' + (dis ? ' disabled' : '') + ' class="' + (i === bsTab ? 'on' : '') + '">' + t + '</button>';
      }).join('') + '</div>' +
      '<div class="reader-body" id="bsBody">' + body + '</div>' +
      '</div></div>';
    $('#bsBody').style.setProperty('--read-size', bsSize + 'px');
    var bsRange = $('#bsFsRange', root);
    bsRange.addEventListener('input', function () {
      bsSize = Math.max(20, Math.min(40, Number(bsRange.value)));
      $('#bsBody').style.setProperty('--read-size', bsSize + 'px');
      $('#bsFs').textContent = bsSize + ' 号';
    });
    $$('[data-bstab]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        bsTab = Number(b.dataset.bstab);
        openBS(docTitle);
      });
    });
    /* 默写题：点「显示答案」才显示 */
    $$('[data-mxshow]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var wrap = b.closest('.bs-mx');
        var ans = wrap.querySelector('.bs-a');
        ans.hidden = !ans.hidden;
        b.textContent = ans.hidden ? '显示答案' : '收起答案';
      });
    });
    var allBtn = $('#bsMxAll');
    if (allBtn) allBtn.addEventListener('click', function () {
      var anyHidden = $$('#bsBody .bs-a[hidden]').length > 0;
      $$('#bsBody .bs-a').forEach(function (a) { a.hidden = !anyHidden; });
      $$('#bsBody [data-mxshow]').forEach(function (b) { b.textContent = anyHidden ? '收起答案' : '显示答案'; });
      allBtn.textContent = anyHidden ? '收起全部答案' : '显示全部答案';
    });
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    var onKey = function (ev) { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-bsclose]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (ev) { if (ev.target.classList.contains('reader')) close(); });
  }
  A.openBS = openBS;

  /* ============================================================
     二、渲染挂钩：早读篇目库 + 诗词雅集 注入「详解」按钮
     ============================================================ */
  function bsChip(title) {
    if (!window.bs60Find || !bs60Find(title)) return '';
    /* 注意：zaoduLib 项是 <button>，内部不能嵌 <button>，用 span */
    return '<span class="bs-chip" role="button" tabindex="0" data-bs="' + esc(title) + '" title="原文 · 翻译 · 注释 · 赏析 · 默写">译·注·赏</span>';
  }
  function hookRenderers() {
    var R = A.renderers || {};
    /* 早读：篇目库加徽标；情境默写应用编辑 */
    if (R.zaodu && !R._zaoduBs) {
      R._zaoduBs = 1;
      var old = R.zaodu;
      R.zaodu = function () {
        old();
        $$('#zaoduLib .zlib').forEach(function (b) {
          var t = b.querySelector('b');
          if (!t) return;
          var chip = bsChip(t.textContent);
          if (chip) {
            b.insertAdjacentHTML('beforeend', chip);
            b.querySelector('[data-bs]').addEventListener('click', function (ev) {
              ev.stopPropagation();
              openBS(this.dataset.bs);
            });
          }
        });
        applyMxEdits();
      };
    }
    /* 诗词雅集：交给 MutationObserver 兜底（renderMain 每次重建 #shiciMain，
       列表点击换诗不走 renderers.shici，hook 会漏，见 watchShici） */
  }

  /* 诗词雅集详解按钮：观察 #shiciMain 重建，poem-head 出现即注入（幂等） */
  function watchShici() {
    var main = $('#shiciMain');
    if (!main || !window.MutationObserver) return;
    var mo = new MutationObserver(function () {
      var head = $('#shiciMain .poem-head');
      var title = $('#shiciMain .ptitle');
      if (!head || !title || head.querySelector('.bs-chip')) return;
      var chip = bsChip(title.textContent);
      if (!chip) return;
      var col = head.lastElementChild;
      if (!col) return;
      col.insertAdjacentHTML('afterbegin', chip);
      var btn = col.querySelector('[data-bs]');
      if (btn) btn.addEventListener('click', function () { openBS(this.dataset.bs); });
    });
    mo.observe(main, { childList: true });
  }

  /* ============================================================
     三、情境默写 · 题目/答案 编辑存储（按题面归一化键）
     ============================================================ */
  var MX_KEY = 'yuwen_mx_edits_v1';
  var mxKey = function (s) { return String(s || '').replace(/[^\u4e00-\u9fff]/g, '').slice(0, 40); };
  function mxEdits() { return LS(MX_KEY) || {}; }
  function applyMxEdits() {
    var grid = $('#mxGrid');
    if (!grid) return;
    var ed = mxEdits();
    $$('#mxGrid .mx-card').forEach(function (card) {
      var q = card.querySelector('.mx-q'), ans = card.querySelector('.mx-ans b');
      if (!q) return;
      var raw = q.textContent.replace(/＿+/g, '').replace(/\s/g, '');
      var k = mxKey(raw);
      if (ed[k]) {
        var body = esc(ed[k].q).replace(/\{\}/g, '<u class="mx-blank">＿＿</u>');
        q.innerHTML = body;
        var ab = card.querySelector('.mx-ans');
        if (ab) ab.innerHTML = '<b>答案</b>' + esc(ed[k].a);
      }
    });
  }

  /* ============================================================
     四、情境默写 · 独立小窗（字号 20-30 · 可编辑 · 持久化）
     ============================================================ */
  var mxPopSize = 22;
  function mxQuestions() {
    /* 从当前 #mxGrid 抽题卡读取（已应用编辑），也可重新随机 */
    var out = [];
    $$('#mxGrid .mx-card').forEach(function (card) {
      var head = card.querySelector('.mx-head b');
      var sub = card.querySelector('.mx-head span');
      var q = card.querySelector('.mx-q');
      var ans = card.querySelector('.mx-ans');
      if (!q) return;
      out.push({
        t: head ? head.textContent : '',
        a: sub ? sub.textContent : '',
        q: q.textContent,
        ans: ans ? ans.textContent.replace(/^答案/, '') : ''
      });
    });
    return out;
  }
  function openMxPop() {
    var qs = mxQuestions();
    if (!qs.length) { toast('情境默写题库未加载，请先在早读页打开一次', '⚠'); return; }
    var root = $('#readerRoot');
    root.innerHTML =
      '<div class="reader mx-pop"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>情境默写 · 独立小窗</h3>' +
      '<div class="meta">' + qs.length + ' 题 · 字号 20–30 可调 · 点击「编辑」可修改题目与答案（自动保存）</div></div>' +
      '<div class="reader-tools"><div class="font-ctrl fs-slider-wrap"><span class="fs-ic">A</span><input type="range" class="fs-slider" id="mxPopFsRange" min="20" max="30" step="1" value="' + mxPopSize + '" aria-label="拖动调整字号"><span class="fs-val" id="mxPopFs">' + mxPopSize + ' 号</span></div>' +
      '<button class="btn btn-ghost btn-sm" data-mxclose="1">关闭 ESC</button></div></div>' +
      '<div class="reader-body" id="mxPopBody" style="padding:16px 26px 24px;">' +
      qs.map(function (q, i) { return mxPopCard(q, i); }).join('') +
      '</div></div></div>';
    var body = $('#mxPopBody');
    body.style.setProperty('--mx-size', mxPopSize + 'px');
    var mxRange = $('#mxPopFsRange', root);
    mxRange.addEventListener('input', function () {
      mxPopSize = Math.max(20, Math.min(30, Number(mxRange.value)));
      body.style.setProperty('--mx-size', mxPopSize + 'px');
      $('#mxPopFs').textContent = mxPopSize + ' 号';
    });
    bindMxPopEvents(root);
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); applyMxEdits(); };
    var onKey = function (ev) { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-mxclose]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (ev) { if (ev.target.classList.contains('reader')) close(); });
  }
  function mxPopCard(q, i) {
    return '<div class="mxp-card" data-i="' + i + '">' +
      '<div class="mxp-head"><b>' + esc(q.t) + '</b>' +
      '<button class="mxp-edit" data-mxpe="' + i + '">✎ 编辑</button></div>' +
      '<div class="mxp-q">' + mxQHTML(q.q) + '</div>' +
      '<div class="mxp-form" hidden>' +
      '<label>题面<textarea data-mxpq="' + i + '">' + esc(q.q) + '</textarea></label>' +
      '<label>答案<textarea data-mxpa="' + i + '">' + esc(q.ans) + '</textarea></label>' +
      '<button class="btn btn-primary btn-sm" data-mxpsave="' + i + '">保存本题</button>' +
      '</div>' +
      '<div class="mxp-foot"><button class="mx-show" data-mxpshow="' + i + '">显示答案</button></div>' +
      '<div class="mxp-ans" hidden><b>答案</b>' + mxAnsHTML(q.ans) + '</div>' +
      '</div>';
  }
  function bindMxPopEvents(root) {
    $$('[data-mxpshow]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var card = b.closest('.mxp-card');
        var ans = card.querySelector('.mxp-ans');
        var show = ans.hidden;
        ans.hidden = !show;
        b.textContent = show ? '收起答案' : '显示答案';
        card.classList.toggle('open', show);
      });
    });
    $$('[data-mxpe]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var form = b.closest('.mxp-card').querySelector('.mxp-form');
        form.hidden = !form.hidden;
        b.textContent = form.hidden ? '✎ 编辑' : '× 收起编辑';
      });
    });
    $$('[data-mxpsave]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.mxpsave);
        var card = b.closest('.mxp-card');
        var q = card.querySelector('[data-mxpq="' + i + '"]').value.trim();
        var a = card.querySelector('[data-mxpa="' + i + '"]').value.trim();
        if (!q) { toast('题面不能为空', '⚠'); return; }
        /* 键取原题面（编辑前），编辑后存新内容 */
        var origKey = mxKey(card.querySelector('.mxp-q').textContent);
        var ed = mxEdits();
        ed[origKey] = { q: q, a: a };
        LS(MX_KEY, ed);
        /* 更新小窗显示 */
        card.querySelector('.mxp-q').innerHTML = mxQHTML(q);
        var ansEl = card.querySelector('.mxp-ans');
        ansEl.innerHTML = '<b>答案</b>' + esc(a);
        card.querySelector('.mxp-form').hidden = true;
        b.textContent = '✎ 编辑';
        /* 同步主网格 */
        applyMxEdits();
        toast('本题已保存，早读页同步更新', '✓');
      });
    });
  }

  /* ============================================================
     五、每日成语速记（学习大厅）
     ============================================================ */
  var CY_KEY = 'yuwen_chengyu_daily_v1';
  function dayNum(d) {
    d = d || new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  /* 教师后台今日圈定的成语名单（无则空数组） */
  function cyPickToday() {
    try {
      var ac = JSON.parse(localStorage.getItem('wq_zaodu_admin_v1') || 'null');
      if (ac && ac.cyPick && ac.cyPick.list && ac.cyPick.list.length) {
        var d = new Date();
        var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        if (ac.cyPick.date === iso) return ac.cyPick.list;
      }
    } catch (e) { }
    return [];
  }
  function todayCys() {
    var pool = (window.CHENGYU || []).slice();
    var n = dayNum();
    /* 简单散列保证同日稳定 */
    var k = ((n ^ 0x9e3779b9) >>> 0) % 7;
    var start = (n * 31 + k) % Math.max(1, pool.length);
    var out = [];
    for (var i = 0; i < 5 && pool.length; i++) out.push(pool[(start + i * 97) % pool.length]);
    /* 教师后台圈定的成语优先置顶（wq_zaodu_admin_v1.cyPick） */
    var pick = cyPickToday();
    if (pick.length) {
      var picked = [];
      pick.forEach(function (nm) {
        var hit = pool.find(function (c) { return c[0] === nm; });
        if (hit && !picked.some(function (p) { return p[0] === hit[0]; })) picked.push(hit);
      });
      if (picked.length) {
        var rest = out.filter(function (c) { return !picked.some(function (p) { return p[0] === c[0]; }); });
        out = picked.concat(rest).slice(0, 5);
      }
    }
    return out;
  }
  function cyState() {
    var st = LS(CY_KEY) || {};
    if (st.date !== dayNum()) st = { date: dayNum(), done: [] };
    return st;
  }
  function renderCy() {
    var box = $('#cyDaily');
    if (!box || !window.CHENGYU) return;
    var cys = todayCys();
    var st = cyState();
    var done = st.done || [];
    var pick = cyPickToday();
    box.innerHTML =
      '<div class="cy-head"><span class="k">每日成语速记' + (pick.length ? '<small style="font-weight:400;color:#3b82f6"> · 教师已圈定</small>' : '') + '</span><span class="v">' + done.length + '<small>/5</small></span></div>' +
      '<div class="cy-main"><b class="cy-word">' + esc(cys[0] ? cys[0][0] : '—') + (cys[0] && pick.indexOf(cys[0][0]) >= 0 ? '<i style="font-style:normal;font-size:11px;color:#e0552a"> ★教师圈定</i>' : '') + '</b>' +
      '<span class="cy-mean">' + esc(cys[0] ? cys[0][1] : '') + '</span></div>' +
      '<div class="cy-list">' + cys.slice(1).map(function (c, i) {
        return '<span class="cy-it' + (done.indexOf(i + 1) >= 0 ? ' ok' : '') + '">' + esc(c[0]) + (pick.indexOf(c[0]) >= 0 ? '<i style="font-style:normal;color:#e0552a">★</i>' : '') + '</span>';
      }).join('') + '</div>' +
      '<button class="btn btn-blue btn-sm" id="cyGo" style="margin-top:10px;width:100%;">' +
      (done.length >= 5 ? '今日已完成 ✓ 再看一遍' : '开始今日速记 →') + '</button>';
    var go = $('#cyGo');
    if (go) go.addEventListener('click', openCyPop);
  }
  function openCyPop() {
    var cys = todayCys();
    var st = cyState();
    var pick = cyPickToday();
    var root = $('#readerRoot');
    root.innerHTML =
      '<div class="reader"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>每日成语速记</h3><div class="meta">今日 5 个 · 点击「记住了」打卡，5 个全记即完成' + (pick.length ? '（带 ★ 为教师圈定）' : '') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-cyclose="1">关闭</button></div>' +
      '<div class="reader-body" style="padding:18px 26px 26px;">' +
      cys.map(function (c, i) {
        var on = (st.done || []).indexOf(i) >= 0;
        return '<div class="cyp-card' + (on ? ' ok' : '') + '" data-cyi="' + i + '">' +
          '<div class="cyp-top"><b class="cyp-word">' + esc(c[0]) + (pick.indexOf(c[0]) >= 0 ? '<i style="font-style:normal;font-size:13px;color:#e0552a"> ★教师圈定</i>' : '') + '</b>' +
          '<button class="btn ' + (on ? 'btn-ghost' : 'btn-blue') + ' btn-sm" data-cyok="' + i + '">' + (on ? '已记住 ✓' : '记住了') + '</button></div>' +
          '<div class="cyp-mean">' + esc(c[1]) + '</div>' +
          '</div>';
      }).join('') +
      '</div></div></div>';
    $$('[data-cyok]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.cyok);
        var s = cyState();
        s.done = s.done || [];
        var p = s.done.indexOf(i);
        if (p >= 0) s.done.splice(p, 1); else s.done.push(i);
        LS(CY_KEY, s);
        if (s.done.length >= 5) toast('今日 5 个成语全部记牢，棒！', '🎉');
        openCyPop();
        renderCy();
      });
    });
    var close = function () { root.innerHTML = ''; };
    root.querySelector('[data-cyclose]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (ev) { if (ev.target.classList.contains('reader')) close(); });
  }

  /* ============================================================
     六、学生座位管理
     ============================================================ */
  var ST_KEY = 'yuwen_seats_v1';
  var seatList = [];
  function loadSeats() {
    var st = LS(ST_KEY);
    if (st && st.seats && st.seats.length) seatList = st.seats;
    else {
      /* 联动：学习大厅无独立座位数据时，优先用后台管理联动班级的名单开局 */
      var seed = null;
      try { if (window.SEAT_LINK && SEAT_LINK.initialLobby) seed = SEAT_LINK.initialLobby(); } catch (e) { }
      var src = seed && seed.length ? seed : (window.SEATS_DEFAULT || []);
      seatList = src.map(function (s) {
        return { name: s.name || '', sid: s.sid || '', role: s.role || '', empty: s.empty || 0 };
      });
    }
  }
  function saveSeats() {
    LS(ST_KEY, { v: 1, seats: seatList });
    /* 联动：大厅每一次排座 / 编辑 / 轮座 / 恢复默认，都回写后台班级学生管理 */
    try { if (window.SEAT_LINK && SEAT_LINK.toStu) SEAT_LINK.toStu(seatList, true); } catch (e) { }
  }
  var ROLE_COLOR = [
    [/班长|团支书/, '#e87373', '#fff5f2'],
    [/课代表/, '#2f86d6', '#f0f7fe'],
    [/委员/, '#f08a1e', '#fff8ef'],
    [/小组|宣传/, '#3fae7a', '#f0faf5']
  ];
  function roleStyle(r) {
    if (!r) return '';
    for (var i = 0; i < ROLE_COLOR.length; i++) {
      if (ROLE_COLOR[i][0].test(r)) return 'background:' + ROLE_COLOR[i][2] + ';color:' + ROLE_COLOR[i][1] + ';border-color:' + ROLE_COLOR[i][1] + '55;';
    }
    return 'background:#f0f4f8;color:#7b96ad;border-color:#c9dbe8;';
  }
  var COLS = 8;
  function renderSeats() {
    var grid = $('#seatGrid');
    if (!grid) return;
    var named = seatList.filter(function (s) { return !s.empty && s.name; }).length;
    var stats = $('#seatStats');
    if (stats) stats.textContent = '共 ' + seatList.length + ' 座 · 在座 ' + named + ' 人 · 空位 ' + (seatList.length - named) + ' 个';
    /* 老师视角：讲台在下方 → 前排（行 0）渲染在网格底部，倒序输出 */
    var R = Math.ceil(seatList.length / COLS);
    var html = '';
    for (var rr = R - 1; rr >= 0; rr--) {
      for (var cc = 0; cc < COLS; cc++) {
        var i = rr * COLS + cc;
        if (i >= seatList.length) continue;
        var s = seatList[i];
        html += '<div class="seat' + (s.empty || !s.name ? ' empty' : '') + '" draggable="true" data-seat="' + i + '">' +
          (s.name
            ? '<b class="sn">' + esc(s.name) + '</b>' +
              (s.role ? '<i class="sr" style="' + roleStyle(s.role) + '">' + esc(s.role) + '</i>' : '') +
              (s.sid ? '<span class="sid">' + esc(s.sid) + '</span>' : '')
            : '<span class="se">空</span>') +
          '</div>';
      }
    }
    grid.innerHTML = html;
    bindSeatDnD();
    bindSeatClick();
  }
  var dragIdx = -1;
  function bindSeatDnD() {
    $$('#seatGrid .seat').forEach(function (el) {
      el.addEventListener('dragstart', function (ev) {
        dragIdx = Number(el.dataset.seat);
        el.classList.add('dragging');
        try { ev.dataTransfer.setData('text/plain', String(dragIdx)); } catch (e) { }
      });
      el.addEventListener('dragend', function () { el.classList.remove('dragging'); });
      el.addEventListener('dragover', function (ev) { ev.preventDefault(); el.classList.add('over'); });
      el.addEventListener('dragleave', function () { el.classList.remove('over'); });
      el.addEventListener('drop', function (ev) {
        ev.preventDefault();
        el.classList.remove('over');
        var from = dragIdx >= 0 ? dragIdx : Number(ev.dataTransfer.getData('text/plain'));
        var to = Number(el.dataset.seat);
        if (isNaN(from) || from === to) return;
        var t = seatList[from];
        seatList[from] = seatList[to];
        seatList[to] = t;
        saveSeats(); renderSeats();
        toast('已换位：' + (seatList[to].name || '空') + ' ⇄ ' + (seatList[from].name || '空'), '⇄');
      });
    });
  }
  function bindSeatClick() {
    $$('#seatGrid .seat').forEach(function (el) {
      el.addEventListener('click', function () { seatEditor(Number(el.dataset.seat)); });
    });
  }
  function seatEditor(idx) {
    var s = seatList[idx];
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="modal-mask"><div class="modal">' +
      '<h3>座位 ' + (Math.floor(idx / COLS) + 1) + ' 排 ' + (idx % COLS + 1) + ' 列</h3>' +
      '<div class="modal-body seat-form">' +
      '<label>姓名<input id="sfName" value="' + esc(s.name) + '" placeholder="留空即为空位"></label>' +
      '<label>学号<input id="sfSid" value="' + esc(s.sid) + '"></label>' +
      '<label>职务<input id="sfRole" value="' + esc(s.role) + '" placeholder="班长 / 课代表 / 值日班长(周一)…"></label>' +
      '</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-ghost" data-sf="cancel">取消</button>' +
      '<button class="btn btn-ghost" data-sf="clear" style="color:#c0392b;">清为空位</button>' +
      '<button class="btn btn-primary" data-sf="save">保存</button>' +
      '</div></div></div>';
    var close = function () { root.innerHTML = ''; };
    root.querySelector('.modal-mask').addEventListener('click', function (ev) { if (ev.target.classList.contains('modal-mask')) close(); });
    $$('[data-sf]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.sf;
        if (act === 'cancel') return close();
        if (act === 'clear') {
          seatList[idx] = { name: '', sid: '', role: '', empty: 1 };
          saveSeats(); renderSeats(); close();
          toast('已清为空位', '✓');
          return;
        }
        var name = $('#sfName').value.trim();
        seatList[idx] = { name: name, sid: $('#sfSid').value.trim(), role: $('#sfRole').value.trim(), empty: name ? 0 : 1 };
        saveSeats(); renderSeats(); close();
        toast(name ? '已保存：' + name : '已保存', '✓');
      });
    });
  }
  function seatShuffle() {
    var named = seatList.map(function (s, i) { return s.name ? i : -1; }).filter(function (i) { return i >= 0; });
    var picked = named.map(function (i) { return seatList[i]; });
    for (var i = picked.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = picked[i]; picked[i] = picked[j]; picked[j] = t;
    }
    named.forEach(function (seatIdx, k) { seatList[seatIdx] = picked[k]; });
    saveSeats(); renderSeats();
    toast('已随机排座（' + named.length + ' 人）', '🎲');
  }
  function seatReset() {
    if (window.APP && APP.modal) {
      APP.modal({
        title: '恢复默认座位表',
        html: '<p>恢复默认座位？当前改动将被覆盖，并同步到「后台管理 · 班级学生管理」，此操作不可撤销。</p>',
        actions: [
          { label: '取消', cls: 'btn-ghost' },
          { label: '确认恢复', cls: 'btn-primary', fn: function () {
            try { localStorage.removeItem(ST_KEY); } catch (e) { }
            /* 联动：恢复为内置默认名单，并同步回后台班级学生管理 */
            try { if (window.SEAT_LINK && SEAT_LINK.defaultLobby) seatList = SEAT_LINK.defaultLobby(); } catch (e) { }
            saveSeats(); renderSeats();
            toast('已恢复默认座位表', '↩');
          } }
        ]
      });
      return;
    }
    if (!confirm('恢复默认座位？当前改动将被覆盖，并同步到「班级学生管理」。')) return;
    try { localStorage.removeItem(ST_KEY); } catch (e) { }
    try { if (window.SEAT_LINK && SEAT_LINK.defaultLobby) seatList = SEAT_LINK.defaultLobby(); } catch (e) { }
    saveSeats(); renderSeats();
    toast('已恢复默认座位表', '↩');
  }
  function seatBoard() {
    /* 投屏大字版 */
    var root = $('#readerRoot');
    var named = seatList.filter(function (s) { return !s.empty && s.name; }).length;
    root.innerHTML =
      '<div class="reader"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>座位表 · 投屏</h3><div class="meta">' + named + ' 人在座 · 讲台在上方</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-sbclose="1">关闭 ESC</button></div>' +
      '<div class="reader-body" style="padding:20px 30px 30px;">' +
      '<div class="seat-board">' +
      (function () {
        /* 老师视角：前排（行 0）在最下，讲台条置于网格下方 */
        var RB = Math.ceil(seatList.length / COLS);
        var h = '<div class="seat-grid board">';
        for (var rb = RB - 1; rb >= 0; rb--) {
          for (var cb = 0; cb < COLS; cb++) {
            var ib = rb * COLS + cb;
            if (ib >= seatList.length) continue;
            var sb = seatList[ib];
            h += '<div class="seat' + (sb.empty || !sb.name ? ' empty' : '') + '">' +
              '<b>' + esc(sb.name || '空') + '</b>' +
              (sb.role ? '<i class="sr" style="' + roleStyle(sb.role) + '">' + esc(sb.role) + '</i>' : '') +
              '</div>';
          }
        }
        h += '</div><div class="podium">讲 台</div>';
        return h;
      })() +
      '</div></div></div></div></div>';
    var close = function () { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    var onKey = function (ev) { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-sbclose]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', function (ev) { if (ev.target.classList.contains('reader')) close(); });
  }
  function seatExport() {
    var rows = [];
    var RE = Math.ceil(seatList.length / COLS);
    /* 老师视角：前排（行 0）在最后，与页面显示一致 */
    for (var r = RE - 1; r >= 0; r--) {
      var line = [];
      for (var c = 0; c < COLS; c++) {
        var s = seatList[r * COLS + c];
        line.push(s ? (s.name || '空') + (s.role ? '（' + s.role + '）' : '') : '空');
      }
      rows.push(line.join('\t'));
    }
    var csv = '\ufeff' + ['第1列\t第2列\t第3列\t第4列\t第5列\t第6列\t第7列\t第8列'].concat(rows).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '座位表_' + A.today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('座位表已导出 CSV', '⬇');
  }
  /* 规律轮座：全班按规律整体轮移（列间向右循环 / 排间向后循环），空位随之移动 */
  function seatRotate() {
    var rows = Math.ceil(seatList.length / COLS);
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="modal-mask"><div class="modal">' +
      '<h3>规律轮座</h3>' +
      '<div class="modal-body seat-form">' +
      '<p style="font-size:12.8px;color:#5a7080;line-height:1.8;margin:0 0 10px;">全班按固定规律整体挪动，适合每周大轮换。' +
      (rows + ' 排 × ' + COLS + ' 列，空位会随之一起移动。</p>') +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
      '<button class="btn btn-primary" data-rot="col">向右轮移一列（第1列 → 第2列 → … → 第' + COLS + '列 → 第1列）</button>' +
      '<button class="btn btn-blue" data-rot="row">向后轮移一排（第1排 → 第2排 → … → 第' + rows + '排 → 第1排）</button>' +
      '</div></div>' +
      '<div class="modal-actions"><button class="btn btn-ghost" data-rot="cancel">取消</button></div>' +
      '</div></div>';
    var close = function () { root.innerHTML = ''; };
    root.querySelector('.modal-mask').addEventListener('click', function (ev) { if (ev.target.classList.contains('modal-mask')) close(); });
    $$('[data-rot]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.rot;
        if (act === 'cancel') return close();
        var old = seatList.slice();
        if (act === 'col') {
          for (var r = 0; r < rows; r++) {
            for (var c = 0; c < COLS; c++) {
              var from = r * COLS + c, to = r * COLS + (c + 1) % COLS;
              seatList[to] = old[from];
            }
          }
          toast('已向右轮移一列', '🔄');
        } else {
          for (var r2 = 0; r2 < rows; r2++) {
            for (var c2 = 0; c2 < COLS; c2++) {
              var from2 = r2 * COLS + c2, to2 = ((r2 + 1) % rows) * COLS + c2;
              seatList[to2] = old[from2];
            }
          }
          toast('已向后轮移一排', '🔄');
        }
        saveSeats(); renderSeats(); close();
      });
    });
  }
  /* 随堂提问（座位区快速点名）：真随机、连抽不重复最近 3 人 */
  var askRecent = [];
  function seatAsk() {
    var pool = seatList.map(function (s, i) { return { s: s, i: i }; })
      .filter(function (x) { return !x.s.empty && x.s.name; });
    if (!pool.length) { toast('没有在座学生', '⚠'); return; }
    var cand = pool.filter(function (x) { return askRecent.indexOf(x.s.name) < 0; });
    if (!cand.length) { askRecent = []; cand = pool; }
    var pick = cand[Math.floor(Math.random() * cand.length)];
    askRecent.push(pick.s.name);
    while (askRecent.length > 3) askRecent.shift();
    var row = Math.floor(pick.i / COLS) + 1, col = pick.i % COLS + 1;
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="modal-mask"><div class="modal" style="text-align:center;">' +
      '<h3>随堂提问</h3>' +
      '<div class="modal-body" style="padding:18px 30px 8px;">' +
      '<div style="font-size:44px;font-weight:700;color:#1f5a8a;font-family:var(--font-kai);letter-spacing:4px;">' + esc(pick.s.name) + '</div>' +
      '<div style="font-size:13px;color:#5a7080;margin-top:8px;">' +
      (pick.s.sid ? '学号 ' + esc(pick.s.sid) + ' · ' : '') + (row + ' 排 ' + col + ' 列') +
      (pick.s.role ? ' · <span style="' + roleStyle(pick.s.role) + 'border:1px solid;border-radius:99px;padding:1px 8px;font-size:11.5px;">' + esc(pick.s.role) + '</span>' : '') +
      '</div>' +
      '<div style="font-size:11.5px;color:#8ba3b5;margin-top:6px;">真随机 · 近期已抽：' + (askRecent.slice(0, -1).join('、') || '无') + '</div>' +
      '</div>' +
      '<div class="modal-actions" style="justify-content:center;">' +
      '<button class="btn btn-ghost" data-ask="close">关闭</button>' +
      '<button class="btn btn-primary" data-ask="again">再抽一个</button>' +
      '</div></div></div>';
    $$('[data-ask]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.ask === 'again') return seatAsk();
        root.innerHTML = '';
      });
    });
  }
  function bindSeats() {
    var rnd = $('#btnSeatShuffle'), rst = $('#btnSeatReset'), bd = $('#btnSeatBoard'), ex = $('#btnSeatExport');
    var rot = $('#btnSeatRotate'), ask = $('#btnSeatAsk');
    if (rnd) rnd.addEventListener('click', seatShuffle);
    if (rst) rst.addEventListener('click', seatReset);
    if (bd) bd.addEventListener('click', seatBoard);
    if (ex) ex.addEventListener('click', seatExport);
    if (rot) rot.addEventListener('click', seatRotate);
    if (ask) ask.addEventListener('click', seatAsk);
  }

  /* ============================================================
     七、挂接启动
     ============================================================ */
  document.addEventListener('DOMContentLoaded', function () {
    window.__xfe = 1;
    console.log('[xfe] DOMContentLoaded fired');
    loadSeats();
    hookRenderers();
    watchShici();
    /* 挂到既有渲染器之后执行（teacher.js 已包装 renderers.zaodu，本模块在其后加载） */
    var R = A.renderers;
    if (R.zaodu) { var z1 = R.zaodu; R.zaodu = function () { z1(); renderCy(); }; }
    if (R.home) { var h1 = R.home; R.home = function () { h1(); renderCy(); renderSeats(); }; }
    renderCy();
    renderSeats();
    bindSeats();
    /* 挂钩发生在 app.js 首次渲染之后：若当前视图受影响，补一次渲染 */
    try {
      if (A.currentView === 'zaodu' && R.zaodu) R.zaodu();
      else if (A.currentView === 'shici' && R.shici) R.shici();
      else if (A.currentView === 'home') { if (R.home) R.home(); }
      console.log('[xfe] rerender view=' + A.currentView + ' shiciWrapped=' + !!R._shiciBs + ' zaoduWrapped=' + !!R._zaoduBs);
    } catch (e) { console.log('[xfe] rerender ERR: ' + e.message); }
    /* 情境默写独立小窗按钮 */
    var pop = $('#mxPopBtn');
    if (pop) pop.addEventListener('click', openMxPop);
    /* 早读渲染后再补挂（renderZaodu 每次重建 DOM，按钮由包装函数处理） */
  });
})();