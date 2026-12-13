/* =========================================================
   斩词 · 页面交互
   ========================================================= */
(function () {
  'use strict';

  var ZC = window.ZC;
  if (!ZC) { document.getElementById('view-root').innerHTML = '<div class="empty-state">词库加载失败，请确认 js/wordbank.js 存在。</div>'; return; }
  var U = ZC.util;
  var esc = U.escapeHtml;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var ui = {
    view: 'import',
    ready: false,
    importWords: [],
    importImage: null,
    importImageName: '',
    importFile: null,
    importText: '',
    showUnknown: false,
    ocrBusy: false,
    ocrProgress: 0,
    ocrStatus: { kind: 'idle', text: '', sub: '' },
    learn: null,
    quiz: null,
    reviewSession: null,
    modal: null,
    camera: null,
    lastOcrRender: 0
  };

  /* 听音复习：词表来自《高考3500词汇复习》，读音由浏览器语音合成实时生成 */
  var audioState = {
    group: 0,
    current: -1,
    queue: [],
    token: 0,
    playing: false,
    hideMeaning: false,
    revealed: {},
    rate: 1,
    font: 16
  };
  var audioPlayer = null;
  try {
    var savedRate = parseFloat(window.localStorage.getItem('zhanci_audio_rate'));
    if (savedRate >= 0.25 && savedRate <= 2) audioState.rate = savedRate;
    var savedFont = parseInt(window.localStorage.getItem('zhanci_audio_font'), 10);
    if (savedFont >= 13 && savedFont <= 28) audioState.font = savedFont;
  } catch (ePref) { /* ignore */ }

  /* ------------------------- 基础 UI ------------------------- */
  function toast(msg, kind) {
    var wrap = $('#toast-wrap');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 260);
    }, 2400);
  }
  ZC.toast = toast;

  ZC.onSaveState = function (ok) {
    var dot = $('#save-dot');
    if (!dot) return;
    dot.classList.toggle('saving', ok === null);
    dot.classList.toggle('error', ok === false);
    dot.title = ok === false ? '进度保存失败：浏览器存储空间可能已满' : (ok === null ? '正在保存…' : '学习进度已自动保存');
  };

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    var btn = $('#btn-theme');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme');
    var next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    ZC.setSetting('theme', next);
  }

  function emptyState(emoji, title, desc, btnText, act, data) {
    var attrs = ' data-act="' + act + '"';
    if (data) Object.keys(data).forEach(function (k) { attrs += ' data-' + k + '="' + esc(data[k]) + '"'; });
    return '<div class="empty-state"><div class="es-emoji">' + emoji + '</div><h2>' + esc(title) + '</h2><p>' + esc(desc) + '</p>' +
      (btnText ? '<button class="btn primary" ' + attrs + '>' + esc(btnText) + '</button>' : '') + '</div>';
  }

  function progressTrack(current, total, label) {
    var pct = total ? Math.round((current / total) * 100) : 0;
    return '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="session-sub">' + (label || (current + '/' + total)) + '</span>';
  }

  function deckSubStats(deck) {
    var st = ZC.stats(deck.id);
    return deck.words.length + ' 词 · 已学 ' + st.learned + ' · 错词 ' + st.wrong;
  }

  function deckIcon() { return '📚'; }

  function deckProgressPct(deck) {
    var st = ZC.stats(deck.id);
    return st.total ? Math.round((st.learned / st.total) * 100) : 0;
  }

  function deckItemHtml(deck, compact) {
    var current = ZC.getActiveDeck() && ZC.getActiveDeck().id === deck.id;
    var pct = deckProgressPct(deck);
    var st = ZC.stats(deck.id);
    return '<div class="deck-item' + (current ? ' current' : '') + '">' +
      '<div class="deck-ico">' + deckIcon() + '</div>' +
      '<div class="deck-main">' +
      '<div class="deck-name">' + esc(deck.name) + (current ? ' <span class="muted">· 当前</span>' : '') + '</div>' +
      '<div class="deck-sub">' + esc(deckSubStats(deck)) + ' · 已学 ' + pct + '%</div>' +
      (compact ? '' : '<div class="mini-track"><div class="mini-fill" style="width:' + pct + '%"></div></div>') +
      '</div>' +
      '<div class="deck-actions">' +
      '<button class="btn small ok" data-act="switch-and-learn" data-id="' + esc(deck.id) + '">' + (st.learned ? '继续' : '开始') + '</button>' +
      (compact ? '' : '<button class="icon-mini" data-act="delete-deck" data-id="' + esc(deck.id) + '" title="删除词单">🗑️</button>') +
      '</div></div>';
  }

  /* ------------------------- 顶栏 / 路由 ------------------------- */
  function renderTabs() {
    var deck = ZC.getActiveDeck();
    $$('.tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-view') === ui.view);
    });
    var wrong = deck ? ZC.wrongWords(deck.id).length : 0;
    var badge = $('#badge-review');
    if (badge) {
      if (wrong > 0) { badge.hidden = false; badge.textContent = wrong > 99 ? '99+' : String(wrong); }
      else badge.hidden = true;
    }
  }

  function render() {
    renderTabs();
    var root = $('#view-root');
    var html = '';
    try {
      switch (ui.view) {
        case 'audio': html = viewAudio(); break;
        case 'learn': html = viewLearn(); break;
        case 'quiz': html = viewQuiz(); break;
        case 'review': html = viewReview(); break;
        case 'stats': html = viewStats(); break;
        case 'import':
        default: html = viewImport(); break;
      }
    } catch (e) {
      console.error(e);
      html = '<div class="empty-state"><div class="es-emoji">⚠️</div><h2>页面出错了</h2><p>' + esc(e.message) + '</p></div>';
    }
    root.innerHTML = html;
    ui.ready = true;
    if (ui.view === 'audio') audioMarkRows();
  }

  function go(view) {
    if (view !== 'audio') stopAudioReview();
    if (view === 'review' && ui.reviewSession && ui.reviewSession.done) ui.reviewSession = null;
    if (view === 'learn' && ui.learn && ui.learn.done && ui.learn.mode === 'alllearned') ui.learn = null;
    if (view === 'quiz' && ui.quiz && ui.quiz.done) { /* 保留结果页，用户可点「再来一组」 */ }
    if (ui.view === view && ui.ready) { render(); return; }
    ui.view = view;
    render();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ------------------------- 导入页 ------------------------- */
  function backendPill() {
    return '<span class="backend-pill on">● 内置离线识词引擎</span>';
  }

  function backendHint() {
    var tip = '图片识词在浏览器里完成：Tesseract.js 引擎和英文语言包已内置在本地（js/vendor/tesseract），可断网使用；识别后可以自由勾选要背的单词。';
    if (typeof location !== 'undefined' && location.protocol === 'file:') {
      tip += ' 当前是直接双击 HTML 打开：学习/复习可用，但识词引擎需要本地 HTTP 服务，请双击「本地启动.bat」或运行 python -m http.server 8000 后再访问。';
    }
    return tip;
  }

  function builtinRow(type) {
    var entries = ZC.getBuiltinEntries(type);
    var total = entries.length;
    var deck = ZC.findBuiltinDeck(type);
    var st = deck ? ZC.stats(deck.id) : { learned: 0, wrong: 0, due: 0, mastered: 0 };
    var learned = Math.min(st.learned || 0, total);
    var remaining = deck ? ZC.learnQueue(deck.id).length : total;
    var pct = total ? Math.round((learned / total) * 100) : 0;
    var isC6 = type === 'cet6';
    var isBasic = type === 'basic';
    var label = remaining > 0
      ? '学习下一组（' + Math.min(20, remaining) + ' 词）'
      : (st.wrong ? '复习错词' : '再学一遍（20 词）');
    var title = isC6 ? '🎓 六级词汇' : (isBasic ? '🧒 小学 · 初中基础词' : '📘 高考 3500 词');
    return '<div class="wordbook-row">' +
      '<div class="wordbook-top">' +
      '<div class="wordbook-title">' + title +
      '<span class="muted">' + total + ' 词</span></div>' +
      '<button class="btn primary builtin-cta" data-act="builtin-learn" data-type="' + type + '">' + esc(label) + '</button>' +
      '</div>' +
      '<div class="mini-track" style="margin-top:10px"><div class="mini-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="builtin-meta">' +
      '<span>已学 <b>' + learned + '</b> / ' + total + '</span>' +
      '<span>未学 <b>' + remaining + '</b></span>' +
      '<span>错词 <b>' + (st.wrong || 0) + '</b></span>' +
      (st.due ? '<span class="due">待复习 <b>' + st.due + '</b></span>' : '') +
      '</div>' +
      '<div class="row" style="margin-top:10px">' +
      '<button class="btn small ghost" data-act="builtin-review" data-type="' + type + '">🔁 错词复习</button>' +
      '<button class="btn small ghost" data-act="go" data-view="stats">📊 查看统计</button>' +
      (learned ? '<button class="btn small ghost" data-act="builtin-reset" data-type="' + type + '">重置进度</button>' : '') +
      '</div></div>';
  }

  function viewImport() {
    var deck = ZC.getActiveDeck();
    var selectedCount = ui.importWords.filter(function (x) { return x.selected; }).length;
    var bankCount = ui.importWords.filter(function (x) { return x.bank; }).length;
    var decks = ZC.getDecks();

    var builtinPanel = '<div class="panel builtin-panel">' +
      '<div class="builtin-head">' +
      '<div class="builtin-ico">📚</div>' +
      '<div class="builtin-copy">' +
      '<h2>内置词书 <span class="muted">不用拍照，直接背</span></h2>' +
      '<p class="hint">高考核心词 + 六级词汇，每 20 词一组；四选一 + 语境例句，进度自动保存。</p>' +
      '</div>' +
      '</div>' +
      builtinRow('basic') +
      builtinRow('gk') +
      builtinRow('cet6') +
      '</div>';

    var status = ui.ocrStatus || { kind: 'idle' };
    var statusHtml = '';
    if (status.kind !== 'idle') {
      var cls = status.kind === 'ok' ? ' ok' : status.kind === 'error' ? ' error' : status.kind === 'warn' ? ' warn' : '';
      var busy = status.kind === 'busy';
      var pct = Math.round((ui.ocrProgress || 0.02) * 100);
      statusHtml = '<div class="ocr-status' + cls + '" id="ocr-status">' +
        '<div class="status-row">' + (busy ? '<span class="spinner"></span>' : '') +
        '<span id="ocr-status-text">' + esc(status.text || '') + '</span></div>' +
        (status.sub ? '<div class="sub">' + esc(status.sub) + '</div>' : '') +
        (busy ? '<div class="ocr-track"><div class="ocr-fill" id="ocr-bar" style="width:' + pct + '%"></div></div>' +
          '<div class="ocr-pct" id="ocr-pct">' + pct + '%</div>' : '') +
        '</div>';
    }

    var imagePreview = ui.importImage ? '<div class="image-preview">' +
      '<img src="' + ui.importImage + '" alt="上传的图片">' +
      '<div class="preview-bar"><span class="grow">🖼️ ' + esc(ui.importImageName || '图片') + '</span>' +
      '<button class="btn-link" data-act="run-ocr"' + (ui.ocrBusy ? ' disabled' : '') + '>重新识别</button>' +
      '<button class="btn-link" data-act="remove-image">移除</button></div></div>' : '';

    var chipsHtml = '';
    (function () {
      var itemHtml = function (it) {
        var cls = 'chip ' + (it.bank ? 'bank' : 'unknown') + (it.selected ? ' selected' : ' off');
        var tag = it.bank ? it.bank.cat : '未收录';
        var title = it.bank ? (it.bank.common + (it.bank.rare ? '｜' + it.bank.rare : '')) : '词库未收录，点击开始学习后可补充释义';
        return '<button class="' + cls + '" data-act="toggle-chip" data-key="' + esc(it.key) + '" title="' + esc(title) + '">' +
          '<span>' + esc(it.display) + '</span>' +
          (it.count > 1 ? '<span class="chip-count">×' + it.count + '</span>' : '') +
          '<span class="chip-tag">' + esc(tag) + '</span></button>';
      };
      var matchedItems = ui.importWords.filter(function (x) { return x.bank; });
      var unknownItems = ui.importWords.filter(function (x) { return !x.bank; });
      var showUnknown = ui.showUnknown || !matchedItems.length;
      if (matchedItems.length) chipsHtml += matchedItems.map(itemHtml).join('');
      if (unknownItems.length) {
        if (showUnknown) chipsHtml += unknownItems.map(itemHtml).join('');
        chipsHtml += '<button class="chip-toggle" data-act="toggle-unknown">' +
          (showUnknown ? '收起未收录候选 ▴' : '显示未收录候选 ' + unknownItems.length + ' 个 ▾') + '</button>';
      }
      if (!ui.importWords.length) {
        chipsHtml = '<div class="empty-chips">还没有单词。上传图片或粘贴文本后，这里会出现可背诵的单词。</div>';
      }
    })();

    var deckQuick = decks.length ? '<div class="panel" style="margin-top:18px">' +
      '<h2>我的词单 <span class="muted">共 ' + decks.length + ' 个</span></h2>' +
      '<div class="deck-progress-list">' + decks.slice(0, 5).map(function (d) { return deckItemHtml(d, true); }).join('') + '</div>' +
      (decks.length > 5 ? '<p class="hint">更多词单在「我的」页面管理。</p>' : '') +
      '</div>' : '';

    return '<div class="view">' +
      '<section class="hero">' +
      '<div>' +
      '<h1>拍下单词表，<em>开始斩词</em></h1>' +
      '<p>直接拍照或上传英语单词表、试卷、笔记的照片，自动识别出要背的单词，并配好音标、真人式发音、高考常考义和生义；答错的词会自动进入复习计划。</p>' +
      '<div class="hero-actions">' +
      '<button class="btn primary" data-act="open-camera">📸 直接拍照</button>' +
      '<button class="btn" data-act="pick-image">🖼️ 上传图片 / PDF</button>' +
      '<button class="btn ghost" data-act="demo">✨ 试试示例</button>' +
      '<span style="align-self:center">' + backendPill() + '</span>' +
      '</div>' +
      '</div>' +
      '<div class="hero-art">' +
      '<div class="hero-card a"><span class="hc-tag">熟词生义</span><div class="hc-word">address</div><div class="hc-ipa">/əˈdres/</div><div class="hc-line"></div><div class="hc-line short"></div></div>' +
      '<div class="hero-card b"><span class="hc-tag">高频词</span><div class="hc-word">appreciate</div><div class="hc-ipa">/əˈpriːʃieɪt/</div><div class="hc-line"></div><div class="hc-line short"></div></div>' +
      '</div>' +
      '</section>' +
      builtinPanel +

      '<div class="grid-two">' +
      '<div class="panel">' +
      '<h2>1. 拍照 / 上传图片 <span class="muted">识别要背的单词</span></h2>' +
      '<div class="dropzone" id="dropzone" data-act="pick-image">' +
      '<div class="dz-icon">🖼️</div>' +
      '<div class="dz-title">点击上传，或把图片 / PDF 拖到这里</div>' +
      '<div class="dz-sub">支持 JPG / PNG / WebP / PDF，单词表、试卷、笔记都可以</div>' +
      '<input type="file" id="file-input" accept="image/*,.pdf,application/pdf">' +
      '</div>' +
      '<div class="camera-row">' +
      '<button class="btn small" data-act="open-camera">📸 用摄像头直接拍照</button>' +
      '<span class="muted">电脑用摄像头 · 手机用后置相机</span>' +
      '</div>' +
      '<div class="hint" style="margin-top:10px">识词引擎：' + esc(backendHint()) + '</div>' +
      statusHtml + imagePreview +
      '<div class="divider"><span>或 手动输入</span></div>' +
      '<textarea id="paste-input" rows="5" placeholder="把图片里的英文粘贴到这里，例如：&#10;address  v. 向…讲话；处理&#10;appreciate  v. 感激；意识到">' + esc(ui.importText) + '</textarea>' +
      '<div class="row" style="margin-top:10px">' +
      '<button class="btn" data-act="extract-paste">提取单词</button>' +
      '<button class="btn ghost" data-act="extract-all">提取并全选</button>' +
      '</div>' +
      '</div>' +

      '<div class="panel">' +
      '<h2>2. 确认单词 <span class="muted" id="sel-label">已选 ' + selectedCount + ' / ' + ui.importWords.length + '（已收录 ' + bankCount + '）</span></h2>' +
      '<div class="chips" id="word-chips">' + chipsHtml + '</div>' +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn small ghost" data-act="select-bank">全选已收录词</button>' +
      '<button class="btn small ghost" data-act="select-none">清空选择</button>' +
      '<button class="btn small ghost" data-act="add-word-modal">+ 手动添加</button>' +
      '</div>' +
      '<div class="row" style="margin-top:16px">' +
      '<button class="btn primary big" data-act="start-learn"' + (selectedCount ? '' : ' disabled') + '>' +
      (selectedCount ? '开始学习 ' + selectedCount + ' 个单词 →' : '请选择要学习的单词') + '</button>' +
      '</div>' +
      '<p class="hint">🟢 绿色 = 词库已收录（自带音标、常考义、生义、例句）；🟠 橙色 = 未收录，开始学习后可以手动补充释义。</p>' +
      '</div>' +
      '</div>' +
      (deck ? '<div class="panel" style="margin-top:18px"><div class="row between current-deck-row">' +
        '<div class="deck-main"><div class="deck-name">当前词单：' + esc(deck.name) + '</div><div class="deck-sub">' + esc(deckSubStats(deck)) + '</div></div>' +
        '<div class="deck-actions"><button class="btn ok" data-act="go" data-view="learn">继续学习</button>' +
        '<button class="btn ghost" data-act="go" data-view="quiz">去测试</button>' +
        '<button class="btn ghost" data-act="go" data-view="review">错词复习</button></div></div></div>' : '') +
      deckQuick +
      '<p class="hint" style="text-align:center;margin-top:20px">内置 ' + ZC.getBuiltinEntries('gk').length + ' 个高考核心词 + ' + ZC.getBuiltinEntries('cet6').length + ' 个六级词汇 + ' + ZC.getBuiltinEntries('basic').length + ' 个小学/初中基础词；含音标、释义、例句、固定搭配、动词变形与名词复数。学习进度自动保存在本机浏览器。</p>' +
      '</div>';
  }

  /* ------------------------- 学习（四选一 + 语境） ------------------------- */
  function renderMeaningOptions(question, state, act) {
    return question.options.map(function (o, i) {
      var cls = 'option option-meaning';
      if (state.answered) {
        if (o.correct) cls += ' correct';
        else if (i === state.chosen) cls += ' wrong';
        else cls += ' dim';
      }
      return '<button class="' + cls + '" data-act="' + act + '" data-idx="' + i + '"' + (state.answered ? ' disabled' : '') + '>' +
        '<span class="key">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="option-body"><span class="opt-pos">' + esc(o.pos) + '</span>' +
        '<span class="opt-text">' + esc(o.text) + '</span></span></button>';
    }).join('');
  }

  function confuseRows(question) {
    var rows = question.options.filter(function (o) { return !o.correct; }).map(function (o) {
      return '<div class="confuse-row"><b>' + esc(o.word.w) + '</b><span class="confuse-pos">' + esc(o.pos) + '</span>' + esc(o.word.common) + '</div>';
    }).join('');
    return '<div class="fb-confuse"><div class="fb-label" style="margin-bottom:6px">相近词 · 别背混了</div>' + rows + '</div>';
  }

  function wordFormsText(w) {
    if (!w) return '';
    var parts = [];
    if (w.vf) {
      [['past', '过去式'], ['pp', '过去分词'], ['ing', '现在分词'], ['s', '第三人称单数']].forEach(function (pair) {
        if (w.vf[pair[0]]) parts.push(pair[1] + ' ' + w.vf[pair[0]]);
      });
    }
    if (w.pl) parts.push('复数 ' + w.pl);
    return parts.join(' · ');
  }

  function wordFormsHtml(w, cls) {
    var t = wordFormsText(w);
    if (!t) return '';
    return '<div class="' + (cls || 'q-forms') + '"><span class="qf-label">词形</span><span>' + esc(t) + '</span></div>';
  }

  function collocationsHtml(w) {
    if (!w || !Array.isArray(w.ph) || !w.ph.length) return '';
    return '<div class="fb-colloc"><span class="fb-label">固定搭配</span>' +
      '<div class="fb-colloc-list">' + w.ph.map(function (p) {
        return '<span class="ph-item"><b>' + esc(p.p) + '</b>' + (p.t ? '<span>' + esc(p.t) + '</span>' : '') + '</span>';
      }).join('') + '</div></div>';
  }

  function highlightSentence(sentence, word) {
    var raw = String(sentence || '');
    if (!raw) return '';
    var base = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!base) return esc(raw);
    var variants = [base];
    if (/y$/.test(base)) {
      variants.push(base.slice(0, -1) + 'ied', base.slice(0, -1) + 'ies', base.slice(0, -1) + 'ily');
    }
    if (base === 'softdrink') variants.push('soft drink');
    var re = new RegExp('\\b(' + variants.join('|') + '(?:s|es|ed|d|ing|ly)?)\\b', 'ig');
    var out = '';
    var last = 0;
    var m;
    while ((m = re.exec(raw))) {
      out += esc(raw.slice(last, m.index));
      out += '<mark class="ctx-word">' + esc(m[1]) + '</mark>';
      last = re.lastIndex;
    }
    out += esc(raw.slice(last));
    return out;
  }

  function blankSentence(sentence, word) {
    var raw = String(sentence || '');
    if (!raw) return '';
    var base = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!base) return esc(raw);
    var variants = [base];
    if (/y$/.test(base)) {
      variants.push(base.slice(0, -1) + 'ied', base.slice(0, -1) + 'ies', base.slice(0, -1) + 'ily');
    }
    if (base === 'softdrink') variants.push('soft drink');
    var re = new RegExp('\\b(?:' + variants.join('|') + ')(?:s|es|ed|d|ing|ly)?\\b', 'ig');
    var out = '';
    var last = 0;
    var m;
    while ((m = re.exec(raw))) {
      out += esc(raw.slice(last, m.index));
      out += '<span class="ctx-blank">______</span>';
      last = re.lastIndex;
    }
    out += esc(raw.slice(last));
    return out;
  }

  function buildLearnQuestion() {
    var s = ui.learn;
    if (!s) return;
    while (s.idx < s.queue.length) {
      s.question = ZC.makeQuestion(s.deckId, s.queue[s.idx]);
      s.answered = false;
      s.chosen = -1;
      if (s.question) return;
      s.idx++;
    }
    s.done = true;
    s.question = null;
  }

  function newLearnSession(deckId, queue, mode) {
    ui.learn = {
      deckId: deckId, queue: queue, idx: 0, total: queue.length, done: false,
      mode: mode || 'new', question: null, answered: false, chosen: -1,
      correct: 0, wrong: 0, hideWord: false
    };
    buildLearnQuestion();
  }

  function ensureLearn() {
    var deck = ZC.getActiveDeck();
    if (!deck) { ui.learn = null; return; }
    if (ui.learn && ui.learn.deckId === deck.id) return;
    if (deck.builtin) {
      var btype = deck.builtinType || (/六级/.test(deck.name) ? 'cet6' : (/小学|初中/.test(deck.name) ? 'basic' : 'gk'));
      var bqueue = ZC.learnQueue(deck.id);
      if (bqueue.length) {
        newLearnSession(deck.id, bqueue.slice(0, 20), 'builtin');
        ui.learn.builtin = true;
        ui.learn.builtinType = btype;
      } else {
        ui.learn = {
          deckId: deck.id, queue: [], idx: 0, total: deck.words.length, done: true,
          mode: 'alllearned', question: null, answered: false, chosen: -1, correct: 0, wrong: 0, hideWord: false,
          builtin: true, builtinType: btype
        };
      }
      return;
    }
    var queue = ZC.learnQueue(deck.id);
    if (queue.length) {
      newLearnSession(deck.id, queue, 'new');
    } else {
      ui.learn = {
        deckId: deck.id, queue: [], idx: 0, total: deck.words.length, done: true,
        mode: 'alllearned', question: null, answered: false, chosen: -1, correct: 0, wrong: 0, hideWord: false
      };
    }
  }

  function startLearn(deckId, shuffleAll) {
    var deck = ZC.getDeck(deckId);
    if (!deck) return;
    var queue = shuffleAll ? deck.words.map(function (w) { return w.k; }) : ZC.learnQueue(deckId);
    if (!queue.length) queue = deck.words.map(function (w) { return w.k; });
    if (shuffleAll) queue = U.shuffle(queue);
    newLearnSession(deck.id, queue, 'new');
    ui.view = 'learn';
    render();
  }

  function startBuiltinLearn(type) {
    type = type === 'cet6' ? 'cet6' : (type === 'basic' ? 'basic' : 'gk');
    var deck = ZC.ensureBuiltinDeck(type);
    if (!deck) { toast('内置词书创建失败，请重试', 'error'); return; }
    ZC.setActiveDeck(deck.id);
    var queue = ZC.learnQueue(deck.id);
    if (queue.length) {
      newLearnSession(deck.id, queue.slice(0, 20), 'builtin');
    } else {
      var all = U.shuffle(deck.words.map(function (w) { return w.k; })).slice(0, 20);
      if (!all.length) { toast('内置词书为空', 'error'); return; }
      newLearnSession(deck.id, all, 'builtin-relearn');
    }
    ui.learn.builtin = true;
    ui.learn.builtinType = type;
    ui.view = 'learn';
    render();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* ignore */ }
  }

  function learnDone(deck, s) {
    var st = ZC.stats(deck.id);
    var isAllLearned = s.mode === 'alllearned';
    var isBuiltin = s.mode === 'builtin' || s.mode === 'builtin-relearn' || !!s.builtin;
    var builtinType = s.builtinType || deck.builtinType || (String(deck.name).indexOf('六级') !== -1 ? 'cet6' : 'gk');
    var remaining = isBuiltin ? ZC.learnQueue(deck.id).length : 0;
    var answered = s.correct + s.wrong;
    var acc = answered ? Math.round((s.correct / answered) * 100) : 0;
    var title = isAllLearned ? '这个词单已经全部学过一遍' : '这一组学完啦！';
    var bookLabel = builtinType === 'cet6' ? '六级词书' : (builtinType === 'basic' ? '小学初中基础词书' : '高考词书');
    var desc = isAllLearned ? '可以继续复习错词，或者再完整过一遍、直接测试。'
      : (isBuiltin
        ? '本组已记录到' + bookLabel + '进度' + (remaining ? '，还剩 ' + remaining + ' 词，可以继续下一组。' : '，整本书已经学完一遍，可以复习错词或再学一遍。')
        : '答错的词已经自动进入错词本，可以按记忆曲线复习。');
    var buttons = '';
    if (isBuiltin) {
      if (remaining > 0) {
        buttons += '<button class="btn primary" data-act="builtin-learn" data-type="' + builtinType + '">继续下一组（' + Math.min(20, remaining) + ' 词）</button>';
      } else {
        buttons += '<button class="btn primary" data-act="builtin-learn" data-type="' + builtinType + '">再学一遍（20 词）</button>';
      }
      buttons += '<button class="btn ghost" data-act="go" data-view="import">回到词书</button>';
      if (st.wrong) buttons += '<button class="btn danger" data-act="builtin-review" data-type="' + builtinType + '">复习错词 (' + st.wrong + ')</button>';
      buttons += '<button class="btn ghost" data-act="start-quiz">测试本组</button>';
    } else {
      buttons += (st.wrong ? '<button class="btn danger" data-act="go" data-view="review">复习错词 (' + st.wrong + ')</button>' : '') +
        '<button class="btn primary" data-act="start-quiz">开始测试</button>' +
        '<button class="btn ghost" data-act="start-learn-all">再学一遍</button>' +
        '<button class="btn ghost" data-act="go" data-view="import">换一批单词</button>';
    }
    return '<div class="session-wrap"><div class="done-card">' +
      '<div class="done-emoji">' + (isAllLearned ? '🌱' : '🎉') + '</div>' +
      '<h2>' + title + '</h2>' +
      '<p class="muted">' + desc + '</p>' +
      '<div class="done-stats">' +
      '<div class="done-stat"><b>' + (isAllLearned ? st.learned : answered) + '</b><span>' + (isAllLearned ? '已学单词' : '本次答题') + '</span></div>' +
      '<div class="done-stat"><b>' + (isAllLearned ? st.total : s.correct) + '</b><span>' + (isAllLearned ? '词单总词数' : '答对') + '</span></div>' +
      '<div class="done-stat"><b>' + (isAllLearned ? st.wrong : s.wrong) + '</b><span>' + (isAllLearned ? '错词' : '答错') + '</span></div>' +
      (isAllLearned ? '' : '<div class="done-stat"><b>' + acc + '%</b><span>正确率</span></div>') +
      '</div>' +
      '<div class="row" style="justify-content:center">' + buttons + '</div>' +
      '</div></div>';
  }

  function learnEmptyState() {
    return '<div class="empty-state">' +
      '<div class="es-emoji">📚</div>' +
      '<h2>先选一本内置词书开始？</h2>' +
      '<p>可以直接学习内置的高考 3500 词 / 六级词汇，也可以拍照 / 上传自己的单词表导入。</p>' +
      '<div class="row" style="justify-content:center">' +
      '<button class="btn primary" data-act="builtin-learn" data-type="basic">🧒 小学 / 初中基础词</button>' +
      '<button class="btn primary" data-act="builtin-learn" data-type="gk">📘 高考 3500 词</button>' +
      '<button class="btn ok" data-act="builtin-learn" data-type="cet6">🎓 六级词汇</button>' +
      '<button class="btn ghost" data-act="go" data-view="import">📷 拍照 / 上传单词表</button>' +
      '</div></div>';
  }

  /* ------------------------- 听音复习（3500 词表 + 实时语音合成） ------------------------- */
  function audioItems() {
    return (window.ZC_AUDIO && Array.isArray(window.ZC_AUDIO.items)) ? window.ZC_AUDIO.items : [];
  }
  function audioGroups() {
    return (window.ZC_AUDIO && Array.isArray(window.ZC_AUDIO.groups)) ? window.ZC_AUDIO.groups : [];
  }
  function currentAudioGroup() {
    var gs = audioGroups();
    if (!gs.length) return { label: '音频词表', start: 0, end: 0 };
    return gs[Math.min(audioState.group, gs.length - 1)] || gs[0];
  }
  function saveAudioPrefs() {
    try {
      window.localStorage.setItem('zhanci_audio_rate', String(audioState.rate));
      window.localStorage.setItem('zhanci_audio_font', String(audioState.font));
    } catch (e) { /* ignore */ }
  }
  function setAudioRate(rate) {
    rate = Number(rate);
    if (!isFinite(rate)) return;
    audioState.rate = Math.min(2, Math.max(0.25, Math.round(rate * 100) / 100));
    if (audioPlayer) {
      try { audioPlayer.playbackRate = audioState.rate; audioPlayer.preservesPitch = true; } catch (e) { /* ignore */ }
    }
    saveAudioPrefs();
  }
  function setAudioFont(size) {
    audioState.font = Math.min(28, Math.max(13, Math.round(Number(size) || 16)));
    saveAudioPrefs();
  }
  function audioSetGroup(idx) {
    var gs = audioGroups();
    idx = Math.max(0, Math.min(gs.length - 1, Number(idx) || 0));
    stopAudioReview();
    audioState.group = idx;
    audioState.revealed = {};
    render();
  }
  function audioStepGroup(delta) {
    audioSetGroup(audioState.group + delta);
  }
  function audioCancelCurrent() {
    audioState.token++;
    audioState.playing = false;
    if (audioPlayer) {
      try { audioPlayer.onended = null; audioPlayer.onerror = null; audioPlayer.pause(); } catch (e) { /* ignore */ }
      audioPlayer = null;
    }
    try { window.speechSynthesis.cancel(); } catch (e2) { /* ignore */ }
  }
  function stopAudioReview() {
    audioState.queue = [];
    audioState.current = -1;
    audioCancelCurrent();
    audioMarkRows();
  }
  function audioMarkRows() {
    $$('.audio-row').forEach(function (row) {
      var i = Number(row.getAttribute('data-index'));
      var active = i === audioState.current;
      row.classList.toggle('playing', active);
      var btn = row.querySelector('[data-act="audio-play"]');
      if (btn) btn.textContent = active && audioState.playing ? '⏸' : '▶';
    });
  }
  function audioTtsFallback(item, done, token) {
    if (token !== audioState.token) return;
    if (!('speechSynthesis' in window)) {
      toast('当前浏览器不支持语音合成，请换用 Chrome / Edge / Safari 等支持朗读的浏览器', 'error');
      done();
      return;
    }
    try {
      var u = new SpeechSynthesisUtterance(String(item.w || ''));
      u.lang = 'en-US';
      u.rate = Math.min(2, Math.max(0.3, audioState.rate));
      try {
        var vs = window.speechSynthesis.getVoices() || [];
        var en = vs.filter(function (v) { return /^en[-_]/i.test(v.lang || ''); });
        var preferred = en.find(function (v) { return /aria|jenny|natural|samantha|google|zira|david/i.test(v.name || ''); });
        if (preferred || en[0]) u.voice = preferred || en[0];
      } catch (eVoice) { /* ignore */ }
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) {
      setTimeout(done, 1200);
    }
  }
  function audioPlayIndex(absIndex, queue) {
    var all = audioItems();
    var item = all[absIndex];
    if (!item) return;
    audioCancelCurrent();
    audioState.current = absIndex;
    audioState.playing = true;
    audioState.queue = Array.isArray(queue) ? queue.slice() : [];
    var token = audioState.token;
    audioMarkRows();
    var row = document.querySelector('.audio-row[data-index="' + absIndex + '"]');
    if (row && row.scrollIntoView) {
      try { row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* ignore */ }
    }
    var finished = false;
    function done() {
      if (finished) return;
      finished = true;
      if (token !== audioState.token) return;
      if (audioState.queue.length) {
        var next = audioState.queue.shift();
        audioPlayIndex(next, audioState.queue);
      } else {
        audioState.playing = false;
        audioState.current = -1;
        audioMarkRows();
      }
    }
    audioTtsFallback(item, done, token);
  }
  function audioPlayGroup() {
    var g = currentAudioGroup();
    var all = audioItems();
    var start = Math.max(0, g.start);
    var end = Math.min(all.length, g.end);
    if (start >= end) return;
    var queue = [];
    for (var i = start + 1; i < end; i++) queue.push(i);
    audioPlayIndex(start, queue);
  }
  function viewAudio() {
    var all = audioItems();
    if (!all.length) {
      return emptyState('🎧', '音频词表未加载', '请确认 js/audio-data.js 存在且未损坏。', '', '', null);
    }
    var gs = audioGroups();
    if (!gs.length) gs = [{ label: '全部', start: 0, end: all.length }];
    audioState.group = Math.min(audioState.group, gs.length - 1);
    var g = gs[audioState.group];
    var start = Math.max(0, g.start);
    var end = Math.min(all.length, g.end);
    var rows = [];
    for (var i = start; i < end; i++) {
      var it = all[i];
      var hidden = audioState.hideMeaning && !audioState.revealed[i];
      rows.push(
        '<div class="audio-row' + (audioState.current === i ? ' playing' : '') + '" data-index="' + i + '">' +
        '<button class="audio-play" data-act="audio-play" data-i="' + i + '" title="播放读音" aria-label="播放 ' + esc(it.w) + '">' +
        (audioState.current === i && audioState.playing ? '⏸' : '▶') + '</button>' +
        '<div class="audio-main">' +
        '<div class="audio-top"><span class="audio-word">' + esc(it.w) + '</span>' +
        (it.ipa ? '<span class="audio-ipa">' + esc(it.ipa) + '</span>' : '') +
        '</div>' +
        '<div class="audio-cn' + (hidden ? ' audio-hidden' : '') + '"' + (hidden ? ' data-act="audio-reveal" data-i="' + i + '"' : '') + '>' +
        (hidden ? '点击显示释义' : esc(it.cn || '')) + '</div>' +
        '</div></div>'
      );
    }
    var dayOptions = gs.map(function (x, idx) {
      return '<option value="' + idx + '"' + (idx === audioState.group ? ' selected' : '') + '>' + esc(x.label) +
        '（' + (Math.min(all.length, x.end) - Math.max(0, x.start)) + ' 词）</option>';
    }).join('');
    return '<div class="audio-page" style="--audio-word-size:' + audioState.font + 'px;--audio-cn-size:' + (audioState.font - 2.5) + 'px;--audio-ipa-size:' + Math.max(11, audioState.font - 4) + 'px">' +
      '<section class="card audio-hero">' +
      '<div class="audio-hero-main"><div class="audio-kicker">🎧 听音复习 · 高考 3500 词</div>' +
      '<h2>边听边记，先听音再回想</h2>' +
      '<p class="muted">共 ' + all.length + ' 个词条，读音由浏览器语音合成现场生成，不打包音频文件。' +
      '断网也可以听；发音效果取决于设备自带的英文语音。</p></div>' +
      '<div class="audio-actions"><button class="btn primary" data-act="audio-play-group">▶ 播放本组</button>' +
      '<button class="btn ghost" data-act="audio-stop">停止</button>' +
      '<button class="btn ghost" data-act="audio-toggle-meaning">' + (audioState.hideMeaning ? '显示全部释义' : '隐藏释义') + '</button></div>' +
      '<div class="audio-settings">' +
      '<div class="audio-setting"><span>倍速</span>' +
      '<button class="audio-step" data-act="audio-rate-down" title="降低倍速">−</button>' +
      '<input class="audio-rate-input" id="audio-rate-input" type="number" inputmode="decimal" min="0.25" max="2" step="0.05" value="' + audioState.rate + '" aria-label="播放倍速">' +
      '<span class="audio-unit">×</span>' +
      '<button class="audio-step" data-act="audio-rate-up" title="提高倍速">＋</button>' +
      '</div>' +
      '<div class="audio-setting"><span>字号</span>' +
      '<button class="audio-step" data-act="audio-font-down" title="缩小字号">A−</button>' +
      '<span class="audio-font-label" id="audio-font-label">' + audioState.font + 'px</span>' +
      '<button class="audio-step" data-act="audio-font-up" title="放大字号">A＋</button>' +
      '</div>' +
      '</div>' +
      '</section>' +
      '<div class="audio-daybar">' +
      '<button class="btn ghost small" data-act="audio-prev-group">‹ 上一组</button>' +
      '<label class="audio-day-select-wrap">选择天数 ' +
      '<select id="audio-day-select" class="audio-day-select">' + dayOptions + '</select></label>' +
      '<button class="btn ghost small" data-act="audio-next-group">下一组 ›</button>' +
      '<span class="muted audio-day-meta">第 ' + (audioState.group + 1) + ' / ' + gs.length + ' 组</span>' +
      '</div>' +
      '<div class="card audio-list-card">' +
      '<div class="audio-list-head"><div><strong>' + esc(g.label) + '</strong><span class="muted"> · ' + (end - start) + ' 词</span></div>' +
      '<span class="muted">现场语音合成</span></div>' +
      '<div class="audio-list">' + rows.join('') + '</div>' +
      '</div>' +
      '<p class="hint audio-hint">提示：点 ▶ 单独听；「播放本组」会按顺序连播。播放时再次点 ▶ 或「停止」可以打断。</p>' +
      '</div>';
  }

  function viewLearn() {
    var deck = ZC.getActiveDeck();
    if (!deck) return learnEmptyState();
    ensureLearn();
    var s = ui.learn;
    if (!s) return learnEmptyState();
    if (s.done) return learnDone(deck, s);
    if (s.idx >= s.queue.length) { s.done = true; return learnDone(deck, s); }
    if (!s.question) {
      buildLearnQuestion();
      if (!s.question) return learnDone(deck, s);
    }
    var q = s.question;
    var w = q.word;
    var last = s.idx === s.queue.length - 1;
    var hideWord = !!s.hideWord && !s.answered;

    var contextHtml;
    if (w.ex) {
      contextHtml = '<div class="context-box" id="learn-context">' +
        '<div class="context-label">' + (hideWord ? '语境 · 根据句子猜单词，选出正确的词性与释义' : '语境 · 读句子，选出正确的词性与释义') + '</div>' +
        '<div class="context-en">' + (hideWord ? blankSentence(w.ex, w.w) : highlightSentence(w.ex, w.w)) + '</div>' +
        (s.answered && w.exCn ? '<div class="context-cn" id="context-cn"><span class="ctx-label">句子翻译</span>' + esc(w.exCn) + '</div>' : '') +
        '</div>';
    } else {
      contextHtml = '<div class="context-box context-empty">' +
        '<div class="context-label">这个词还没有例句</div>' +
        '<div class="muted">根据词性和释义选出正确选项，也可以补充例句。</div>' +
        '<button class="btn-link" style="margin-top:6px" data-act="edit-word" data-key="' + esc(w.key) + '">✏️ 编辑释义 / 补充例句</button></div>';
    }

    var feedback = '';
    if (s.answered) {
      var ok = s.chosen === q.answerIdx;
      feedback = '<div class="feedback ' + (ok ? 'correct' : 'wrong') + '" id="learn-feedback">' +
        '<div class="fb-title">' + (ok ? '✅ 回答正确' : '❌ 答错了，正确答案已标出') + '</div>' +
        '<div class="fb-line"><span class="fb-label">单词</span><b>' + esc(w.w) + '</b> <span class="muted">' + esc(w.ipa || '') + '</span> ' +
        '<button class="icon-mini" data-act="speak-word" data-text="' + esc(w.w) + '">🔊</button></div>' +
        (w.common ? '<div class="fb-line"><span class="fb-label">常考义</span>' + esc(w.common) + '</div>' : '') +
        (wordFormsText(w) ? '<div class="fb-line"><span class="fb-label">词形</span>' + esc(wordFormsText(w)) + '</div>' : '') +
        collocationsHtml(w) +
        (w.rare ? '<div class="fb-line"><span class="fb-label">生义</span>' + esc(w.rare) + '</div>' : '') +
        confuseRows(q) +
        '<div class="fc-note"><button class="btn-link" data-act="edit-word" data-key="' + esc(w.key) + '">✏️ 编辑释义 / 补充例句</button></div>' +
        '<div class="fb-actions">' +
        '<button class="btn primary" data-act="learn-next">' + (last ? '查看结果' : '下一个') + ' <span class="kbd">Enter</span></button>' +
        '</div></div>';
    }

    var srcThumb = deck.image ? '<div class="source-figure" data-act="zoom-image" title="查看原图">' +
      '<img src="' + deck.image + '" alt="单词来源"><span>📷 来源：' + esc(deck.imageName || deck.name) + '（点击看大图）</span></div>' : '';

    return '<div class="quiz-wrap view">' +
      '<div class="quiz-head">' + progressTrack(s.idx, s.queue.length, '第 ' + (s.idx + 1) + ' / ' + s.queue.length + ' 个') +
      '<span class="quiz-score">答对 <b>' + s.correct + '</b> · 答错 <b>' + s.wrong + '</b></span></div>' +
      '<div class="quiz-card learn-card">' +
      '<div class="fc-top"><span class="fc-tag' + (w.cat === '熟词生义' ? ' rare' : '') + '">' + esc(w.bank ? w.cat : '未收录') + '</span>' +
      '<span class="fc-tools">' +
      (s.answered ? '' : '<button class="btn-link fc-hide-btn" data-act="learn-toggle-word">' + (s.hideWord ? '👁 显示单词' : '🙈 隐藏单词') + '</button>') +
      '<span class="fc-index">#' + (s.idx + 1) + ' / ' + s.queue.length + '</span></span></div>' +
      '<div class="q-word">' + (hideWord ? '<span class="word-hidden">••••</span>' : esc(w.w)) +
      (hideWord ? '' : ' <button class="speak-btn" data-act="speak-word" data-text="' + esc(w.w) + '" title="朗读">🔊</button>') + '</div>' +
      '<div class="q-ipa">' + (hideWord ? '/ — /' : esc(w.ipa || '/ — /')) +
      (!hideWord && w.pos ? ' <span class="pos" style="font-family:var(--font);font-size:12.5px;color:var(--ink-3)">' + esc(w.pos) + '</span>' : '') + '</div>' +
      (hideWord ? '' : wordFormsHtml(w)) +
      contextHtml +
      '<div class="options">' + renderMeaningOptions(q, s, 'learn-answer') + '</div>' +
      feedback +
      '<div class="kbd-hint">快捷键：<span class="kbd">1</span>–<span class="kbd">4</span> 选答案 · <span class="kbd">空格</span> 发音 · <span class="kbd">Enter</span> 下一个</div>' +
      '</div>' +
      srcThumb +
      '</div>';
  }

  function answerLearn(idx) {    var s = ui.learn;
    if (!s || s.answered || !s.question) return;
    var q = s.question;
    if (!q.options[idx]) return;
    s.answered = true;
    s.chosen = idx;
    var ok = !!q.options[idx].correct;
    if (ok) s.correct++; else s.wrong++;
    ZC.rateLearn(s.deckId, q.key, ok ? 2 : 0);
    render();
    setTimeout(function () {
      var el = $('#learn-feedback');
      if (el && el.scrollIntoView) {
        try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* ignore */ }
      }
    }, 50);
  }

  function nextLearn() {
    var s = ui.learn;
    if (!s || !s.answered) return;
    s.idx++;
    s.question = null;
    if (s.idx >= s.queue.length) { s.done = true; render(); return; }
    buildLearnQuestion();
    render();
  }

  /* ------------------------- 测试 ------------------------- */
  function ensureQuiz() {
    var deck = ZC.getActiveDeck();
    if (!deck) { ui.quiz = null; return; }
    if (ui.quiz && ui.quiz.deckId === deck.id) return;
    startQuiz(deck.id, true);
  }

  function startQuiz(deckId, silent) {
    var deck = ZC.getDeck(deckId);
    if (!deck) return;
    var questions = ZC.buildQuiz(deck.id, 20);
    ui.quiz = {
      deckId: deck.id, questions: questions, idx: 0, answered: false, chosen: -1,
      correct: 0, wrongKeys: [], done: false, empty: !questions.length
    };
    if (!silent) { ui.view = 'quiz'; render(); }
  }

  function viewQuiz() {
    var deck = ZC.getActiveDeck();
    if (!deck) return emptyState('📷', '还没有词单', '先导入单词，再来测试。', '去导入', 'go', { view: 'import' });
    ensureQuiz();
    var q = ui.quiz;
    if (!q) return emptyState('✍️', '还没有可测试的单词', '先学习一些单词再来测试吧。', '去学习', 'go', { view: 'learn' });
    if (q.empty) {
      return emptyState('📝', '这个词单还没有可测试的释义', '未收录的单词需要先补充释义，才能出题。', '去学习并补充', 'go', { view: 'learn' });
    }
    if (q.done) return quizResult(deck, q);

    var question = q.questions[q.idx];
    var last = q.idx === q.questions.length - 1;
    var prompt = '<div class="q-word">' + esc(question.word.w) +
      ' <button class="speak-btn" data-act="speak-word" data-text="' + esc(question.word.w) + '" title="朗读">🔊</button></div>' +
      '<div class="q-ipa">' + esc(question.word.ipa || '') + '</div>' +
      '<div class="q-hint">下面 4 个选项都包含「词性 + 释义」，选出正确的那一个（其余 3 个是相近词的意思）</div>';

    var optionsHtml = renderMeaningOptions(question, q, 'quiz-answer');

    var ok = q.answered && q.chosen === question.answerIdx;
    var feedback = q.answered ? '<div class="feedback ' + (ok ? 'correct' : 'wrong') + '">' +
      '<div class="fb-title">' + (ok ? '✅ 回答正确' : '❌ 答错了，正确答案已标出') + '</div>' +
      '<div class="fb-line"><span class="fb-label">单词</span><b>' + esc(question.word.w) + '</b> <span class="muted">' + esc(question.word.ipa || '') + '</span> ' +
      '<button class="icon-mini" data-act="speak-word" data-text="' + esc(question.word.w) + '">🔊</button></div>' +
      (question.word.common ? '<div class="fb-line"><span class="fb-label">常考义</span>' + esc(question.word.common) + '</div>' : '') +
      (question.word.rare ? '<div class="fb-line"><span class="fb-label">生义</span>' + esc(question.word.rare) + '</div>' : '') +
      (question.word.ex ? '<div class="fb-line muted">' + esc(question.word.ex) + (question.word.exCn ? '（' + esc(question.word.exCn) + '）' : '') + '</div>' : '') +
      confuseRows(question) +
      '<div class="fb-actions"><button class="btn primary" data-act="quiz-next">' + (last ? '查看结果' : '下一题') + ' <span class="kbd">Enter</span></button></div>' +
      '</div>' : '';

    return '<div class="quiz-wrap view">' +
      '<div class="quiz-head">' + progressTrack(q.idx, q.questions.length, '第 ' + (q.idx + 1) + ' / ' + q.questions.length + ' 题') +
      '<span class="quiz-score">正确 <b>' + q.correct + '</b> 题</span></div>' +
      '<div class="quiz-card">' +
      '<span class="q-type">看单词 · 选词性与释义</span>' +
      '<div class="q-prompt">' + prompt + '</div>' +
      '<div class="options">' + optionsHtml + '</div>' +
      feedback +
      '<div class="kbd-hint">快捷键：<span class="kbd">1</span>–<span class="kbd">4</span> 选答案 · <span class="kbd">Enter</span> 下一题</div>' +
      '</div></div>';
  }

  function answerQuiz(idx) {
    var q = ui.quiz;
    if (!q || q.answered) return;
    var question = q.questions[q.idx];
    if (!question || !question.options[idx]) return;
    q.answered = true;
    q.chosen = idx;
    var ok = !!question.options[idx].correct;
    ZC.recordQuiz(q.deckId, question.key, ok);
    if (ok) q.correct++;
    else q.wrongKeys.push(question.key);
    render();
  }

  function nextQuiz() {
    var q = ui.quiz;
    if (!q || !q.answered) return;
    q.idx++;
    q.answered = false;
    q.chosen = -1;
    if (q.idx >= q.questions.length) q.done = true;
    render();
  }

  function quizResult(deck, q) {
    var rate = q.questions.length ? Math.round((q.correct / q.questions.length) * 100) : 0;
    var wrongWords = q.wrongKeys.map(function (k) { return ZC.getWord(deck.id, k); }).filter(Boolean);
    var emoji = rate >= 90 ? '🏆' : rate >= 70 ? '💪' : rate >= 50 ? '🌱' : '📖';
    return '<div class="quiz-wrap view"><div class="done-card">' +
      '<div class="done-emoji">' + emoji + '</div>' +
      '<h2>测试完成</h2>' +
      '<p class="muted">共 ' + q.questions.length + ' 题' + (q.wrongKeys.length ? '，答错的单词已加入错词本' : '，全部答对，太棒了！') + '</p>' +
      '<div class="done-stats">' +
      '<div class="done-stat"><b>' + q.correct + '</b><span>答对</span></div>' +
      '<div class="done-stat"><b>' + q.wrongKeys.length + '</b><span>答错</span></div>' +
      '<div class="done-stat"><b>' + rate + '%</b><span>正确率</span></div>' +
      '</div>' +
      (wrongWords.length ? '<div class="hint" style="margin-bottom:18px;color:var(--ink-2)">错词：' +
        wrongWords.map(function (w) { return '<span class="chip unknown small">' + esc(w.w) + '</span>'; }).join(' ') + '</div>' : '') +
      '<div class="row" style="justify-content:center">' +
      (q.wrongKeys.length ? '<button class="btn danger" data-act="go" data-view="review">去复习错词</button>' : '') +
      '<button class="btn primary" data-act="start-quiz">再来一组</button>' +
      '<button class="btn ghost" data-act="go" data-view="learn">继续学习</button>' +
      '</div></div></div>';
  }

  /* ------------------------- 错词复习 ------------------------- */
  function startReview(mode) {
    var deck = ZC.getActiveDeck();
    if (!deck) { toast('还没有词单'); return; }
    var queue = mode === 'all' ? ZC.reviewAll(deck.id) : ZC.reviewDue(deck.id);
    if (!queue.length) {
      toast(mode === 'all' ? '错词本是空的～' : '当前没有到期的错词，稍后再来吧', 'ok');
      return;
    }
    ui.reviewSession = { deckId: deck.id, queue: queue, idx: 0, revealed: false, remembered: 0, forgot: 0, total: queue.length, mode: mode };
    render();
  }

  function viewReview() {
    var deck = ZC.getActiveDeck();
    if (!deck) return emptyState('🔁', '还没有词单', '先导入并学习一些单词，答错的词会出现在这里。', '去导入', 'go', { view: 'import' });

    if (ui.reviewSession) {
      if (ui.reviewSession.deckId !== deck.id) ui.reviewSession = null;
      else return reviewSessionView(deck, ui.reviewSession);
    }

    var due = ZC.reviewDue(deck.id);
    var all = ZC.reviewAll(deck.id);
    var st = ZC.stats(deck.id);
    var rows = all.map(function (key) {
      var w = ZC.getWord(deck.id, key);
      if (!w) return '';
      var p = ZC.progress(deck.id, key) || { wrong: 0, level: 0, dueAt: 0 };
      var isDue = p.dueAt <= Date.now();
      var dots = '';
      for (var i = 0; i < 5; i++) dots += '<i class="' + (i < p.level ? 'on' : '') + '"></i>';
      return '<div class="wrong-row' + (p.level >= 4 ? ' mastered' : '') + '">' +
        '<div class="wr-main">' +
        '<div class="wr-word">' + esc(w.w) + (w.ipa ? '<span class="wr-ipa">' + esc(w.ipa) + '</span>' : '') +
        (w.cat === '熟词生义' ? '<span class="chip-tag" style="font-size:10px">生义</span>' : '') + '</div>' +
        '<div class="wr-mean">' + esc(w.common || '（暂无释义，可编辑补充）') + '</div>' +
        '</div>' +
        '<div class="wr-meta">' +
        '<span class="wr-wrong">错 ' + p.wrong + ' 次</span>' +
        '<span class="level-dots" title="复习等级">' + dots + '</span>' +
        '<span class="wr-due' + (isDue ? ' due' : '') + '">' + esc(p.dueAt ? ZC.util.dueLabel(p.dueAt) : '待复习') + '</span>' +
        '</div>' +
        '<div class="wr-actions">' +
        '<button class="btn small ' + (isDue ? 'danger' : 'ghost') + '" data-act="review-one" data-key="' + esc(key) + '">复习</button>' +
        '<button class="icon-mini" data-act="edit-word" data-key="' + esc(key) + '" title="编辑释义">✏️</button>' +
        '<button class="icon-mini" data-act="remove-wrong" data-key="' + esc(key) + '" title="移出错词本">✕</button>' +
        '</div></div>';
    }).join('');

    return '<div class="view">' +
      '<div class="review-hero">' +
      '<div class="big-num">' + due.length + '</div>' +
      '<div class="rh-text"><b>' + (due.length ? '个错词现在就可以复习' : '暂时没有到期的错词') + '</b>' +
      '<span>错词本共 ' + all.length + ' 个 · 已掌握 ' + st.mastered + ' 个 · 答对后按 1 → 2 → 4 → 7 → 15 天间隔复习</span></div>' +
      '<div class="rh-actions">' +
      '<button class="btn primary" data-act="start-review" data-mode="due"' + (due.length ? '' : ' disabled') + '>开始今日复习' + (due.length ? '（' + due.length + '）' : '') + '</button>' +
      (all.length ? '<button class="btn ghost" data-act="start-review" data-mode="all">复习全部错词</button>' : '') +
      '<button class="btn ghost" data-act="go" data-view="quiz">去测试</button>' +
      '</div></div>' +
      '<div class="srs-legend"><span class="dot due"></span> 待复习 <span class="dot on"></span> 记忆等级 <span class="dot"></span> 未巩固' +
      '<span style="margin-left:auto">答对一次升一级；答错回到今天重新开始</span></div>' +
      (all.length ? '<div class="wrong-list">' + rows + '</div>' :
        emptyState('🌿', '错词本是空的', '去学习或测试吧，答错的单词会自动收进这里，并按记忆曲线提醒你复习。', '去学习', 'go', { view: 'learn' })) +
      '</div>';
  }

  function reviewSessionView(deck, s) {
    if (s.done) {
      return '<div class="session-wrap view"><div class="done-card">' +
        '<div class="done-emoji">💪</div>' +
        '<h2>复习完成</h2>' +
        '<p class="muted">记住的单词会按间隔再次提醒，没记住的会在今天继续出现。</p>' +
        '<div class="done-stats">' +
        '<div class="done-stat"><b>' + s.total + '</b><span>复习单词</span></div>' +
        '<div class="done-stat"><b>' + s.remembered + '</b><span>记住了</span></div>' +
        '<div class="done-stat"><b>' + s.forgot + '</b><span>还没记住</span></div>' +
        '</div><div class="row" style="justify-content:center">' +
        '<button class="btn primary" data-act="go" data-view="review">回到错词本</button>' +
        '<button class="btn ghost" data-act="start-quiz">去测试</button>' +
        '<button class="btn ghost" data-act="go" data-view="learn">继续学习</button>' +
        '</div></div></div>';
    }
    var key = s.queue[s.idx];
    var w = ZC.getWord(deck.id, key);
    if (!w) { s.idx++; if (s.idx >= s.queue.length) { s.done = true; return reviewSessionView(deck, s); } return reviewSessionView(deck, s); }
    var p = ZC.progress(deck.id, key) || { level: 0 };
    var nextInterval = ZC.INTERVALS[Math.min(ZC.INTERVALS.length - 1, (p.level || 0) + 1)];

    var body = s.revealed
      ? '<div class="fc-body">' +
        '<div class="meaning-box common"><span class="meaning-label">高考常考义</span><div class="meaning-text">' + esc(w.common || '（暂无释义，请编辑补充）') + '</div></div>' +
        collocationsHtml(w) +
        (w.rare ? '<div class="meaning-box rare"><span class="meaning-label">生义 · 熟词生义</span><div class="meaning-text">' + esc(w.rare) + '</div></div>' : '') +
        (w.ex ? '<div class="example-box"><div class="ex-en">' + esc(w.ex) + '</div>' + (w.exCn ? '<div class="ex-cn">' + esc(w.exCn) + '</div>' : '') + '</div>' : '') +
        '</div>'
      : '<div class="fc-body"><div class="fc-placeholder"><div class="ph-ico">🧠</div><div>这个词之前答错过，再想一次</div>' +
        '<div class="muted">回忆它一共有哪几个意思</div></div></div>';

    var actions = s.revealed
      ? '<div class="fc-actions">' +
        '<button class="btn danger" data-act="review-rate" data-ok="0">没想起来</button>' +
        '<button class="btn ok" data-act="review-rate" data-ok="1">记住了</button></div>'
      : '<div class="fc-actions"><button class="btn primary big" data-act="review-reveal">显示释义 <span class="kbd">Enter</span></button></div>';

    return '<div class="session-wrap view">' +
      '<div class="session-head">' + progressTrack(s.idx, s.queue.length, '复习 ' + (s.idx + 1) + ' / ' + s.queue.length) +
      '<span class="session-title">🔁 错词复习</span>' +
      '<button class="btn small ghost" data-act="exit-review">退出</button></div>' +
      '<div class="flashcard">' +
      '<div class="fc-top"><span class="fc-tag rare">错 ' + ((p.wrong) || 0) + ' 次</span>' +
      '<span class="fc-index">记忆等级 ' + (p.level || 0) + ' / 5</span></div>' +
      '<div class="fc-word">' + esc(w.w) + '</div>' +
      '<div class="fc-ipa">' + esc(w.ipa || '/ — /') +
      ' <button class="speak-btn" data-act="speak-word" title="朗读">🔊</button>' +
      (w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : '') + '</div>' +
      wordFormsHtml(w, 'fc-forms') +
      body + actions +
      '<div class="kbd-hint">快捷键：<span class="kbd">空格</span> 发音 · <span class="kbd">Enter</span> 显示释义 · <span class="kbd">1</span> 没想起来 · <span class="kbd">2</span> 记住了' +
      (s.revealed ? ' · 记住后 ' + nextInterval + ' 天后再复习' : '') + '</div>' +
      '</div></div>';
  }

  function rateReview(ok) {
    var s = ui.reviewSession;
    if (!s || s.done) return;
    var key = s.queue[s.idx];
    ZC.rateReview(s.deckId, key, ok);
    if (ok) { s.remembered++; toast('记住了，' + ZC.INTERVALS[Math.min(ZC.INTERVALS.length - 1, (ZC.progress(s.deckId, key) || {}).level || 1)] + ' 天后再复习', 'ok'); }
    else { s.forgot++; toast('没关系，这个词今天晚些时候还会再出现'); }
    s.idx++;
    s.revealed = false;
    if (s.idx >= s.queue.length) s.done = true;
    render();
  }

  /* ------------------------- 我的 / 进度 ------------------------- */
  function viewStats() {
    var deck = ZC.getActiveDeck();
    var st = deck ? ZC.stats(deck.id) : { total: 0, learned: 0, mastered: 0, wrong: 0, due: 0 };
    var act = ZC.activityStats();
    var streak = ZC.streak();
    var days = ZC.recentDays(14);
    var max = Math.max.apply(null, days.map(function (d) { return d.total; }).concat([1]));
    var todayAcc = act.today.quiz ? Math.round((act.today.correct / act.today.quiz) * 100) : null;
    var totalAcc = act.total.quiz ? Math.round((act.total.correct / act.total.quiz) * 100) : null;
    var today = new Date();
    var todayKey = ZC.util.todayKey();

    var bars = days.map(function (d) {
      var h = Math.max(3, Math.round((d.total / max) * 92));
      return '<div class="bar-col" title="' + d.label + '：学习 ' + d.learned + ' · 复习 ' + d.reviewed + ' · 测试 ' + d.quiz + '">' +
        '<span class="bar-num">' + (d.total || '') + '</span>' +
        '<div class="bar' + (d.key === todayKey ? ' today' : '') + (d.total ? '' : ' empty') + '" style="height:' + h + 'px"></div>' +
        '<span class="bar-day">' + d.label + '</span></div>';
    }).join('');

    var decks = ZC.getDecks();
    var deckRows = decks.length ? decks.map(function (d) {
      var current = deck && deck.id === d.id;
      var pct = deckProgressPct(d);
      return '<div class="deck-item' + (current ? ' current' : '') + '">' +
        '<div class="deck-ico">' + deckIcon() + '</div>' +
        '<div class="deck-main">' +
        '<div class="deck-name">' + esc(d.name) + (current ? ' <span class="muted">· 当前</span>' : '') + '</div>' +
        '<div class="deck-sub">' + esc(deckSubStats(d)) + ' · 进度 ' + pct + '%</div>' +
        '<div class="mini-track"><div class="mini-fill" style="width:' + pct + '%"></div></div>' +
        '</div><div class="deck-actions">' +
        '<button class="btn small ok" data-act="switch-and-learn" data-id="' + esc(d.id) + '">' + (current ? '学习' : '切换') + '</button>' +
        '<button class="icon-mini" data-act="delete-deck" data-id="' + esc(d.id) + '" title="删除词单">🗑️</button>' +
        '</div></div>';
    }).join('') : '<p class="hint">还没有词单，去「导入」上传一张单词表吧。</p>';

    var settings = ZC.settings();
    var backendText = '浏览器内置离线识词（Tesseract.js）';

    return '<div class="view">' +
      '<div class="stat-grid">' +
      statCard('当前词单', deck ? st.total : 0, '词', '') +
      statCard('已学', st.learned, '词', 'green') +
      statCard('已掌握', st.mastered, '词', 'green') +
      statCard('错词', st.wrong, '个', 'red') +
      statCard('待复习', st.due, '个', 'amber') +
      statCard('连续打卡', streak, '天', 'blue') +
      statCard('今日学习', act.today.learned + act.today.reviewed, '次', '') +
      statCard('累计正确率', totalAcc == null ? '—' : totalAcc, totalAcc == null ? '' : '%', 'blue') +
      '</div>' +

      '<div class="dash-grid">' +
      '<div class="panel">' +
      '<h2>学习趋势 <span class="muted">最近 14 天</span></h2>' +
      '<div class="bars">' + bars + '</div>' +
      '<p class="hint">每根柱子 = 当天学习 + 复习 + 测试次数；今天为橙色。' +
      (todayAcc != null ? ' 今日测试正确率 ' + todayAcc + '%。' : '') + '</p>' +
      '</div>' +

      '<div class="panel">' +
      '<h2>今日概览</h2>' +
      '<div class="stack">' +
      '<div class="setting-row"><div class="sr-label"><b>今天学了 ' + act.today.learned + ' 个单词</b><span>复习 ' + act.today.reviewed + ' 次 · 测试 ' + act.today.quiz + ' 题</span></div>' +
      '<button class="btn small primary" data-act="go" data-view="learn">继续学习</button></div>' +
      '<div class="setting-row"><div class="sr-label"><b>错词本：' + (deck ? ZC.wrongWords(deck.id).length : 0) + ' 个</b><span>到期待复习 ' + st.due + ' 个</span></div>' +
      '<button class="btn small danger" data-act="go" data-view="review">去复习</button></div>' +
      '<div class="setting-row"><div class="sr-label"><b>累计学习 ' + (act.total.learned + act.total.reviewed) + ' 次</b><span>测试 ' + act.total.quiz + ' 题 · 答对 ' + act.total.correct + ' 题</span></div></div>' +
      '</div></div>' +
      '</div>' +

      '<div class="panel" style="margin-top:18px">' +
      '<h2>我的词单 <span class="muted">共 ' + decks.length + ' 个</span></h2>' +
      '<div class="deck-progress-list">' + deckRows + '</div>' +
      '</div>' +

      '<div class="dash-grid" style="margin-top:18px">' +
      '<div class="panel">' +
      '<h2>设置</h2>' +
      '<div class="settings-list">' +
      '<div class="setting-row"><div class="sr-label"><b>自动发音</b><span>打开单词卡时自动朗读</span></div>' +
      '<label class="switch"><input type="checkbox" id="auto-speak"' + (settings.autoSpeak ? ' checked' : '') + '> 开启</label></div>' +
      '<div class="setting-row"><div class="sr-label"><b>朗读语速</b><span>系统语音合成（英语）</span></div>' +
      '<div class="range-wrap"><input type="range" id="rate-range" min="0.55" max="1.25" step="0.05" value="' + settings.rate + '">' +
      '<span id="rate-label">' + settings.rate.toFixed(2) + '×</span>' +
      '<button class="btn small ghost" data-act="speak-text" data-text="address appreciate vocabulary">试听</button></div></div>' +
      '<div class="setting-row"><div class="sr-label"><b>识词方式</b><span>' + esc(backendText) + '</span></div>' +
      '<div class="row"><button class="btn small primary" data-act="pick-image">上传图片识词</button></div></div>' +
      '<div class="setting-row"><div class="sr-label"><b>内置词库</b><span>' + ZC.bank.length + ' 词 · 高考核心 3500+ · 精讲词条 348</span></div>' +
      '<button class="btn small ghost" data-act="go" data-view="import">去看看</button></div>' +
      '</div></div>' +

      '<div class="panel">' +
      '<h2>数据管理</h2>' +
      '<div class="settings-list">' +
      '<div class="setting-row"><div class="sr-label"><b>备份学习进度</b><span>导出为 JSON 文件，换设备可导入</span></div>' +
      '<div class="row"><button class="btn small" data-act="export-data">导出全部数据</button>' +
      '<button class="btn small ghost" data-act="import-data-trigger">导入备份</button></div></div>' +
      '<input type="file" id="import-data-input" accept=".json,application/json" style="display:none">' +
      '<div class="setting-row"><div class="sr-label"><b>清空当前词单进度</b><span>保留词单和单词，只重置学习记录</span></div>' +
      '<button class="btn small warn" data-act="reset-deck-progress"' + (deck ? '' : ' disabled') + '>重置进度</button></div>' +
      '<div class="setting-row"><div class="sr-label"><b>清空所有数据</b><span>删除全部词单、错词和学习进度</span></div>' +
      '<button class="btn small danger" data-act="reset-all">全部清空</button></div>' +
      '<p class="hint">所有数据仅保存在本机浏览器（localStorage）中，不会上传到任何服务器。清理浏览器数据前请先导出备份。</p>' +
      '</div></div>' +
      '</div>' +

      '<p class="hint" style="text-align:center;margin-top:24px">斩词 · 本地离线版 · 数据保存在本机</p>' +
      '</div>';
  }

  function statCard(label, value, unit, tone) {
    return '<div class="stat-card ' + (tone || '') + '"><div class="sc-label">' + esc(label) + '</div>' +
      '<div class="sc-value">' + esc(String(value)) + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div></div>';
  }

  /* ------------------------- 弹窗 ------------------------- */
  function openModal(innerHtml, opts) {
    ui.modal = opts || { type: 'plain' };
    document.body.classList.add('modal-open');
    var root = $('#modal-root');
    root.innerHTML = '<div class="modal-mask">' + innerHtml + '</div>';
  }
  function closeModal() {
    stopCameraStream();
    ui.camera = null;
    ui.modal = null;
    document.body.classList.remove('modal-open');
    $('#modal-root').innerHTML = '';
  }

  function openEditWord(key) {
    var deck = ZC.getActiveDeck();
    if (!deck) return;
    var w = ZC.getWord(deck.id, key);
    if (!w) return;
    openModal('<div class="modal">' +
      '<div class="modal-head"><h3>编辑释义 · <span style="color:var(--primary-ink)">' + esc(w.w) + '</span></h3>' +
      '<button class="close" data-act="close-modal">✕</button></div>' +
      '<p class="hint" style="margin-top:-8px;margin-bottom:14px">' +
      (w.bank ? '词库已收录，这里的修改只影响当前词单。' : '这个词未收录，补充释义后就能正常出题和复习。') + '</p>' +
      '<label class="field"><span>音标</span><input type="text" id="edit-ipa" value="' + esc(w.ipa) + '" placeholder="/.../"></label>' +
      '<label class="field"><span>词性</span><input type="text" id="edit-pos" value="' + esc(w.pos) + '" placeholder="v. / n. / adj."></label>' +
      '<label class="field"><span>高考常考义（必填）</span><textarea id="edit-common" rows="2" placeholder="v. 向…讲话；称呼；设法解决">' + esc(w.common) + '</textarea></label>' +
      '<label class="field"><span>生义 / 熟词生义</span><textarea id="edit-rare" rows="2" placeholder="v. 处理，解决（address the issue）">' + esc(w.rare) + '</textarea></label>' +
      '<label class="field"><span>英文例句</span><input type="text" id="edit-ex" value="' + esc(w.ex) + '"></label>' +
      '<label class="field"><span>例句翻译</span><input type="text" id="edit-excn" value="' + esc(w.exCn) + '"></label>' +
      '<div class="modal-actions"><button class="btn ghost" data-act="close-modal">取消</button>' +
      '<button class="btn primary" data-act="save-edit">保存释义</button></div>' +
      '</div>', { type: 'edit', deckId: deck.id, key: key });
    setTimeout(function () { var el = $('#edit-common'); if (el) el.focus(); }, 40);
  }

  function saveEdit() {
    var m = ui.modal;
    if (!m || m.type !== 'edit') return;
    var patch = {
      ipa: ($('#edit-ipa') || {}).value || '',
      pos: ($('#edit-pos') || {}).value || '',
      common: ($('#edit-common') || {}).value || '',
      rare: ($('#edit-rare') || {}).value || '',
      ex: ($('#edit-ex') || {}).value || '',
      exCn: ($('#edit-excn') || {}).value || ''
    };
    if (!patch.common.trim()) { toast('「高考常考义」不能为空', 'error'); return; }
    ZC.editWord(m.deckId, m.key, patch);
    closeModal();
    toast('释义已保存', 'ok');
    render();
  }

  function openAddWord() {
    openModal('<div class="modal">' +
      '<div class="modal-head"><h3>手动添加单词</h3><button class="close" data-act="close-modal">✕</button></div>' +
      '<label class="field"><span>输入英文单词（可一次输入多个，用空格或逗号分隔）</span>' +
      '<textarea id="add-word-input" rows="3" placeholder="例如：navigation, tide, occasionally"></textarea></label>' +
      '<p class="hint">词库里有的单词会自动带出音标和释义；没有的会标为「未收录」，可在学习时编辑补充。</p>' +
      '<div class="modal-actions"><button class="btn ghost" data-act="close-modal">取消</button>' +
      '<button class="btn primary" data-act="add-word-confirm">添加</button></div>' +
      '</div>', { type: 'add' });
    setTimeout(function () { var el = $('#add-word-input'); if (el) el.focus(); }, 40);
  }

  function addWordsConfirm() {
    var el = $('#add-word-input');
    var text = el ? el.value : '';
    var items = ZC.buildImportList(text);
    if (!items.length) { toast('没有识别到英文单词', 'error'); return; }
    var added = 0;
    items.forEach(function (it) {
      var exists = ui.importWords.find(function (x) { return x.key === it.key; });
      if (exists) { exists.selected = true; }
      else { ui.importWords.push(Object.assign({}, it, { selected: true })); }
      added++;
    });
    if (items.some(function (x) { return !x.bank; })) ui.showUnknown = true;
    closeModal();
    toast('已添加 ' + added + ' 个单词', 'ok');
    render();
  }

  function openConfirm(title, text, okText, onConfirm) {
    openModal('<div class="modal">' +
      '<div class="modal-head"><h3>' + esc(title) + '</h3><button class="close" data-act="close-modal">✕</button></div>' +
      '<p style="color:var(--ink-2);font-size:14px;line-height:1.8">' + text + '</p>' +
      '<div class="modal-actions"><button class="btn ghost" data-act="close-modal">取消</button>' +
      '<button class="btn danger" data-act="confirm-ok">' + esc(okText || '确定') + '</button></div>' +
      '</div>', { type: 'confirm', onConfirm: onConfirm });
  }

  function openImageModal(src, name) {
    openModal('<div class="modal wide">' +
      '<div class="modal-head"><h3>' + esc(name || '单词来源图片') + '</h3><button class="close" data-act="close-modal">✕</button></div>' +
      '<img class="modal-img" src="' + src + '" alt="单词来源图片"></div>', { type: 'image' });
  }

  /* ------------------------- 拍照识词（浏览器摄像头） ------------------------- */
  function cameraModalHtml() {
    return '<div class="modal camera-modal">' +
      '<div class="modal-head"><h3>📸 拍照识词</h3><button class="close" data-act="close-modal">✕</button></div>' +
      '<p class="hint" style="margin-top:-6px;margin-bottom:10px">把单词表放平、光线充足、尽量正对镜头，并让单词区域填满取景框；避免反光和手指遮挡。拍完会自动尝试多角度 + 单词列裁切识别。</p>' +
      '<div class="camera-stage" id="camera-stage">' +
      '<video id="camera-video" playsinline muted autoplay></video>' +
      '<div class="camera-guide"><span>把单词表放在框内</span></div>' +
      '<div class="camera-loading" id="camera-loading"><span class="spinner"></span><span>正在打开摄像头…</span></div>' +
      '</div>' +
      '<div class="camera-actions">' +
      '<button class="btn ghost" id="btn-camera-switch" data-act="camera-switch" hidden>🔄 切换镜头</button>' +
      '<button class="btn ghost" data-act="camera-pick-file">🖼️ 从相册选择</button>' +
      '<button class="btn primary" id="btn-camera-shoot" data-act="camera-shoot" disabled>📸 拍照</button>' +
      '</div>' +
      '<p class="hint">手机首次使用会请求摄像头权限，请点「允许」；电脑需要已连接摄像头。识别不理想时，可以靠近一点、让单词表填满取景框重拍，或点「从相册选择」上传更清晰的照片。</p>' +
      '</div>';
  }

  function fallbackToFileUpload() {
    closeModal();
    if (ui.view !== 'import') go('import');
    setTimeout(function () {
      var input = $('#file-input');
      if (input) input.click();
    }, 120);
  }

  function cameraErrorMessage(err) {
    var name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return '摄像头权限被拒绝了。请在浏览器地址栏的权限设置里允许使用摄像头，然后重试。';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
      return '没有找到可用的摄像头。电脑请确认已连接摄像头；也可以改用上传图片。';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
      return '摄像头被其他程序占用了，请关闭正在使用摄像头的应用后重试。';
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return '当前页面不是 HTTPS/localhost 环境，浏览器不允许调用摄像头。请使用本地启动器（http://127.0.0.1:8000）或部署到 GitHub Pages。';
    }
    return '无法打开摄像头' + (err && err.message ? '（' + err.message + '）' : '') + '，可以改用上传图片。';
  }

  function showCameraLoading(show, text) {
    var el = $('#camera-loading');
    if (!el) return;
    el.style.display = show ? 'flex' : 'none';
    if (show && text) {
      var label = el.querySelector('span:last-child');
      if (label) label.textContent = text;
    }
  }

  function showCameraError(err) {
    var stage = $('#camera-stage');
    if (!stage) return;
    showCameraLoading(false);
    var old = stage.querySelector('.camera-error-msg');
    if (old) old.remove();
    var box = document.createElement('div');
    box.className = 'camera-error-msg';
    box.innerHTML = '<div>😕 ' + esc(cameraErrorMessage(err)) + '</div>' +
      '<div class="row" style="justify-content:center;margin-top:4px">' +
      '<button class="btn primary small" data-act="camera-fallback">改用上传图片</button>' +
      '<button class="btn ghost small" data-act="camera-retry">重试</button>' +
      '</div>';
    stage.appendChild(box);
    var shoot = $('#btn-camera-shoot');
    if (shoot) shoot.disabled = true;
    var sw = $('#btn-camera-switch');
    if (sw) sw.hidden = true;
  }

  function stopCameraStream() {
    if (ui.camera && ui.camera.stream) {
      try { ui.camera.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
      ui.camera.stream = null;
    }
    var video = $('#camera-video');
    if (video) {
      try { video.pause(); } catch (e) { /* ignore */ }
      video.srcObject = null;
    }
  }

  async function startCamera(mode) {
    if (!ui.camera) return;
    var stage = $('#camera-stage');
    if (stage) {
      var old = stage.querySelector('.camera-error-msg');
      if (old) old.remove();
    }
    showCameraLoading(true, '正在打开摄像头…');
    var shoot = $('#btn-camera-shoot');
    if (shoot) shoot.disabled = true;
    stopCameraStream();
    var constraints;
    if (mode && typeof mode === 'object' && mode.deviceId) {
      constraints = { audio: false, video: { deviceId: { exact: mode.deviceId }, width: { ideal: 3840 }, height: { ideal: 2160 } } };
    } else {
      constraints = { audio: false, video: { facingMode: { ideal: mode || 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } };
    }
    var stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (e1) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch (e2) {
        if (ui.camera) showCameraError(e2);
        return;
      }
    }
    if (!ui.camera) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      return;
    }
    ui.camera.stream = stream;
    var video = $('#camera-video');
    if (!video) { stopCameraStream(); return; }
    video.srcObject = stream;
    video.muted = true;
    try { await video.play(); } catch (e) { /* ignore */ }
    try {
      var track0 = stream.getVideoTracks()[0];
      if (track0 && track0.getCapabilities) {
        var caps = track0.getCapabilities();
        if (caps.focusMode && caps.focusMode.indexOf('continuous') !== -1) {
          try { await track0.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (eF) { /* ignore */ }
        }
        if (caps.exposureMode && caps.exposureMode.indexOf('continuous') !== -1) {
          try { await track0.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }); } catch (eE) { /* ignore */ }
        }
      }
      if (window.ImageCapture && track0) {
        try { ui.camera.imageCapture = new ImageCapture(track0); } catch (eI) { ui.camera.imageCapture = null; }
      }
    } catch (eT) { /* ignore */ }
    for (var i = 0; i < 25 && !video.videoWidth; i++) {
      await new Promise(function (r) { setTimeout(r, 100); });
    }
    if (!ui.camera) return;
    if (!video.videoWidth) {
      showCameraError({ name: 'NotReadableError', message: '摄像头没有画面' });
      return;
    }
    showCameraLoading(false);
    if (shoot) shoot.disabled = false;
    try {
      var all = await navigator.mediaDevices.enumerateDevices();
      var cams = all.filter(function (d) { return d.kind === 'videoinput'; });
      ui.camera.devices = cams;
      var track = stream.getVideoTracks()[0];
      var settings = (track && track.getSettings) ? track.getSettings() : {};
      ui.camera.facing = settings.facingMode || (typeof mode === 'string' ? mode : ui.camera.facing);
      ui.camera.activeDeviceId = settings.deviceId || '';
      ui.camera.canSwitch = cams.length > 1;
      var sw = $('#btn-camera-switch');
      if (sw) sw.hidden = !ui.camera.canSwitch;
    } catch (e) { /* ignore */ }
  }

  async function switchCamera() {
    if (!ui.camera) return;
    var cams = ui.camera.devices || [];
    if (cams.length > 1) {
      var idx = -1;
      for (var i = 0; i < cams.length; i++) {
        if (cams[i].deviceId === ui.camera.activeDeviceId) { idx = i; break; }
      }
      idx = (idx + 1) % cams.length;
      await startCamera({ deviceId: cams[idx].deviceId });
    } else {
      ui.camera.facing = ui.camera.facing === 'user' ? 'environment' : 'user';
      await startCamera(ui.camera.facing);
    }
  }

  function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('当前环境不支持浏览器摄像头，已改为上传图片', 'error');
      fallbackToFileUpload();
      return;
    }
    ui.camera = { stream: null, devices: [], activeDeviceId: '', facing: 'environment', canSwitch: false, imageCapture: null };
    openModal(cameraModalHtml(), { type: 'camera' });
    startCamera('environment');
  }

  function captureCamera() {
    var camera = ui.camera;
    var video = $('#camera-video');
    if (!camera || !video || !video.videoWidth || !video.videoHeight) {
      toast('摄像头还没准备好，请稍等一下再拍', 'error');
      return;
    }
    var stage = $('#camera-stage');
    if (stage) {
      stage.classList.add('flash');
      setTimeout(function () { stage.classList.remove('flash'); }, 400);
    }
    var now = new Date();
    var name = '拍照识词 ' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' +
      String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    function finish(blob) {
      if (!blob) { toast('拍照失败，请重试', 'error'); return; }
      var file;
      try {
        file = new File([blob], 'camera-' + Date.now() + '.jpg', { type: blob.type || 'image/jpeg' });
      } catch (e) {
        file = blob;
        try { Object.defineProperty(file, 'name', { value: 'camera-' + Date.now() + '.jpg' }); } catch (e2) { /* ignore */ }
      }
      closeModal();
      handleFile(file, { name: name });
    }
    // 手机浏览器优先用 ImageCapture 拍原始高分辨率照片；不支持时退回视频帧
    if (camera.imageCapture && typeof camera.imageCapture.takePhoto === 'function') {
      camera.imageCapture.takePhoto().then(finish).catch(function () { captureFromVideo(); });
      return;
    }
    captureFromVideo();

    function captureFromVideo() {
      var vw = video.videoWidth;
      var vh = video.videoHeight;
      var scale = Math.min(1, 3000 / Math.max(vw, vh));
      var w = Math.round(vw * scale);
      var h = Math.round(vh * scale);
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      try {
        ctx.drawImage(video, 0, 0, w, h);
      } catch (e) {
        toast('拍照失败，请重试', 'error');
        return;
      }
      canvas.toBlob(finish, 'image/jpeg', 0.95);
    }
  }

  /* ------------------------- 文件 / OCR ------------------------- */
  var pdfLibPromise = null;
  function loadPdfLib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'js/vendor/pdf.min.js';
      s.async = true;
      s.onload = function () {
        var lib = window.pdfjsLib;
        if (!lib) { reject(new Error('PDF 解析库加载失败')); return; }
        try { lib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js'; } catch (e) { /* ignore */ }
        resolve(lib);
      };
      s.onerror = function () { reject(new Error('PDF 解析库加载失败，请确认 js/vendor 内的 PDF 文件完整')); };
      document.head.appendChild(s);
    });
    pdfLibPromise.catch(function () { pdfLibPromise = null; });
    return pdfLibPromise;
  }

  function isPdfFile(file) {
    return !!file && ((file.type && file.type.indexOf('pdf') !== -1) || /\.pdf$/i.test(file.name || ''));
  }

  function finishImportOcr(text, label) {
    var list = ZC.buildImportList(text || '');
    ui.importWords = list;
    ui.showUnknown = list.length > 20;
    ui.importText = text || '';
    var bankN = list.filter(function (x) { return x.bank; }).length;
    var unknownN = list.length - bankN;
    if (list.length) {
      ui.ocrStatus = {
        kind: 'ok',
        text: (label ? label + '：' : '') + '找到 ' + list.length + ' 个英文单词（' + bankN + ' 个词库已收录' + (unknownN ? '，' + unknownN + ' 个未收录' : '') + '）',
        sub: unknownN ? '未收录的词可以点「显示未收录候选」查看，勾选后在学习时补充释义。' : '可以点选/取消单词，也可以直接开始学习。'
      };
      toast('识别到 ' + list.length + ' 个单词', 'ok');
    } else {
      ui.ocrStatus = { kind: 'warn', text: '没有识别到英文单词', sub: '可以换一张更清晰的照片/PDF，或在下方粘贴文本。' };
    }
    ui.ocrProgress = 1;
  }

  function handleFile(file, opts) {
    if (!file) return;
    var name = (opts && opts.name) || file.name || '上传的文件';
    if (isPdfFile(file)) {
      ui.importFile = file;
      ui.importImage = null;
      ui.importImageName = name;
      ui.ocrStatus = { kind: 'busy', text: '正在读取 PDF…', sub: '' };
      ui.ocrProgress = 0.02;
      render();
      runOcr();
      return;
    }
    if (file.type && !/^image\//.test(file.type)) {
      toast('请选择图片（JPG / PNG / WebP）或 PDF 文件', 'error');
      return;
    }
    ui.importFile = file;
    ui.importImageName = name;
    ui.ocrStatus = { kind: 'busy', text: '正在读取图片…', sub: '' };
    ui.ocrProgress = 0.02;
    render();
    ZC.compressImage(file, 1500, 0.82).then(function (res) {
      ui.importImage = res.dataUrl;
      render();
      runOcr();
    }).catch(function (e) {
      ui.importImage = null;
      toast('图片预览生成失败，正在尝试直接识词…', 'error');
      render();
      runOcr();
    });
  }

  function updateOcrProgress(p, label) {
    if (p != null) ui.ocrProgress = p;
    if (label) ui.ocrStatus.text = label;
    var bar = $('#ocr-bar');
    if (bar) bar.style.width = Math.round((ui.ocrProgress || 0.02) * 100) + '%';
    var pct = $('#ocr-pct');
    if (pct) pct.textContent = Math.round((ui.ocrProgress || 0.02) * 100) + '%';
    var txt = $('#ocr-status-text');
    if (txt && label) txt.textContent = label;
  }

  function pdfPageText(page) {
    return page.getTextContent().then(function (tc) {
      var parts = [];
      (tc.items || []).forEach(function (it) { if (it.str) parts.push(it.str); });
      var txt = parts.join(' ').replace(/\s+/g, ' ').trim();
      var words = txt.match(/[A-Za-z]{2,}/g) || [];
      return { text: txt, words: words.length };
    });
  }

  function pdfPageBlob(page) {
    var base = page.getViewport({ scale: 1 });
    var target = 2400;
    var scale = Math.max(1.6, Math.min(4.2, target / Math.max(base.width, base.height)));
    var viewport = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: viewport }).promise.then(function () {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('PDF 页面渲染失败')); }, 'image/jpeg', 0.95);
      });
    });
  }

  function runPdfOcr() {
    if (!ui.importFile) return;
    ui.ocrBusy = true;
    ui.ocrProgress = 0.01;
    ui.ocrStatus = { kind: 'busy', text: '正在解析 PDF…', sub: '扫描版 PDF 会逐页识别，页数多时需要一点时间' };
    render();
    loadPdfLib().then(function (lib) {
      return ui.importFile.arrayBuffer().then(function (buf) {
        return lib.getDocument({ data: new Uint8Array(buf) }).promise;
      });
    }).then(function (pdf) {
      var total = Math.min(pdf.numPages, 12);
      var texts = [];
      var chain = Promise.resolve();
      for (var i = 1; i <= total; i++) {
        (function (pageNo) {
          chain = chain.then(function () {
            return pdf.getPage(pageNo).then(function (page) {
              return pdfPageText(page).then(function (info) {
                if (info.words >= 15 && info.text.length > 60) {
                  updateOcrProgress((pageNo - 1 + 0.9) / total, 'PDF 第 ' + pageNo + '/' + total + ' 页 · 已提取文字层');
                  texts[pageNo - 1] = info.text;
                  return;
                }
                return pdfPageBlob(page).then(function (blob) {
                  return ZC.ocr.recognize(blob, function (p, label) {
                    updateOcrProgress((pageNo - 1 + Math.max(0.05, p)) / total, 'PDF 第 ' + pageNo + '/' + total + ' 页 · ' + (label || '正在识别'));
                  }, { mode: 'document' }).then(function (res) { texts[pageNo - 1] = res.text || ''; });
                });
              });
            });
          });
        })(i);
      }
      return chain.then(function () { return texts; });
    }).then(function (texts) {
      finishImportOcr(texts.join('\n'), 'PDF 共 ' + texts.length + ' 页');
    }).catch(function (e) {
      console.error(e);
      var msg = (e && e.message) || 'PDF 识词失败';
      if (e && e.code === 'ENGINE_LOAD') msg = '识词引擎加载失败：请确认本地 js/vendor/tesseract 文件完整，或直接粘贴文本。';
      ui.ocrStatus = { kind: 'error', text: msg, sub: '可以点「重新识别」再试一次，或把文字粘贴到下方继续。' };
    }).then(function () {
      ui.ocrBusy = false;
      render();
    });
  }

  function runOcr() {
    if (!ui.importFile) { toast('还没有选择文件'); return; }
    if (ui.ocrBusy) return;
    if (isPdfFile(ui.importFile)) { runPdfOcr(); return; }
    ui.ocrBusy = true;
    ui.ocrProgress = 0.02;
    ui.ocrStatus = {
      kind: 'busy',
      text: '正在进行图片识词…',
      sub: '正在加载内置引擎与英文语言包，首次会花几秒；完全离线可用'
    };
    render();
    ZC.ocr.recognize(ui.importFile, function (p, label) {
      updateOcrProgress(p, label);
    }, { angleSweep: true, bankOnly: true }).then(function (res) {
      finishImportOcr(res.text || '');
    }).catch(function (e) {
      console.error(e);
      var msg = (e && e.message) || '图片识词失败';
      if (e && e.code === 'ENGINE_LOAD') {
        msg = '识词引擎加载失败：请确认本地 js/vendor/tesseract 文件完整，或直接粘贴文本。';
      } else if (e && e.code === 'NO_TEXT') {
        msg = '没有从图片里识别到英文单词，试试更清晰、正对拍摄的照片。';
      }
      ui.ocrStatus = {
        kind: 'error',
        text: msg,
        sub: '可以点「重新识别」再试一次，或把单词表里的英文粘贴到下方继续。'
      };
    }).then(function () {
      ui.ocrBusy = false;
      render();
    });
  }

  /* ------------------------- 数据管理 ------------------------- */
  function download(filename, text) {
    try {
      var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
      toast('已导出备份文件', 'ok');
    } catch (e) {
      toast('导出失败：' + e.message, 'error');
    }
  }

  function exportAll() {
    download('斩词-学习进度-' + ZC.util.todayKey() + '.json', ZC.exportState());
  }

  function importDataFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var ok = ZC.importState(String(reader.result || ''));
      if (!ok) { toast('备份文件格式不正确', 'error'); return; }
      ui.learn = null; ui.quiz = null; ui.reviewSession = null;
      toast('学习进度已导入', 'ok');
      render();
    };
    reader.onerror = function () { toast('文件读取失败', 'error'); };
    reader.readAsText(file, 'utf-8');
  }

  /* ------------------------- 事件处理 ------------------------- */
  function handleAction(act, el) {
    var deck;
    switch (act) {
      case 'go':
        go(el.getAttribute('data-view'));
        return;
      case 'audio-group': {
        audioSetGroup(Number(el.getAttribute('data-g')) || 0);
        return;
      }
      case 'audio-prev-group': {
        audioStepGroup(-1);
        return;
      }
      case 'audio-next-group': {
        audioStepGroup(1);
        return;
      }
      case 'audio-rate-down': {
        setAudioRate(audioState.rate - 0.05);
        var rateIn = $('#audio-rate-input');
        if (rateIn) rateIn.value = audioState.rate;
        return;
      }
      case 'audio-rate-up': {
        setAudioRate(audioState.rate + 0.05);
        var rateIn2 = $('#audio-rate-input');
        if (rateIn2) rateIn2.value = audioState.rate;
        return;
      }
      case 'audio-font-down': {
        setAudioFont(audioState.font - 1);
        render();
        return;
      }
      case 'audio-font-up': {
        setAudioFont(audioState.font + 1);
        render();
        return;
      }
      case 'audio-play': {
        audioPlayIndex(Number(el.getAttribute('data-i')), []);
        return;
      }
      case 'audio-play-group': {
        audioPlayGroup();
        return;
      }
      case 'audio-stop': {
        stopAudioReview();
        return;
      }
      case 'audio-toggle-meaning': {
        audioState.hideMeaning = !audioState.hideMeaning;
        audioState.revealed = {};
        render();
        return;
      }
      case 'audio-reveal': {
        audioState.revealed[Number(el.getAttribute('data-i'))] = true;
        render();
        return;
      }
      case 'theme':
        toggleTheme();
        break;
      case 'pick-image': {
        if (ui.view !== 'import') {
          go('import');
          setTimeout(function () { var inp = $('#file-input'); if (inp) inp.click(); }, 90);
          break;
        }
        var input = $('#file-input');
        if (input) input.click();
        else {
          var i2 = document.createElement('input');
          i2.type = 'file'; i2.accept = 'image/*';
          i2.onchange = function () { handleFile(i2.files[0]); };
          i2.click();
        }
        break;
      }
      case 'open-camera':
        openCamera();
        break;
      case 'camera-shoot':
        captureCamera();
        break;
      case 'camera-switch':
        switchCamera();
        break;
      case 'camera-retry':
        showCameraLoading(true, '正在打开摄像头…');
        startCamera('environment');
        break;
      case 'camera-pick-file':
      case 'camera-fallback':
        fallbackToFileUpload();
        break;
      case 'remove-image':
        ui.importFile = null; ui.importImage = null; ui.importImageName = '';
        ui.ocrStatus = { kind: 'idle', text: '', sub: '' };
        render();
        break;
      case 'run-ocr':
        if (!ui.ocrBusy) runOcr();
        break;
      case 'toggle-chip': {
        var key = el.getAttribute('data-key');
        var item = ui.importWords.find(function (x) { return x.key === key; });
        if (item) { item.selected = !item.selected; render(); }
        break;
      }
      case 'toggle-unknown':
        ui.showUnknown = !ui.showUnknown;
        render();
        break;
      case 'select-bank':
        ui.importWords.forEach(function (x) { if (x.bank) x.selected = true; });
        render();
        break;
      case 'select-none':
        ui.importWords.forEach(function (x) { x.selected = false; });
        render();
        break;
      case 'add-word-modal':
        openAddWord();
        break;
      case 'add-word-confirm':
        addWordsConfirm();
        break;
      case 'extract-paste':
        extractFromText(false);
        break;
      case 'extract-all':
        extractFromText(true);
        break;
      case 'start-learn': {
        var selected = ui.importWords.filter(function (x) { return x.selected; });
        if (!selected.length) { toast('请先选择要背的单词', 'error'); break; }
        var name = ui.importImageName ? ui.importImageName.replace(/\.[^.]+$/, '').slice(0, 22)
          : ('词单 ' + (new Date().getMonth() + 1) + '月' + new Date().getDate() + '日 ' + String(new Date().getHours()).padStart(2, '0') + ':' + String(new Date().getMinutes()).padStart(2, '0'));
        deck = ZC.createDeck({
          name: name || '新词单',
          image: ui.importImage || null,
          imageName: ui.importImageName || '',
          words: selected.map(function (x) { return x.key; })
        });
        if (!deck) { toast('创建词单失败', 'error'); break; }
        // 清空导入区
        ui.importWords = []; ui.importText = ''; ui.importFile = null; ui.importImage = null;
        ui.importImageName = ''; ui.ocrStatus = { kind: 'idle', text: '', sub: '' }; ui.showUnknown = false;
        ui.learn = null; ui.quiz = null; ui.reviewSession = null;
        toast('词单已创建，开始学习吧！', 'ok');
        go('learn');
        break;
      }
      case 'builtin-learn': {
        var learnType = el.getAttribute('data-type');
        if (learnType !== 'cet6' && learnType !== 'basic') learnType = 'gk';
        startBuiltinLearn(learnType);
        break;
      }
      case 'builtin-review': {
        var revType = el.getAttribute('data-type');
        if (revType !== 'cet6' && revType !== 'basic') revType = 'gk';
        var bd = ZC.ensureBuiltinDeck(revType);
        if (!bd) { toast('内置词书创建失败', 'error'); break; }
        ZC.setActiveDeck(bd.id);
        ui.learn = null; ui.quiz = null; ui.reviewSession = null;
        go('review');
        break;
      }
      case 'builtin-reset': {
        var resetType = el.getAttribute('data-type');
        if (resetType !== 'cet6' && resetType !== 'basic') resetType = 'gk';
        var bookName = resetType === 'cet6' ? '六级词汇' : (resetType === 'basic' ? '小学初中基础词' : '高考 3500 词');
        openConfirm('重置「' + bookName + '」进度', '将清空这本词书的所有学习记录、错词和复习计划，单词本身保留。确定继续吗？', '重置进度', function () {
          var bd2 = ZC.findBuiltinDeck(resetType);
          if (bd2) ZC.resetDeckProgress(bd2.id);
          ui.learn = null; ui.quiz = null; ui.reviewSession = null;
          closeModal();
          toast('词书进度已重置');
          render();
        });
        break;
      }
      case 'demo':
        loadDemo();
        break;
      case 'switch-and-learn': {
        var id = el.getAttribute('data-id');
        if (!id) break;
        ZC.setActiveDeck(id);
        ui.learn = null; ui.quiz = null; ui.reviewSession = null;
        go('learn');
        break;
      }
      case 'delete-deck': {
        var did = el.getAttribute('data-id');
        var d = ZC.getDeck(did);
        if (!d) break;
        openConfirm('删除词单', '确定要删除「<b>' + esc(d.name) + '</b>」吗？该词单的学习进度和错词记录会一起删除，且无法恢复。', '删除', function () {
          ZC.deleteDeck(did);
          ui.learn = null; ui.quiz = null; ui.reviewSession = null;
          closeModal();
          toast('词单已删除');
          render();
        });
        break;
      }
      case 'learn-answer':
        answerLearn(Number(el.getAttribute('data-idx')));
        break;
      case 'learn-toggle-word':
        if (ui.learn) { ui.learn.hideWord = !ui.learn.hideWord; render(); }
        break;
      case 'learn-next':
        nextLearn();
        break;
      case 'speak-word': {
        var text = el.getAttribute('data-text');
        var s = ui.learn;
        if (!text && s && s.queue[s.idx]) {
          var w = ZC.getWord(s.deckId, s.queue[s.idx]);
          text = w ? w.w : '';
        }
        if (!text && ui.reviewSession && ui.reviewSession.queue[ui.reviewSession.idx]) {
          var w2 = ZC.getWord(ui.reviewSession.deckId, ui.reviewSession.queue[ui.reviewSession.idx]);
          text = w2 ? w2.w : '';
        }
        if (text) {
          ZC.speak(text);
          el.classList.add('playing');
          setTimeout(function () { el.classList.remove('playing'); }, 700);
        }
        break;
      }
      case 'speak-text': {
        var t2 = el.getAttribute('data-text') || '';
        ZC.speak(t2);
        break;
      }
      case 'edit-word':
        openEditWord(el.getAttribute('data-key'));
        break;
      case 'save-edit':
        saveEdit();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'confirm-ok':
        if (ui.modal && typeof ui.modal.onConfirm === 'function') {
          var fn = ui.modal.onConfirm;
          fn();
        }
        break;
      case 'start-quiz':
        if (!ZC.getActiveDeck()) { toast('还没有词单'); break; }
        startQuiz(ZC.getActiveDeck().id, true);
        ui.view = 'quiz';
        render();
        break;
      case 'quiz-answer':
        answerQuiz(Number(el.getAttribute('data-idx')));
        break;
      case 'quiz-next':
        nextQuiz();
        break;
      case 'start-learn-all':
        if (!ZC.getActiveDeck()) break;
        startLearn(ZC.getActiveDeck().id, true);
        break;
      case 'start-review':
        startReview(el.getAttribute('data-mode') || 'due');
        break;
      case 'review-one':
        var k = el.getAttribute('data-key');
        if (!k || !ZC.getActiveDeck()) break;
        ui.reviewSession = { deckId: ZC.getActiveDeck().id, queue: [k], idx: 0, revealed: false, remembered: 0, forgot: 0, total: 1, mode: 'one' };
        render();
        break;
      case 'review-reveal':
        if (ui.reviewSession) { ui.reviewSession.revealed = true; render(); }
        break;
      case 'review-rate':
        rateReview(el.getAttribute('data-ok') === '1');
        break;
      case 'exit-review':
        ui.reviewSession = null;
        render();
        break;
      case 'remove-wrong': {
        var rk = el.getAttribute('data-key');
        if (!rk || !ZC.getActiveDeck()) break;
        openConfirm('移出错词本', '确定把 <b>' + esc(rk) + '</b> 移出错词本吗？它的学习进度也会被清除。', '移出', function () {
          ZC.resetWordProgress(ZC.getActiveDeck().id, rk);
          closeModal();
          toast('已移出错词本');
          render();
        });
        break;
      }
      case 'reset-deck-progress': {
        deck = ZC.getActiveDeck();
        if (!deck) break;
        openConfirm('清空当前词单进度', '将清空「<b>' + esc(deck.name) + '</b>」的学习记录、错词和复习计划，单词本身保留。确定继续吗？', '清空进度', function () {
          ZC.resetDeckProgress(deck.id);
          ui.learn = null; ui.quiz = null; ui.reviewSession = null;
          closeModal();
          toast('进度已清空');
          render();
        });
        break;
      }
      case 'export-data':
        exportAll();
        break;
      case 'import-data-trigger': {
        var fi = $('#import-data-input');
        if (fi) fi.click();
        break;
      }
      case 'reset-all':
        openConfirm('清空所有数据', '将删除全部词单、学习进度、错词记录和设置，无法恢复。建议先导出备份。确定要清空吗？', '全部清空', function () {
          ZC.resetAll();
          ui.learn = null; ui.quiz = null; ui.reviewSession = null;
          ui.importWords = []; ui.importText = ''; ui.importImage = null; ui.importFile = null;
          closeModal();
          toast('所有数据已清空');
          render();
        });
        break;
      case 'zoom-image': {
        var d2 = ZC.getActiveDeck();
        if (d2 && d2.image) openImageModal(d2.image, d2.imageName || d2.name);
        break;
      }
      case 'noop':
        break;
      default:
        break;
    }
  }

  function extractFromText(selectAll) {
    var ta = $('#paste-input');
    var text = ta ? ta.value : ui.importText;
    if (!String(text || '').trim()) { toast('先粘贴或输入一些英文单词吧', 'error'); return; }
    ui.importText = text;
    var list = ZC.buildImportList(text);
    if (!list.length) { toast('没有识别到可背的英文单词', 'error'); return; }
    if (selectAll) list.forEach(function (x) { x.selected = true; });
    ui.importWords = list;
    ui.showUnknown = false;
    ui.ocrStatus = {
      kind: 'ok',
      text: '已从文本提取 ' + list.length + ' 个单词',
      sub: '已收录 ' + list.filter(function (x) { return x.bank; }).length + ' 个；未收录的可在学习时补充释义。'
    };
    toast('提取到 ' + list.length + ' 个单词', 'ok');
    render();
  }

  function loadDemo() {
    var demo = window.ZC_DEMO;
    if (!demo || !demo.words || !demo.words.length) {
      toast('示例数据未加载', 'error');
      return;
    }
    var existing = ZC.getDecks().find(function (d) { return d.name === demo.name; });
    var deck = existing;
    if (!deck) {
      deck = ZC.createDeck({
        name: demo.name,
        image: demo.image || null,
        imageName: 'sample-wordlist.jpg',
        words: demo.words
      });
    } else {
      ZC.setActiveDeck(deck.id);
    }
    if (!deck) { toast('创建示例词单失败', 'error'); return; }
    ui.learn = null; ui.quiz = null; ui.reviewSession = null;
    toast('已载入示例词单：' + demo.name, 'ok');
    go('learn');
  }

  /* ------------------------- 键盘 ------------------------- */
  function onKey(e) {
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
    if (ui.modal) {
      if (e.key === 'Escape') { closeModal(); }
      return;
    }
    var s;
    if (ui.view === 'learn' && ui.learn && !ui.learn.done) {
      s = ui.learn;
      if (s.idx >= s.queue.length) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (s.hideWord && !s.answered) return;
        var w = s.question ? s.question.word : (ZC.getWord(s.deckId, s.queue[s.idx]) || null);
        if (w) ZC.speak(w.w);
      } else if (!s.answered && ['1', '2', '3', '4'].indexOf(e.key) !== -1) {
        answerLearn(Number(e.key) - 1);
      } else if (s.answered && e.key === 'Enter') {
        nextLearn();
      }
      return;
    }
    if (ui.view === 'quiz' && ui.quiz && !ui.quiz.done && !ui.quiz.empty) {
      var q = ui.quiz;
      if (!q.answered && ['1', '2', '3', '4'].indexOf(e.key) !== -1) {
        answerQuiz(Number(e.key) - 1);
      } else if (q.answered && e.key === 'Enter') {
        nextQuiz();
      } else if (e.key === ' ') {
        var question = q.questions[q.idx];
        if (question) { e.preventDefault(); ZC.speak(question.word.w); }
      }
      return;
    }
    if (ui.view === 'review' && ui.reviewSession && !ui.reviewSession.done) {
      s = ui.reviewSession;
      if (e.key === ' ') {
        e.preventDefault();
        var w2 = ZC.getWord(s.deckId, s.queue[s.idx]);
        if (w2) ZC.speak(w2.w);
      } else if (e.key === 'Enter') {
        if (!s.revealed) { s.revealed = true; render(); }
      } else if (s.revealed && e.key === '1') {
        rateReview(false);
      } else if (s.revealed && e.key === '2') {
        rateReview(true);
      }
    }
  }

  /* ------------------------- 初始化 ------------------------- */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      if (!e.target) return;
      if (e.target.id === 'file-input' || e.target.id === 'import-data-input') return;
      if (e.target.classList && e.target.classList.contains('modal-mask')) { closeModal(); return; }
      var el = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (act === 'noop') return;
      e.preventDefault();
      handleAction(act, el);
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.id) return;
      if (t.id === 'file-input') {
        if (t.files && t.files[0]) handleFile(t.files[0]);
        t.value = '';
      } else if (t.id === 'import-data-input') {
        if (t.files && t.files[0]) importDataFile(t.files[0]);
        t.value = '';
      } else if (t.id === 'audio-day-select') {
        audioSetGroup(Number(t.value));
      } else if (t.id === 'audio-rate-input') {
        setAudioRate(t.value);
        t.value = audioState.rate;
      } else if (t.id === 'auto-speak') {
        ZC.setSetting('autoSpeak', !!t.checked);
        toast(t.checked ? '已开启自动发音' : '已关闭自动发音');
      } else if (t.id === 'rate-range') {
        ZC.setSetting('rate', Number(t.value));
      }
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === 'paste-input') ui.importText = t.value;
      else if (t.id === 'audio-rate-input') setAudioRate(t.value);
      else if (t.id === 'rate-range') {
        var label = $('#rate-label');
        if (label) label.textContent = Number(t.value).toFixed(2) + '×';
      }
    });

    document.addEventListener('keydown', onKey);

    // 拖拽上传
    document.addEventListener('dragover', function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dropzone') : null;
      if (!dz) return;
      e.preventDefault();
      dz.classList.add('dragover');
    });
    document.addEventListener('dragleave', function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dropzone') : null;
      if (dz) dz.classList.remove('dragover');
    });
    document.addEventListener('drop', function (e) {
      var dz = e.target && e.target.closest ? e.target.closest('.dropzone') : null;
      if (dz) {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
      }
    });

    window.addEventListener('pagehide', function () {
      ZC.flushSave();
      if (ui.camera) { stopCameraStream(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        ZC.flushSave();
        if (ui.camera) closeModal();
      }
    });
    // 自动发音：学习卡切换时朗读
    var lastAutoKey = '';
    setInterval(function () {
      if (!ZC.settings().autoSpeak) { lastAutoKey = ''; return; }
      if (ui.view !== 'learn' || !ui.learn || ui.learn.done || ui.learn.answered || ui.learn.hideWord) { lastAutoKey = ''; return; }
      var s = ui.learn;
      if (s.idx >= s.queue.length) return;
      var sig = s.deckId + ':' + s.idx;
      if (sig === lastAutoKey) return;
      lastAutoKey = sig;
      var w = ZC.getWord(s.deckId, s.queue[s.idx]);
      if (w) setTimeout(function () { ZC.speak(w.w); }, 220);
    }, 350);
  }

  function init() {
    var savedTheme = ZC.savedTheme() || ZC.settings().theme || 'light';
    applyTheme(savedTheme);
    bindEvents();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
