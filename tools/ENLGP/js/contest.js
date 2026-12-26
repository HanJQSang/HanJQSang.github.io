/* ===== 每日大赛 · 全屏双人触控竞技 ===== */
(function (global) {
  'use strict';

  var LANGS = ['zh-CN', 'zh-TW', 'en', 'ja'];
  var TD_LANES = 3;
  var TD_BASE_HP = 100;
  var TD_BREACH_DMG = 18;
  var TD_COST_STD = 1;
  var TD_COST_ELITE = 2;
  var TD_LANE_CAP = 4;
  var TD_REVEAL_MS = 12000;
  var TD_LANE_KEYS = ['tdLaneTop', 'tdLaneMid', 'tdLaneBot'];
  var AI_LEVELS = {
    chill:  { acc: 0.45, minRatio: 0.44, maxRatio: 0.78 },
    normal: { acc: 0.70, minRatio: 0.28, maxRatio: 0.58 },
    pro:    { acc: 0.90, minRatio: 0.14, maxRatio: 0.36 }
  };
  var st = {
    lang: 'en',
    game: 'word',        // word | read
    difficulty: 'easy',  // easy | normal | hard
    type: 'spell',       // word: spell | guess | grammar ; read: read | listen
    mode: 'duo',         // duo | ai
    aiLevel: 'normal',   // chill | normal | pro
    totalMin: 5,
    wordPer: 15,
    readPer: 30,
    perSec: 15,
    running: false,
    totalLeft: 300,
    qLeft: 15,
    qIndex: 0,
    scores: [0, 0],
    question: null,
    subs: [null, null],
    ai: null,
    reveal: false,
    order: [],          // 本回合提交顺序，首名答对 +2，后答对 +1
    lanes: [1, 1],      // 双方部署路线：0 上 / 1 中 / 2 下
    td: null,           // 塔防战场状态（单词大赛）
    lastRound: null,
    timers: { total: null, per: null, reveal: null, ai: null, aiTick: null, aiDeploy: null },
    pool: [],
    readPool: [],
    lastQuestionKey: ''
  };
  function newTdState() {
    return { baseHp: TD_BASE_HP, ops: [], wave: 0, breached: false, log: '', seq: 0 };
  }

  function t(key, vars) {
    var dict = (global.I18N && global.I18N[st.lang]) || (global.I18N && global.I18N['en']) || {};
    var s = dict[key] != null ? dict[key] : ((global.I18N && global.I18N['en'][key]) || key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return s;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // 比赛题目中的释义始终使用简体中文，不随界面语言转换
  function dispZh(s) {
    return s;
  }
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '"><use href="#i-' + name + '"/></svg>';
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function speak(text) {
    if (!('speechSynthesis' in global)) return;
    try {
      global.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.86;
      var voices = global.speechSynthesis.getVoices();
      var en = voices.filter(function (v) { return /^en/i.test(v.lang); })[0];
      if (en) u.voice = en;
      global.speechSynthesis.speak(u);
    } catch (e) { /* 忽略不支持语音的环境 */ }
  }
  function stopSpeak() {
    try { if ('speechSynthesis' in global) global.speechSynthesis.cancel(); } catch (e) {}
  }
  function wordMeaning(w) {
    var exam = w.senses && w.senses.exam && w.senses.exam.zh;
    return exam || w.zh;
  }
  function simpleMeaning(w) {
    return w.zh;
  }
  function difficultyRangeKey() {
    return st.difficulty === 'easy' ? 'diffEasy' : (st.difficulty === 'normal' ? 'diffNormal' : 'diffHard');
  }
  function isAiMode() { return st.mode === 'ai'; }
  function aiLevelKey() {
    return st.aiLevel === 'chill' ? 'aiChill' : (st.aiLevel === 'pro' ? 'aiPro' : 'aiNormal');
  }
  function aiLevelName() { return t(aiLevelKey()); }
  function playerLabel(p) {
    if (p === 0) return isAiMode() ? t('you') : t('contestPlayer1');
    return isAiMode() ? t('aiOpponent') : t('contestPlayer2');
  }
  function poolIds() {
    return st.difficulty === 'easy' ? ['primary', 'junior']
      : (st.difficulty === 'normal' ? ['junior', 'senior'] : ['senior', 'cet']);
  }

  function buildPool() {
    var ids = poolIds();
    var seen = {};
    var out = [];
    (global.WORD_BANKS || []).forEach(function (b) {
      if (ids.indexOf(b.id) === -1) return;
      b.words.forEach(function (w) {
        var k = w.word.toLowerCase();
        if (seen[k]) return;
        seen[k] = true;
        out.push(w);
      });
    });
    st.pool = out;
    st.readPool = (global.READING_ARTICLES || []).filter(function (a) {
      return a.difficulty === st.difficulty;
    });
  }

  /* ---------- 题库生成 ---------- */
  function makeSpellQuestion() {
    var pool = st.pool.filter(function (w) {
      return /^[a-z]{3,12}$/.test(w.word.toLowerCase()) && w.word.indexOf(' ') === -1;
    });
    if (!pool.length) pool = st.pool;
    var w = rand(pool);
    return {
      kind: 'spell',
      word: w.word,
      answer: w.word.toLowerCase(),
      pos: w.pos,
      meaning: wordMeaning(w),
      sub: w.en,
      display: w.word[0] + w.word.slice(1, -1).replace(/[a-z]/gi, '_') + w.word.slice(-1),
      need: w.word.length - 2,
      wordObj: w
    };
  }
  function makeGuessQuestion() {
    var conf = global.CONFUSABLES || {};
    var pool = st.pool.filter(function (w) {
      var lw = w.word.toLowerCase();
      if (!/^[a-z]{3,14}$/.test(lw)) return false;
      var cands = conf[lw] || [];
      return cands.filter(function (c) { return c && c !== lw; }).length >= 3;
    });
    if (!pool.length) pool = st.pool.filter(function (w) { return /^[a-z]{3,14}$/.test(w.word.toLowerCase()); });
    var byWord = {};
    (global.ALL_WORDS || []).forEach(function (w) {
      var k = w.word.toLowerCase();
      if (!byWord[k]) byWord[k] = w;
    });
    var w = null, distractors = [], distractorWords = [];
    for (var tries = 0; tries < 60; tries++) {
      var candW = rand(pool);
      var cands = conf[candW.word.toLowerCase()] || [];
      var correctMeaning = simpleMeaning(candW);
      var usable = [];
      var seenMeaning = {};
      seenMeaning[correctMeaning] = true;
      cands.forEach(function (cw) {
        var o = byWord[cw];
        if (!o) return;
        var m = simpleMeaning(o);
        if (!m || seenMeaning[m]) return;
        seenMeaning[m] = true;
        usable.push({ word: o.word, meaning: m });
      });
      if (usable.length >= 3) {
        w = candW;
        distractorWords = shuffle(usable).slice(0, 3);
        distractors = distractorWords.map(function (d) { return d.meaning; });
        break;
      }
    }
    if (!w) {
      w = rand(pool);
      var fallbackObjs = shuffle((global.ALL_WORDS || []).filter(function (o) {
        return o.word.toLowerCase() !== w.word.toLowerCase() && simpleMeaning(o) !== simpleMeaning(w);
      })).slice(0, 3);
      distractorWords = fallbackObjs.map(function (o) { return { word: o.word, meaning: simpleMeaning(o) }; });
      distractors = distractorWords.map(function (d) { return d.meaning; });
    }
    var options = shuffle([simpleMeaning(w)].concat(distractors));
    return {
      kind: 'guess',
      word: w.word,
      answer: 0,
      options: options,
      correctIndex: options.indexOf(simpleMeaning(w)),
      pos: w.pos,
      meaning: wordMeaning(w),
      wordObj: w,
      distractorWords: distractorWords
    };
  }
  function makeGrammarQuestion() {
    var bank = global.GRAMMAR_QUESTIONS || [];
    if (!bank.length) return makeGuessQuestion();
    var candidates = bank.filter(function (g) { return g.source !== st.lastQuestionKey; });
    if (!candidates.length) candidates = bank;
    var g = rand(candidates);
    st.lastQuestionKey = g.source;
    var order = shuffle(g.options.map(function (o, i) { return { text: o, correct: i === g.answer }; }));
    return {
      kind: 'grammar',
      sentence: g.sentence,
      prompt: g.prompt,
      source: g.source,
      options: order.map(function (o) { return o.text; }),
      correctIndex: order.findIndex(function (o) { return o.correct; }),
      explain: g.explain || ''
    };
  }
  function typeKey() {
    if (st.game === 'read') return st.type === 'listen' ? 'typeListen' : 'typeRead';
    return st.type === 'grammar' ? 'typeGrammar' : (st.type === 'guess' ? 'typeGuess' : 'typeSpell');
  }
  function makeReadQuestion() {
    var pool = st.readPool.length ? st.readPool : (global.READING_ARTICLES || []);
    var candidates = pool.filter(function (a) { return a.title !== st.lastQuestionKey; });
    if (!candidates.length) candidates = pool;
    var a = rand(candidates);
    st.lastQuestionKey = a.title;
    return {
      kind: 'read',
      title: a.title,
      isListen: st.type === 'listen',
      text: st.type === 'listen' ? a.ipa : a.text,
      plain: a.text,
      poolWords: a.poolWords || [],
      question: a.question,
      options: a.options,
      correctIndex: a.answer,
      explain: a.explain || ''
    };
  }
  function nextQuestion() {
    clearAiDeployTimer();
    if (st.game === 'word' && st.td && st.qIndex > 0) {
      resolveTdRound();
      if (st.td.breached) { finishDuel(1); return; }
    }
    if (st.game === 'word') {
      st.question = st.type === 'grammar' ? makeGrammarQuestion()
        : (st.type === 'guess' ? makeGuessQuestion() : makeSpellQuestion());
      st.perSec = st.wordPer;
    } else {
      st.question = makeReadQuestion();
      st.perSec = st.readPer;
    }
    st.qLeft = st.perSec;
    st.qIndex++;
    st.subs = [null, null];
    st.ai = null;
    st.order = [];
    st.lastRound = null;
    st.reveal = false;
    clearAiTimers();
    renderArena();
    startPerTimer();
    scheduleAi();
  }
  function clampPerSec(v) {
    return Math.max(5, Math.min(120, parseInt(v, 10) || 15));
  }

  /* ---------- AI 对手 ---------- */
  function clearAiTimers() {
    clearTimeout(st.timers.ai);
    clearInterval(st.timers.aiTick);
    st.timers.ai = st.timers.aiTick = null;
  }
  function clearAiDeployTimer() {
    clearTimeout(st.timers.aiDeploy);
    st.timers.aiDeploy = null;
  }
  function aiStillValid(idx) {
    return st.running && !st.reveal && st.qIndex === idx && !!st.ai;
  }
  function wrongMiddle(correct) {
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
  function scheduleAi() {
    clearAiTimers();
    if (!isAiMode() || !st.running || !st.question) return;
    var q = st.question;
    var cfg = AI_LEVELS[st.aiLevel] || AI_LEVELS.normal;
    var idx = st.qIndex;
    var ok = Math.random() < cfg.acc;
    var isSpell = q.kind === 'spell';
    var minR = cfg.minRatio + (isSpell ? 0.10 : 0);
    var maxR = cfg.maxRatio + (isSpell ? 0.16 : 0);
    var ratio = minR + Math.random() * Math.max(0.01, maxR - minR);
    var totalMs = Math.max(450, Math.min(st.perSec * 1000 * 0.9, st.perSec * 1000 * ratio));
    var target;
    if (isSpell) {
      var middle = q.answer.slice(1, -1);
      target = ok ? middle : wrongMiddle(middle);
    } else {
      var choice = ok ? q.correctIndex : Math.floor(Math.random() * (q.options.length - 1));
      if (!ok && choice >= q.correctIndex) choice++;
      target = choice;
    }
    // AI 选择进攻路线：优先避开已有蓝方重兵的路线
    var laneScore = [0, 1, 2].map(function (ln) {
      var defend = (st.td && st.td.ops || []).filter(function (o) { return o.side === 0 && o.lane === ln; })
        .reduce(function (a, o) { return a + o.hp; }, 0);
      return defend + Math.random() * 30;
    });
    st.lanes[1] = laneScore.indexOf(Math.min.apply(null, laneScore));
    st.ai = {
      value: '', target: target, submitted: false, correct: ok,
      choice: isSpell ? -1 : target, totalMs: totalMs
    };
    if (isSpell) {
      var chars = target.split('');
      var step = Math.max(70, Math.floor(totalMs / (chars.length + 1)));
      var k = 0;
      st.timers.aiTick = setInterval(function () {
        if (!aiStillValid(idx)) return;
        if (k >= chars.length) {
          clearInterval(st.timers.aiTick); st.timers.aiTick = null;
          aiSubmit(idx);
          return;
        }
        st.ai.value += chars[k++];
        updateAiSpellDisplay();
      }, step);
      st.timers.ai = setTimeout(function () {
        if (!aiStillValid(idx)) return;
        clearInterval(st.timers.aiTick); st.timers.aiTick = null;
        st.ai.value = target;
        updateAiSpellDisplay();
        aiSubmit(idx);
      }, totalMs + 300);
    } else {
      st.timers.ai = setTimeout(function () { aiSubmit(idx); }, totalMs);
    }
  }
  function aiSubmit(idx) {
    if (!aiStillValid(idx) || st.ai.submitted) return;
    clearAiTimers();
    st.ai.submitted = true;
    if (st.order.indexOf(1) === -1) st.order.push(1);
    var isSpell = st.question.kind === 'spell';
    st.subs[1] = {
      value: isSpell ? st.ai.value : '',
      choice: isSpell ? -1 : st.ai.choice,
      submitted: true,
      correct: isSpell
        ? st.ai.value.toLowerCase() === st.question.answer.slice(1, -1)
        : st.ai.choice === st.question.correctIndex
    };
    checkBothDone();
    if (!st.reveal) renderArena();
  }
  // AI 使用自己的分数自行选择路线并部署干员
  function scheduleAiDeploy() {
    clearAiDeployTimer();
    if (!isAiMode() || !st.running || !st.reveal || st.game !== 'word' || !st.td) return;
    var aiDeployOnce = function () {
      if (!st.running || !st.reveal || !st.td || st.scores[1] < TD_COST_STD) return;
      var laneScore = [0, 1, 2].map(function (ln) {
        var defend = (st.td.ops || []).filter(function (o) { return o.side === 0 && o.lane === ln; })
          .reduce(function (a, o) { return a + o.hp; }, 0);
        var mine = (st.td.ops || []).filter(function (o) { return o.side === 1 && o.lane === ln; }).length;
        return defend + mine * 16 + Math.random() * 28;
      });
      var lane = laneScore.indexOf(Math.min.apply(null, laneScore));
      var eliteOdds = st.aiLevel === 'pro' ? 0.75 : (st.aiLevel === 'normal' ? 0.5 : 0.25);
      var tier = (st.scores[1] >= TD_COST_ELITE && Math.random() < eliteOdds) ? 2 : 1;
      if (!deployOperator(1, lane, tier)) deployOperator(1, lane, 1);
    };
    st.timers.aiDeploy = setTimeout(function () {
      aiDeployOnce();
      if (st.aiLevel === 'pro' && st.running && st.reveal && st.scores[1] >= TD_COST_STD && Math.random() < 0.55) {
        st.timers.aiDeploy = setTimeout(aiDeployOnce, 1100);
      }
    }, 500 + Math.random() * 700);
  }
  function hurryAi() {
    if (!isAiMode() || !st.ai || st.ai.submitted || !st.timers.ai) return;
    var idx = st.qIndex;
    var remain = Math.max(280, Math.min(900, st.qLeft * 1000 * 0.14));
    clearTimeout(st.timers.ai);
    clearInterval(st.timers.aiTick);
    st.timers.aiTick = null;
    if (st.question && st.question.kind === 'spell') {
      st.ai.value = st.ai.target;
      updateAiSpellDisplay();
    }
    st.timers.ai = setTimeout(function () { aiSubmit(idx); }, remain);
  }
  function aiMaskValue() {
    var v = (st.ai && st.ai.value) || '';
    // 真人完成作答前，只显示输入进度圆点，不泄露 AI 的拼写内容
    return st.reveal ? v : new Array(v.length + 1).join('•');
  }
  function updateAiSpellDisplay() {
    var node = document.getElementById('aiSpellDisp');
    if (node && st.question && st.ai) node.innerHTML = spellMaskValueHtml(st.question, aiMaskValue());
  }

  /* ---------- 全屏 ---------- */
  function enterFullscreen() {
    var arena = document.getElementById('contestArena');
    if (!arena) return;
    arena.hidden = false;
    arena.classList.add('is-fs');
    document.body.classList.add('contest-active');
    if (arena.requestFullscreen) {
      var p = arena.requestFullscreen();
      if (p && p.catch) p.catch(function () { /* 预览环境不支持时使用 CSS 全屏兜底 */ });
    } else if (arena.webkitRequestFullscreen) {
      try { arena.webkitRequestFullscreen(); } catch (e) {}
    }
  }
  function exitFullscreen() {
    var arena = document.getElementById('contestArena');
    if (arena) arena.classList.remove('is-fs');
    document.body.classList.remove('contest-active');
    if (document.fullscreenElement && document.exitFullscreen) {
      var p = document.exitFullscreen();
      if (p && p.catch) p.catch(function () {});
    }
  }

  /* ---------- 计时 ---------- */
  function clearTimers() {
    clearInterval(st.timers.total);
    clearInterval(st.timers.per);
    clearTimeout(st.timers.reveal);
    clearAiTimers();
    clearAiDeployTimer();
    st.timers.total = st.timers.per = st.timers.reveal = null;
  }
  function startTimers() {
    clearTimers();
    st.timers.total = setInterval(function () {
      if (st.reveal) return; // 揭晓正确答案与解析时暂停总计时
      st.totalLeft--;
      updateTotalDisplay();
      if (st.totalLeft <= 0) finishDuel();
    }, 1000);
  }
  function startPerTimer() {
    clearInterval(st.timers.per);
    st.timers.per = setInterval(function () {
      st.qLeft--;
      updatePerDisplay();
      if (st.qLeft <= 0) {
        clearInterval(st.timers.per);
        revealQuestion(true);
      }
    }, 1000);
  }
  function updateTotalDisplay() {
    var node = document.getElementById('arenaTotalTime');
    if (node) node.textContent = fmtTime(Math.max(0, st.totalLeft));
  }
  function updatePerDisplay() {
    var node = document.getElementById('arenaPerTime');
    if (node) {
      node.textContent = Math.max(0, st.qLeft) + 's';
      node.classList.toggle('is-urgent', st.qLeft <= 5);
    }
    var bars = document.querySelectorAll('.arena-qbar-fill');
    for (var i = 0; i < bars.length; i++) {
      bars[i].style.width = Math.max(0, Math.min(100, st.qLeft / st.perSec * 100)) + '%';
    }
  }
  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ---------- 设置页 ---------- */
  function renderLobby() {
    var root = document.getElementById('contestLobby');
    if (!root) return;
    var games = [
      { id: 'word', title: 'gameWordTitle', desc: 'gameWordDesc', icon: 'keyboard', cls: 'game-word' },
      { id: 'read', title: 'gameReadTitle', desc: 'gameReadDesc', icon: 'book', cls: 'game-read' }
    ];
    var diffs = ['easy', 'normal', 'hard'];
    var types = st.game === 'word'
      ? [{ id: 'spell', key: 'typeSpell' }, { id: 'guess', key: 'typeGuess' }, { id: 'grammar', key: 'typeGrammar' }]
      : [{ id: 'read', key: 'typeRead' }, { id: 'listen', key: 'typeListen' }];
    var total = st.game === 'word' ? st.totalMin : st.totalMin;
    root.innerHTML =
      '<div class="page-head">' +
        '<h1>' + esc(t('contestTitle')) + '</h1>' +
        '<p>' + esc(t('contestSub')) + '</p>' +
      '</div>' +
      '<div class="contest-setup">' +
        '<div class="setup-block">' +
          '<div class="setup-label">' + esc(t('contestGame')) + '</div>' +
          '<div class="game-cards">' + games.map(function (g) {
            return '<button type="button" class="game-card ' + g.cls + (st.game === g.id ? ' active' : '') + '" data-c="game" data-value="' + g.id + '">' +
              '<span class="game-card-icon">' + icon(g.icon) + '</span>' +
              '<strong>' + esc(t(g.title)) + '</strong>' +
              '<small>' + esc(t(g.desc)) + '</small>' +
              '</button>';
          }).join('') + '</div>' +
        '</div>' +
        '<div class="setup-grid">' +
          '<div class="setup-block">' +
            '<div class="setup-label">' + esc(t('contestMode')) + '</div>' +
            '<div class="setup-pills">' +
              [{ id: 'duo', key: 'modeDuo' }, { id: 'ai', key: 'modeVsAi' }].map(function (m) {
                return '<button type="button" class="setup-pill ' + (st.mode === m.id ? 'active' : '') + '" data-c="mode" data-value="' + m.id + '">' + esc(t(m.key)) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          (st.mode === 'ai'
            ? '<div class="setup-block">' +
                '<div class="setup-label">' + esc(t('aiLevelTitle')) + '</div>' +
                '<div class="setup-pills">' +
                  ['chill', 'normal', 'pro'].map(function (lv) {
                    var key = lv === 'chill' ? 'aiChill' : (lv === 'pro' ? 'aiPro' : 'aiNormal');
                    return '<button type="button" class="setup-pill ' + (st.aiLevel === lv ? 'active' : '') + '" data-c="ailevel" data-value="' + lv + '">' + esc(t(key)) + '</button>';
                  }).join('') +
                '</div>' +
              '</div>'
            : '') +
        '</div>' +
        (st.mode === 'ai' ? '<p class="setup-grammar-note setup-ai-note">' + esc(t('contestVsAiNote')) + '</p>' : '') +
        '<div class="setup-grid">' +
          '<div class="setup-block">' +
            '<div class="setup-label">' + esc(t('contestDifficulty')) + '</div>' +
            '<div class="setup-pills">' + diffs.map(function (d) {
              return '<button type="button" class="setup-pill ' + (st.difficulty === d ? 'active' : '') + '" data-c="diff" data-value="' + d + '">' + esc(t(d === 'easy' ? 'diffEasy' : d === 'normal' ? 'diffNormal' : 'diffHard')) + '</button>';
            }).join('') + '</div>' +
          '</div>' +
          '<div class="setup-block">' +
            '<div class="setup-label">' + esc(t('contestType')) + '</div>' +
            '<div class="setup-pills">' + types.map(function (ty) {
              return '<button type="button" class="setup-pill ' + (st.type === ty.id ? 'active' : '') + '" data-c="type" data-value="' + ty.id + '">' + esc(t(ty.key)) + '</button>';
            }).join('') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="setup-grid setup-nums">' +
          '<label class="setup-num"><span>' + esc(t('contestTotalTime')) + '</span>' +
            '<input type="number" id="cfgTotal" min="1" max="60" value="' + total + '" data-c="total"></label>' +
          '<label class="setup-num"><span>' + esc(t('contestPerTime')) + '</span>' +
            '<input type="number" id="cfgPer" min="5" max="120" value="' + (st.game === 'read' ? st.readPer : st.wordPer) + '" data-c="per"></label>' +
        '</div>' +
        (st.game === 'word'
          ? '<p class="setup-grammar-note setup-td-rule">' + esc(t('tdRule')) + '</p>' +
            (st.type === 'grammar'
              ? '<p class="setup-grammar-note">' + esc(t('contestGrammarNote', { n: (global.GRAMMAR_QUESTIONS || []).length })) + '</p>'
              : '')
          : '') +
        '<div class="setup-start">' +
          '<button type="button" class="btn btn-primary btn-xl" data-c="start">' + icon('spark') + esc(t('contestStart')) + '</button>' +
          '<p class="setup-tip">' + esc(t('contestFullscreenTip')) + '</p>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 正确答案与解析 ---------- */
  function answerText(q) {
    if (q.kind === 'grammar' || q.kind === 'guess' || q.kind === 'read') {
      return String.fromCharCode(65 + q.correctIndex) + '. ' + q.options[q.correctIndex];
    }
    return q.word;
  }
  function wordExplainLines(q) {
    var w = q.wordObj;
    var lines = [];
    lines.push('<div class="explain-line"><b>' + esc(t('answerLabel')) + '</b> <code>' + esc(q.word) + '</code> <span class="pos-pill">' + esc(q.pos) + '</span></div>');
    if (w) {
      lines.push('<div class="explain-line"><b>' + esc(t('explainMeaning')) + '</b>：' + esc(w.zh) + (w.en ? ' <span class="explain-en">· ' + esc(w.en) + '</span>' : '') + '</div>');
      var senses = w.senses || {};
      var exam = senses.exam && senses.exam.zh;
      var rare = senses.rare && senses.rare.zh;
      if (exam && exam !== w.zh) lines.push('<div class="explain-line"><b>' + esc(t('explainExam')) + '</b>：' + esc(exam) + '</div>');
      if (rare && rare !== (global.NO_RARE_SENSE && global.NO_RARE_SENSE.zh)) lines.push('<div class="explain-line"><b>' + esc(t('explainRare')) + '</b>：' + esc(rare) + '</div>');
      if (w.example) lines.push('<div class="explain-line explain-example"><b>' + esc(t('explainExample')) + '</b>：' + esc(w.example) + (w.exampleZh ? '<em>' + esc(dispZh(w.exampleZh)) + '</em>' : '') + '</div>');
    }
    if (q.distractorWords && q.distractorWords.length) {
      lines.push('<div class="explain-line explain-confuse"><b>' + esc(t('explainConfusable')) + '</b>：' +
        q.distractorWords.map(function (d) { return esc(d.word) + '（' + esc(d.meaning) + '）'; }).join('、') + '</div>');
    }
    return lines.join('');
  }
  function answerExplainHtml(q) {
    var body = '';
    if (q.kind === 'grammar' || q.kind === 'read') {
      body = '<div class="explain-line"><b>' + esc(t('answerLabel')) + '</b> ' + esc(answerText(q)) + '</div>' +
        '<div class="explain-line"><b>' + esc(t('explainLabel')) + '</b>：' + esc(q.explain || '') + '</div>';
    } else {
      body = wordExplainLines(q);
    }
    return '<div class="answer-explain"><div class="explain-title">' + icon('book') + esc(t('explainLabel')) + '</div>' + body + '</div>';
  }

  /* ---------- 单词大赛 · 塔防战场 ---------- */
  function tdDeployBarHtml(p) {
    if (st.game !== 'word') return '';
    if (p === 1 && isAiMode()) {
      return '<div class="td-deploy-bar is-ai-auto">' +
        '<span class="td-deploy-label">' + esc(t('tdAiAutoDeploy')) + '</span>' +
        '<span class="td-deploy-cost">' + esc(t('tdDeployCostNote', { std: TD_COST_STD, elite: TD_COST_ELITE })) + '</span>' +
        '</div>';
    }
    var lane = st.lanes[p];
    var same = ((st.td && st.td.ops) || []).filter(function (o) { return o.side === p && o.lane === lane; }).length;
    var full = same >= TD_LANE_CAP;
    var laneBtns = TD_LANE_KEYS.map(function (k, i) {
      return '<button type="button" class="td-lane-btn ' + (lane === i ? 'active' : '') + '"' +
        ' data-c="lane" data-p="' + p + '" data-lane="' + i + '"' + (!st.running ? ' disabled' : '') + '>' +
        esc(t(k)) + '</button>';
    }).join('');
    function tierBtn(tier, cost, key) {
      var disabled = !st.running || st.scores[p] < cost || full;
      return '<button type="button" class="td-op-btn ' + (tier === 2 ? 'elite' : '') + '"' +
        ' data-c="deploy" data-p="' + p + '" data-tier="' + tier + '"' + (disabled ? ' disabled' : '') + '>' +
        esc(t(key)) + '</button>';
    }
    return '<div class="td-deploy-bar">' +
      '<div class="td-deploy-row"><span class="td-deploy-label">' + esc(t('tdDeploy')) + '</span>' + laneBtns + '</div>' +
      '<div class="td-deploy-row td-deploy-actions">' +
        tierBtn(1, TD_COST_STD, 'tdDeployStd') +
        tierBtn(2, TD_COST_ELITE, 'tdDeployElite') +
      '</div>' +
    '</div>';
  }
  function tdFieldHtml() {
    var td = st.td || newTdState();
    var lanesHtml = '';
    for (var lane = 0; lane < TD_LANES; lane++) {
      var ops = td.ops.filter(function (o) { return o.lane === lane; }).map(function (o) {
        var pct = Math.max(3, Math.min(96, o.pos));
        var hpPct = Math.max(0, Math.round(o.hp / o.maxHp * 100));
        return '<div class="td-op side-' + o.side + (o.tier === 2 ? ' elite' : '') + '" style="left:' + pct + '%"' +
          ' title="' + esc(o.side === 0 ? t('tdDefender') : t('tdAttacker')) + '">' +
          '<span class="td-op-badge">' + (o.tier === 2 ? '★' : '') + (o.side === 0 ? '盾' : '刃') + '</span>' +
          '<span class="td-op-hp"><i style="width:' + hpPct + '%"></i></span></div>';
      }).join('');
      lanesHtml += '<div class="td-lane"><span class="td-lane-tag">' + esc(t(TD_LANE_KEYS[lane])) + '</span>' +
        '<div class="td-track"><span class="td-zone blue"></span><span class="td-zone red"></span>' + ops + '</div></div>';
    }
    return '<div class="td-field">' +
      '<div class="td-head">' +
        '<span class="td-side-tag blue">' + esc(t('tdBlueRole')) + ' · ' + esc(t('tdBase')) +
          ' <b>' + td.baseHp + '%</b><span class="td-hpbar"><i style="width:' + td.baseHp + '%"></i></span></span>' +
        '<span class="td-center"><b>' + esc(t('tdWave', { n: td.wave })) + '</b>' + (td.log ? '<em>' + esc(td.log) + '</em>' : '') + '</span>' +
        '<span class="td-side-tag red">' + esc(t('tdRedRole')) + '</span>' +
      '</div>' +
      '<div class="td-lanes">' + lanesHtml + '</div>' +
    '</div>';
  }
  function tdDeploy(side, lane, tier) {
    var td = st.td;
    var same = td.ops.filter(function (o) { return o.side === side && o.lane === lane; });
    if (same.length >= TD_LANE_CAP) return null;
    var hp = side === 0 ? (tier === 2 ? 46 : 28) : (tier === 2 ? 38 : 24);
    var atk = side === 0 ? (tier === 2 ? 16 : 10) : (tier === 2 ? 13 : 8);
    var op = {
      id: 'op' + (++td.seq),
      side: side, lane: lane, tier: tier,
      pos: side === 0 ? (20 + Math.random() * 10) : (86 - Math.random() * 8),
      hp: hp, maxHp: hp, atk: atk
    };
    td.ops.push(op);
    return op;
  }
  // 双方各自手动部署，消耗自己的分数
  function deployOperator(side, lane, tier) {
    if (!st.running || st.game !== 'word' || !st.td) return false;
    var cost = tier === 2 ? TD_COST_ELITE : TD_COST_STD;
    if (st.scores[side] < cost) return false;
    var op = tdDeploy(side, lane, tier);
    if (!op) return false;
    st.scores[side] -= cost;
    var key = side === 0
      ? (tier === 2 ? 'tdBlueElite' : 'tdBlueDeploy')
      : (tier === 2 ? 'tdRedElite' : 'tdRedDeploy');
    st.td.log = t(key, { lane: t(TD_LANE_KEYS[lane]), cost: cost });
    renderArena();
    if (st.reveal) {
      clearTimeout(st.timers.reveal);
      st.timers.reveal = setTimeout(advanceAfterReveal, TD_REVEAL_MS);
    }
    return true;
  }
  function advanceAfterReveal() {
    if (!st.reveal || !st.running) return;
    nextQuestion();
  }
  function resolveTdRound() {
    if (st.game !== 'word') return;
    var td = st.td || (st.td = newTdState());
    td.wave++;
    var notes = [];
    for (var step = 0; step < 6; step++) {
      for (var lane = 0; lane < TD_LANES; lane++) {
        var blues = td.ops.filter(function (o) { return o.lane === lane && o.side === 0; })
          .sort(function (a, b) { return b.pos - a.pos; });
        var reds = td.ops.filter(function (o) { return o.lane === lane && o.side === 1; })
          .sort(function (a, b) { return a.pos - b.pos; });
        reds.forEach(function (red) {
          var target = null;
          for (var i = 0; i < blues.length; i++) {
            if (blues[i].hp > 0 && blues[i].pos <= red.pos && red.pos - blues[i].pos <= 18) {
              target = blues[i]; break;
            }
          }
          if (target) {
            target.hp -= red.atk;
            red.hp -= target.atk;
          } else {
            red.pos -= 6;
            if (red.pos <= 4) {
              td.baseHp = Math.max(0, td.baseHp - TD_BREACH_DMG);
              red.hp = 0;
              notes.push(t('tdBreach', { dmg: TD_BREACH_DMG }));
            }
          }
        });
      }
      td.ops = td.ops.filter(function (o) { return o.hp > 0; });
    }
    if (notes.length) td.log = notes.slice(-2).join(' · ');
    td.breached = td.baseHp <= 0;
  }

  /* ---------- 对战画面 ---------- */
  function renderArena() {
    var arena = document.getElementById('contestArena');
    if (!arena) return;
    var q = st.question;
    if (!q) return;
    var isRead = q.kind === 'read';
    var promptHtml = '';
    if (q.kind === 'spell') {
      promptHtml =
        '<div class="arena-spell-head">' +
          '<span class="pos-pill">' + esc(q.pos) + '</span>' +
          '<span class="arena-meaning">' + esc(q.meaning) + '</span>' +
          (q.sub && q.sub !== q.meaning ? '<span class="arena-sub">' + esc(q.sub) + '</span>' : '') +
        '</div>' +
        '<div class="arena-spell-word">' + spellMaskHtml(q, 0) + '</div>' +
        '<p class="arena-hint">' + esc(t('contestSpellHint')) + '</p>';
    } else if (q.kind === 'guess') {
      promptHtml =
        '<div class="arena-guess-word">' + esc(q.word) + '</div>' +
        '<div class="arena-guess-meta"><span class="pos-pill">' + esc(q.pos) + '</span></div>' +
        '<p class="arena-hint">' + esc(t('contestGuessHint')) + '</p>';
    } else if (q.kind === 'grammar') {
      promptHtml =
        '<div class="arena-grammar-head">' +
          '<span class="arena-read-title">' + esc(q.source) + '</span>' +
          '<span class="bank-chip">' + esc(t('typeGrammar')) + '</span>' +
        '</div>' +
        '<div class="arena-grammar-sentence">' + esc(q.sentence).replace(/______/g, '<span class="blank-slot">______</span>') + '</div>' +
        '<p class="arena-hint">' + esc(t('contestGrammarHint')) + '</p>';
    } else {
      promptHtml =
        '<div class="arena-read-head">' +
          '<span class="arena-read-title">' + esc(q.title) + '</span>' +
          '<button type="button" class="btn btn-soft btn-sm" data-c="audio">' + icon('volume') + esc(t('contestPlayAudio')) + '</button>' +
        '</div>' +
        '<div class="arena-passage ' + (q.isListen ? 'is-ipa' : '') + '">' +
          (q.isListen ? '<div class="ipa-label">IPA</div>' : '') +
          '<p>' + esc(q.text) + '</p>' +
        '</div>' +
        (q.isListen ? '<p class="arena-hint">' + esc(t('contestIpaHint')) + '</p>' : '<p class="arena-hint">' + esc(t('contestReadHint')) + '</p>') +
        '<div class="arena-question">' + esc(q.question) + '</div>' +
        (!q.isListen && q.poolWords.length ? '<div class="arena-poolwords">' + q.poolWords.slice(0, 14).map(function (w) { return '<span>' + esc(w) + '</span>'; }).join('') + '</div>' : '');
    }

    var playersHtml = [0, 1].map(function (p) {
      var isAiSide = p === 1 && isAiMode();
      var delta = st.reveal && st.lastRound ? st.lastRound[p].delta : 0;
      return '<div class="arena-side side-' + p + (isAiSide ? ' is-ai' : '') + '" data-player-side="' + p + '">' +
        '<div class="side-head">' +
          '<div class="side-name"><span class="side-badge">' + (isAiSide ? 'AI' : 'P' + (p + 1)) + '</span><strong>' + esc(playerLabel(p)) + (isAiSide ? ' · ' + esc(aiLevelName()) : '') + '</strong></div>' +
          '<div class="side-score"><span>' + esc(t('contestScore')) + '</span><b>' + st.scores[p] + '</b>' +
            (st.reveal && delta ? '<em class="td-delta ' + (delta > 0 ? 'plus' : 'minus') + '">' + (delta > 0 ? '+' : '') + delta + '</em>' : '') +
          '</div>' +
        '</div>' +
        '<div class="side-qbar"><div class="arena-qbar-fill" style="width:' + Math.round(st.qLeft / st.perSec * 100) + '%"></div></div>' +
        '<div class="side-body">' + (isAiSide ? aiSideBodyHtml(q) : sideBodyHtml(q, p)) + '</div>' +
      '</div>';
    }).join('');

    arena.classList.toggle('is-td', st.game === 'word');
    arena.innerHTML =
      '<div class="arena-topbar">' +
        '<div class="arena-top-left">' +
          '<span class="arena-game-title">' + esc(t(st.game === 'word' ? 'gameWordTitle' : 'gameReadTitle')) + '</span>' +
          '<span class="arena-chip">' + esc(t(difficultyRangeKey())) + '</span>' +
          '<span class="arena-chip">' + esc(t(typeKey())) + '</span>' +
          (isAiMode() ? '<span class="arena-chip ai-chip">' + esc(t('contestAiTag', { level: aiLevelName() })) + '</span>' : '') +
        '</div>' +
        '<div class="arena-top-right">' +
          '<span class="arena-timer-cell"><small>' + esc(t('contestQuestion')) + '</small><b>' + st.qIndex + '</b></span>' +
          '<span class="arena-timer-cell"><small>' + esc(t('contestTimeLeft')) + '</small><b id="arenaTotalTime">' + fmtTime(Math.max(0, st.totalLeft)) + '</b></span>' +
          '<span class="arena-timer-cell per"><small>单题</small><b id="arenaPerTime">' + Math.max(0, st.qLeft) + 's</b></span>' +
          '<button type="button" class="btn btn-danger btn-sm" data-c="exit">' + icon('close') + esc(t('contestExit')) + '</button>' +
        '</div>' +
      '</div>' +
      (st.game === 'word' ? tdFieldHtml() : '') +
      '<div class="arena-prompt">' + promptHtml + '</div>' +
      '<div class="arena-split">' + playersHtml + '</div>' +
      (st.reveal ? '<div class="arena-reveal-bar">' +
        '<div class="reveal-main"><span>' + esc(t('contestAnswer', { ans: answerText(q) })) + '</span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-c="next">' + esc(t('next')) + icon('arrow-right') + '</button></div>' +
        answerExplainHtml(q) +
      '</div>' : '');
    updatePerDisplay();
  }

  function spellMaskValueHtml(q, typed) {
    var word = q.word;
    var out = '';
    for (var i = 0; i < word.length; i++) {
      if (i === 0 || i === word.length - 1) {
        out += '<span class="spell-cell fixed">' + esc(word[i]) + '</span>';
      } else {
        var ch = typed[i - 1] || '';
        out += '<span class="spell-cell ' + (ch ? 'filled' : '') + '">' + esc(ch || '') + '</span>';
      }
    }
    return out;
  }
  function spellMaskHtml(q, p) {
    var sub = st.subs[p];
    return spellMaskValueHtml(q, sub ? sub.value : '');
  }

  function sideBodyHtml(q, p) {
    var sub = st.subs[p];
    var deployBar = tdDeployBarHtml(p);
    var fb = '';
    if (st.reveal) {
      var ok = sub && sub.correct;
      fb = '<div class="side-feedback ' + (ok ? 'ok' : 'bad') + '">' +
        (ok ? esc(t('contestCorrect')) : esc(t('contestWrong'))) +
        (q.kind === 'spell' ? ' <code>' + esc(q.word) + '</code>' : '') + '</div>';
    } else if (sub && sub.submitted) {
      fb = '<div class="side-feedback waiting">' + esc(t('contestSubmitted')) + '</div>';
    }
    if (q.kind === 'spell') {
      var kbRows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
      var keys = kbRows.map(function (row) {
        return '<div class="kb-row">' + row.split('').map(function (c) {
          return '<button type="button" class="kb-key" data-c="kb" data-p="' + p + '" data-key="' + c + '">' + c.toUpperCase() + '</button>';
        }).join('') + '</div>';
      }).join('');
      return deployBar + '<div class="side-spell-wrap">' +
        '<div class="side-spell-display" id="spellDisp' + p + '">' + spellMaskHtml(q, p) + '</div>' +
        fb +
        '<div class="touch-kb">' + keys +
          '<div class="kb-row kb-actions">' +
            '<button type="button" class="kb-key kb-fn" data-c="kb" data-p="' + p + '" data-key="DEL">' + esc(t('contestDel')) + '</button>' +
            '<button type="button" class="kb-key kb-fn" data-c="kb" data-p="' + p + '" data-key="CLEAR">' + esc(t('contestClear')) + '</button>' +
            '<button type="button" class="kb-key kb-go" data-c="kb" data-p="' + p + '" data-key="SUBMIT">' + esc(t('contestSubmit')) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    var letters = ['A', 'B', 'C', 'D'];
    var correct = q.kind === 'guess' ? q.correctIndex : q.correctIndex;
    var opts = q.options.map(function (o, idx) {
      var isPicked = sub && sub.choice === idx;
      var cls = 'side-option';
      if (st.reveal) {
        if (idx === correct) cls += ' is-correct';
        else if (isPicked) cls += ' is-wrong';
      } else if (isPicked) cls += ' is-picked';
      return '<button type="button" class="' + cls + '" data-c="choice" data-p="' + p + '" data-idx="' + idx + '"' +
        (st.reveal || (sub && sub.submitted) ? ' disabled' : '') + '>' +
        '<span class="opt-letter">' + letters[idx] + '</span>' +
        '<span class="opt-text">' + esc(o) + '</span>' +
        '</button>';
    }).join('');
    return deployBar + fb + '<div class="side-options">' + opts + '</div>';
  }

  function aiSideBodyHtml(q) {
    var deployBar = tdDeployBarHtml(1);
    var ai = st.ai || { value: '', submitted: false, correct: false, choice: -1 };
    var sub = st.subs[1];
    var isSpell = q.kind === 'spell';
    var ok = !!(sub && sub.correct);
    var status = st.reveal
      ? (ok ? t('contestCorrect') : t('contestWrong'))
      : (ai.submitted ? t('aiSubmitted') : t('aiThinking'));
    if (isSpell) {
      var value = st.reveal ? (sub ? sub.value : '') : aiMaskValue();
      var fb = st.reveal
        ? '<div class="side-feedback ' + (ok ? 'ok' : 'bad') + '">' + esc(status) + ' <code>' + esc(q.word) + '</code></div>'
        : '<div class="side-feedback waiting">' + esc(status) + '</div>';
      return deployBar + '<div class="side-spell-wrap ai-spell-wrap">' +
        '<div class="side-spell-display" id="aiSpellDisp">' + spellMaskValueHtml(q, value) + '</div>' +
        fb +
        '<div class="ai-brain"><span class="ai-brain-dot"></span>' + esc(t('aiOpponent')) + ' · ' + esc(aiLevelName()) + '</div>' +
        '</div>';
    }
    var letters = ['A', 'B', 'C', 'D'];
    // AI 的选项只在真人完成作答、进入揭晓后才展示，避免提前泄露答案
    var picked = st.reveal ? (sub ? sub.choice : -1) : -1;
    var pickedHtml = picked >= 0 && q.options[picked] != null
      ? '<div class="ai-picked ' + (st.reveal ? (ok ? 'is-correct' : 'is-wrong') : '') + '">' +
          '<span class="opt-letter">' + letters[picked] + '</span>' +
          '<span class="opt-text">' + esc(q.options[picked]) + '</span>' +
        '</div>'
      : '';
    return deployBar + '<div class="ai-choice-panel">' +
      '<div class="side-feedback ' + (st.reveal ? (ok ? 'ok' : 'bad') : 'waiting') + '">' + esc(status) + '</div>' +
      (st.reveal && !ok ? '<div class="ai-answer-note">' + esc(t('contestAnswer', { ans: letters[q.correctIndex] + '. ' + q.options[q.correctIndex] })) + '</div>' : '') +
      pickedHtml +
      '<div class="ai-brain"><span class="ai-brain-dot"></span>' + esc(t('aiOpponent')) + ' · ' + esc(aiLevelName()) + '</div>' +
      '</div>';
  }

  function updateSpellDisplay(p) {
    var node = document.getElementById('spellDisp' + p);
    if (node && st.question) node.innerHTML = spellMaskHtml(st.question, p);
  }

  /* ---------- 作答与判定 ---------- */
  function handleKb(p, key) {
    if (p === 1 && isAiMode()) return;
    if (st.reveal || !st.question || st.question.kind !== 'spell') return;
    if (!st.subs[p]) st.subs[p] = { value: '', submitted: false, correct: false };
    var sub = st.subs[p];
    if (sub.submitted) return;
    var need = st.question.need;
    if (key === 'DEL') sub.value = sub.value.slice(0, -1);
    else if (key === 'CLEAR') sub.value = '';
    else if (key === 'SUBMIT') {
      if (sub.value.length < need) return;
      sub.submitted = true;
      sub.correct = sub.value.toLowerCase() === st.question.answer.slice(1, -1);
      if (st.order.indexOf(p) === -1) st.order.push(p);
      checkBothDone();
      if (!st.reveal) renderArena();
      return;
    } else if (/^[a-z]$/.test(key) && sub.value.length < need) {
      sub.value += key;
    }
    updateSpellDisplay(p);
    var side = document.querySelector('[data-player-side="' + p + '"] .side-body');
    if (side) {
      var old = side.querySelector('.side-feedback');
      if (old) old.remove();
      side.insertAdjacentHTML('afterbegin', '<div class="side-feedback waiting">' + esc(t('contestSpellHint')) + '</div>');
    }
  }
  function handleChoice(p, idx) {
    if (p === 1 && isAiMode()) return;
    if (st.reveal || !st.question) return;
    if (st.subs[p] && st.subs[p].submitted) return;
    st.subs[p] = { choice: idx, submitted: true, correct: idx === st.question.correctIndex };
    if (st.order.indexOf(p) === -1) st.order.push(p);
    checkBothDone();
    if (!st.reveal) renderArena();
  }
  function checkBothDone() {
    if (st.subs[0] && st.subs[0].submitted && st.subs[1] && st.subs[1].submitted) {
      clearInterval(st.timers.per);
      revealQuestion(false);
    } else if (st.subs[0] && st.subs[0].submitted) {
      hurryAi();
    }
  }
  function revealQuestion(timedOut) {
    if (st.reveal || !st.question) return;
    st.reveal = true;
    clearInterval(st.timers.per);
    clearAiTimers();
    var first = st.order.length ? st.order[0] : -1;
    st.lastRound = [];
    for (var p = 0; p < 2; p++) {
      var sub = st.subs[p];
      var ok = !!(sub && sub.correct);
      var delta = 0;
      if (st.game === 'word') {
        // 先回答并正确 +2，后回答并正确 +1，回答错误 -1
        delta = ok ? (first === p ? 2 : 1) : (sub && sub.submitted ? -1 : 0);
      } else {
        delta = ok ? 1 : 0;
      }
      st.scores[p] += delta;
      st.subs[p] = {
        submitted: !!(sub && sub.submitted), correct: ok,
        choice: sub ? sub.choice : -1, value: sub ? sub.value : '', delta: delta
      };
      st.lastRound.push({ player: p, delta: delta, lane: st.lanes[p] });
    }
    renderArena();
    if (st.game === 'word' && isAiMode()) scheduleAiDeploy();
    st.timers.reveal = setTimeout(advanceAfterReveal, st.game === 'word' ? TD_REVEAL_MS : (timedOut ? 6500 : 5500));
  }
  function finishDuel(breachSide) {
    clearTimers();
    stopSpeak();
    st.running = false;
    var arena = document.getElementById('contestArena');
    if (!arena) return;
    var winner = breachSide != null ? (breachSide === 0 ? 1 : 2)
      : (st.scores[0] > st.scores[1] ? 1 : (st.scores[1] > st.scores[0] ? 2 : 0));
    var title = breachSide != null ? t('tdBreachWin')
      : (isAiMode()
        ? (winner === 1 ? t('aiWin') : (winner === 2 ? t('aiLose') : t('aiDraw')))
        : (winner === 1 ? t('contestWinner1') : (winner === 2 ? t('contestWinner2') : t('contestDraw'))));
    arena.innerHTML =
      '<div class="arena-result">' +
        '<div class="result-trophy">' + icon('trophy') + '</div>' +
        '<h2>' + esc(t('contestResult')) + '</h2>' +
        '<div class="result-winner">' + esc(title) + '</div>' +
        '<div class="result-scores">' +
          '<div class="result-side p1"><span>' + esc(playerLabel(0)) + '</span><b>' + st.scores[0] + '</b></div>' +
          '<div class="result-vs">VS</div>' +
          '<div class="result-side p2"><span>' + esc(playerLabel(1)) + (isAiMode() ? ' · ' + esc(aiLevelName()) : '') + '</span><b>' + st.scores[1] + '</b></div>' +
        '</div>' +
        (st.game === 'word' && st.td
          ? '<p class="result-td-note">' + esc(t('tdBase')) + '：' + st.td.baseHp + '% · ' + esc(t('tdWave', { n: st.td.wave })) + '</p>'
          : '') +
        '<div class="result-actions">' +
          '<button type="button" class="btn btn-primary btn-xl" data-c="again">' + icon('refresh') + esc(t('contestAgain')) + '</button>' +
          '<button type="button" class="btn btn-ghost" data-c="back">' + esc(t('contestBack')) + '</button>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 启动 / 退出 ---------- */
  function startDuel() {
    var totalInput = document.getElementById('cfgTotal');
    var perInput = document.getElementById('cfgPer');
    if (totalInput) st.totalMin = Math.max(1, Math.min(60, parseInt(totalInput.value, 10) || 5));
    if (perInput) {
      if (st.game === 'read') st.readPer = clampPerSec(perInput.value);
      else st.wordPer = clampPerSec(perInput.value);
    }
    buildPool();
    st.totalLeft = st.totalMin * 60;
    st.qIndex = 0;
    st.scores = [0, 0];
    st.order = [];
    st.lanes = [1, 1];
    st.lastRound = null;
    st.td = st.game === 'word' ? newTdState() : null;
    st.lastQuestionKey = '';
    st.ai = null;
    clearAiTimers();
    clearAiDeployTimer();
    st.running = true;
    enterFullscreen();
    startTimers();
    nextQuestion();
  }
  function leaveArena() {
    clearTimers();
    stopSpeak();
    st.running = false;
    st.ai = null;
    exitFullscreen();
    var arena = document.getElementById('contestArena');
    if (arena) { arena.hidden = true; arena.innerHTML = ''; }
    renderLobby();
  }

  /* ---------- 事件 ---------- */
  function handleClick(e) {
    var btn = e.target.closest('[data-c]');
    if (!btn) return;
    var c = btn.getAttribute('data-c');
    var val = btn.getAttribute('data-value');
    if (c === 'game') {
      st.game = val;
      st.type = val === 'word' ? 'spell' : 'read';
      st.perSec = val === 'word' ? st.wordPer : st.readPer;
      renderLobby();
    } else if (c === 'diff') {
      st.difficulty = val;
      renderLobby();
    } else if (c === 'type') {
      st.type = val;
      renderLobby();
    } else if (c === 'mode') {
      st.mode = val;
      renderLobby();
    } else if (c === 'ailevel') {
      st.aiLevel = val;
      renderLobby();
    } else if (c === 'total' || c === 'per') {
      // 输入时由 change 事件同步，无需重绘
    } else if (c === 'start') {
      startDuel();
    } else if (c === 'exit') {
      leaveArena();
    } else if (c === 'again') {
      startDuel();
    } else if (c === 'back') {
      leaveArena();
    } else if (c === 'next') {
      clearTimeout(st.timers.reveal);
      if (st.running) nextQuestion();
    } else if (c === 'audio') {
      if (st.question && st.question.plain) speak(st.question.plain);
    } else if (c === 'kb') {
      handleKb(parseInt(btn.getAttribute('data-p'), 10), btn.getAttribute('data-key'));
    } else if (c === 'choice') {
      handleChoice(parseInt(btn.getAttribute('data-p'), 10), parseInt(btn.getAttribute('data-idx'), 10));
    } else if (c === 'lane') {
      var lp = parseInt(btn.getAttribute('data-p'), 10);
      if (!st.running || (lp === 1 && isAiMode())) return;
      st.lanes[lp] = parseInt(btn.getAttribute('data-lane'), 10) || 0;
      renderArena();
    } else if (c === 'deploy') {
      var dp = parseInt(btn.getAttribute('data-p'), 10);
      var dtier = parseInt(btn.getAttribute('data-tier'), 10) === 2 ? 2 : 1;
      if (dp === 1 && isAiMode()) return;
      deployOperator(dp, st.lanes[dp], dtier);
    }
  }
  function handleChange(e) {
    if (e.target.id === 'cfgTotal') st.totalMin = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 5));
    if (e.target.id === 'cfgPer') {
      if (st.game === 'read') st.readPer = clampPerSec(e.target.value);
      else st.wordPer = clampPerSec(e.target.value);
    }
  }
  function handleKeydown(e) {
    if (e.key === 'Escape' && st.running) {
      e.preventDefault();
      leaveArena();
    }
  }
  function onFullscreenChange() {
    if (!document.fullscreenElement && st.running) leaveArena();
  }

  function init() {
    document.addEventListener('click', handleClick);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    renderLobby();
  }
  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) return;
    st.lang = lang;
    renderLobby();
    if (st.running && st.question) renderArena();
  }
  function activate(active) {
    if (!active && st.running) leaveArena();
  }

  global.Contest = { init: init, setLang: setLang, activate: activate, leave: leaveArena };
})(window);
