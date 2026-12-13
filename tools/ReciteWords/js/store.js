/* =========================================================
   斩词 · 核心逻辑（词库索引 / 进度存储 / 记忆算法 / 单词提取 / 发音）
   纯浏览器本地运行，无任何网络依赖
   ========================================================= */
(function () {
  'use strict';

  var ZC = (window.ZC = window.ZC || {});
  var LS_KEY = 'zhanci_state_v1';
  var DAY = 24 * 60 * 60 * 1000;

  /* ------------------------- 词库 ------------------------- */
  var CAT = { A: '熟词生义', B: '核心动词名词', C: '高频抽象词', D: '阅读高频', G: '高考核心3500', C6: '六级词汇', P: '小学词汇', J: '初中词汇', X: '真题补充' };
  var bank = (window.WORDBANK || []).map(function (e) {
    return {
      w: e.w, ipa: e.ipa, pos: e.pos, common: e.common, rare: e.rare,
      ex: e.ex, exCn: e.exCn, src: e.src, cat: CAT[e.src] || e.cat || '高频词',
      vf: e.vf || null, pl: e.pl || '', ph: e.ph || [],
      cet6: !!e.cet6, pri: !!e.pri, jun: !!e.jun
    };
  });
  var bankMap = new Map();
  bank.forEach(function (e) { bankMap.set(e.w.toLowerCase(), e); });
  ZC.bank = bank;
  ZC.bankMap = bankMap;

  /* 词频（用词库例句统计），用于 OCR 纠错时在多个近似词中择优 */
  var wordFreq = new Map();
  bank.forEach(function (e) {
    var words = String(e.ex || '').toLowerCase().match(/[a-z]{3,}/g) || [];
    words.forEach(function (w) { wordFreq.set(w, (wordFreq.get(w) || 0) + 1); });
  });
  ZC.wordFreq = wordFreq;

  /* 由词条自带变形建立“变形 → 原形”索引（went → go / children → child / analyses → analysis） */
  var formIndex = new Map();
  bank.forEach(function (e) {
    if (e.vf) {
      ['s', 'past', 'pp', 'ing'].forEach(function (k) {
        var v = e.vf[k];
        if (v && !formIndex.has(String(v).toLowerCase())) formIndex.set(String(v).toLowerCase(), e);
      });
    }
    if (e.pl && !formIndex.has(e.pl.toLowerCase())) formIndex.set(e.pl.toLowerCase(), e);
  });
  ZC.formIndex = formIndex;
  function bankEntryByWord(word) {
    var w = String(word || '').toLowerCase();
    return bankMap.get(w) || formIndex.get(w) || null;
  }
  ZC.bankEntryByWord = bankEntryByWord;

  // 相近词检索用的轻量索引（避免每道题对 3700 词全量计算编辑距离）
  var bankByInitial = new Map();
  var bankByPos = new Map();
  var bankByCat = new Map();
  bank.forEach(function (e) {
    var ini = e.w.charAt(0).toLowerCase();
    if (!bankByInitial.has(ini)) bankByInitial.set(ini, []);
    bankByInitial.get(ini).push(e);
  });
  bank.forEach(function (e) {
    var p = e.pos || '词';
    var c = e.cat || '高考核心3500';
    if (!bankByPos.has(p)) bankByPos.set(p, []);
    bankByPos.get(p).push(e);
    if (!bankByCat.has(c)) bankByCat.set(c, []);
    bankByCat.get(c).push(e);
  });

  /* ------------------------- 停用词 ------------------------- */
  var STOP = new Set(
    ('a an the and or but if then than so as of to in on at by for with from into onto over under ' +
      'about after before between during through within without up down out off again further once ' +
      'here there when where why how what which who whom whose while because until unless though although ' +
      'whether not no nor yes do does did done be am is are was were been being have has had having ' +
      'will would shall should can could may might must i you he she it we they me him her us them ' +
      'my your his its our their this that these those other another such same own only very just also ' +
      'too more most much many few little some any all each every both either neither one two three ' +
      'four five six seven eight nine ten first third etc eg ie mr mrs ms dr st ll re ve ' +
      'photo photos page pages answer answers question questions test tests english chinese ' +
      'word words phonetic meaning meanings example examples unit units section sections part parts ' +
      'chapter chapters module modules lesson lessons vocabulary list pronunciation').split(/\s+/)
  );

  /* ------------------------- 词形还原 ------------------------- */
  var IRREGULAR = {
    was: 'be', were: 'be', been: 'be', being: 'be', am: 'be', is: 'be', are: 'be',
    went: 'go', goes: 'go', gone: 'go', doing: 'do', did: 'do', done: 'do', has: 'have', had: 'have',
    made: 'make', took: 'take', taken: 'take', came: 'come', saw: 'see', seen: 'see',
    got: 'get', gotten: 'get', said: 'say', found: 'find', thought: 'think',
    knew: 'know', known: 'know', gave: 'give', given: 'give', left: 'leave',
    felt: 'feel', kept: 'keep', meant: 'mean', met: 'meet', ran: 'run',
    sat: 'sit', spoke: 'speak', spoken: 'speak', stood: 'stand', told: 'tell',
    wrote: 'write', written: 'write', built: 'build', bought: 'buy', brought: 'bring',
    caught: 'catch', chose: 'choose', chosen: 'choose', drove: 'drive', driven: 'drive',
    ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall', flew: 'fly', flown: 'fly',
    forgot: 'forget', forgotten: 'forget', lay: 'lie', lain: 'lie', led: 'lead',
    lost: 'lose', paid: 'pay', rose: 'rise', risen: 'rise', sent: 'send', sold: 'sell',
    spent: 'spend', taught: 'teach', threw: 'throw', thrown: 'throw',
    understood: 'understand', wore: 'wear', worn: 'wear', won: 'win',
    children: 'child', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth', mice: 'mouse'
  };

  function lemmaCandidates(w) {
    var out = [];
    function add(x, derived) {
      if (!x) return;
      if (derived && x.length < 3) return;
      if (out.indexOf(x) === -1) out.push(x);
    }
    add(IRREGULAR[w]);
    add(w);
    if (w.slice(-3) === 'ies') add(w.slice(0, -3) + 'y', true);
    if (w.slice(-3) === 'ied') add(w.slice(0, -3) + 'y', true);
    if (w.slice(-2) === 'es') add(w.slice(0, -2), true);
    if (w.slice(-1) === 's') add(w.slice(0, -1), true);
    if (w.slice(-2) === 'ed') { add(w.slice(0, -2), true); add(w.slice(0, -1), true); }
    if (w.slice(-3) === 'ing') { add(w.slice(0, -3), true); add(w.slice(0, -3) + 'e', true); }
    if (w.slice(-2) === 'ly') add(w.slice(0, -2), true);
    if (w.slice(-2) === 'er') { add(w.slice(0, -2), true); add(w.slice(0, -1), true); }
    if (w.slice(-3) === 'est') { add(w.slice(0, -3), true); add(w.slice(0, -2), true); }
    var m = w.match(/([a-z])\1(ed|ing|er|est)$/);
    if (m) add(w.slice(0, -(m[2].length + 2)), true);
    return out;
  }

  function findBank(word) {
    var w = String(word || '').toLowerCase();
    if (bankMap.has(w)) return bankMap.get(w);
    if (formIndex.has(w)) return formIndex.get(w);
    var cands = lemmaCandidates(w);
    for (var i = 0; i < cands.length; i++) {
      if (bankMap.has(cands[i])) return bankMap.get(cands[i]);
      if (formIndex.has(cands[i])) return formIndex.get(cands[i]);
    }
    return null;
  }
  ZC.findBank = findBank;

  /* ------------------------- 状态存储 ------------------------- */
  function defaultState() {
    return {
      version: 1,
      activeDeckId: null,
      decks: [],
      progress: {},
      activity: {},
      settings: { theme: 'light', autoSpeak: true, rate: 0.9 }
    };
  }

  var memoryFallback = null;
  function readRaw() {
    try {
      var raw = window.localStorage.getItem(LS_KEY);
      if (raw) return raw;
    } catch (e) { /* ignore */ }
    return null;
  }
  function writeRaw(str) {
    try {
      window.localStorage.setItem(LS_KEY, str);
      return true;
    } catch (e) {
      return false;
    }
  }

  var state = loadState();

  function loadState() {
    var raw = readRaw();
    if (!raw) return defaultState();
    try {
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return defaultState();
      if (!Array.isArray(s.decks)) s.decks = [];
      if (!s.progress || typeof s.progress !== 'object') s.progress = {};
      if (!s.activity || typeof s.activity !== 'object') s.activity = {};
      var st = defaultState().settings;
      s.settings = Object.assign(st, s.settings || {});
      if (!s.activeDeckId || !s.decks.some(function (d) { return d.id === s.activeDeckId; })) {
        s.activeDeckId = s.decks.length ? s.decks[0].id : null;
      }
      return s;
    } catch (e) {
      return defaultState();
    }
  }

  var saveTimer = null;
  var lastSaveOk = true;

  function saveNow() {
    var ok = writeRaw(JSON.stringify(state));
    if (!ok) {
      // 存储空间不足：先丢弃非当前词单的图片再试一次
      try {
        state.decks.forEach(function (d) {
          if (d.id !== state.activeDeckId && typeof d.image === 'string' && d.image.indexOf('data:') === 0) d.image = null;
        });
        ok = writeRaw(JSON.stringify(state));
      } catch (e) { ok = false; }
    }
    lastSaveOk = ok;
    if (ZC.onSaveState) ZC.onSaveState(ok);
    return ok;
  }

  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; saveNow(); }, 80);
    if (ZC.onSaveState) ZC.onSaveState(null);
  }
  ZC.flushSave = function () {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    return saveNow();
  };
  ZC.saveState = save;
  ZC.lastSaveOk = function () { return lastSaveOk; };

  /* ------------------------- 工具 ------------------------- */
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseDay(key) {
    var p = key.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function fmtDate(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function fmtDateTime(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') +
      ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function dueLabel(dueAt) {
    if (!dueAt) return '—';
    var diff = dueAt - Date.now();
    if (diff <= 0) return '现在可复习';
    var days = Math.ceil(diff / DAY);
    if (days <= 1) return '明天复习';
    return days + ' 天后复习';
  }
  function uid(prefix) {
    return (prefix || 'd') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  ZC.util = {
    todayKey: todayKey, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    dueLabel: dueLabel, uid: uid, escapeHtml: escapeHtml, shuffle: shuffle, DAY: DAY
  };

  /* ------------------------- 单词提取 ------------------------- */
  var CONTRACTIONS = {
    "don't": 'do', dont: 'do', "doesn't": 'do', doesnt: 'do', "didn't": 'do', didnt: 'do',
    "won't": 'will', wont: 'will', "can't": 'can', cant: 'can', "couldn't": 'could', couldnt: 'could',
    "shouldn't": 'should', shouldnt: 'should', "wouldn't": 'would', wouldnt: 'would',
    "isn't": 'be', isnt: 'be', "aren't": 'be', arent: 'be', "wasn't": 'be', wasnt: 'be', "weren't": 'be', werent: 'be',
    "haven't": 'have', havent: 'have', "hasn't": 'have', hasnt: 'have', "hadn't": 'have', hadnt: 'have',
    "i'm": 'i', im: 'i', "i've": 'i', ive: 'i', "i'll": 'i', "i'd": 'i',
    "you're": 'you', youre: 'you', "you've": 'you', "you'll": 'you', "you'd": 'you',
    "we're": 'we', "we've": 'we', "we'll": 'we', "we'd": 'we',
    "they're": 'they', theyre: 'they', "they've": 'they', "they'll": 'they', "they'd": 'they',
    "he's": 'he', "she's": 'she', "it's": 'it', its: 'it', "that's": 'that', "there's": 'there',
    "here's": 'here', "what's": 'what', whats: 'what', "who's": 'who', "let's": 'let'
  };
  function normalizeApostropheWord(word) {
    var w = String(word || '').toLowerCase();
    if (CONTRACTIONS[w] !== undefined) return CONTRACTIONS[w];
    if (/'s$/.test(w) && w.length > 3) return w.slice(0, -2);
    if (/'$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function knownPart(part) {
    if (part.length < 2) return false;
    if (STOP.has(part) || bankMap.has(part) || formIndex.has(part)) return true;
    return !!findBank(part);
  }
  /* 修复 OCR 行尾丢空格产生的粘连词：homefor → home for，presentan → present an */
  function segmentKnownWord(word) {
    if (word.length < 7) return null;
    var n = word.length;
    var best = new Array(n + 1).fill(null);
    best[0] = { parts: [], bank: 0 };
    for (var i = 1; i <= n; i++) {
      var chosen = null;
      for (var j = 0; j < i; j++) {
        if (!best[j]) continue;
        var part = word.slice(j, i);
        if (part.length < 2 || part.length > 0 && !/[aeiouy]/.test(part)) continue;
        var inBank = bankMap.has(part) || formIndex.has(part) || IRREGULAR[part] || !!findBank(part);
        var stop = STOP.has(part);
        if (!inBank && !stop) continue;
        var cand = { parts: best[j].parts.concat(part), bank: best[j].bank + (inBank ? 1 : 0) };
        var candScore = cand.bank * 10 - cand.parts.length;
        var chosenScore = chosen ? chosen.bank * 10 - chosen.parts.length : -999;
        if (!chosen || candScore > chosenScore) chosen = cand;
      }
      best[i] = chosen;
    }
    var res = best[n];
    if (res && res.parts.length >= 2 && res.bank >= 1) return res.parts;
    return null;
  }
  function extractWords(text) {
    var map = new Map();
    function addToken(t) {
      if (t.length < 3) return;
      if (!/^[A-Za-z][A-Za-z']*$/.test(t)) return;
      var lower = t.toLowerCase();
      lower = normalizeApostropheWord(lower);
      if (!lower || lower.length < 3 || STOP.has(lower)) return;
      var rec = map.get(lower);
      if (!rec) { map.set(lower, { key: lower, raw: lower, count: 1 }); }
      else rec.count++;
    }
    var re = /[A-Za-z][A-Za-z'’\-]*/g;
    var m;
    while ((m = re.exec(String(text || '')))) {
      var raw = m[0].replace(/[’]/g, "'").replace(/^[-']+|[-']+$/g, '');
      var parts = raw.split('-').filter(Boolean);
      var pieces = parts.length > 1 ? parts : [raw];
      for (var i = 0; i < pieces.length; i++) {
        var t = pieces[i].replace(/^'+|'+$/g, '');
        var normalized = normalizeApostropheWord(t);
        var split = (/^[a-z]{7,}$/.test(normalized) && !knownPart(normalized)) ? segmentKnownWord(normalized) : null;
        if (split) split.forEach(addToken);
        else addToken(t);
      }
    }
    return Array.from(map.values());
  }

  function buildImportList(text) {
    var tokens = extractWords(text);
    var items = [];
    var used = new Set();
    tokens.forEach(function (t) {
      var hit = findBank(t.key);
      if (hit) {
        if (used.has(hit.w)) {
          var ex = items.find(function (x) { return x.key === hit.w; });
          if (ex) ex.count += t.count;
          return;
        }
        used.add(hit.w);
        items.push({ key: hit.w, display: hit.w, raw: hit.w, bank: hit, count: t.count, selected: true });
      } else {
        if (used.has(t.key)) return;
        used.add(t.key);
        items.push({ key: t.key, display: t.raw, raw: t.raw, bank: null, count: t.count, selected: false });
      }
    });
    // 已收录的排前面（保持出现顺序），未收录的按出现次数降序
    var matched = items.filter(function (x) { return x.bank; });
    var unknown = items.filter(function (x) { return !x.bank; }).sort(function (a, b) {
      return b.count - a.count || a.key.localeCompare(b.key);
    });
    return matched.concat(unknown);
  }
  ZC.extractWords = extractWords;
  ZC.buildImportList = buildImportList;

  /* ------------------------- 词单 ------------------------- */
  function normalizeDeckWord(token) {
    var t = String(token || '').trim();
    if (!t) return null;
    var hit = findBank(t);
    if (hit) return { k: hit.w, w: hit.w, bank: true, custom: null };
    return { k: t.toLowerCase(), w: t, bank: false, custom: null };
  }
  ZC.normalizeDeckWord = normalizeDeckWord;

  function getState() { return state; }
  function getDeck(id) {
    id = id || state.activeDeckId;
    return state.decks.find(function (d) { return d.id === id; }) || null;
  }
  function getActiveDeck() { return getDeck(state.activeDeckId); }
  function setActiveDeck(id) {
    if (getDeck(id)) { state.activeDeckId = id; save(); }
  }
  function createDeck(opts) {
    var words = (opts.words || []).map(normalizeDeckWord).filter(Boolean);
    if (!words.length) return null;
    var deck = {
      id: uid('deck'),
      name: opts.name || ('词单 ' + fmtDateTime(Date.now())),
      createdAt: Date.now(),
      image: opts.image || null,
      imageName: opts.imageName || '',
      words: words
    };
    state.decks.unshift(deck);
    state.progress[deck.id] = {};
    state.activeDeckId = deck.id;
    save();
    return deck;
  }

  /* ------------------------- 内置词书：高考 3500 / 六级词汇 ------------------------- */
  var BUILTIN_NAMES = {
    basic: '内置 · 小学初中基础词',
    gk: '内置 · 高考 3500 词',
    cet6: '内置 · 六级词汇'
  };
  function builtinTypeOf(d) {
    if (!d) return null;
    if (d.builtinType) return d.builtinType;
    if (String(d.name || '').indexOf('六级') !== -1) return 'cet6';
    if (/小学|初中/.test(String(d.name || ''))) return 'basic';
    return 'gk';
  }
  function findBuiltinDeck(type) {
    type = type || 'gk';
    var deck = state.decks.find(function (d) { return d.builtin === true && builtinTypeOf(d) === type; }) ||
      state.decks.find(function (d) { return d.name === BUILTIN_NAMES[type]; }) || null;
    if (deck && deck.builtin !== true) { deck.builtin = true; save(); }
    if (deck && !deck.builtinType) { deck.builtinType = type; save(); }
    return deck;
  }
  function getBuiltinEntries(type) {
    type = type || 'gk';
    if (type === 'cet6') {
      return bank.filter(function (e) { return e.cet6 === true; })
        .sort(function (a, b) {
          var ca = a.src === 'C6' ? 0 : 1;
          var cb = b.src === 'C6' ? 0 : 1;
          if (ca !== cb) return ca - cb;
          return a.w.toLowerCase().localeCompare(b.w.toLowerCase());
        });
    }
    if (type === 'basic') {
      return bank.filter(function (e) { return e.pri || e.jun; })
        .sort(function (a, b) {
          var ca = a.src === 'P' ? 0 : (a.src === 'J' ? 1 : 2);
          var cb = b.src === 'P' ? 0 : (b.src === 'J' ? 1 : 2);
          if (ca !== cb) return ca - cb;
          return a.w.toLowerCase().localeCompare(b.w.toLowerCase());
        });
    }
    return bank.filter(function (e) { return e.src !== 'C6' && e.src !== 'X'; })
      .sort(function (a, b) {
        var ca = a.src === 'G' ? 1 : 0;
        var cb = b.src === 'G' ? 1 : 0;
        if (ca !== cb) return ca - cb;
        return a.w.toLowerCase().localeCompare(b.w.toLowerCase());
      });
  }
  function ensureBuiltinDeck(type) {
    type = type || 'gk';
    var deck = findBuiltinDeck(type);
    if (deck) {
      if (deck.builtin !== true || deck.builtinType !== type) { deck.builtin = true; deck.builtinType = type; save(); }
      return deck;
    }
    deck = createDeck({
      name: BUILTIN_NAMES[type],
      words: getBuiltinEntries(type).map(function (e) { return e.w; }),
      image: null,
      imageName: ''
    });
    if (deck) {
      deck.builtin = true;
      deck.builtinType = type;
      save();
    }
    return deck;
  }
  ZC.BUILTIN_NAMES = BUILTIN_NAMES;
  ZC.findBuiltinDeck = findBuiltinDeck;
  ZC.ensureBuiltinDeck = ensureBuiltinDeck;
  ZC.getBuiltinEntries = getBuiltinEntries;
  ZC.getBuiltinWords = function (type) {
    return getBuiltinEntries(type).map(function (e) { return e.w; });
  };
  function deleteDeck(id) {
    var i = state.decks.findIndex(function (d) { return d.id === id; });
    if (i === -1) return false;
    state.decks.splice(i, 1);
    delete state.progress[id];
    if (state.activeDeckId === id) state.activeDeckId = state.decks.length ? state.decks[0].id : null;
    save();
    return true;
  }
  function renameDeck(id, name) {
    var d = getDeck(id);
    if (d && name) { d.name = String(name).slice(0, 40); save(); }
  }
  function addWord(deckId, token) {
    var deck = getDeck(deckId);
    if (!deck) return null;
    var dw = normalizeDeckWord(token);
    if (!dw) return null;
    var exists = deck.words.find(function (w) { return w.k === dw.k; });
    if (exists) return exists;
    deck.words.push(dw);
    save();
    return dw;
  }
  function removeWord(deckId, key) {
    var deck = getDeck(deckId);
    if (!deck) return;
    deck.words = deck.words.filter(function (w) { return w.k !== key; });
    if (state.progress[deckId]) delete state.progress[deckId][key];
    save();
  }

  function resolveWord(dw) {
    if (!dw) return null;
    var bankEntry = dw.bank ? bankMap.get(dw.k) : null;
    var merged = null;
    if (bankEntry) merged = Object.assign({}, bankEntry, dw.custom || {});
    else if (dw.custom) merged = Object.assign({}, dw.custom);
    if (!merged) merged = {};
    return {
      key: dw.k,
      w: merged.w || dw.w,
      ipa: merged.ipa || '',
      pos: merged.pos || '',
      common: merged.common || '',
      rare: merged.rare || '',
      ex: merged.ex || '',
      exCn: merged.exCn || '',
      vf: merged.vf || null,
      pl: merged.pl || '',
      ph: merged.ph || [],
      cat: bankEntry ? bankEntry.cat : '未收录',
      bank: !!bankEntry,
      customOnly: !bankEntry && !dw.custom,
      edited: !!dw.custom
    };
  }
  ZC.getWord = function (deckId, key) {
    var deck = getDeck(deckId);
    if (!deck) return null;
    var dw = deck.words.find(function (w) { return w.k === key; });
    return dw ? resolveWord(dw) : null;
  };
  ZC.resolveWord = resolveWord;
  ZC.editWord = function (deckId, key, patch) {
    var deck = getDeck(deckId);
    if (!deck) return false;
    var dw = deck.words.find(function (w) { return w.k === key; });
    if (!dw) return false;
    var base = dw.bank ? bankMap.get(dw.k) : null;
    var next = Object.assign({}, dw.custom || {});
    Object.keys(patch).forEach(function (k) {
      if (patch[k] != null && String(patch[k]).trim() !== '') next[k] = String(patch[k]).trim();
      else delete next[k];
    });
    if (base) {
      // 与词库原始值相同的字段不重复存
      ['ipa', 'pos', 'common', 'rare', 'ex', 'exCn'].forEach(function (f) {
        if (next[f] !== undefined && next[f] === base[f]) delete next[f];
      });
    }
    dw.custom = Object.keys(next).length ? next : null;
    save();
    return true;
  };

  /* ------------------------- 学习进度 ------------------------- */
  var INTERVALS = [0, 1, 2, 4, 7, 15, 30]; // 天，按复习等级

  function blankStats() {
    return { seen: 0, correct: 0, wrong: 0, streak: 0, level: 0, dueAt: 0, lastAt: 0, learnedAt: 0 };
  }
  function getProgress(deckId, key) {
    if (!state.progress[deckId]) state.progress[deckId] = {};
    var p = state.progress[deckId][key];
    if (!p) { p = blankStats(); state.progress[deckId][key] = p; }
    return p;
  }
  ZC.progress = function (deckId, key) {
    var p = state.progress[deckId] && state.progress[deckId][key];
    return p || null;
  };

  function bumpActivity(dateKey, field, n) {
    var a = state.activity[dateKey];
    if (!a) a = state.activity[dateKey] = { learned: 0, reviewed: 0, quiz: 0, correct: 0 };
    a[field] = (a[field] || 0) + (n == null ? 1 : n);
  }

  function rateLearn(deckId, key, rating) {
    var p = getProgress(deckId, key);
    var now = Date.now();
    p.seen++; p.lastAt = now; p.learnedAt = p.learnedAt || now;
    if (rating === 0) {
      p.wrong++; p.streak = 0; p.level = 0; p.dueAt = now;
    } else if (rating === 1) {
      p.streak = 0; p.level = Math.max(1, p.level); p.dueAt = now + INTERVALS[p.level] * DAY;
    } else {
      p.correct++; p.streak++;
      p.level = Math.min(INTERVALS.length - 1, Math.max(p.level, 1) + 1);
      p.dueAt = now + INTERVALS[p.level] * DAY;
    }
    bumpActivity(todayKey(), 'learned');
    save();
    return p;
  }

  function rateReview(deckId, key, remembered) {
    var p = getProgress(deckId, key);
    var now = Date.now();
    p.seen++; p.lastAt = now; p.learnedAt = p.learnedAt || now;
    if (remembered) {
      p.correct++; p.streak++;
      p.level = Math.min(INTERVALS.length - 1, p.level + 1);
      p.dueAt = now + INTERVALS[p.level] * DAY;
      // 连续记住 4 次且等级足够，视为已掌握（不再算待复习）
      if (p.level >= 4) p.dueAt = now + INTERVALS[p.level] * DAY;
    } else {
      p.wrong++; p.streak = 0; p.level = 0; p.dueAt = now;
    }
    bumpActivity(todayKey(), 'reviewed');
    save();
    return p;
  }

  function recordQuiz(deckId, key, correct) {
    var p = getProgress(deckId, key);
    var now = Date.now();
    p.seen++; p.lastAt = now; p.learnedAt = p.learnedAt || now;
    if (correct) {
      p.correct++; p.streak++;
      p.level = Math.min(INTERVALS.length - 1, Math.max(p.level, 1));
      if (!p.dueAt || p.dueAt < now) p.dueAt = now + INTERVALS[p.level] * DAY;
    } else {
      p.wrong++; p.streak = 0; p.level = 0; p.dueAt = now;
    }
    bumpActivity(todayKey(), 'quiz');
    if (correct) bumpActivity(todayKey(), 'correct');
    save();
    return p;
  }

  function isDue(p) {
    return !!(p && p.wrong > 0 && p.dueAt <= Date.now());
  }

  function learnQueue(deckId) {
    var deck = getDeck(deckId);
    if (!deck) return [];
    return deck.words.filter(function (dw) {
      var p = state.progress[deckId] && state.progress[deckId][dw.k];
      return !p || !p.learnedAt;
    }).map(function (dw) { return dw.k; });
  }

  function wrongWords(deckId) {
    var deck = getDeck(deckId);
    if (!deck) return [];
    var prog = state.progress[deckId] || {};
    return deck.words.filter(function (dw) {
      return prog[dw.k] && prog[dw.k].wrong > 0;
    });
  }

  function reviewDue(deckId) {
    return wrongWords(deckId)
      .filter(function (dw) { return isDue(state.progress[deckId][dw.k]); })
      .sort(function (a, b) {
        return (state.progress[deckId][a.k].dueAt) - (state.progress[deckId][b.k].dueAt);
      })
      .map(function (dw) { return dw.k; });
  }

  function reviewAll(deckId) {
    var prog = state.progress[deckId] || {};
    return wrongWords(deckId)
      .sort(function (a, b) { return (prog[b.k].wrong) - (prog[a.k].wrong); })
      .map(function (dw) { return dw.k; });
  }

  function quizWords(deckId) {
    var deck = getDeck(deckId);
    if (!deck) return [];
    return deck.words.filter(function (dw) {
      var w = resolveWord(dw);
      return !!(w.common || w.rare);
    });
  }

  function stats(deckId) {
    var deck = getDeck(deckId);
    if (!deck) return { total: 0, learned: 0, mastered: 0, wrong: 0, due: 0 };
    var prog = state.progress[deckId] || {};
    var out = { total: deck.words.length, learned: 0, mastered: 0, wrong: 0, due: 0 };
    deck.words.forEach(function (dw) {
      var p = prog[dw.k];
      if (!p) return;
      if (p.learnedAt) out.learned++;
      if (p.wrong > 0) {
        out.wrong++;
        if (p.dueAt <= Date.now()) out.due++;
        if (p.level >= 4) out.mastered++;
      }
    });
    return out;
  }
  ZC.stats = stats;

  function activityStats() {
    var today = state.activity[todayKey()] || { learned: 0, reviewed: 0, quiz: 0, correct: 0 };
    var total = { learned: 0, reviewed: 0, quiz: 0, correct: 0 };
    Object.keys(state.activity).forEach(function (k) {
      var a = state.activity[k];
      total.learned += a.learned || 0;
      total.reviewed += a.reviewed || 0;
      total.quiz += a.quiz || 0;
      total.correct += a.correct || 0;
    });
    return { today: today, total: total };
  }

  function streak() {
    var d = new Date();
    var key = todayKey(d);
    var hasToday = state.activity[key] && (state.activity[key].learned + state.activity[key].reviewed + state.activity[key].quiz > 0);
    if (!hasToday) d = new Date(d.getTime() - DAY);
    var n = 0;
    for (var i = 0; i < 400; i++) {
      var k = todayKey(d);
      var a = state.activity[k];
      if (a && (a.learned + a.reviewed + a.quiz > 0)) { n++; d = new Date(d.getTime() - DAY); }
      else break;
    }
    return n;
  }

  function recentDays(count) {
    var out = [];
    for (var i = count - 1; i >= 0; i--) {
      var d = new Date(Date.now() - i * DAY);
      var key = todayKey(d);
      var a = state.activity[key] || { learned: 0, reviewed: 0, quiz: 0, correct: 0 };
      out.push({
        key: key,
        label: (d.getMonth() + 1) + '/' + d.getDate(),
        learned: a.learned, reviewed: a.reviewed, quiz: a.quiz, correct: a.correct,
        total: a.learned + a.reviewed + a.quiz
      });
    }
    return out;
  }

  ZC.learnQueue = learnQueue;
  ZC.rateLearn = rateLearn;
  ZC.rateReview = rateReview;
  ZC.recordQuiz = recordQuiz;
  ZC.reviewDue = reviewDue;
  ZC.reviewAll = reviewAll;
  ZC.wrongWords = wrongWords;
  ZC.quizWords = quizWords;
  ZC.activityStats = activityStats;
  ZC.streak = streak;
  ZC.recentDays = recentDays;

  /* ------------------------- 词单切换 / 数据管理 ------------------------- */
  ZC.getActiveDeck = getActiveDeck;
  ZC.getDeck = getDeck;
  ZC.getDecks = function () {
    return state.decks.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
  };
  ZC.setActiveDeck = setActiveDeck;
  ZC.createDeck = createDeck;
  ZC.deleteDeck = deleteDeck;
  ZC.renameDeck = renameDeck;
  ZC.addWord = addWord;
  ZC.removeWord = removeWord;

  ZC.resetDeckProgress = function (deckId) {
    state.progress[deckId] = {};
    save();
  };
  ZC.resetWordProgress = function (deckId, key) {
    if (state.progress[deckId]) delete state.progress[deckId][key];
    save();
  };
  ZC.removeFromWrong = ZC.resetWordProgress;
  ZC.resetAll = function () {
    state = defaultState();
    try { window.localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ }
    saveNow();
  };
  ZC.exportState = function () { return JSON.stringify(state); };
  ZC.importState = function (json) {
    try {
      var s = JSON.parse(json);
      if (!s || typeof s !== 'object' || !Array.isArray(s.decks)) return false;
      state = loadStateFromObject(s);
      saveNow();
      return true;
    } catch (e) { return false; }
  };
  function loadStateFromObject(s) {
    var base = defaultState();
    var out = Object.assign(base, s);
    out.settings = Object.assign(defaultState().settings, s.settings || {});
    if (!Array.isArray(out.decks)) out.decks = [];
    if (!out.progress || typeof out.progress !== 'object') out.progress = {};
    if (!out.activity || typeof out.activity !== 'object') out.activity = {};
    if (!out.activeDeckId || !out.decks.some(function (d) { return d.id === out.activeDeckId; })) {
      out.activeDeckId = out.decks.length ? out.decks[0].id : null;
    }
    return out;
  }
  ZC.getState = getState;
  ZC.settings = function () { return state.settings; };
  ZC.setSetting = function (k, v) {
    state.settings[k] = v;
    if (k === 'theme') {
      try { window.localStorage.setItem('zhanci_theme', v); } catch (e) { /* ignore */ }
    }
    save();
  };
  ZC.savedTheme = function () {
    try { return window.localStorage.getItem('zhanci_theme'); } catch (e) { return null; }
  };

  /* ------------------------- 发音 ------------------------- */
  var voices = [];
  function refreshVoices() {
    try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; }
  }
  if ('speechSynthesis' in window) {
    refreshVoices();
    try { window.speechSynthesis.addEventListener('voiceschanged', refreshVoices); } catch (e) { /* ignore */ }
  }
  function pickVoice() {
    if (!voices.length) refreshVoices();
    var pref = ['aria', 'jenny', 'guy', 'natural', 'zira', 'david', 'mark'];
    var us = voices.filter(function (v) { return /^en[-_]US/i.test(v.lang); });
    for (var i = 0; i < pref.length; i++) {
      var hit = us.find(function (v) { return v.name.toLowerCase().indexOf(pref[i]) !== -1; });
      if (hit) return hit;
    }
    if (us.length) return us[0];
    var en = voices.filter(function (v) { return /^en/i.test(v.lang); });
    return en[0] || null;
  }
  ZC.speak = function (text, opts) {
    opts = opts || {};
    if (!('speechSynthesis' in window)) {
      if (ZC.toast) ZC.toast('当前浏览器不支持语音朗读，可以使用系统朗读或词典发音', 'error');
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text || ''));
      u.lang = 'en-US';
      var savedRate = 0;
      try { savedRate = parseFloat(window.localStorage.getItem('zhanci_audio_rate')); } catch (eRate) { /* ignore */ }
      var rate = opts.rate != null ? opts.rate :
        (isFinite(savedRate) && savedRate >= 0.25 && savedRate <= 2 ? savedRate : (state.settings.rate || 0.9));
      u.rate = Math.min(3, Math.max(0.25, rate));
      u.pitch = 1;
      if (opts.onend) u.onend = opts.onend;
      var v = pickVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) {
      return false;
    }
  };
  ZC.hasSpeech = function () { return 'speechSynthesis' in window; };

  /* ------------------------- 图片处理 ------------------------- */
  ZC.compressImage = function (file, maxDim, quality) {
    maxDim = maxDim || 1600;
    quality = quality || 0.82;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          URL.revokeObjectURL(url);
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var outW = Math.max(1, Math.round(w * scale));
          var outH = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = outW; canvas.height = outH;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);
          var dataUrl = canvas.toDataURL('image/jpeg', quality);
          canvas.toBlob(function (blob) {
            resolve({ dataUrl: dataUrl, blob: blob, width: outW, height: outH });
          }, 'image/jpeg', quality);
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('图片读取失败，请换一张图片'));
      };
      img.src = url;
    });
  };

  /* ------------------------- 测试题（4 个选项：词性 + 释义） ------------------------- */
  var POS_RE = /^\s*((?:(?:interj|modal|prep|pron|conj|art|aux|adv|adj|num|vi|vt|int|ad|a|v|n)\.(?:\s*[&/]\s*)?)+)/i;

  function stripPos(text) {
    var s = String(text || '').trim();
    var m = s.match(POS_RE);
    return m ? s.slice(m[0].length).trim() : s;
  }
  function wordPos(w) {
    if (w && w.pos) return w.pos;
    var m = String((w && w.common) || '').match(POS_RE);
    return m ? m[1] : '词';
  }
  function posParts(pos) {
    return String(pos || '').toLowerCase().replace(/[.&]/g, ' ').split(/\s+/).filter(Boolean);
  }
  function sharePos(a, b) {
    var A = posParts(a), B = posParts(b);
    for (var i = 0; i < A.length; i++) if (B.indexOf(A[i]) !== -1) return true;
    return false;
  }
  function prefixLen(a, b) {
    a = String(a || '').toLowerCase();
    b = String(b || '').toLowerCase();
    var n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }
  function levenshtein(a, b) {
    a = String(a || '').toLowerCase();
    b = String(b || '').toLowerCase();
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = new Array(b.length + 1);
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var cur = [i];
      for (var j2 = 1; j2 <= b.length; j2++) {
        cur[j2] = Math.min(prev[j2] + 1, cur[j2 - 1] + 1, prev[j2 - 1] + (a[i - 1] === b[j2 - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  function cjkSet(text) {
    var m = String(text || '').match(/[\u4e00-\u9fa5]/g) || [];
    var set = {};
    m.forEach(function (ch) { set[ch] = 1; });
    return set;
  }
  function meaningOverlap(a, b) {
    var A = cjkSet(a), B = cjkSet(b), n = 0;
    Object.keys(A).forEach(function (ch) { if (B[ch]) n++; });
    return n;
  }
  function optionText(w) { return stripPos(w.common); }
  function optionKey(w) { return wordPos(w) + '|' + optionText(w); }

  // 相近程度：词性一致 + 拼写相近（形近词）+ 释义共享汉字（近义词）+ 同分类
  function similarityScore(target, c) {
    var score = 0;
    if (wordPos(c) === wordPos(target)) score += 3;
    else if (sharePos(wordPos(c), wordPos(target))) score += 1.5;
    var common = prefixLen(c.w, target.w);
    if (common >= 4) score += 4;
    else if (common === 3) score += 3;
    else if (common === 2) score += 1;
    var d = levenshtein(c.w, target.w);
    if (d <= 1) score += 5;
    else if (d === 2) score += 3.5;
    else if (d === 3) score += 1.5;
    score += Math.min(3, meaningOverlap(c.common, target.common) * 0.8);
    if (c.cat === target.cat) score += 1;
    return score;
  }

  function quizPool(deckId) {
    var pool = [];
    var seen = {};
    bank.forEach(function (w) {
      if (w.common && !seen[w.w]) { seen[w.w] = 1; pool.push(w); }
    });
    if (deckId) {
      quizWords(deckId).forEach(function (dw) {
        var w = resolveWord(dw);
        if (w.common && !seen[w.w]) { seen[w.w] = 1; pool.push(w); }
      });
    }
    return pool;
  }

  function hashStr(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  function rotateSample(list, seed, count) {
    if (!list || !list.length) return [];
    var start = hashStr(String(seed || '')) % list.length;
    var out = [];
    var n = Math.min(count, list.length);
    for (var i = 0; i < n; i++) out.push(list[(start + i) % list.length]);
    return out;
  }
  // 只取「首字母相同 + 同词性 + 同分类」的候选，避免对 3700 词全量算相似度
  function candidateWords(target) {
    var out = [];
    var seen = {};
    function add(w) {
      if (!w || !w.common || w.w === target.w) return;
      var k = w.w.toLowerCase();
      if (seen[k]) return;
      seen[k] = 1;
      out.push(w);
    }
    var ini = String(target.w || '').charAt(0).toLowerCase();
    (bankByInitial.get(ini) || []).forEach(add);
    rotateSample(bankByPos.get(wordPos(target)) || [], target.w, 120).forEach(add);
    rotateSample(bankByCat.get(target.cat) || [], target.w, 80).forEach(add);
    if (out.length < 60) rotateSample(bank, target.w, 220).forEach(add);
    return out;
  }

  var scoredCache = new Map();
  function scoredCandidates(target) {
    var cacheKey = target.w + '|' + wordPos(target) + '|' + String(target.common || '').slice(0, 24);
    if (scoredCache.has(cacheKey)) return scoredCache.get(cacheKey);
    var scored = candidateWords(target).map(function (w) {
      return { w: w, score: similarityScore(target, w) };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    if (scoredCache.size > 400) scoredCache.clear();
    scoredCache.set(cacheKey, scored);
    return scored;
  }

  // 最相近的候选词（用于出干扰项 / 展示易混词）
  ZC.similarWords = function (key, n) {
    var target = findBank(key);
    if (!target) return [];
    return scoredCandidates(target).slice(0, n || 5).map(function (x) { return x.w; });
  };

  function makeQuestion(deckId, key) {
    var target = ZC.getWord(deckId, key);
    if (!target || !target.common) return null;
    var scored = scoredCandidates(target);
    var top = scored.slice(0, Math.min(14, scored.length));
    shuffle(top); // 在相近词范围里随机，每次选项不同
    var used = {};
    used[optionKey(target)] = 1;
    var distractors = [];
    for (var i = 0; i < top.length && distractors.length < 3; i++) {
      var w = top[i].w;
      var k = optionKey(w);
      if (used[k]) continue;
      used[k] = 1;
      distractors.push({ word: w, pos: wordPos(w), text: optionText(w), full: w.common, correct: false });
    }
    if (distractors.length < 3) {
      var rest = rotateSample(bank, target.w + 'fallback', 300);
      for (var j = 0; j < rest.length && distractors.length < 3; j++) {
        var w2 = rest[j];
        var k2 = optionKey(w2);
        if (used[k2] || w2.w === target.w) continue;
        used[k2] = 1;
        distractors.push({ word: w2, pos: wordPos(w2), text: optionText(w2), full: w2.common, correct: false });
      }
    }
    distractors.push({ word: target, pos: wordPos(target), text: optionText(target), full: target.common, correct: true });
    var options = shuffle(distractors);
    return {
      key: key,
      type: 'meaning',
      word: target,
      options: options,
      answerIdx: options.findIndex(function (o) { return o.correct; })
    };
  }
  ZC.makeQuestion = makeQuestion;

  ZC.buildQuiz = function (deckId, limit) {
    var words = quizWords(deckId);
    if (!words.length) return [];
    var list = shuffle(words).slice(0, limit || 20);
    var questions = [];
    list.forEach(function (dw) {
      var q = makeQuestion(deckId, dw.k);
      if (q) questions.push(q);
    });
    return questions;
  };

  ZC.stripPos = stripPos;
  ZC.wordPos = wordPos;

  /* ------------------------- 导出 ------------------------- */
  ZC.LS_KEY = LS_KEY;
  ZC.CAT = CAT;
  ZC.INTERVALS = INTERVALS;
})();
