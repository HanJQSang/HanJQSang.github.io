/* ===== 英语·学习进步平台 · 主逻辑 ===== */
(function () {
  'use strict';

  var STORE_KEY = 'hansang_english_platform_v1';
  var EXAM_DATE = new Date(2027, 5, 7, 0, 0, 0); // 2027年6月7日 00:00
  var PAGE_SIZE = 12;
  var QUIZ_SIZE = 15;
  var QUIZ_AI_ACC = { chill: 0.45, normal: 0.70, pro: 0.90 };

  var BANK_STYLE = {
    amber: ['#e39436', '#fff4e6'],
    blue: ['#4684e6', '#eaf3ff'],
    violet: ['#8868e6', '#f2edff'],
    rose: ['#e56c90', '#fff0f4']
  };

  var el = {
    langBtn: document.getElementById('langBtn'),
    langMenu: document.getElementById('langMenu'),
    langCurrent: document.getElementById('langCurrent'),
    langWrap: document.getElementById('langWrap'),
    statsGrid: document.getElementById('statsGrid'),
    quickFlash: document.getElementById('quickFlash'),
    bankGrid: document.getElementById('bankGrid'),
    bankTabs: document.getElementById('bankTabs'),
    bankBanner: document.getElementById('bankBanner'),
    searchInput: document.getElementById('searchInput'),
    filterPills: document.getElementById('filterPills'),
    modeSwitch: document.getElementById('modeSwitch'),
    reciteBody: document.getElementById('reciteBody'),
    toast: document.getElementById('toast'),
    home: document.getElementById('view-home'),
    recite: document.getElementById('view-recite'),
    contest: document.getElementById('view-contest'),
    heroTagline: document.getElementById('heroTagline'),
    heroTaglineOrigin: document.getElementById('heroTaglineOrigin'),
    cdDays: document.getElementById('cdDays'),
    cdHours: document.getElementById('cdHours'),
    cdMinutes: document.getElementById('cdMinutes'),
    cdSeconds: document.getElementById('cdSeconds')
  };

  /* ---------- 工具 ---------- */
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function yesterdayStr() {
    var d = new Date();
    d.setDate(d.getDate() - 1);
    return todayStr(d);
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '"><use href="#i-' + name + '"/></svg>';
  }
  function t(key, vars) {
    var dict = window.I18N[state.lang] || window.I18N['en'];
    var str = dict[key] != null ? dict[key] : (window.I18N['en'][key] || key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return str;
  }
  // 词条释义 / 熟义 / 生义 / 高考常考义 / 例句译文始终以简体中文展示，不随界面语言转换
  function dispZh(s) {
    return s;
  }
  function primaryMeaning(w) {
    return w.zh;
  }
  function secondaryMeaning(w) {
    return w.en;
  }
  function senseValue(w, key) {
    var s = w.senses && w.senses[key];
    if (!s) {
      if (key === 'rare') return window.NO_RARE_SENSE.zh;
      return primaryMeaning(w);
    }
    return s.zh || window.NO_RARE_SENSE.zh;
  }
  function sensesHtml(w, compact) {
    var rows = [
      { key: 'common', label: t('senseCommon'), cls: 'sense-common' },
      { key: 'rare', label: t('senseRare'), cls: 'sense-rare' },
      { key: 'exam', label: t('senseExam'), cls: 'sense-exam' }
    ];
    return '<div class="sense-grid ' + (compact ? 'is-compact' : '') + '">' + rows.map(function (r) {
      return '<div class="sense-item ' + r.cls + '"><span class="sense-tag">' + esc(r.label) + '</span>' +
        '<span class="sense-val">' + esc(senseValue(w, r.key)) + '</span></div>';
    }).join('') + '</div>';
  }
  function bankOf(id) {
    return window.WORD_BANKS.filter(function (b) { return b.id === id; })[0] || window.WORD_BANKS[0];
  }
  function bankStyle(bank) {
    var pair = BANK_STYLE[bank.color] || BANK_STYLE.blue;
    return '--bank-color:' + pair[0] + ';--bank-tint:' + pair[1] + ';';
  }
  function masteredCount(words) {
    return words.filter(function (w) { return !!state.mastered[w.id]; }).length;
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function speak(word) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      u.rate = 0.88;
      var voices = window.speechSynthesis.getVoices();
      var en = voices.filter(function (v) { return /^en/i.test(v.lang); })[0];
      if (en) u.voice = en;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 忽略不支持的浏览器 */ }
  }
  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }

  /* ---------- 状态 ---------- */
  function defaultState() {
    return {
      lang: 'en',
      langMigrated: true,
      mastered: {},
      starred: {},
      today: { date: todayStr(), ids: [] },
      streak: { last: '', days: 0 }
    };
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      var s = JSON.parse(raw);
      var base = defaultState();
      return {
        lang: s.langMigrated && window.I18N[s.lang] ? s.lang : base.lang,
        langMigrated: true,
        mastered: s.mastered && typeof s.mastered === 'object' ? s.mastered : {},
        starred: s.starred && typeof s.starred === 'object' ? s.starred : {},
        today: s.today && s.today.ids ? s.today : base.today,
        streak: s.streak && typeof s.streak === 'object' ? s.streak : base.streak
      };
    } catch (e) { return defaultState(); }
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式忽略 */ }
  }
  function markActivity(wordId) {
    var td = todayStr();
    if (state.today.date !== td) {
      state.today = { date: td, ids: [] };
    }
    if (wordId && state.today.ids.indexOf(wordId) === -1) {
      state.today.ids.push(wordId);
    }
    if (state.streak.last !== td) {
      state.streak.days = state.streak.last === yesterdayStr() ? (state.streak.days || 0) + 1 : 1;
      state.streak.last = td;
    }
    saveState();
  }

  var state = loadState();
  var ui = {
    route: 'home',
    bank: 'primary',
    filter: 'all',
    mode: 'list',
    search: '',
    page: 1,
    cardIndex: 0,
    flipped: false,
    quizList: [],
    quizIdx: 0,
    quizRight: 0,
    quizAnswered: false,
    quizDone: false,
    quizFeedback: null,
    quizMode: 'solo',
    aiLevel: 'normal',
    aiScore: 0,
    aiState: null,
    aiScheduledIdx: -1,
    aiTimer: null,
    aiTick: null,
    lastQuickId: null
  };

  /* ---------- 倒计时 ---------- */
  function updateCountdown() {
    var diff = Math.max(0, EXAM_DATE.getTime() - Date.now());
    var days = Math.floor(diff / 86400000);
    var hours = Math.floor((diff % 86400000) / 3600000);
    var mins = Math.floor((diff % 3600000) / 60000);
    var secs = Math.floor((diff % 60000) / 1000);
    el.cdDays.textContent = String(days).padStart(3, '0');
    el.cdHours.textContent = String(hours).padStart(2, '0');
    el.cdMinutes.textContent = String(mins).padStart(2, '0');
    el.cdSeconds.textContent = String(secs).padStart(2, '0');
  }

  /* ---------- 语言切换 ---------- */
  function renderLangMenu() {
    el.langMenu.innerHTML = window.LANG_LIST.map(function (l) {
      return '<button type="button" class="lang-option ' + (l.code === state.lang ? 'selected' : '') +
        '" role="option" data-action="lang" data-lang="' + l.code + '">' +
        '<span>' + esc(l.label) + '</span>' +
        (l.code === state.lang ? icon('check') : '') + '</button>';
    }).join('');
    var cur = window.LANG_LIST.filter(function (l) { return l.code === state.lang; })[0];
    el.langCurrent.textContent = cur ? cur.label : 'English';
  }
  function setLang(code) {
    if (!window.I18N[code]) return;
    state.lang = code;
    saveState();
    el.langMenu.hidden = true;
    el.langBtn.setAttribute('aria-expanded', 'false');
    if (window.Contest) window.Contest.setLang(code);
    applyI18n();
  }
  function applyI18n() {
    if (window.Contest) window.Contest.setLang(state.lang);
    document.documentElement.lang = state.lang;
    document.title = t('appName');
    el.searchInput.placeholder = t('reciteSearch');
    document.querySelectorAll('[data-i18n]').forEach(function (node) {
      node.textContent = t(node.getAttribute('data-i18n'));
    });
    el.heroTagline.textContent = t('homeTagline');
    if (state.lang === 'zh-CN' || state.lang === 'zh-TW') {
      el.heroTaglineOrigin.hidden = true;
    } else {
      el.heroTaglineOrigin.textContent = t('homeQuoteOrigin');
      el.heroTaglineOrigin.hidden = false;
    }
    renderLangMenu();
    renderStats();
    renderQuick();
    renderBanks();
    renderRecite();
  }

  /* ---------- 主页：统计 / 速记 / 词库 ---------- */
  function renderStats() {
    var td = todayStr();
    var todayCount = state.today.date === td ? state.today.ids.length : 0;
    var items = [
      { icon: 'book', color: 'c-primary', value: todayCount, unit: t('statsWords'), label: t('statsToday') },
      { icon: 'check', color: 'c-green', value: Object.keys(state.mastered).length, unit: t('statsWords'), label: t('statsMastered') },
      { icon: 'flame', color: 'c-amber', value: state.streak.days || 0, unit: t('statsDays'), label: t('statsStreak') },
      { icon: 'layers', color: 'c-blue', value: window.ALL_WORDS.length, unit: t('statsWords'), label: t('statsTotal') }
    ];
    el.statsGrid.innerHTML = items.map(function (it) {
      return '<div class="stat-card"><div class="stat-icon ' + it.color + '">' + icon(it.icon) + '</div>' +
        '<div class="stat-body"><div class="stat-value">' + it.value + '<small>' + esc(it.unit) + '</small></div>' +
        '<div class="stat-label">' + esc(it.label) + '</div></div></div>';
    }).join('');
  }

  function currentQuick() {
    var w = window.WORD_BY_ID[ui.lastQuickId];
    if (!w) w = randomWord();
    return w;
  }
  function randomWord() {
    var all = window.ALL_WORDS;
    var w;
    do { w = all[Math.floor(Math.random() * all.length)]; }
    while (all.length > 1 && ui.lastQuickId && w.id === ui.lastQuickId);
    ui.lastQuickId = w.id;
    return w;
  }
  function nextQuick() {
    randomWord();
    markActivity(ui.lastQuickId);
    renderQuick();
    renderStats();
    renderBanks();
  }
  function renderQuick() {
    var w = currentQuick();
    var bank = bankOf(w.bankId);
    var isMastered = !!state.mastered[w.id];
    var isStarred = !!state.starred[w.id];
    var pLabel = t('flashMeaning');
    var sLabel = t('flashEn');
    el.quickFlash.innerHTML =
      '<div class="flash-top"><div>' +
        '<h3 class="flash-word">' + esc(w.word) + '</h3>' +
        '<div class="flash-pos-row">' +
          '<span class="pos-pill">' + esc(w.pos) + '</span>' +
          '<span class="bank-chip">' + esc(t(bank.nameKey)) + '</span>' +
        '</div></div>' +
        '<button class="icon-btn" type="button" data-action="speak" data-id="' + w.id + '" title="' + esc(t('flashSpeak')) + '" aria-label="' + esc(t('flashSpeak')) + '">' + icon('volume') + '</button>' +
      '</div>' +
      '<div class="flash-meaning"><span class="bank-chip" style="margin-right:8px">' + esc(pLabel) + '</span>' + esc(primaryMeaning(w)) + '</div>' +
      '<div class="flash-en"><span class="bank-chip" style="margin-right:8px">' + esc(sLabel) + '</span>' + esc(secondaryMeaning(w)) + '</div>' +
      sensesHtml(w, false) +
      '<div class="flash-example">' +
        '<span class="ex-label">' + esc(t('flashExample')) + '</span>' +
        '<p class="ex-en">' + esc(w.example) + '</p>' +
        '<p class="ex-zh">' + esc(dispZh(w.exampleZh)) + '</p>' +
      '</div>' +
      '<div class="flash-actions">' +
        '<button class="btn btn-primary" type="button" data-action="quick-next">' + icon('refresh') + esc(t('flashNext')) + '</button>' +
        '<button class="btn btn-success ' + (isMastered ? 'is-active' : '') + '" type="button" data-action="master" data-id="' + w.id + '">' +
          icon('check') + esc(isMastered ? t('flashMastered') : t('flashMaster')) + '</button>' +
        '<button class="btn btn-ghost ' + (isStarred ? 'is-active' : '') + '" type="button" data-action="star" data-id="' + w.id + '">' +
          icon('star') + esc(isStarred ? t('flashStarred') : t('flashStar')) + '</button>' +
      '</div>';
  }
  function renderBanks() {
    el.bankGrid.innerHTML = window.WORD_BANKS.map(function (b) {
      var done = masteredCount(b.words);
      var pct = b.words.length ? Math.round(done / b.words.length * 100) : 0;
      return '<article class="bank-card" style="' + bankStyle(b) + '">' +
        '<div class="bank-icon">' + icon(b.icon) + '</div>' +
        '<span class="bank-tag">' + esc(t(b.tagKey)) + '</span>' +
        '<h3 class="bank-name">' + esc(t(b.nameKey)) + '</h3>' +
        '<p class="bank-desc">' + esc(t(b.descKey)) + '</p>' +
        '<div class="bank-meta"><span>' + esc(t('bankWords', { n: b.words.length })) + '</span><span>' + esc(t('bankProgress', { done: done, total: b.words.length })) + '</span></div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<button class="btn btn-soft" type="button" data-action="open-bank" data-bank="' + b.id + '">' +
          esc(t('bankStart')) + icon('arrow-right') + '</button></article>';
    }).join('');
  }

  /* ---------- 单词背诵页 ---------- */
  function filteredWords() {
    var bank = bankOf(ui.bank);
    var q = ui.search.trim().toLowerCase();
    return bank.words.filter(function (w) {
      if (ui.filter === 'mastered' && !state.mastered[w.id]) return false;
      if (ui.filter === 'unmastered' && state.mastered[w.id]) return false;
      if (ui.filter === 'starred' && !state.starred[w.id]) return false;
      if (q) {
        var hay = [w.word, w.pos, w.zh, dispZh(w.zh), w.en, w.example, w.exampleZh, dispZh(w.exampleZh),
          w.senses ? w.senses.common.zh : '', w.senses && w.senses.rare ? w.senses.rare.zh : '',
          w.senses ? w.senses.exam.zh : ''].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  function renderBankTabs() {
    el.bankTabs.innerHTML = window.WORD_BANKS.map(function (b) {
      var active = b.id === ui.bank;
      return '<button type="button" role="tab" aria-selected="' + active + '" class="bank-tab ' + (active ? 'active' : '') +
        '" style="' + bankStyle(b) + '" data-action="tab" data-bank="' + b.id + '">' +
        icon(b.icon) + '<span>' + esc(t(b.nameKey)) + '</span><span class="tab-count">' + b.words.length + '</span></button>';
    }).join('');
  }
  function renderBankBanner() {
    var b = bankOf(ui.bank);
    var done = masteredCount(b.words);
    var pct = b.words.length ? Math.round(done / b.words.length * 100) : 0;
    el.bankBanner.innerHTML =
      '<div class="banner-left"><span class="bank-tag" style="' + bankStyle(b) + '">' + esc(t(b.tagKey)) + '</span>' +
      '<span class="banner-name">' + esc(t(b.nameKey)) + '</span>' +
      '<span class="banner-desc">' + esc(t(b.descKey)) + '</span></div>' +
      '<div class="banner-stat"><span>' + esc(t('bankWords', { n: b.words.length })) + '</span>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%;' + bankStyle(b) + '"></div></div>' +
      '<span>' + esc(t('bankProgress', { done: done, total: b.words.length })) + '</span></div>';
  }
  function renderToolbar() {
    var filters = [
      { id: 'all', label: t('filterAll') },
      { id: 'unmastered', label: t('filterUnmastered') },
      { id: 'mastered', label: t('filterMastered') },
      { id: 'starred', label: t('filterStarred') }
    ];
    el.filterPills.innerHTML = filters.map(function (f) {
      return '<button type="button" class="pill ' + (ui.filter === f.id ? 'active' : '') + '" data-action="filter" data-filter="' + f.id + '">' + esc(f.label) + '</button>';
    }).join('');
    var modes = [
      { id: 'list', label: t('modeList') },
      { id: 'card', label: t('modeCard') },
      { id: 'quiz', label: t('modeQuiz') }
    ];
    el.modeSwitch.innerHTML = modes.map(function (m) {
      return '<button type="button" class="mode-btn ' + (ui.mode === m.id ? 'active' : '') + '" data-action="mode" data-mode="' + m.id + '">' + esc(m.label) + '</button>';
    }).join('');
  }
  function renderRecite() {
    renderBankTabs();
    renderBankBanner();
    renderToolbar();
    var list = filteredWords();
    if (ui.mode === 'list') renderList(list);
    else if (ui.mode === 'card') renderCard(list);
    else renderQuiz(list);
  }
  function renderList(list) {
    var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (ui.page > totalPages) ui.page = totalPages;
    if (!list.length) {
      el.reciteBody.innerHTML = '<div class="empty-state"><p>' + esc(t('empty')) + '</p>' +
        '<button class="btn btn-soft" type="button" data-action="clear-filter">' + esc(t('clearFilter')) + '</button></div>';
      return;
    }
    var start = (ui.page - 1) * PAGE_SIZE;
    var slice = list.slice(start, start + PAGE_SIZE);
    var rows = slice.map(function (w) {
      var m = !!state.mastered[w.id], s = !!state.starred[w.id];
      return '<article class="word-row ' + (m ? 'is-mastered' : '') + '">' +
        '<div class="word-main">' +
          '<div class="word-title"><strong>' + esc(w.word) + '</strong><span class="pos-pill">' + esc(w.pos) + '</span></div>' +
          '<p class="word-meaning">' + esc(primaryMeaning(w)) + '</p>' +
          '<p class="word-sub">' + esc(secondaryMeaning(w)) + '</p>' +
          sensesHtml(w, true) +
          '<p class="word-ex">' + esc(w.example) + ' <span>' + esc(dispZh(w.exampleZh)) + '</span></p>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button class="icon-btn" type="button" data-action="speak" data-id="' + w.id + '" title="' + esc(t('speak')) + '">' + icon('volume') + '</button>' +
          '<button class="icon-btn master ' + (m ? 'is-active' : '') + '" type="button" data-action="master" data-id="' + w.id + '" title="' + esc(m ? t('markUnmastered') : t('markMastered')) + '">' + icon('check') + '</button>' +
          '<button class="icon-btn star ' + (s ? 'is-active' : '') + '" type="button" data-action="star" data-id="' + w.id + '" title="' + esc(s ? t('unstar') : t('star')) + '">' + icon('star') + '</button>' +
        '</div></article>';
    }).join('');
    el.reciteBody.innerHTML = '<div class="word-list">' + rows + '</div>' +
      '<div class="pagination">' +
        '<button class="btn btn-ghost" type="button" data-action="page" data-delta="-1" ' + (ui.page <= 1 ? 'disabled' : '') + '>' + icon('arrow-left') + esc(t('prevPage')) + '</button>' +
        '<span>' + esc(t('pageInfo', { p: ui.page, t: totalPages })) + ' · ' + esc(t('resultCount', { n: list.length })) + '</span>' +
        '<button class="btn btn-ghost" type="button" data-action="page" data-delta="1" ' + (ui.page >= totalPages ? 'disabled' : '') + '>' + esc(t('nextPage')) + icon('arrow-right') + '</button>' +
      '</div>';
  }
  function renderCard(list) {
    if (!list.length) {
      el.reciteBody.innerHTML = '<div class="empty-state"><p>' + esc(t('empty')) + '</p>' +
        '<button class="btn btn-soft" type="button" data-action="clear-filter">' + esc(t('clearFilter')) + '</button></div>';
      return;
    }
    if (ui.cardIndex >= list.length) ui.cardIndex = 0;
    var w = list[ui.cardIndex];
    markActivity(w.id);
    var pct = Math.round((ui.cardIndex + 1) / list.length * 100);
    el.reciteBody.innerHTML = '<div class="study-wrap">' +
      '<div class="study-top"><span>' + esc(t('cardProgress', { cur: ui.cardIndex + 1, total: list.length })) + '</span>' +
      '<div class="progress-track study-progress"><div class="progress-fill" style="width:' + pct + '%;background:var(--primary)"></div></div>' +
      '<button class="icon-btn" type="button" data-action="speak" data-id="' + w.id + '" title="' + esc(t('speak')) + '">' + icon('volume') + '</button></div>' +
      '<div class="flip-scene"><div class="flip-card ' + (ui.flipped ? 'is-flipped' : '') + '" data-action="flip">' +
        '<div class="flip-face front">' +
          '<span class="pos-pill" style="font-size:14px;padding:5px 14px">' + esc(w.pos) + '</span>' +
          '<div class="flip-word">' + esc(w.word) + '</div>' +
          '<div class="flip-tip">' + icon('flip') + esc(t('cardTip')) + '</div>' +
        '</div>' +
        '<div class="flip-face back">' +
          '<div class="flip-meaning">' + esc(primaryMeaning(w)) + '</div>' +
          '<div class="flip-en">' + esc(w.en) + '</div>' +
          sensesHtml(w, true) +
          '<div class="flip-example"><div>' + esc(w.example) + '</div><em>' + esc(dispZh(w.exampleZh)) + '</em></div>' +
        '</div>' +
      '</div></div>' +
      '<div class="study-actions">' +
        '<button class="btn btn-ghost" type="button" data-action="card-prev">' + icon('arrow-left') + esc(t('prev')) + '</button>' +
        (ui.flipped ? '' : '<button class="btn btn-soft" type="button" data-action="flip">' + icon('flip') + esc(t('cardShow')) + '</button>') +
        '<button class="btn btn-success" type="button" data-action="card-rate" data-known="1">' + icon('check') + esc(t('cardKnow')) + '</button>' +
        '<button class="btn btn-danger" type="button" data-action="card-rate" data-known="0">' + esc(t('cardUnknown')) + '</button>' +
        '<button class="btn btn-ghost" type="button" data-action="card-next">' + esc(t('next')) + icon('arrow-right') + '</button>' +
      '</div></div>';
  }
  /* ---------- 拼写测试 · AI 对手 ---------- */
  function aiLevelName() {
    return t(ui.aiLevel === 'chill' ? 'aiChill' : (ui.aiLevel === 'pro' ? 'aiPro' : 'aiNormal'));
  }
  function clearQuizAiTimers() {
    clearTimeout(ui.aiTimer);
    clearInterval(ui.aiTick);
    ui.aiTimer = ui.aiTick = null;
  }
  function quizAiValid(idx) {
    return ui.route === 'recite' && ui.mode === 'quiz' && ui.quizMode === 'ai' &&
      !ui.quizDone && ui.quizIdx === idx && !!ui.aiState;
  }
  function wrongSpelling(correct) {
    var letters = 'abcdefghijklmnopqrstuvwxyz';
    var arr = correct.split('');
    if (!arr.length) return correct;
    var times = Math.random() < 0.65 ? 1 : 2;
    for (var k = 0; k < times; k++) {
      var i = Math.floor(Math.random() * arr.length);
      var op = Math.random();
      if (op < 0.55) {
        var alt = letters.replace(arr[i], '');
        arr[i] = alt[Math.floor(Math.random() * alt.length)];
      } else if (op < 0.85 && arr.length > 1) {
        var j = Math.min(arr.length - 1, i + 1);
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      } else {
        arr[i] = letters[Math.floor(Math.random() * 26)];
      }
    }
    var res = arr.join('');
    if (res === correct) {
      var c0 = letters.replace(correct[0], '');
      res = c0[0] + res.slice(1);
    }
    return res;
  }
  function submitQuizAi(idx) {
    if (!quizAiValid(idx) || ui.aiState.submitted) return;
    clearQuizAiTimers();
    ui.aiState.submitted = true;
    var w = ui.quizList[ui.quizIdx];
    ui.aiState.correct = ui.aiState.value.toLowerCase() === w.word.slice(1, -1).toLowerCase();
    if (ui.aiState.correct) ui.aiScore++;
    updateQuizAiPanel();
  }
  function startQuizAi() {
    if (ui.quizMode !== 'ai' || ui.mode !== 'quiz' || ui.route !== 'recite' || ui.quizDone || !ui.quizList.length) return;
    if (ui.aiState && ui.aiScheduledIdx === ui.quizIdx) return;
    clearQuizAiTimers();
    var w = ui.quizList[ui.quizIdx];
    var middle = w.word.slice(1, -1).toLowerCase();
    var ok = Math.random() < (QUIZ_AI_ACC[ui.aiLevel] || 0.7);
    var target = ok ? middle : wrongSpelling(middle);
    var span = ui.aiLevel === 'pro' ? 1400 : (ui.aiLevel === 'chill' ? 4200 : 2600);
    var ms = Math.max(800, Math.min(900 + Math.random() * span, 400 + middle.length * 380));
    var idx = ui.quizIdx;
    ui.aiScheduledIdx = idx;
    ui.aiState = { target: target, value: '', submitted: false, correct: ok, ms: ms };
    var chars = target.split('');
    var step = Math.max(90, Math.floor(ms / (chars.length + 1)));
    var k = 0;
    ui.aiTick = setInterval(function () {
      if (!quizAiValid(idx)) return;
      if (k >= chars.length) {
        clearInterval(ui.aiTick); ui.aiTick = null;
        submitQuizAi(idx);
        return;
      }
      ui.aiState.value += chars[k++];
      updateQuizAiPanel();
    }, step);
    ui.aiTimer = setTimeout(function () {
      if (!quizAiValid(idx)) return;
      clearInterval(ui.aiTick); ui.aiTick = null;
      ui.aiState.value = target;
      updateQuizAiPanel();
      submitQuizAi(idx);
    }, ms + 250);
  }
  function hurryQuizAi() {
    if (ui.quizMode !== 'ai' || !ui.aiState || ui.aiState.submitted) return;
    clearQuizAiTimers();
    ui.aiState.value = ui.aiState.target;
    updateQuizAiPanel();
    var idx = ui.quizIdx;
    ui.aiTimer = setTimeout(function () { submitQuizAi(idx); }, 420);
  }
  function quizDuelBarHtml() {
    var modes = [{ id: 'solo', key: 'quizVsSolo' }, { id: 'ai', key: 'quizVsAi' }];
    var levels = ['chill', 'normal', 'pro'];
    return '<div class="quiz-duel-bar">' +
      '<div class="quiz-duel-row"><span class="quiz-duel-label">' + esc(t('contestMode')) + '</span>' +
        '<div class="setup-pills">' + modes.map(function (m) {
          return '<button type="button" class="setup-pill ' + (ui.quizMode === m.id ? 'active' : '') + '" data-action="quiz-mode" data-value="' + m.id + '">' + esc(t(m.key)) + '</button>';
        }).join('') + '</div></div>' +
      (ui.quizMode === 'ai'
        ? '<div class="quiz-duel-row"><span class="quiz-duel-label">' + esc(t('aiLevelTitle')) + '</span>' +
            '<div class="setup-pills">' + levels.map(function (lv) {
              var key = lv === 'chill' ? 'aiChill' : (lv === 'pro' ? 'aiPro' : 'aiNormal');
              return '<button type="button" class="setup-pill ' + (ui.aiLevel === lv ? 'active' : '') + '" data-action="quiz-ailevel" data-value="' + lv + '">' + esc(t(key)) + '</button>';
            }).join('') + '</div></div>'
        : '') +
      '</div>';
  }
  function quizAiInnerHtml(w) {
    var ai = ui.aiState;
    // 真人作答前只显示 AI 输入进度圆点，不展示 AI 拼出的字母
    var typed = !ai ? '' : (ui.quizAnswered ? ai.value : new Array(ai.value.length + 1).join('•'));
    var cells = w.word.split('').map(function (ch, i) {
      if (i === 0 || i === w.word.length - 1) return '<span class="spell-cell fixed">' + esc(ch) + '</span>';
      var c = typed[i - 1] || '';
      return '<span class="spell-cell ' + (c ? 'filled' : '') + '">' + esc(c) + '</span>';
    }).join('');
    var status = !ai ? t('aiThinking')
      : (ai.submitted
        ? (ui.quizAnswered
          ? (ai.correct ? t('quizAiCorrect') : t('quizAiWrong') + ' <code>' + esc(w.word) + '</code>')
          : t('quizAiDone'))
        : t('quizAiThinking'));
    return '<div class="quiz-ai-head"><span class="ai-mini-badge">AI</span><strong>' + esc(t('aiOpponent')) + ' · ' + esc(aiLevelName()) + '</strong>' +
      '<span class="quiz-ai-score">' + esc(t('quizAiScore')) + ' <b>' + ui.aiScore + '</b></span></div>' +
      '<div class="quiz-ai-letters">' + cells + '</div>' +
      '<div class="quiz-ai-status">' + status + '</div>';
  }
  function updateQuizAiPanel() {
    var node = document.getElementById('quizAiPanel');
    if (node && ui.aiState && ui.quizList[ui.quizIdx]) {
      node.innerHTML = quizAiInnerHtml(ui.quizList[ui.quizIdx]);
    }
  }
  function startQuiz(list) {
    clearQuizAiTimers();
    ui.quizList = shuffle(list).slice(0, QUIZ_SIZE);
    ui.quizIdx = 0;
    ui.quizRight = 0;
    ui.aiScore = 0;
    ui.aiState = null;
    ui.aiScheduledIdx = -1;
    ui.quizAnswered = false;
    ui.quizDone = ui.quizList.length === 0;
    ui.quizFeedback = null;
    startQuizAi();
  }
  function renderQuiz(list) {
    if (!list.length) {
      el.reciteBody.innerHTML = '<div class="empty-state"><p>' + esc(t('empty')) + '</p>' +
        '<button class="btn btn-soft" type="button" data-action="clear-filter">' + esc(t('clearFilter')) + '</button></div>';
      return;
    }
    if (!ui.quizList.length) startQuiz(list);
    if (ui.quizDone) {
      var pct = ui.quizList.length ? Math.round(ui.quizRight / ui.quizList.length * 100) : 0;
      var isAi = ui.quizMode === 'ai';
      var verdict = isAi
        ? (ui.quizRight > ui.aiScore ? t('aiWin') : (ui.quizRight < ui.aiScore ? t('aiLose') : t('aiDraw')))
        : '';
      el.reciteBody.innerHTML = '<div class="quiz-wrap quiz-result">' +
        '<div class="banner-icon" style="display:inline-grid;place-items:center;width:56px;height:56px;border-radius:16px;background:var(--primary-soft);color:var(--primary)">' + icon('trophy') + '</div>' +
        '<h3>' + esc(t('quizDone')) + '</h3>' +
        (isAi
          ? '<div class="quiz-duel-result">' +
              '<div class="qdr-side"><span>' + esc(t('quizYourScore')) + '</span><b>' + ui.quizRight + '</b></div>' +
              '<div class="qdr-vs">VS</div>' +
              '<div class="qdr-side ai"><span>' + esc(t('quizAiScore')) + ' · ' + esc(aiLevelName()) + '</span><b>' + ui.aiScore + '</b></div>' +
            '</div>' +
            '<p class="quiz-duel-verdict">' + esc(verdict) + '</p>'
          : '<p>' + esc(t('quizAccuracy', { pct: pct })) + '</p>') +
        '<button class="btn btn-primary" type="button" data-action="quiz-restart">' + icon('refresh') + esc(t('quizRetry')) + '</button>' +
        '</div>';
      return;
    }
    var w = ui.quizList[ui.quizIdx];
    if (!w) { ui.quizDone = true; renderQuiz(list); return; }
    markActivity(w.id);
    var fb = ui.quizFeedback;
    var feedbackHtml = fb
      ? '<div class="quiz-feedback ' + (fb.ok ? 'ok' : 'bad') + '">' + esc(fb.ok ? t('quizCorrect') : t('quizWrong')) + '</div>' +
        '<div class="answer-explain quiz-explain">' +
          '<div class="explain-title">' + icon('book') + esc(t('explainLabel')) + '</div>' +
          '<div class="explain-line"><b>' + esc(t('answerLabel')) + '</b> <code>' + esc(w.word) + '</code> <span class="pos-pill">' + esc(w.pos) + '</span></div>' +
          '<div class="explain-line"><b>' + esc(t('explainMeaning')) + '</b>：' + esc(primaryMeaning(w)) + (secondaryMeaning(w) ? ' <span class="explain-en">· ' + esc(secondaryMeaning(w)) + '</span>' : '') + '</div>' +
          sensesHtml(w, false) +
          (w.example ? '<div class="explain-line explain-example"><b>' + esc(t('explainExample')) + '</b>：' + esc(w.example) + (w.exampleZh ? '<em>' + esc(dispZh(w.exampleZh)) + '</em>' : '') + '</div>' : '') +
        '</div>'
      : '';
    el.reciteBody.innerHTML = '<div class="quiz-wrap">' +
      (ui.mode === 'quiz' ? quizDuelBarHtml() : '') +
      '<div class="study-top"><span>' + esc(t('cardProgress', { cur: ui.quizIdx + 1, total: ui.quizList.length })) + '</span>' +
      '<div class="progress-track study-progress"><div class="progress-fill" style="width:' + Math.round((ui.quizIdx + 1) / ui.quizList.length * 100) + '%;background:var(--primary)"></div></div></div>' +
      '<div class="quiz-label">' + esc(t('quizHint')) + '</div>' +
      '<div class="quiz-meaning">' + esc(primaryMeaning(w)) + '</div>' +
      '<div class="quiz-en">' + esc(secondaryMeaning(w)) + '</div>' +
      '<div class="quiz-pos"><span class="pos-pill">' + esc(w.pos) + '</span></div>' +
      '<input class="quiz-input" id="quizInput" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="…" ' + (ui.quizAnswered ? 'readonly' : '') + '>' +
      feedbackHtml +
      (ui.quizMode === 'ai' ? '<div class="quiz-ai-panel" id="quizAiPanel">' + quizAiInnerHtml(w) + '</div>' : '') +
      '<div class="quiz-actions">' +
        (ui.quizAnswered
          ? '<button class="btn btn-primary" type="button" data-action="quiz-next">' + esc(ui.quizIdx + 1 >= ui.quizList.length ? t('exit') : t('next')) + icon('arrow-right') + '</button>'
          : '<button class="btn btn-primary" type="button" data-action="quiz-check">' + icon('check') + esc(t('check')) + '</button>' +
            '<button class="btn btn-ghost" type="button" data-action="quiz-skip">' + esc(t('skip')) + '</button>') +
      '</div></div>';
    if (ui.quizAnswered) hurryQuizAi();
    else {
      var inp = document.getElementById('quizInput');
      if (inp) inp.focus();
    }
    startQuizAi();
  }

  /* ---------- 交互动作 ---------- */
  function toggleMaster(id) {
    var w = window.WORD_BY_ID[id];
    if (!w) return;
    markActivity(id);
    if (state.mastered[id]) {
      delete state.mastered[id];
      toast(t('toastUnmastered'));
    } else {
      state.mastered[id] = true;
      toast(t('toastMastered'));
    }
    saveState();
    refreshAll();
  }
  function toggleStar(id) {
    var w = window.WORD_BY_ID[id];
    if (!w) return;
    if (state.starred[id]) {
      delete state.starred[id];
      toast(t('toastUnstarred'));
    } else {
      state.starred[id] = true;
      toast(t('toastStarred'));
    }
    saveState();
    refreshAll();
  }
  function refreshAll() {
    renderStats();
    renderQuick();
    renderBanks();
    if (ui.route === 'recite') renderRecite();
  }
  function openBank(bankId) {
    ui.bank = bankId;
    ui.filter = 'all';
    ui.search = '';
    ui.page = 1;
    ui.cardIndex = 0;
    ui.flipped = false;
    ui.mode = 'list';
    ui.quizList = [];
    clearQuizAiTimers(); ui.aiState = null;
    el.searchInput.value = '';
    location.hash = '#/recite';
  }
  function changeMode(mode) {
    clearQuizAiTimers();
    ui.aiState = null;
    ui.aiScheduledIdx = -1;
    ui.mode = mode;
    ui.cardIndex = 0;
    ui.flipped = false;
    ui.quizList = [];
    ui.quizDone = false;
    renderToolbar();
    renderRecite();
  }
  function advanceCard(delta, known) {
    var list = filteredWords();
    if (!list.length) return;
    if (typeof known === 'boolean') {
      var w = list[ui.cardIndex];
      if (known) state.mastered[w.id] = true;
      else delete state.mastered[w.id];
      saveState();
      renderStats();
      renderBanks();
    }
    ui.cardIndex = (ui.cardIndex + delta + list.length) % list.length;
    ui.flipped = false;
    renderCard(list);
    renderBankBanner();
  }
  function checkQuiz() {
    if (ui.quizAnswered) return;
    var w = ui.quizList[ui.quizIdx];
    var inp = document.getElementById('quizInput');
    var val = inp ? inp.value.trim() : '';
    var ok = val.toLowerCase() === w.word.toLowerCase();
    ui.quizAnswered = true;
    ui.quizFeedback = { ok: ok };
    if (ok) {
      ui.quizRight++;
      state.mastered[w.id] = true;
      saveState();
    }
    renderQuiz(filteredWords());
    renderStats();
    renderBanks();
  }
  function nextQuiz() {
    clearQuizAiTimers();
    ui.quizIdx++;
    ui.aiState = null;
    ui.aiScheduledIdx = -1;
    ui.quizAnswered = false;
    ui.quizFeedback = null;
    if (ui.quizIdx >= ui.quizList.length) {
      ui.quizDone = true;
      clearQuizAiTimers();
    }
    renderQuiz(filteredWords());
    renderBankBanner();
  }

  function handleClick(e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) {
      if (!el.langWrap.contains(e.target)) {
        el.langMenu.hidden = true;
        el.langBtn.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    var action = btn.getAttribute('data-action');
    var id = btn.getAttribute('data-id');
    switch (action) {
      case 'lang': setLang(btn.getAttribute('data-lang')); break;
      case 'quick-next': nextQuick(); break;
      case 'speak': speak(window.WORD_BY_ID[id] ? window.WORD_BY_ID[id].word : id); break;
      case 'master': toggleMaster(id); break;
      case 'star': toggleStar(id); break;
      case 'open-bank': openBank(btn.getAttribute('data-bank')); break;
      case 'tab':
        ui.bank = btn.getAttribute('data-bank');
        ui.page = 1; ui.cardIndex = 0; ui.flipped = false; ui.quizList = []; ui.mode = 'list';
        clearQuizAiTimers(); ui.aiState = null;
        renderRecite();
        break;
      case 'filter': ui.filter = btn.getAttribute('data-filter'); ui.page = 1; ui.cardIndex = 0; ui.quizList = []; clearQuizAiTimers(); ui.aiState = null; renderRecite(); break;
      case 'mode': changeMode(btn.getAttribute('data-mode')); break;
      case 'quiz-mode':
        clearQuizAiTimers(); ui.aiState = null; ui.aiScheduledIdx = -1;
        ui.quizMode = btn.getAttribute('data-value');
        ui.aiScore = 0;
        renderQuiz(filteredWords());
        break;
      case 'quiz-ailevel':
        clearQuizAiTimers(); ui.aiState = null; ui.aiScheduledIdx = -1;
        ui.aiLevel = btn.getAttribute('data-value');
        renderQuiz(filteredWords());
        break;
      case 'clear-filter':
        ui.filter = 'all'; ui.search = ''; ui.page = 1; el.searchInput.value = '';
        clearQuizAiTimers(); ui.aiState = null;
        renderRecite();
        break;
      case 'page':
        ui.page += parseInt(btn.getAttribute('data-delta'), 10);
        renderList(filteredWords());
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'flip': ui.flipped = !ui.flipped; renderCard(filteredWords()); break;
      case 'card-prev': advanceCard(-1); break;
      case 'card-next': advanceCard(1); break;
      case 'card-rate': advanceCard(1, btn.getAttribute('data-known') === '1'); break;
      case 'quiz-check': checkQuiz(); break;
      case 'quiz-skip':
        ui.quizAnswered = true; ui.quizFeedback = { ok: false };
        hurryQuizAi();
        renderQuiz(filteredWords());
        break;
      case 'quiz-next': nextQuiz(); break;
      case 'quiz-restart': startQuiz(filteredWords()); renderQuiz(filteredWords()); break;
    }
  }
  function updateRoute() {
    var hash = location.hash || '#/home';
    var route = hash.indexOf('contest') !== -1 ? 'contest' : (hash.indexOf('recite') !== -1 ? 'recite' : 'home');
    var changed = route !== ui.route;
    ui.route = route;
    el.home.hidden = route !== 'home';
    el.recite.hidden = route !== 'recite';
    el.contest.hidden = route !== 'contest';
    document.querySelectorAll('.nav-link').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-route') === route);
    });
    if (route === 'contest') {
      if (window.Contest) window.Contest.activate(true);
    } else {
      if (window.Contest) window.Contest.activate(false);
      if (route !== 'recite') { clearQuizAiTimers(); ui.aiState = null; }
      if (route === 'recite') renderRecite();
      else {
        if (changed || !ui.lastQuickId) randomWord();
        updateCountdown(); renderQuick(); renderStats(); renderBanks();
      }
    }
    if (changed) window.scrollTo(0, 0);
  }

  /* ---------- 初始化 ---------- */
  el.langBtn.addEventListener('click', function () {
    var open = el.langMenu.hidden;
    el.langMenu.hidden = !open;
    el.langBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', handleClick);
  el.searchInput.addEventListener('input', function () {
    ui.search = el.searchInput.value;
    ui.page = 1;
    ui.cardIndex = 0;
    renderRecite();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      el.langMenu.hidden = true;
      el.langBtn.setAttribute('aria-expanded', 'false');
    }
    if (e.key === ' ' && ui.route === 'home') {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'button' || tag === 'select' || e.target.isContentEditable) return;
      e.preventDefault();
      nextQuick();
    }
    if (e.key === 'Enter' && ui.mode === 'quiz' && ui.route === 'recite' && e.target.id === 'quizInput') {
      e.preventDefault();
      if (ui.quizAnswered) nextQuiz(); else checkQuiz();
    }
  });
  window.addEventListener('hashchange', updateRoute);

  if (window.Contest) window.Contest.init();
  randomWord();
  markActivity(ui.lastQuickId);
  applyI18n();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  updateRoute();
})();
