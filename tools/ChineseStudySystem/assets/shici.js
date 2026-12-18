/* ============================================================
   古诗词理解背诵 · 诗词雅集
   理解（诗句拼图）/ 默写（补全与整句批改）/ 题库检测（理解性默写 1129 题智能判分）
   ============================================================ */
(function () {
  'use strict';
  const { $, $$, esc, clamp, norm, shuffle, starsHTML, toast, modal, fmtTime, today } = APP;
  const S = APP.state;

  let selId = null;
  let selMod = 'puzzle';
  let selDiff = 0;          // 0 表示跟随系统推荐
  let keyword = '';
  let genre = '全部';
  let stageCleanup = [];

  const MODS = [
    { k: 'puzzle', name: '理解', icon: '🧩' },
    { k: 'dictate', name: '默写', icon: '✍' },
    { k: 'bank', name: '题库检测', icon: '📋' }
  ];
  const DIFFS = [
    { n: 1, name: '初窥门径', desc: '基础识记 · 有提示、时间宽裕' },
    { n: 2, name: '渐入佳境', desc: '理解运用 · 无首句提示' },
    { n: 3, name: '登堂入室', desc: '迁移拓展 · 限时高压' }
  ];

  function poem() { return POEMS.find(p => p.id === selId) || null; }
  function rec(id) { return S.poems[id] || {}; }
  function avgScore(p) {
    const r = rec(p.id), arr = [];
    ['recite', 'puzzle', 'dictate'].forEach(k => { if (r[k] && r[k].score) arr.push(r[k].score); });
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  }
  function recommendDiff(p) {
    const a = avgScore(p);
    if (a == null) return 1;
    const cnt = ['recite', 'puzzle', 'dictate'].filter(k => rec(p.id)[k]).length;
    if (cnt < 2) return a >= 92 ? 2 : 1;
    return a >= 85 ? 3 : a >= 72 ? 2 : 1;
  }
  function curDiff() { return selDiff || (poem() ? recommendDiff(poem()) : 1); }
  function saveRec(key, score, stars) {
    const p = poem();
    if (!p) return;
    const r = S.poems[p.id] || (S.poems[p.id] = {});
    const prev = r[key];
    const gain = prev ? Math.max(0, stars - (prev.stars || 0)) : stars;
    r[key] = { score: Math.round(score), stars, date: today() };
    APP.save();
    if (gain) APP.addStars(gain);
    APP.setFlag('shici');
    if ($('#poemList')) renderSide();
  }

  /* ---------------- 场景插图 ---------------- */
  function sceneSVG(sc, size) {
    const c = SCENES[sc] || SCENES.study;
    const id = 'sg' + Math.random().toString(36).slice(2, 8);
    const w = size || 104;
    const ink = c.ink;
    let art = '';
    switch (sc) {
      case 'moon':
        art = '<circle cx="72" cy="30" r="12" fill="#fff7e0" opacity=".95"/>' +
          '<circle cx="72" cy="30" r="18" fill="#fff7e0" opacity=".15"/>' +
          '<path d="M0 82 q22-16 42 0 t44 0 v24 H0Z" fill="' + ink + '" opacity=".35"/>' +
          '<path d="M0 90 q26-10 52 0 t52 0 v14 H0Z" fill="' + ink + '" opacity=".55"/>';
        break;
      case 'river':
      case 'lake':
        art = '<path d="M0 62 q16-6 32 0 t32 0 t32 0 t32 0" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".45"/>' +
          '<path d="M0 74 q16-6 32 0 t32 0 t32 0 t32 0" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".35"/>' +
          '<path d="M0 86 q16-6 32 0 t32 0 t32 0 t32 0" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".25"/>' +
          '<circle cx="28" cy="28" r="10" fill="#fff7e0" opacity=".9"/>' +
          (sc === 'lake' ? '<path d="M52 58 l14-14 14 14Z" fill="' + ink + '" opacity=".3"/>' : '');
        break;
      case 'mountain':
        art = '<path d="M-6 84 L26 38 L48 66 L66 44 L110 84Z" fill="' + ink + '" opacity=".38"/>' +
          '<path d="M-6 90 L30 60 L58 80 L82 62 L110 90Z" fill="' + ink + '" opacity=".55"/>' +
          '<circle cx="80" cy="26" r="9" fill="#fff7e0" opacity=".85"/>';
        break;
      case 'autumn':
        art = '<circle cx="76" cy="28" r="11" fill="#fff3d6" opacity=".9"/>' +
          '<path d="M0 80 q24-14 46-2 t58-6 v32 H0Z" fill="' + ink + '" opacity=".3"/>' +
          '<path d="M26 34 q10 6 6 16 q10-4 14 4" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".55"/>' +
          '<path d="M44 52 q6 3 4 9" stroke="#c07a2c" stroke-width="1.4" fill="none" opacity=".7"/>';
        break;
      case 'rain':
        art = '<path d="M0 60 h104" stroke="' + ink + '" stroke-width=".8" opacity=".2"/>' +
          [14, 30, 46, 62, 78, 94].map(x => '<path d="M' + x + ' 22 l-5 18" stroke="' + ink + '" stroke-width="1" opacity=".35"/>').join('') +
          [22, 38, 54, 70, 86].map(x => '<path d="M' + x + ' 52 l-5 18" stroke="' + ink + '" stroke-width="1" opacity=".28"/>').join('') +
          '<path d="M0 88 q26-8 52 0 t52 0 v16 H0Z" fill="' + ink + '" opacity=".3"/>';
        break;
      case 'lotus':
        art = '<ellipse cx="30" cy="70" rx="18" ry="7" fill="#fff" opacity=".5"/>' +
          '<ellipse cx="70" cy="78" rx="22" ry="8" fill="#fff" opacity=".45"/>' +
          '<path d="M30 70 q-2-18 0-26 q10 12 12 26" fill="' + ink + '" opacity=".3"/>' +
          '<path d="M70 78 q-3-16 0-24 q9 10 11 24" fill="' + ink + '" opacity=".25"/>';
        break;
      case 'garden':
        art = '<path d="M18 104 V34 M18 50 q10-6 16 0 M18 66 q10-6 16 0" stroke="' + ink + '" stroke-width="1.4" fill="none" opacity=".4"/>' +
          '<path d="M84 104 V44 M84 58 q-12-5-16 2" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".35"/>' +
          '<path d="M0 88 q28-12 54-2 t50 0 v18 H0Z" fill="' + ink + '" opacity=".3"/>';
        break;
      case 'study':
        art = '<rect x="14" y="20" width="44" height="42" rx="1.5" fill="#ffffff" opacity=".42" stroke="' + ink + '" stroke-width="1.3"/>' +
          '<path d="M36 20v42M14 41h44" stroke="' + ink + '" stroke-width="1" opacity=".55"/>' +
          '<circle cx="25" cy="31" r="4.5" fill="#fff7e0" opacity=".95"/>' +
          '<path d="M64 104V44M64 56q9-5 14 1M64 70q9-5 14 1" stroke="' + ink + '" stroke-width="1.2" fill="none" opacity=".38"/>' +
          '<path d="M8 86h88" stroke="' + ink + '" stroke-width="1.4" opacity=".4"/>' +
          '<path d="M60 86h26v-5H60z" fill="' + ink + '" opacity=".3"/>' +
          '<path d="M70 81v-9h6v9" stroke="' + ink + '" stroke-width="1.1" fill="none" opacity=".5"/>';
        break;
      case 'border':
        art = '<circle cx="74" cy="30" r="12" fill="#fff1cf" opacity=".85"/>' +
          '<path d="M0 72 q30-18 56-4 t48 0 v36 H0Z" fill="' + ink + '" opacity=".35"/>' +
          '<path d="M0 84 q34-12 62 0 t42 0 v20 H0Z" fill="' + ink + '" opacity=".5"/>';
        break;
      case 'palace':
        art = '<path d="M18 54 L52 30 L86 54Z" fill="' + ink + '" opacity=".4"/>' +
          '<path d="M28 54 h48 v34 H28Z" fill="' + ink + '" opacity=".22"/>' +
          '<path d="M14 88 h76 M18 94 h68" stroke="' + ink + '" stroke-width="1.4" opacity=".45"/>' +
          '<circle cx="52" cy="70" r="5" fill="#fff3d6" opacity=".8"/>';
        break;
      case 'lantern':
        art = '<path d="M0 30 q26 8 52 0 t52 0" stroke="' + ink + '" stroke-width="1" fill="none" opacity=".35"/>' +
          [24, 52, 80].map((x, i) => '<ellipse cx="' + x + '" cy="' + (40 + i * 6) + '" rx="7" ry="9" fill="#ffd9a0" opacity=".9"/><path d="M' + x + ' 49 v6" stroke="' + ink + '" stroke-width=".9" opacity=".4"/>').join('') +
          '<path d="M0 84 q30-10 52 0 t52 0 v20 H0Z" fill="' + ink + '" opacity=".3"/>';
        break;
      case 'music':
        art = '<path d="M20 70 q10-26 20 0 t20 0 t20 0" stroke="' + ink + '" stroke-width="1.3" fill="none" opacity=".45"/>' +
          '<path d="M20 80 q10-20 20 0 t20 0 t20 0" stroke="' + ink + '" stroke-width="1.3" fill="none" opacity=".3"/>' +
          '<circle cx="76" cy="30" r="8" fill="#fff" opacity=".5"/>';
        break;
      case 'wine':
        art = '<path d="M38 44 h28 l-4 22 q-10 8-20 0Z" fill="' + ink + '" opacity=".32"/>' +
          '<path d="M34 78 h36" stroke="' + ink + '" stroke-width="1.4" opacity=".45"/>' +
          '<circle cx="78" cy="28" r="10" fill="#fff3d6" opacity=".85"/>';
        break;
      case 'shrine':
        art = '<path d="M22 56 L52 34 L82 56Z" fill="' + ink + '" opacity=".4"/>' +
          '<path d="M30 56 h44 v32 H30Z" fill="' + ink + '" opacity=".2"/>' +
          '<path d="M40 56 v32 M64 56 v32" stroke="' + ink + '" stroke-width="1.2" opacity=".4"/>';
        break;
      case 'ruins':
        art = '<path d="M18 88 V52 h10 v36 M44 88 V44 h10 v44 M70 88 V60 h10 v28" fill="' + ink + '" opacity=".3"/>' +
          '<path d="M0 88 h104" stroke="' + ink + '" stroke-width="1.2" opacity=".45"/>' +
          '<circle cx="80" cy="26" r="8" fill="#fff" opacity=".55"/>';
        break;
      default: // study
        art = '<rect x="20" y="22" width="64" height="46" rx="2" fill="none" stroke="' + ink + '" stroke-width="1.2" opacity=".4"/>' +
          '<path d="M52 22 v46 M20 44 h64" stroke="' + ink + '" stroke-width="1" opacity=".3"/>' +
          '<path d="M0 82 h104" stroke="' + ink + '" stroke-width="1.2" opacity=".35"/>';
    }
    return '<svg width="' + w + '" height="' + w + '" viewBox="0 0 104 104" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + c.sky[0] + '"/><stop offset="1" stop-color="' + c.sky[1] + '"/></linearGradient></defs>' +
      '<rect width="104" height="104" fill="url(#' + id + ')"/>' + art + '</svg>';
  }

  /* ---------------- 左侧列表 ---------------- */
  function renderSide() {
    const chips = ['全部', '诗', '词', '曲', '文'];
    $('#genreChips').innerHTML = chips.map(c =>
      '<button class="fchip ' + (genre === c ? 'on' : '') + '" data-genre="' + c + '">' + c + '</button>').join('');
    $$('[data-genre]').forEach(b => b.addEventListener('click', () => { genre = b.dataset.genre; renderSide(); }));

    const kw = keyword.trim();
    const list = POEMS.filter(p => {
      if (genre !== '全部' && p.genre !== genre) return false;
      if (kw && p.title.indexOf(kw) < 0 && p.author.indexOf(kw) < 0) return false;
      return true;
    });
    $('#poemList').innerHTML = list.length ? list.map(p => {
      const r = rec(p.id);
      const dots = ['puzzle', 'dictate'].map(k =>
        '<span class="dot-s ' + (r[k] ? 'on' : '') + '"></span>').join('');
      return '<button class="poem-item ' + (p.id === selId ? 'on' : '') + '" data-poem="' + p.id + '">' +
        '<b>' + esc(p.title) + '</b><small>' + esc(p.author) + ' · ' + esc(p.genre) + (p.excerpt ? ' · 选段' : '') + '</small>' +
        '<div class="dots">' + dots + '</div></button>';
    }).join('') : '<div style="font-size:12.5px;color:var(--muted);padding:12px;">未找到匹配篇目</div>';

    $$('[data-poem]').forEach(b => b.addEventListener('click', () => {
      selId = b.dataset.poem; selDiff = 0; selMod = 'puzzle';
      renderSide(); renderMain();
    }));

    const done = Object.keys(S.poems).filter(k => {
      const r = S.poems[k];
      return r && (r.recite || r.puzzle || r.dictate);
    }).length;
    let stars = 0;
    Object.keys(S.poems).forEach(k => {
      ['recite', 'puzzle', 'dictate'].forEach(m => { if (S.poems[k][m]) stars += S.poems[k][m].stars || 0; });
    });
    $('#shiciDone').textContent = done + ' / 60';
    $('#shiciStars').textContent = stars;
  }

  /* ---------------- 主区 ---------------- */
  function renderMain() {
    const p = poem();
    const main = $('#shiciMain');
    if (!p) {
      main.innerHTML = '<div class="card pad-lg" style="text-align:center;color:var(--muted);font-size:13.5px;padding:60px 20px;">' +
        '请在左侧选择一篇目开始练习<br><span style="font-size:12px;">共 ' + POEMS.length + ' 篇 · 支持搜索与体裁筛选</span></div>';
      return;
    }
    const r = rec(p.id);
    const d = curDiff();
    const re = recommendDiff(p);
    main.innerHTML =
      '<div class="poem-head">' +
      '<div class="poem-thumb">' + sceneSVG(p.scene, 104) + '</div>' +
      '<div style="flex:1;min-width:0;">' +
      '<div class="ptitle">' + esc(p.title) + '</div>' +
      '<div class="pmeta"><span>' + esc(p.author) + ' · ' + esc(p.era) + '</span>' +
      '<span class="tag">' + esc(p.genre) + '</span>' +
      (p.excerpt ? '<span class="tag grey">名句选段</span>' : '') +
      '<span class="tag orange">难度 ' + '★'.repeat(p.tier) + '</span></div>' +
      '<p class="pbg">' + esc(p.bg) + '</p>' +
      '<div class="pnote">默写提示：' + esc(p.note) + '</div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;">' +
      '<button class="btn btn-ghost btn-sm" id="btnCard">雅集记录卡</button>' +
      '<div class="stars" style="font-size:14px;">' + starsHTML(Math.max(
        r.recite ? r.recite.stars : 0, r.puzzle ? r.puzzle.stars : 0, r.dictate ? r.dictate.stars : 0)) + '</div>' +
      '</div></div>' +

      '<div class="card pad">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">' +
      '<div class="seg" id="modSwitch">' + MODS.map(m =>
        '<button class="' + (m.k === selMod ? 'on' : '') + '" data-mod="' + m.k + '">' + m.icon + ' ' + m.name + '</button>').join('') + '</div>' +
      '<div class="seg" id="diffSwitch">' + DIFFS.map(x =>
        '<button class="' + (x.n === d ? 'on' : '') + '" data-diff="' + x.n + '">' + x.name + '</button>').join('') + '</div>' +
      '<div class="diff-desc" style="margin-left:auto;">' +
      (selDiff === 0 ? '系统推荐：' + DIFFS[re - 1].name + '（据近期成绩）' : DIFFS[d - 1].desc) + '</div>' +
      '</div>' +
      '<div id="shiciStage"></div>' +
      '</div>';

    $$('[data-mod]').forEach(b => b.addEventListener('click', () => {
      selMod = b.dataset.mod; renderMain();
    }));
    $$('[data-diff]').forEach(b => b.addEventListener('click', () => {
      selDiff = Number(b.dataset.diff); renderMain();
    }));
    $('#btnCard').addEventListener('click', () => showCard(p));

    if (selMod === 'puzzle') renderPuzzle(p, d);
    else if (selMod === 'bank') renderBank(p);
    else renderDictate(p, d);
  }

  /* ---------------- 理解 · 拼图 ---------------- */
  let puzzleState = null;
  function renderPuzzle(p, d) {
    if (p.genre === '文') {
      $('#shiciStage').innerHTML =
        '<div class="card" style="padding:28px;text-align:center;border:1px dashed #d9e9f7;background:#fbfdff;">' +
        '<div style="font-size:34px;margin-bottom:6px;">🎋</div>' +
        '<div style="font-size:15px;font-weight:600;margin-bottom:6px;">本篇为散文／语录体，不设“诗句拼图”</div>' +
        '<p style="font-size:12.8px;color:var(--muted);margin:0 auto 16px;max-width:52ch;line-height:1.8;">' +
        '拼图训练针对有固定句序的诗词曲。文言散文与《论语》语录各章独立，句序并非唯一，' +
        '建议用<b>默写</b>落实字词、用<b>题库检测</b>检验理解。</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;">' +
        '<button class="btn btn-primary btn-sm" data-mod="dictate">去默写</button>' +
        '<button class="btn btn-ghost btn-sm" data-mod="dictate">去默写</button></div></div>';
      $$('[data-mod]').forEach(b => b.addEventListener('click', () => { selMod = b.dataset.mod; renderMain(); }));
      return;
    }
    const lines = p.lines.slice();
    const pool = shuffle(lines);
    const fixed = d === 1 ? 1 : 0;
    puzzleState = { lines, fixed, slots: new Array(lines.length).fill(null), checked: false, tries: 0 };
    if (fixed) puzzleState.slots[0] = 0;

    const firstEmpty = puzzleState.slots.indexOf(null);
    const slotHTML = lines.map((_, i) => {
      const v = puzzleState.slots[i];
      return '<div class="slot ' + (v != null ? 'filled' : '') + '" data-slot="' + i + '">' +
        '<span class="n">' + (i + 1) + '</span>' +
        (v != null ? esc(lines[v]) : (i === firstEmpty ? '<span style="font-size:12.5px;color:#b7cfe2;">拖拽或点击右侧诗句放入此处</span>' : '')) +
        '</div>';
    }).join('');

    $('#shiciStage').innerHTML =
      '<div class="puzzle">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
      '<div style="font-size:13px;color:var(--ink-soft);">按正确顺序将诗句归位。' + (fixed ? '首句已给出。' : '无提示。') + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:8px;">' +
      '<button class="btn btn-ghost btn-sm" id="pzReset">重新打乱</button>' +
      '<button class="btn btn-primary btn-sm" id="pzCheck">检查拼图</button></div></div>' +
      '<div class="slots" id="pzSlots">' + slotHTML + '</div>' +
      '<div class="pool" id="pzPool">' +
      pool.map((l, i) => {
        const idx = lines.indexOf(l);
        const used = puzzleState.slots.indexOf(idx) >= 0;
        return '<div class="tile ' + (used ? 'used' : '') + '" draggable="true" data-line="' + idx + '">' + esc(l) + '</div>';
      }).join('') + '</div>' +
      '<div class="sound-tip" id="pzTip">提示：先找韵脚与对仗，再定首尾。词牌注意上下片。</div>' +
      '<div id="pzResult"></div>' +
      '</div>';

    $$('#pzPool .tile').forEach(t => {
      t.addEventListener('click', () => {
        const idx = Number(t.dataset.line);
        if (puzzleState.slots.indexOf(idx) >= 0) return;
        const empty = puzzleState.slots.indexOf(null);
        if (empty < 0) return;
        puzzleState.slots[empty] = idx;
        refreshPuzzle(p);
      });
      t.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', t.dataset.line);
        t.classList.add('dragging');
      });
      t.addEventListener('dragend', () => t.classList.remove('dragging'));
    });
    $$('#pzSlots .slot').forEach(s => {
      s.addEventListener('click', () => {
        const i = Number(s.dataset.slot);
        if (puzzleState.slots[i] != null) { puzzleState.slots[i] = null; refreshPuzzle(p); }
      });
      s.addEventListener('dragover', e => { e.preventDefault(); s.classList.add('over'); });
      s.addEventListener('dragleave', () => s.classList.remove('over'));
      s.addEventListener('drop', e => {
        e.preventDefault(); s.classList.remove('over');
        const idx = Number(e.dataTransfer.getData('text/plain'));
        if (isNaN(idx)) return;
        const old = puzzleState.slots.indexOf(idx);
        if (old >= 0) puzzleState.slots[old] = null;
        puzzleState.slots[Number(s.dataset.slot)] = idx;
        refreshPuzzle(p);
      });
    });
    $('#pzReset').addEventListener('click', () => renderPuzzle(p, d));
    $('#pzCheck').addEventListener('click', () => checkPuzzle(p));
  }

  function refreshPuzzle(p) {
    const lines = puzzleState.lines;
    const slots = $('#pzSlots');
    if (!slots) return;
    const firstEmpty2 = puzzleState.slots.indexOf(null);
    slots.innerHTML = lines.map((_, i) => {
      const v = puzzleState.slots[i];
      return '<div class="slot ' + (v != null ? 'filled' : '') + '" data-slot="' + i + '">' +
        '<span class="n">' + (i + 1) + '</span>' +
        (v != null ? esc(lines[v]) : (i === firstEmpty2 ? '<span style="font-size:12.5px;color:#b7cfe2;">拖拽或点击右侧诗句放入此处</span>' : '')) +
        '</div>';
    }).join('');
    $$('#pzSlots .slot').forEach(s => {
      s.addEventListener('click', () => {
        const i = Number(s.dataset.slot);
        if (puzzleState.slots[i] != null) { puzzleState.slots[i] = null; refreshPuzzle(p); }
      });
      s.addEventListener('dragover', e => { e.preventDefault(); s.classList.add('over'); });
      s.addEventListener('dragleave', () => s.classList.remove('over'));
      s.addEventListener('drop', e => {
        e.preventDefault(); s.classList.remove('over');
        const idx = Number(e.dataTransfer.getData('text/plain'));
        const old = puzzleState.slots.indexOf(idx);
        if (old >= 0) puzzleState.slots[old] = null;
        puzzleState.slots[Number(s.dataset.slot)] = idx;
        refreshPuzzle(p);
      });
    });
    $$('#pzPool .tile').forEach(t => {
      t.classList.toggle('used', puzzleState.slots.indexOf(Number(t.dataset.line)) >= 0);
    });
  }

  function checkPuzzle(p) {
    if (puzzleState.slots.indexOf(null) >= 0) { toast('还有空位，先把诗句放满', '🧩'); return; }
    puzzleState.tries++;
    let allOk = true;
    const slots = $$('#pzSlots .slot');
    puzzleState.slots.forEach((v, i) => {
      const ok = v === i;
      if (!ok) allOk = false;
      slots[i].classList.toggle('ok', ok);
      slots[i].classList.toggle('no', !ok);
    });
    if (!allOk) {
      $('#pzTip').innerHTML = '<b style="color:#c0392b;">顺序尚有偏差。</b>绿色为归位正确的句子，红色需再调整——可从句末标点与韵脚入手。';
      return;
    }
    const stars = Math.max(1, 3 - (puzzleState.tries - 1));
    saveRec('puzzle', stars === 3 ? 95 : stars === 2 ? 85 : 75, stars);
    const pool = $('#pzPool');
    if (pool) pool.style.display = 'none';
    $('#pzResult').innerHTML =
      '<div class="explain" style="margin-top:6px;">' +
      '<div class="explain-head"><b>拼图完成 · 全诗呈现</b><span class="verdict ok">' + stars + ' 星</span></div>' +
      '<div class="explain-body">' +
      '<div class="ex-col"><h4>全诗</h4><div class="eg" style="font-size:14px;">' + p.lines.map(l => esc(l)).join('<br>') + '</div></div>' +
      '<div class="ex-col"><h4>创作背景</h4><p>' + esc(p.bg) + '</p><div style="margin-top:8px;display:flex;gap:10px;align-items:center;">' +
      '<div style="width:72px;height:72px;border-radius:12px;overflow:hidden;border:1px solid #e6f0f9;">' + sceneSVG(p.scene, 72) + '</div>' +
      '<span style="font-size:11.5px;color:#8aa3b6;">意境：' + esc((SCENES[p.scene] || SCENES.study).name) + '</span></div></div>' +
      '</div>' +
      '<div class="explain-foot"><div><b>易错提示</b><span>' + esc(p.note) + '</span></div></div>' +
      '</div>';
    $('#pzTip').textContent = '拼图完成，可切换到“默写”检验记忆。';
    toast('拼图完成，获得 ' + stars + ' 星', '🧩');
  }

  /* ---------------- 默写 ---------------- */
  let moTimer = null, moLeft = 0, moMode = 'blank';
  function renderDictate(p, d) {
    clearInterval(moTimer);
    moMode = d >= 3 ? 'full' : 'blank';
    const limit = d === 1 ? 180 : d === 2 ? 150 : 120;
    moLeft = limit;

    $('#shiciStage').innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">' +
      '<div class="seg" id="moSwitch">' +
      '<button class="' + (moMode === 'blank' ? 'on' : '') + '" data-mo="blank">补全填空</button>' +
      '<button class="' + (moMode === 'full' ? 'on' : '') + '" data-mo="full">整句默写</button></div>' +
      '<span class="tag ' + (d === 3 ? 'orange' : '') + '">' + DIFFS[d - 1].name + '</span>' +
      '<div style="margin-left:auto;display:flex;align-items:center;gap:10px;">' +
      '<span style="font-size:12.5px;color:var(--muted);">剩余时间</span>' +
      '<b id="moTimer" style="font-size:17px;color:var(--blue-700);font-variant-numeric:tabular-nums;">' + fmtTime(moLeft) + '</b></div>' +
      '</div>' +
      '<div id="moBody"></div>' +
      '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">' +
      '<button class="btn btn-primary" id="moSubmit">提交批改</button>' +
      '<button class="btn btn-ghost btn-sm" id="moHint">显示答案</button>' +
      '<div style="flex:1"></div>' +
      '<button class="btn btn-soft btn-sm" id="moAgain">再练一次</button></div>' +
      '<div id="moResult"></div>';

    $$('[data-mo]').forEach(b => b.addEventListener('click', () => {
      moMode = b.dataset.mo; renderDictateKeep(p, d);
    }));
    buildMoBody(p, d);
    $('#moSubmit').addEventListener('click', () => submitDictate(p, d));
    $('#moHint').addEventListener('click', () => showAnswer(p));
    $('#moAgain').addEventListener('click', () => renderDictate(p, d));

    moTimer = APP.regTimer(setInterval(() => {
      moLeft--;
      const el = $('#moTimer');
      if (el) el.textContent = fmtTime(Math.max(0, moLeft));
      if (moLeft <= 0) { clearInterval(moTimer); submitDictate(p, d, true); }
    }, 1000));
  }

  function renderDictateKeep(p, d) {
    clearInterval(moTimer);
    const limit = d === 1 ? 180 : d === 2 ? 150 : 120;
    moLeft = limit;
    $('#moSwitch').innerHTML = '<button class="' + (moMode === 'blank' ? 'on' : '') + '" data-mo="blank">补全填空</button>' +
      '<button class="' + (moMode === 'full' ? 'on' : '') + '" data-mo="full">整句默写</button>';
    $$('[data-mo]').forEach(b => b.addEventListener('click', () => { moMode = b.dataset.mo; renderDictateKeep(p, d); }));
    buildMoBody(p, d);
    const el = $('#moTimer'); if (el) el.textContent = fmtTime(moLeft);
    moTimer = APP.regTimer(setInterval(() => {
      moLeft--;
      const e2 = $('#moTimer');
      if (e2) e2.textContent = fmtTime(Math.max(0, moLeft));
      if (moLeft <= 0) { clearInterval(moTimer); submitDictate(p, d, true); }
    }, 1000));
  }

  function rnd(seed) { // 线性同余，保证同一篇目每次隐去位置稳定
    let x = seed % 2147483647;
    if (x <= 0) x += 2147483646;
    return () => (x = x * 16807 % 2147483647) / 2147483647;
  }

  function buildMoBody(p, d) {
    const body = $('#moBody');
    if (moMode === 'blank') {
      const k = d === 1 ? 2 : d === 2 ? 4 : 6;
      let seed = 7;
      p.id.split('').forEach(c => seed += c.charCodeAt(0));
      const rand = rnd(seed);
      let html = '<div class="dictate-lines" id="dictateLines">';
      p.lines.forEach((line, li) => {
        const chars = line.split('');
        const idxs = [];
        const eligible = chars.map((c, i) => (/[\u4e00-\u9fa5]/.test(c) ? i : -1)).filter(i => i >= 0);
        const need = Math.min(k, Math.max(1, eligible.length - 2));
        while (idxs.length < need) {
          const pick = eligible[Math.floor(rand() * eligible.length)];
          if (idxs.indexOf(pick) < 0) idxs.push(pick);
        }
        html += '<div class="dl">';
        chars.forEach((c, i) => {
          if (idxs.indexOf(i) >= 0) {
            html += '<input class="blank-input" data-line="' + li + '" data-pos="' + i + '" maxlength="1" autocomplete="off">';
          } else if (/[\u4e00-\u9fa5]/.test(c)) {
            html += '<span>' + esc(c) + '</span>';
          } else {
            html += '<span style="color:#9ab2c6;">' + esc(c) + '</span>';
          }
        });
        html += '</div>';
      });
      html += '</div>';
      body.innerHTML = html;
      const inputs = $$('#dictateLines .blank-input');
      inputs.forEach((inp, i) => {
        inp.addEventListener('input', () => {
          if (inp.value && inputs[i + 1]) inputs[i + 1].focus();
        });
        inp.addEventListener('keydown', e => {
          if (e.key === 'Backspace' && !inp.value && inputs[i - 1]) inputs[i - 1].focus();
        });
      });
      if (inputs[0]) setTimeout(() => inputs[0].focus(), 120);
    } else {
      body.innerHTML = '<div style="font-size:12.5px;color:var(--muted);margin-bottom:8px;">' +
        '请默写全篇（' + p.author + '《' + p.title + '》）' + (p.excerpt ? '，只需默写以下名句段落。' : '。') + '</div>' +
        '<textarea class="mo-textarea" id="moInput" placeholder="在此默写，标点可省略，错别字、漏字都会逐字标出…"></textarea>' +
        '<div style="font-size:11.5px;color:var(--muted);margin-top:6px;">首句提示：' + esc(p.lines[0]) + '</div>';
    }
  }

  function showAnswer(p) {
    APP.modal({
      title: '原文 · ' + p.title,
      html: '<div style="font-family:var(--font-kai);font-size:16px;line-height:2;letter-spacing:1px;">' +
        p.lines.map(l => esc(l)).join('<br>') + '</div>' +
        '<p style="margin-top:10px;color:#b96a12;font-size:12.5px;">' + esc(p.note) + '</p>'
    });
  }

  function submitDictate(p, d, byTimeout) {
    clearInterval(moTimer);
    let right = 0, total = 0, score = 0, detail = '';
    if (moMode === 'blank') {
      const inputs = $$('#dictateLines .blank-input');
      if (!inputs.length) return;
      inputs.forEach(inp => {
        const li = Number(inp.dataset.line), pos = Number(inp.dataset.pos);
        const expect = p.lines[li][pos];
        total++;
        const ok = inp.value === expect;
        if (ok) right++;
        inp.classList.toggle('okx', ok);
        inp.classList.toggle('nox', !ok);
        if (!ok) {
          inp.value = '';
          inp.placeholder = expect;
          inp.title = '应填：' + expect;
        }
      });
      score = Math.round(right / total * 100);
      detail = '共 ' + total + ' 空，正确 ' + right + ' 空' + (right < total ? '，红色空格内已显示正确字（浅红提示）' : '') + '。';
      if (score >= 90) detail += '。字词识记扎实。';
      else if (score >= 70) detail += '。个别字词还需强记，建议抄写三遍。';
      else detail += '。建议先读一读原文再默写。';
    } else {
      const val = ($('#moInput') || {}).value || '';
      const expect = norm(p.lines.join(''));
      const got = norm(val);
      if (!got) { toast('还没有默写内容', '✎'); return; }
      const diff = diffHTML(expect, got);
      right = diff.ok; total = expect.length;
      score = diff.score;
      detail = diff.detail;
      $('#moResult').innerHTML =
        '<div class="explain" style="margin-top:14px;">' +
        '<div class="explain-head"><b>逐字批改</b><span class="verdict ' + (score >= 80 ? 'ok' : 'no') + '">' + score + ' 分</span></div>' +
        '<div style="padding:16px 20px;">' +
        '<div class="diff-view">' + diff.html + '</div>' +
        '<div class="diff-legend">' +
        '<span><i style="background:#fdecec;"></i>错别字</span>' +
        '<span><i style="background:#fff2d9;"></i>漏字（应为该字）</span>' +
        '<span><i style="background:#fdecec;"></i>多余字</span></div>' +
        '<p style="margin:10px 0 0;font-size:12.5px;color:#4a6d8a;">' + diff.detail + '</p>' +
        '</div></div>';
    }

    const stars = score >= 90 ? 3 : score >= 75 ? 2 : score >= 50 ? 1 : 0;
    saveRec('dictate', score, stars);
    if (moMode === 'blank') {
      $('#moResult').innerHTML =
        '<div class="explain" style="margin-top:14px;">' +
        '<div class="explain-head"><b>批改结果</b><span class="verdict ' + (score >= 80 ? 'ok' : 'no') + '">' + score + ' 分 · ' + stars + ' 星</span></div>' +
        '<div style="padding:14px 20px;"><p style="margin:0;font-size:13px;color:#3d5a72;">' + esc(detail) + '</p>' +
        '<div class="eg" style="margin-top:8px;font-size:13.5px;">' + p.lines.map(l => esc(l)).join('<br>') + '</div></div></div>';
    }
    toast((byTimeout ? '时间到，已自动提交：' : '批改完成：') + score + ' 分', '✍');
  }

  /* 逐字比对：返回 HTML 与错误统计 */
  function diffHTML(expect, got) {
    const n = expect.length, m = got.length;
    const dp = [];
    for (let i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        dp[i][j] = expect[i - 1] === got[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    let i = n, j = m;
    const ops = [];
    while (i > 0 && j > 0) {
      if (expect[i - 1] === got[j - 1]) { ops.push({ t: 'eq', c: expect[i - 1] }); i--; j--; }
      else if (dp[i - 1][j] >= dp[i][j - 1]) { ops.push({ t: 'miss', c: expect[i - 1] }); i--; }
      else { ops.push({ t: 'extra', c: got[j - 1] }); j--; }
    }
    while (i > 0) { ops.push({ t: 'miss', c: expect[i - 1] }); i--; }
    while (j > 0) { ops.push({ t: 'extra', c: got[j - 1] }); j--; }
    ops.reverse();

    // 将连续的非匹配片段按“错别字优先”归并：缺字与多字成对视为写错
    const norm2 = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const ms = run.filter(o => o.t === 'miss');
      const es = run.filter(o => o.t === 'extra');
      const pair = Math.min(ms.length, es.length);
      for (let i = 0; i < pair; i++) norm2.push({ t: 'sub', c: es[i].c, exp: ms[i].c });
      ms.slice(pair).forEach(o => norm2.push(o));
      es.slice(pair).forEach(o => norm2.push(o));
      run = [];
    };
    ops.forEach(o => {
      if (o.t === 'eq') { flush(); norm2.push(o); }
      else run.push(o);
    });
    flush();

    let sub = 0, miss = 0, extra = 0, ok = 0;
    const html = norm2.map(o => {
      if (o.t === 'eq') { ok++; return '<span class="c-ok">' + esc(o.c) + '</span>'; }
      if (o.t === 'sub') {
        sub++;
        return '<span class="c-no" title="你写：' + esc(o.c) + '　应为：' + esc(o.exp) + '">' + esc(o.c) + '</span>';
      }
      if (o.t === 'miss') { miss++; return '<span class="c-miss" title="漏字，应为：' + esc(o.c) + '">' + esc(o.c) + '</span>'; }
      extra++; return '<span class="c-no" title="多余的字">' + esc(o.c) + '</span>';
    }).join('');

    const errs = sub + miss + extra;
    const score = Math.round(clamp((1 - errs / Math.max(1, n)) * 100, 0, 100));
    const detail = '共 ' + n + ' 字：正确 ' + ok + ' 字，错别字 ' + sub + ' 处，漏字 ' + miss + ' 处，多余 ' + extra + ' 处。' +
      (score >= 90 ? ' 默写相当准确，注意保持笔画的规范。' : score >= 75 ? ' 大体准确，把标红处抄写两遍加以巩固。' : ' 建议先分句背熟，再整段默写，避免“跳句”。') +
      (miss || extra ? ' 若整句位置错乱，多因语序颠倒，可回到“理解”模块做拼图训练。' : '');
    return { html, score, ok, detail };
  }

  /* ---------------- 记录卡 ---------------- */
  function showCard(p) {
    const r = rec(p.id);
    const sc = m => (r[m] ? r[m].score + ' 分' : '—');
    const st = m => (r[m] ? r[m].stars : 0);
    const totalStars = st('recite') + st('puzzle') + st('dictate');
    let comment = '';
    if (!r.recite && !r.puzzle && !r.dictate) {
      comment = '尚未开始练习。建议先听范读，再做拼图，最后默写，三步走效果最好。';
    } else {
      comment = '本篇三个模块共获 ' + totalStars + ' / 9 星。';
      if (r.recite && st('recite') < 3) comment += '朗读时句末不要塌，问句要挑起；' + (r.recite.score < 75 ? '先跟读两遍再录音。' : '再练一遍可冲三星。');
      if (r.dictate && st('dictate') < 3) comment += ' 默写易错：' + p.note.replace(/^[^：]*：/, '');
      if (totalStars >= 8) comment += ' 整体已相当纯熟，可尝试“登堂入室”难度迁移练习。';
    }
    APP.modal({
      wide: true,
      title: '诗词雅集 · 记录卡',
      html: '<div class="rec-card" id="recCard" style="height:380px;">' +
        '<div class="rec-inner">' +
        '<div class="rec-face">' +
        '<h4>' + esc(p.title) + '</h4>' +
        '<div class="au">' + esc(p.author) + ' · ' + esc(p.era) + ' · ' + esc(p.genre) + (p.excerpt ? '（选段）' : '') + '</div>' +
        '<div class="rec-body" style="margin-top:8px;">' + p.lines.map(l => '<p>' + esc(l) + '</p>').join('') + '</div>' +
        '<div class="rec-hint">点击卡片翻面 →</div>' +
        '</div>' +
        '<div class="rec-face back" style="display:flex;flex-direction:column;">' +
        '<div class="rec-back-h">雅集评分 · ' + esc(p.title) + '</div>' +
        '<div class="rec-scores">' +
        '<div><span>诵读</span><b>' + sc('recite') + '</b></div>' +
        '<div><span>理解</span><b>' + sc('puzzle') + '</b></div>' +
        '<div><span>默写</span><b>' + sc('dictate') + '</b></div>' +
        '</div>' +
        '<div style="display:flex;justify-content:center;margin:4px 0 10px;"><div class="star-big">' + starsHTML(Math.min(3, Math.round(totalStars / 3))) + '</div></div>' +
        '<div class="rec-comment">' + esc(comment) + '</div>' +
        '<div style="margin-top:10px;font-size:12px;color:#5b7c99;line-height:1.85;">' +
        '<b style="color:#b96a12;">易错字提醒：</b>' + esc(p.note.replace(/^[^：]*：/, '')) + '</div>' +
        '<div style="margin-top:auto;display:flex;align-items:center;justify-content:space-between;padding-top:12px;">' +
        '<span style="font-size:10.5px;color:#9fb6c9;letter-spacing:1px;">诗词雅集 · ' + esc(p.author) + '《' + esc(p.title) + '》</span>' +
        '<span style="font-size:10.5px;color:#c2a273;border:1px solid #e6d6bd;border-radius:6px;padding:2px 8px;letter-spacing:1px;">语文学习系统</span>' +
        '</div>' +
        '<div class="rec-hint">再点一次翻回正面</div>' +
        '</div></div></div>',
      actions: [{ label: '知道了', cls: 'btn-primary' }]
    });
    setTimeout(() => {
      const card = $('#recCard');
      if (card) card.addEventListener('click', () => card.classList.toggle('flipped'));
      /* 记录卡弹窗不受左侧导航 padding 影响，绝对居中；放大字号便于投屏阅读 */
      const mask = document.querySelector('.modal-mask:last-child');
      const box = mask && mask.querySelector('.modal');
      if (mask) mask.classList.add('modal-center');
      if (box) box.classList.add('rec-modal');
    }, 30);
  }

  /* ---------------- 入口 ---------------- */
  /* ---------------- 题库检测 · 理解性默写（合并题库智能判分） ---------------- */
  let bankScope = 'poem', bankCount = 5, bankList = [], bankSeed = 0;
  function bankPool(p) {
    /* v2.0.8：早读与诗词雅集共用同一合并题池（PIAN + BS60 + 教师自定义） */
    if (window.POEM_BANK && POEM_BANK.questions) {
      const opt = {};
      if (bankScope === 'poem' && p) opt.pian = p.title;
      return POEM_BANK.questions(opt).map(it => ({ q: it.q, a: it.ans, alt: it.alt, src: it.src || '教师补充' }));
    }
    /* 兼容旧版：统一题库未加载时沿用原 BS60 池 */
    let out = [];
    if (bankScope === 'poem') {
      const e = window.bs60Find ? window.bs60Find(p.title) : null;
      out = e && e.items ? e.items.map(it => ({ ...it, src: e.t })) : [];
    } else {
      (window.BS60 || []).forEach(e => (e.items || []).forEach(it => out.push({ ...it, src: e.t })));
    }
    return out;
  }
  function bankShuffle(pool) {
    const arr = pool.slice();
    let seed = bankSeed;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
  function renderBank(p) {
    clearInterval(moTimer);
    bankSeed = Date.now() % 233280;
    const stage = $('#shiciStage');
    const draw = () => {
      const pool = bankPool(p);
      const list = bankShuffle(pool).slice(0, bankCount === 0 ? pool.length : bankCount);
      bankList = list;
      if (!pool.length) {
        stage.innerHTML = '<div class="card" style="padding:28px;text-align:center;border:1px dashed #d9e9f7;background:#fbfdff;">' +
          '<div style="font-size:34px;margin-bottom:6px;">📋</div>' +
          '<div style="font-size:15px;font-weight:600;">本篇暂无题库题目</div>' +
          '<p style="font-size:12.8px;color:var(--muted);">可切换到「全部题库」练习，或由教师上传补充本题目</p>' +
          '<button class="btn btn-ghost btn-sm" id="bankAdminEmpty" style="margin-top:8px;">⚙ 题库管理</button></div>';
        const be = $('#bankAdminEmpty');
        if (be) be.addEventListener('click', () => { if (window.POEM_BANK) POEM_BANK.openAdmin(); else toast('题库管理模块未加载', '⚠'); });
        return;
      }
      stage.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">' +
        '<div class="seg" id="bankScopeSwitch">' +
        '<button class="' + (bankScope === 'poem' ? 'on' : '') + '" data-bscope="poem">本篇（' + (bankScope === 'poem' ? pool.length : '—') + '）</button>' +
        '<button class="' + (bankScope === 'all' ? 'on' : '') + '" data-bscope="all">全部题库</button></div>' +
        '<div class="seg" id="bankCountSwitch">' +
        [5, 10, 0].map(n => '<button class="' + (bankCount === n ? 'on' : '') + '" data-bcnt="' + n + '">' + (n === 0 ? '不限' : n + ' 题') + '</button>').join('') +
        '</div>' +
        '<button class="btn btn-ghost btn-sm" id="bankNew">🔄 换一批</button>' +
        '<button class="btn btn-ghost btn-sm" id="bankAdmin">⚙ 题库管理</button>' +
        '<div style="margin-left:auto;display:flex;align-items:center;gap:10px;">' +
        '<span id="bankScore" style="font-size:13px;color:var(--muted);"></span>' +
        '<button class="btn btn-primary btn-sm" id="bankCheckAll">全部核对</button></div></div>' +
        '<div id="bankBody">' + list.map((it, i) => bankCard(it, i)).join('') + '</div>';

      $$('[data-bscope]').forEach(b => b.addEventListener('click', () => { bankScope = b.dataset.bscope; bankSeed++; renderBank(p); }));
      $$('[data-bcnt]').forEach(b => b.addEventListener('click', () => { bankCount = Number(b.dataset.bcnt); bankSeed++; renderBank(p); }));
      $('#bankNew').addEventListener('click', () => { bankSeed++; renderBank(p); });
      $('#bankAdmin').addEventListener('click', () => { if (window.POEM_BANK) POEM_BANK.openAdmin(); else toast('题库管理模块未加载', '⚠'); });
      $('#bankCheckAll').addEventListener('click', () => {
        let ok = 0;
        $$('#bankBody .bank-card').forEach(card => { if (bankCheck(card)) ok++; });
        $('#bankScore').textContent = '本次核对：' + ok + ' / ' + $$('#bankBody .bank-card').length + ' 题全对';
        if (ok === $$('#bankBody .bank-card').length && ok > 0) { APP.burst(); toast('太棒了，全部答对！', '🎉'); }
      });
      $$('#bankBody [data-bkcheck]').forEach(b => b.addEventListener('click', () => {
        const card = b.closest('.bank-card');
        bankCheck(card);
        /* 汇总 */
        let ok = 0, all = 0;
        $$('#bankBody .bank-card').forEach(c => { all++; if (c.dataset.res === '1') ok++; });
        $('#bankScore').textContent = '本次核对：' + ok + ' / ' + all + ' 题全对';
      }));
      $$('#bankBody [data-bkshow]').forEach(b => b.addEventListener('click', () => {
        const ans = b.closest('.bank-card').querySelector('.bank-ans');
        ans.hidden = !ans.hidden;
        b.textContent = ans.hidden ? '显示答案' : '收起答案';
      }));
    };
    const bankCard = (it, i) => {
      const q = window.APP.mxQHTML ? APP.mxQHTML(it.q) : esc(it.q);
      return '<div class="bank-card card pad" data-i="' + i + '" style="margin-bottom:12px;">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px;">' +
        '<span class="tag grey">' + esc(it.src) + '</span><span class="bank-verdict" style="font-weight:600;"></span></div>' +
        '<div class="bank-q">' + q + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">' +
        '<input class="bank-input" data-bkinput="' + i + '" placeholder="在此输入你写的名句（多句用逗号隔开）" style="flex:1;min-width:220px;">' +
        '<button class="btn btn-blue btn-sm" data-bkcheck="' + i + '">核对</button>' +
        '<button class="btn btn-ghost btn-sm" data-bkshow="' + i + '">显示答案</button></div>' +
        '<div class="bank-feedback" style="font-size:13px;margin-top:8px;"></div>' +
        '<div class="bank-ans" hidden style="margin-top:8px;padding:8px 12px;background:#f0f7fe;border-left:3px solid #2f86d6;border-radius:0 8px 8px 0;color:#1f5a8a;"><b>答案：</b>' +
        (window.APP.mxAnsHTML ? APP.mxAnsHTML(it.a) : esc(it.a)) + '</div></div>';
    };
    const bankCheck = (card) => {
      const i = card.dataset.i;
      const it = bankList[Number(i)];
      const input = card.querySelector('.bank-input').value.trim();
      const res = APP.checkMxAnswer(input, it.alt ? [it.a, it.alt] : it.a);
      const fb = card.querySelector('.bank-feedback');
      const vd = card.querySelector('.bank-verdict');
      if (!input) {
        fb.innerHTML = '<span style="color:#8ba3b5;">请先填写答案再核对</span>';
        vd.textContent = ''; card.dataset.res = '0';
        return false;
      }
      if (res.ok) {
        fb.innerHTML = '<span style="color:#1e9e5a;">✔ 全部正确</span>';
        vd.textContent = '✓ 答对'; vd.style.color = '#1e9e5a';
        card.dataset.res = '1';
      } else if (res.got > 0) {
        fb.innerHTML = '<span style="color:#d98a1e;">◐ 答对 ' + res.got + '/' + res.total + ' 句' + (res.detail && res.detail.indexOf('还缺') === 0 ? '，' + esc(res.detail) : '') + '</span>';
        vd.textContent = '◐ 部分对'; vd.style.color = '#d98a1e';
        card.dataset.res = '0';
      } else {
        fb.innerHTML = '<span style="color:#c04b3a;">✘ 未命中参考答案' + (res.detail && res.detail.indexOf('还缺') === 0 ? '，' + esc(res.detail) : '') + '</span>';
        vd.textContent = '✘ 待订正'; vd.style.color = '#c04b3a';
        card.dataset.res = '0';
      }
      return res.ok;
    };
    draw();
  }

  function render() {
    stageCleanup.forEach(f => f());
    stageCleanup = [];
    clearInterval(moTimer);
    if (!selId && POEMS.length) selId = (POEMS.find(p => p.id === 'denggao') || POEMS[0]).id;
    renderSide();
    renderMain();
  }

  document.addEventListener('input', e => {
    if (e.target.id === 'poemSearch') {
      keyword = e.target.value;
      renderSide();
    }
  });

  window.addEventListener('resize', () => {
  });

  /* 题库后台保存 / 上传 / 删除后，当前题库检测页立即刷新 */
  window.addEventListener('yuwen:poem-bank-change', () => {
    if (selMod === 'bank' && poem()) renderBank(poem());
  });

  APP.renderers.shici = render;
})();
