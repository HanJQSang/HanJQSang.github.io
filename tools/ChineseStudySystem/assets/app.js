/* ============================================================
   语文学习系统 · 核心
   数据存储 / 路由 / 首页 / 早读 / 声量检测 / 通用组件
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 基础工具 ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const today = () => ymd(new Date());
  const weekKey = d => {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
    return ymd(t);
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtTime = s => {
    s = Math.max(0, Math.round(s));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  };
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const norm = s => String(s || '').replace(/[\s\u3000]/g, '').replace(/[，。！？；：、“”‘’（）《》〈〉·—…,\.!\?;:"'\(\)\[\]]/g, '');
  const starsHTML = n => {
    let h = '';
    for (let i = 0; i < 3; i++) h += '<span class="' + (i < n ? 'on' : '') + '">★</span>';
    return h;
  };

  /* ---------------- 状态存储 ---------------- */
  const KEY = 'yuwen_learning_system_v1';
  const DEFAULT = () => ({
    week: weekKey(new Date()),
    stars: 0,
    starLog: {},
    levels: {},
    wrong: [],
    tagStats: {},
    poems: {},
    sound: [],
    zaodu: { date: '', done: [] },
    flags: { date: '', wy: false, shici: false, sound: false },
    daily: { date: '', count: 0 },
    streak: { last: '', days: 0 },
    idiomSet: 'A',
    idiomDate: '',
    name: '我',
    soundMuted: false
  });
  let S = DEFAULT();

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { }
    let data = {};
    if (raw) { try { data = JSON.parse(raw) || {}; } catch (e) { data = {}; } }
    Object.assign(S, DEFAULT(), data);   // 保持对象引用，供各模块共享
    rollWeek();
    rollDay();
    save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  function rollWeek() {
    const wk = weekKey(new Date());
    if (S.week !== wk) { S.week = wk; S.stars = 0; S.starLog = {}; }
  }
  function rollDay() {
    const t = today();
    if (S.zaodu.date !== t) S.zaodu = { date: t, done: [] };
    if (S.flags.date !== t) S.flags = { date: t, wy: false, shici: false, sound: false };
    if (S.daily.date !== t) S.daily = { date: t, count: 0 };
  }
  function addStars(n) {
    if (!n) return;
    const before = titleOf(S.stars).name;
    S.stars += n;
    S.starLog[today()] = (S.starLog[today()] || 0) + n;
    save();
    const after = titleOf(S.stars);
    if (after.name !== before) setTimeout(() => titleUp(before, after), 240);
  }
  function titleOf(stars) {
    let t = TITLES[0];
    TITLES.forEach(x => { if (stars >= x.star) t = x; });
    return t;
  }
  function wrongActive() { return S.wrong.filter(w => !w.mastered); }
  function tagAcc(tag) {
    const st = S.tagStats[tag];
    if (!st || !st.t) return null;
    return Math.round(st.c / st.t * 100);
  }
  function overallAcc() {
    let c = 0, t = 0;
    Object.keys(S.tagStats).forEach(k => { c += S.tagStats[k].c; t += S.tagStats[k].t; });
    return t ? Math.round(c / t * 100) : null;
  }

  /* ---------------- 通用组件 ---------------- */
  let toastTimer = 0;
  function toast(msg, icon) {
    const box = $('#toast');
    $('#toastText').textContent = msg;
    box.querySelector('.ic').textContent = icon || '✓';
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('show'), 2400);
  }
  function modal(opt) {
    const root = $('#modalRoot');
    /* 未显式提供操作按钮时，始终补一个「知道了」确认按钮，避免出现无法确认/关闭的弹窗 */
    const acts = (opt.actions && opt.actions.length) ? opt.actions.slice() : [{ label: '知道了', cls: 'btn-primary' }];
    const actions = acts.map((a, i) =>
      '<button class="btn ' + (a.cls || 'btn-ghost') + '" data-act="' + i + '">' + esc(a.label) + '</button>').join('');
    root.innerHTML =
      '<div class="modal-mask"><div class="modal' + (opt.wide ? ' modal-wide' : '') + '">' +
      '<h3>' + esc(opt.title || '') + '</h3>' +
      '<button class="modal-x" data-act-close title="关闭" aria-label="关闭">×</button>' +
      '<div class="modal-body">' + (opt.html || '<p>' + esc(opt.text || '') + '</p>') + '</div>' +
      (actions ? '<div class="modal-actions">' + actions + '</div>' : '') +
      '</div></div>';
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('.modal-mask').addEventListener('click', e => { if (e.target.classList.contains('modal-mask')) close(); });
    const x = root.querySelector('[data-act-close]');
    if (x) x.addEventListener('click', close);
    acts.forEach((a, i) => {
      const btn = root.querySelector('[data-act="' + i + '"]');
      if (btn) btn.addEventListener('click', () => { close(); if (a.fn) a.fn(); });
    });
    return close;
  }
  function burst(stars, title, desc, silent) {
    if (!silent) SFX.star();
    const root = $('#burstRoot');
    root.innerHTML = '<div class="star-burst"><div class="box">' +
      '<div class="ss">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</div>' +
      '<div class="tt">' + esc(title) + '</div>' +
      '<div class="dd">' + esc(desc) + '</div></div></div>';
    setTimeout(() => { root.innerHTML = ''; }, 1800);
  }

  /* ---------------- 音效：纯 Web Audio 合成（古筝 / 磬），不依赖音频文件 ---------------- */
  const SFX = {
    ctx: null,
    ac() {
      if (S.soundMuted) return null;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch (e) { return null; }
    },
    pluck(freq, delay, dur, vol) {
      const ac = this.ac(); if (!ac) return;
      const t0 = ac.currentTime + (delay || 0);
      const osc = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(5200, freq * 3.4), t0);
      lp.Q.setValueAtTime(1.1, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.85));
      osc.connect(lp); lp.connect(g); g.connect(ac.destination);
      osc.start(t0); osc.stop(t0 + (dur || 0.85) + 0.06);
    },
    bell(freq, delay, dur, vol) {
      const ac = this.ac(); if (!ac) return;
      const t0 = ac.currentTime + (delay || 0);
      [[1, 1], [2.02, 0.46], [2.97, 0.24], [4.12, 0.1]].forEach(h => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * h[0], t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime((vol || 0.11) * h[1], t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 1.5));
        o.connect(g); g.connect(ac.destination);
        o.start(t0); o.stop(t0 + (dur || 1.5) + 0.06);
      });
    },
    star() { [523.25, 659.25, 783.99].forEach((f, i) => this.pluck(f, i * 0.07, 0.68, 0.13)); },
    levelUp() {
      [523.25, 587.33, 659.25, 783.99, 880].forEach((f, i) => this.pluck(f, i * 0.1, 0.9, 0.14));
      this.bell(1046.5, 0.5, 1.9, 0.1);
    },
    academy() {
      this.bell(392, 0, 2.0, 0.12);
      this.pluck(659.25, 0.16, 0.8, 0.1);
      this.pluck(880, 0.3, 0.9, 0.09);
    },
    unlock() { this.pluck(659.25, 0, 0.5, 0.11); this.pluck(987.77, 0.13, 0.6, 0.1); }
  };

  /* ---------------- 水墨升阶特效 ---------------- */
  const SEAL = { '童生': '童', '秀才': '秀', '举人': '举', '进士': '进', '翰林学士': '翰' };
  const sealChar = name => SEAL[name] || String(name || '').slice(0, 1);

  function titleUp(from, to) {
    SFX.levelUp();
    const root = $('#burstRoot');
    if (!root) return;
    const drops = Array.from({ length: 16 }, (_, i) => {
      const a = i * 22.5, d = 96 + (i % 6) * 26, dl = ((i % 8) * 0.035).toFixed(2);
      return '<i style="--a:' + a + 'deg;--d:' + d + 'px;--dl:' + dl + 's"></i>';
    }).join('');
    root.innerHTML = '<div class="ink-up">' +
      '<div class="ink-wash"></div>' +
      '<div class="ink-drops">' + drops + '</div>' +
      '<div class="ink-card">' +
      '<div class="seal">' + esc(sealChar(to.name)) + '</div>' +
      '<div class="up-tag">晋 升</div>' +
      '<div class="up-title">' + esc(to.name) + '</div>' +
      '<div class="up-sub">' + esc(to.desc || '') + '</div>' +
      '<div class="up-from">原为「' + esc(from) + '」</div>' +
      '</div></div>';
    setTimeout(() => { if (root.querySelector('.ink-up')) root.innerHTML = ''; }, 3200);
  }

  function academyDone(name, sub) {
    SFX.academy();
    const root = $('#burstRoot');
    if (!root) return;
    root.innerHTML = '<div class="ink-banner"><span class="bar"></span>' +
      '<b>' + esc(name) + '</b><span>' + esc(sub || '书院点亮 · 灯火通明，可开启下一关') + '</span></div>';
    setTimeout(() => { if (root.querySelector('.ink-banner')) root.innerHTML = ''; }, 2800);
  }

  function updateSoundBtn() {
    const b = $('#btnSfx');
    if (!b) return;
    b.textContent = S.soundMuted ? '🔇' : '🔊';
    b.classList.toggle('off', !!S.soundMuted);
    b.title = S.soundMuted ? '音效已关闭，点击开启' : '音效已开启，点击关闭';
  }

  function toggleSound() {
    S.soundMuted = !S.soundMuted;
    save();
    updateSoundBtn();
    if (S.soundMuted) toast('已静音，升级与点亮音效将不再播放', '🔇');
    else { SFX.unlock(); toast('音效已开启', '🔊'); }
  }

  /* ---------------- 大字阅读面板 ---------------- */
  let readSize = 26;
  function openReader(opt) {
    const root = $('#readerRoot');
    const paras = (opt.lines || []).map((l, i) =>
      '<p' + (i === 0 ? ' class="hi"' : '') + '>' + (i === 0 ? '<span>' + esc(l) + '</span>' : esc(l)) + '</p>').join('');
    root.innerHTML =
      '<div class="reader">' +
      '<div class="reader-panel">' +
      '<div class="reader-head">' +
      '<div><h3>' + esc(opt.title) + '</h3><div class="meta">' + esc(opt.meta || '') + '</div></div>' +
      '<div class="reader-tools">' +
      '<div class="font-ctrl fs-slider-wrap"><span class="fs-ic">A</span><input type="range" class="fs-slider" id="fsRange" min="20" max="40" step="1" value="' + readSize + '" aria-label="拖动调整字号"><span class="fs-val" id="fsLabel">' + readSize + ' 号</span></div>' +
      '<button class="btn btn-ghost btn-sm" data-close="1">关闭 ESC</button>' +
      '</div></div>' +
      '<div class="reader-body" id="readerBody">' + paras + '</div>' +
      '<div class="reader-foot"><span class="tip">' + esc(opt.tip || '') + '</span></div>' +
      '</div></div>';
    const body = $('#readerBody');
    body.style.setProperty('--read-size', readSize + 'px');
    const rng = $('#fsRange', root);
    rng.addEventListener('input', () => {
      readSize = clamp(Number(rng.value), 20, 40);
      body.style.setProperty('--read-size', readSize + 'px');
      $('#fsLabel').textContent = readSize + ' 号';
    });
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', e => { if (e.target.classList.contains('reader')) close(); });
  }

  /* ---------------- 路由 ---------------- */
  const VIEWS = ['home', 'zaodu', 'wenyan', 'shici', 'sound', 'ask', 'stu'];
  const RENDER = {};
  let currentView = 'home';

  function showView(name) {
    if (VIEWS.indexOf(name) < 0) name = 'home';
    if (Sound.active) Sound.stop(true);
    stopAllTimers();
    currentView = name;
    // 切换板块时收起所有浮层，避免遮挡新页面
    $('#modalRoot').innerHTML = '';
    $('#readerRoot').innerHTML = '';
    $('#burstRoot').innerHTML = '';
    $$('.view').forEach(v => v.classList.add('hidden'));
    const el = $('#view-' + name);
    if (el) el.classList.remove('hidden');
    $$('#nav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    if (RENDER[name]) RENDER[name]();
    try { history.replaceState(null, '', '#' + name); } catch (e) { }
    /* 视图切换广播：联动模块据此即时刷新名单 / 状态（含首页卡片跳转） */
    try { window.dispatchEvent(new CustomEvent('yuwen:view', { detail: name })); } catch (e) { }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  let timers = [];
  function regTimer(id) { timers.push(id); return id; }
  function stopAllTimers() { timers.forEach(t => clearInterval(t)); timers = []; }

  /* ---------------- 首页 ---------------- */
  function progressData() {
    /* v1.9.18：早读进度统一读 ZAODU_STATE（稳定 id，兼容旧 S.zaodu 下标） */
    const zp = window.ZAODU_STATE ? ZAODU_STATE.progress() : { doneCount: S.zaodu.done.length, total: ZAODU_PLAN.length, ratio: ZAODU_PLAN.length ? S.zaodu.done.length / ZAODU_PLAN.length : 0 };
    const z = zp.ratio * 40;
    const wy = S.flags.wy ? 25 : 0;
    const sh = S.flags.shici ? 25 : 0;
    const sd = S.flags.sound ? 10 : 0;
    return {
      pct: Math.round(clamp(z + wy + sh + sd, 0, 100)),
      z: Math.round(z), wy, sh, sd
    };
  }

  function renderHome() {
    const now = new Date();
    const weekCN = ['日', '一', '二', '三', '四', '五', '六'];
    $('#homeDate').textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 周' + weekCN[now.getDay()];
    const hr = now.getHours();
    const greet = hr < 11 ? '早上好' : hr < 14 ? '中午好' : hr < 18 ? '下午好' : '晚上好';
    $('#homeGreet').textContent = greet;
    const test = new Date(2026, 11, 12);
    const dl = document.getElementById('daysLeft');
    if (dl) dl.textContent = Math.max(0, Math.ceil((test - now) / 86400000));

    const t = titleOf(S.stars);
    /* 学习大厅右上统计卡已改为「每日成语速记」（extra-features.js 渲染） */

    const p = progressData();
    const zp = window.ZAODU_STATE ? ZAODU_STATE.progress() : { doneCount: S.zaodu.done.length, total: ZAODU_PLAN.length, ratio: 0 };
    $('#progressPct').textContent = '已完成 ' + p.pct + '%';
    const fill = $('#progressFill');
    fill.style.width = Math.min(100, p.pct) + '%';

    $('#progressNote').innerHTML =
      '<span>早读任务 <i>' + zp.doneCount + '/' + zp.total + '</i></span>' +
      '<span>文言训练 <i>' + (S.flags.wy ? '已完成' : '未完成') + '</i></span>' +
      '<span>诗词练习 <i>' + (S.flags.shici ? '已完成' : '未完成') + '</i></span>' +
      '<span>声量检测 <i>' + (S.flags.sound ? '已完成' : '未完成') + '</i></span>';

    /* v1.9.18：待办首项跟随今日早读任务表 */
    const zt = window.ZAODU_STATE ? ZAODU_STATE.today() : null;
    const zFirst = zt && zt.rows[0];
    const path = [
      { t: zFirst ? (zFirst.note || zFirst.type || '今日早读任务') : '齐读《劝学》选段',
        d: zFirst ? ((zFirst.start || '') + (zFirst.end ? '–' + zFirst.end : '') + ' · 今日第一项早读任务') : '约 15 分钟 · 注意“跬”“锲”',
        ok: zFirst ? zt.doneIds.indexOf(zFirst.id) >= 0 : S.zaodu.done.indexOf(0) >= 0, go: 'zaodu' },
      { t: '完成一关文言辨析', d: '5 题 · 含即时解析', ok: S.flags.wy, go: 'wenyan' },
      { t: '背诵一首诗词', d: '任选模块 · 三档难度', ok: S.flags.shici, go: 'shici' },
      { t: '30 秒声量挑战', d: '目标 60–75 dB', ok: S.flags.sound, go: 'sound' }
    ];
    $('#homePath').innerHTML = path.map((x, i) =>
      '<div class="plan-item" style="grid-template-columns:34px 1fr auto;cursor:pointer;" data-view="' + x.go + '">' +
      '<div class="chk ' + (x.ok ? 'on' : '') + '" style="pointer-events:none;">✓</div>' +
      '<div class="nm">' + esc(x.t) + '<small>' + esc(x.d) + '</small></div>' +
      '<div class="act"><span class="tag ' + (x.ok ? 'green' : '') + '">' + (x.ok ? '已完成' : '进行中') + '</span></div>' +
      '</div>').join('');

    // 近七日星数
    const chart = $('#weekChart');
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const k = ymd(d);
      days.push({ k, n: S.starLog[k] || 0, label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()] });
    }
    const max = Math.max(6, ...days.map(d => d.n));
    chart.innerHTML = days.map(d =>
      '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;height:100%;justify-content:flex-end;">' +
      '<b style="font-size:11px;color:var(--blue-700);font-variant-numeric:tabular-nums;">' + (d.n || '') + '</b>' +
      '<div style="width:100%;max-width:26px;height:' + Math.max(10, d.n / max * 96) + 'px;border-radius:8px 8px 4px 4px;background:' +
      (d.n ? 'linear-gradient(180deg,#ffc389,#ff9f43)' : '#dbe9f5') + ';transition:height .5s var(--ease);"></div>' +
      '<span style="font-size:10.5px;color:var(--muted);">' + d.label + '</span></div>').join('');

    // 称号进度
    const next = TITLES.find(t => t.star > S.stars) || TITLES[TITLES.length - 1];
    const prevStar = (function () {
      let p = 0;
      TITLES.forEach(t => { if (t.star <= S.stars) p = t.star; });
      return p;
    })();
    const need = Math.max(0, next.star - S.stars);
    const denom = Math.max(1, next.star - prevStar);
    const got = clamp((S.stars - prevStar) / denom * 100, 0, 100);
    const tp = $('#titleProgress');
    if (tp) {
      const now = titleOf(S.stars);
      const atTop = S.stars >= TITLES[TITLES.length - 1].star;
      tp.innerHTML = '<div class="title-line">' +
        '<div class="title-seal tiny">' + esc(sealChar(now.name)) + '</div>' +
        '<div class="tl-txt"><b>' + esc(now.name) + '</b><span>' + esc(now.desc) + '</span></div>' +
        '</div>' +
        '<div style="display:flex;align-items:baseline;justify-content:space-between;font-size:12px;margin-top:12px;">' +
        '<span style="color:var(--ink-soft);">' + (atTop ? '称号已至最高' : '距「<b style="color:var(--blue-700);">' + esc(next.name) + '</b>」') + '</span>' +
        '<span style="color:var(--orange-600);font-weight:700;">' + (atTop ? esc(now.name) : need ? need + ' 星' : '已达成') + '</span></div>' +
        '<div class="progress-track" style="height:7px;margin-top:6px;"><div class="progress-fill" style="width:' + (atTop ? 100 : got) + '%;"></div></div>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:5px;">' +
        (atTop ? '星数每周一 00:00 重置，称号按周重新评定。' : esc(next.desc)) + '</div>';
    }
  }

  /* ---------------- 早读安排 ---------------- */
  function resolveText(id) {
    if (!id) return null;
    if (id.indexOf('poem-') === 0) {
      const p = POEMS.find(x => x.id === id.slice(5));
      if (!p) return null;
      /* 优先用必背篇目库的权威全文（原为名句选段的篇目升级为全文） */
      const e = window.bs60Find ? bs60Find(p.title) : null;
      if (e && e.orig && e.orig.length) {
        return { title: p.title, meta: p.author + ' · ' + p.era + ' · 全文', lines: e.orig.slice(), tip: p.note };
      }
      return { title: p.title, meta: p.author + ' · ' + p.era, lines: p.lines, tip: p.note };
    }
    const z = ZAODU_TEXTS.find(x => x.id === id);
    if (z) return { title: z.title, meta: z.author + ' · 早读选段', lines: z.text.split('\n'), tip: z.tip };
    return null;
  }

  function renderZaodu() {
    const now = new Date();
    $('#zaoduDate').textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 · 共 ' + ZAODU_PLAN.length + ' 项';

    $('#zaoduPlan').innerHTML = ZAODU_PLAN.map((it, i) => {
      const done = S.zaodu.done.indexOf(i) >= 0;
      const rt = resolveText(it.textId);
      return '<div class="plan-item">' +
        '<div class="tm">' + esc(it.time) + '</div>' +
        '<div class="nm">' + esc(it.task) + (rt ? ' · ' + esc(rt.title) : '') +
        '<small>' + esc(it.focus) + '</small></div>' +
        '<div class="act">' +
        (rt ? '<button class="btn btn-soft btn-sm" data-read="' + esc(it.textId) + '">展示</button>' : '') +
        '<button class="chk ' + (done ? 'on' : '') + '" data-ztask="' + i + '" title="标记完成">✓</button>' +
        '</div></div>';
    }).join('');

    $$('[data-read]').forEach(b => b.addEventListener('click', () => {
      const rt = resolveText(b.dataset.read);
      if (rt) openReader(rt);
    }));
    $$('[data-ztask]').forEach(b => b.addEventListener('click', () => {
      const i = Number(b.dataset.ztask);
      const k = S.zaodu.done.indexOf(i);
      if (k >= 0) S.zaodu.done.splice(k, 1); else S.zaodu.done.push(i);
      save(); renderZaodu(); renderHome();
      if (S.zaodu.done.length === ZAODU_PLAN.length) toast('早读任务全部完成，效率很高！', '🌅');
    }));

    // 统编版篇目库
    const lib = [];
    POEMS.forEach(p => lib.push({ id: 'poem-' + p.id, title: p.title, meta: p.author }));
    ZAODU_TEXTS.forEach(z => lib.push({ id: z.id, title: z.title, meta: z.author }));
    $('#zaoduLib').innerHTML = lib.map(x =>
      '<button class="zlib" data-read="' + esc(x.id) + '"><b>' + esc(x.title) + '</b><span>' + esc(x.meta) + '</span></button>'
    ).join('');
    $$('#zaoduLib [data-read]').forEach(b => b.addEventListener('click', () => {
      const rt = resolveText(b.dataset.read);
      if (rt) openReader(rt);
    }));

    renderIdioms();
    buildMeterBars();
    paintTree(30);   /* 初始：一株沉睡的小芽 */
    updateMicUI();
  }

  /* ---------------- 成语 ---------------- */
  function renderIdioms() {
    const set = IDIOM_SETS.find(s => s.id === S.idiomSet) || IDIOM_SETS[0];
    $('#idiomSetSwitch').innerHTML = IDIOM_SETS.map(s =>
      '<button class="' + (s.id === set.id ? 'on' : '') + '" data-iset="' + s.id + '">' + esc(s.label.split(' · ')[0]) + '</button>').join('');
    $$('[data-iset]').forEach(b => b.addEventListener('click', () => {
      S.idiomSet = b.dataset.iset; save(); renderIdioms();
    }));
    $('#idiomGrid').innerHTML = set.items.map(it =>
      '<div class="idiom">' +
      '<div class="w">' + esc(it.word) + '</div>' +
      '<div class="py">' + esc(it.pinyin) + '</div>' +
      '<div class="mn">' + esc(it.mean) + '</div>' +
      '<div class="src">出处 · ' + esc(it.src) + '</div>' +
      '<div class="eg">例：' + esc(it.eg) + '</div>' +
      '<div class="tip">⚠ ' + esc(it.tip) + '</div>' +
      '</div>').join('');
    const doneToday = S.idiomDate === today();
    $('#idiomCount').textContent = doneToday ? '今日已积累 15 / 15' : '今日已积累 0 / 15';
    $('#btnIdiomDone').textContent = doneToday ? '已完成 ✓' : '标记今日已积累';
  }

  function idiomBig() {
    const set = IDIOM_SETS.find(s => s.id === S.idiomSet) || IDIOM_SETS[0];
    const root = $('#readerRoot');
    root.innerHTML = '<div class="reader"><div class="reader-panel">' +
      '<div class="reader-head"><div><h3>成语积累 · ' + esc(set.label) + '</h3><div class="meta">共 15 个 · 大字模式，适合课堂投屏</div></div>' +
      '<div class="reader-tools"><button class="btn btn-ghost btn-sm" data-close="1">关闭</button></div></div>' +
      '<div class="reader-body" style="padding:20px 26px;">' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px 20px;">' +
      set.items.map(it =>
        '<div style="break-inside:avoid;">' +
        '<div style="font-family:var(--font-kai);font-size:36px;font-weight:700;letter-spacing:3px;line-height:1.28;color:#16394f;">' + esc(it.word) + '</div>' +
        '<div style="font-size:12.5px;color:#2f86d6;letter-spacing:.5px;">' + esc(it.pinyin) + '</div>' +
        '<div style="font-size:18px;line-height:1.55;color:#2b5473;margin-top:2px;">' + esc(it.mean) + '</div>' +
        '<div style="font-size:14.5px;line-height:1.55;color:#b96a12;margin-top:3px;">例：' + esc(it.eg) + '</div>' +
        '</div>').join('') +
      '</div></div>' +
      '<div class="reader-foot"><span class="tip">建议：领读一遍 → 释义一遍 → 每词造一句，7 分钟内完成。</span></div>' +
      '</div></div>';
    const close = () => { root.innerHTML = ''; };
    root.querySelector('[data-close]').addEventListener('click', close);
    root.querySelector('.reader').addEventListener('click', e => { if (e.target.classList.contains('reader')) close(); });
  }

  /* ---------------- 麦克风 / 声量 ---------------- */
  const Sound = {
    active: false, mode: 'free', stream: null, actx: null, analyser: null, buf: null, raf: 0,
    startAt: 0, samples: [], db: 0, opts: {},
    async start(opts) {
      opts = opts || {};
      if (this.active) this.stop(true);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast('当前环境不支持麦克风，请通过 http://localhost 或预览面板访问', '⚠');
        return false;
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
      } catch (e) {
        toast('麦克风未授权，请在地址栏允许后重试', '⚠');
        return false;
      }
      this.stream = stream;
      try {
        this.actx = new (window.AudioContext || window.webkitAudioContext)();
        const src = this.actx.createMediaStreamSource(stream);
        this.analyser = this.actx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.7;
        src.connect(this.analyser);
      } catch (e) {
        toast('音频分析初始化失败', '⚠');
        stream.getTracks().forEach(t => t.stop());
        return false;
      }
      this.buf = new Float32Array(this.analyser.fftSize);
      this.active = true;
      this.startAt = performance.now();
      this.samples = [];
      this.db = 0;
      this.opts = opts;
      const loop = () => {
        if (!this.active) return;
        this.analyser.getFloatTimeDomainData(this.buf);
        let sum = 0;
        for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
        const rms = Math.sqrt(sum / this.buf.length);
        let db = 20 * Math.log10(Math.max(rms, 1e-5)) + 100;
        db = clamp(db, 0, 110);
        this.db = this.db ? this.db * 0.7 + db * 0.3 : db;
        const pitch = this.pitch(this.buf, this.actx.sampleRate);
        const t = (performance.now() - this.startAt) / 1000;
        this.samples.push({ t: Math.round(t * 20) / 20, db: this.db, pitch });
        if (this.samples.length > 6000) this.samples.shift();
        if (opts.onFrame) opts.onFrame({ t, db: this.db, pitch, rms });
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
      return true;
    },
    pitch(buf, sr) {
      const n = buf.length;
      let rms = 0;
      for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
      rms = Math.sqrt(rms / n);
      if (rms < 0.01) return 0;
      const minLag = Math.floor(sr / 450), maxLag = Math.floor(sr / 75);
      let best = -1, bestLag = 0;
      for (let lag = minLag; lag < maxLag; lag++) {
        let s = 0;
        for (let i = 0; i < n - lag; i += 2) s += buf[i] * buf[i + lag];
        if (s > best) { best = s; bestLag = lag; }
      }
      if (!bestLag) return 0;
      const f = sr / bestLag;
      return (f > 70 && f < 500) ? f : 0;
    },
    stats() {
      const voiced = this.samples.filter(s => s.db > 40);
      const list = voiced.length ? voiced : this.samples;
      const avg = list.length ? list.reduce((a, b) => a + b.db, 0) / list.length : 0;
      const peak = this.samples.reduce((a, b) => Math.max(a, b.db), 0);
      const sd = list.length > 2 ? Math.sqrt(list.reduce((a, b) => a + Math.pow(b.db - avg, 2), 0) / list.length) : 0;
      const dur = this.samples.length ? this.samples[this.samples.length - 1].t : 0;
      return {
        avg: Math.round(avg), peak: Math.round(peak), sd,
        stab: Math.round(clamp(100 - sd * 3.4, 0, 100)),
        dur: Math.round(dur),
        voiced: list.length,
        grade: (voiced.length / Math.max(1, this.samples.length)) < 0.12 ? '待发声'
          : avg < 48 ? '偏小' : avg < 60 ? '略低' : avg <= 78 ? '适宜' : avg <= 88 ? '洪亮' : '过大'
      };
    },
    stop(silent) {
      if (!this.active) return null;
      this.active = false;
      cancelAnimationFrame(this.raf);
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      if (this.actx) { try { this.actx.close(); } catch (e) { } }
      const st = this.stats();
      const cb = this.opts.onStop;
      if (!silent && cb) cb(st);
      return st;
    }
  };

  function buildMeterBars() {
    const box = $('#meterBars');
    if (!box || box.childElementCount) return;
    let h = '';
    for (let i = 0; i < 26; i++) h += '<i style="height:6%"></i>';
    box.innerHTML = h;
  }

  /* ---------------- 早读声量 · 灵树成长之路 ----------------
     声音越大树越大：26 dB 开始发芽，60 dB 长成最大的「不朽」之树。 */
  const TREE_STAGES = [
    { min: 0,  n: '萌芽' },
    { min: 38, n: '幼树' },
    { min: 47, n: '成长' },
    { min: 54, n: '茂盛' },
    { min: 60, n: '不朽' }
  ];
  let treeScale = 0.05, treeBuilt = false;
  function buildTree() {
    const svg = $('#treeSVG');
    if (!svg || treeBuilt) return;
    svg.innerHTML =
      '<defs>' +
      '<radialGradient id="tgAura" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="rgba(120,230,255,.34)"/><stop offset="55%" stop-color="rgba(70,170,220,.14)"/><stop offset="100%" stop-color="rgba(40,120,180,0)"/>' +
      '</radialGradient>' +
      '<linearGradient id="tgLeaf" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#a7f0ff"/><stop offset="55%" stop-color="#3ec6d8"/><stop offset="100%" stop-color="#1c7fa0"/>' +
      '</linearGradient>' +
      '<linearGradient id="tgBark" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#2e6d84"/><stop offset="100%" stop-color="#123446"/>' +
      '</linearGradient>' +
      '<linearGradient id="tgBeam" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="rgba(190,245,255,.95)"/><stop offset="100%" stop-color="rgba(120,210,240,0)"/>' +
      '</linearGradient>' +
      '<radialGradient id="tgPool" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="rgba(120,230,255,.5)"/><stop offset="60%" stop-color="rgba(80,190,230,.2)"/><stop offset="100%" stop-color="rgba(40,120,180,0)"/>' +
      '</radialGradient>' +
      '<filter id="tfSoft" x="-60%" y="-60%" width="220%" height="220%">' +
      '<feGaussianBlur stdDeviation="2.2"/>' +
      '</filter>' +
      '<filter id="tfGlow" x="-60%" y="-60%" width="220%" height="220%">' +
      '<feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
      '</defs>' +
      '<rect x="0" y="0" width="360" height="230" fill="none"/>' +
      '<ellipse cx="180" cy="209" rx="86" ry="11" fill="rgba(90,200,230,.12)"/>' +
      '<ellipse id="treePool" cx="180" cy="207" rx="40" ry="9" fill="url(#tgPool)" opacity="0"/>' +
      '<circle id="treeBloom" cx="180" cy="120" r="54" fill="url(#tgAura)" opacity="0"/>' +
      '<ellipse id="treeRing" cx="180" cy="207" rx="34" ry="6.5" fill="none" stroke="rgba(140,240,255,.75)" stroke-width="1.6" opacity=".2"/>' +
      '<polygon id="treeBeam" class="tree-beam" points="173,10 187,10 184,58 176,58" fill="url(#tgBeam)" opacity="0"/>' +
      '<g id="treeG" transform="translate(180 206) scale(0.05)" opacity="0">' +
      '<ellipse cx="0" cy="-104" rx="58" ry="50" fill="url(#tgAura)" opacity=".3"/>' +
      '<g id="treeRays" opacity="0" filter="url(#tfSoft)">' + (function () {
        let s = '';
        for (let i = 0; i < 14; i++) {
          const ang = (Math.PI * 2 * i) / 14, r1 = 54, r2 = 76 + (i % 3) * 9;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const px = -sa, py = ca, w1 = 2.6;
          s += '<path d="M' + (ca * r1 + px * w1).toFixed(1) + ' ' + (-104 + sa * r1 + py * w1).toFixed(1) +
               ' L' + (ca * r1 - px * w1).toFixed(1) + ' ' + (-104 + sa * r1 - py * w1).toFixed(1) +
               ' L' + (ca * r2).toFixed(1) + ' ' + (-104 + sa * r2).toFixed(1) + ' Z" fill="rgba(160,240,255,.4)"/>';
        }
        return s;
      })() + '</g>' +
      '<g fill="none" stroke-linecap="round" filter="url(#tfSoft)">' +
      '<circle id="treeHalo1" cx="0" cy="-104" r="58" stroke="rgba(140,240,255,.5)" stroke-width="3" opacity="0"/>' +
      '<circle id="treeHalo2" cx="0" cy="-104" r="72" stroke="rgba(120,225,250,.45)" stroke-width="2.4" opacity="0" stroke-dasharray="8 12"/>' +
      '<circle id="treeHalo3" cx="0" cy="-104" r="84" stroke="rgba(190,245,255,.5)" stroke-width="2" opacity="0" stroke-dasharray="3 16"/>' +
      '</g>' +
      '<g stroke="url(#tgBark)" fill="none" stroke-linecap="round">' +
      '<path d="M-3 0 C-5 -34 -7 -66 -5 -98 L5 -98 C7 -66 5 -34 3 0 Z" fill="url(#tgBark)" stroke="none"/>' +
      '<path d="M-4 -58 C-16 -72 -26 -84 -33 -96" stroke-width="4.5"/>' +
      '<path d="M4 -64 C16 -78 27 -88 34 -98" stroke-width="4"/>' +
      '<path d="M0 -76 C-8 -90 -14 -100 -17 -110" stroke-width="3.4"/>' +
      '<path d="M0 -82 C9 -94 15 -103 19 -112" stroke-width="3.2"/>' +
      '</g>' +
      '<g id="treeCanopy" filter="url(#tfGlow)">' +
      '<circle cx="-33" cy="-100" r="20" fill="url(#tgLeaf)"/>' +
      '<circle cx="-16" cy="-116" r="24" fill="url(#tgLeaf)"/>' +
      '<circle cx="3" cy="-123" r="27" fill="url(#tgLeaf)"/>' +
      '<circle cx="23" cy="-114" r="22" fill="url(#tgLeaf)"/>' +
      '<circle cx="35" cy="-99" r="17" fill="url(#tgLeaf)"/>' +
      '<circle cx="1" cy="-102" r="24" fill="url(#tgLeaf)" opacity=".9"/>' +
      '</g>' +
      '<g id="treeCanopy2" filter="url(#tfGlow)" opacity="0">' +
      '<circle cx="-44" cy="-88" r="13" fill="url(#tgLeaf)"/>' +
      '<circle cx="-27" cy="-130" r="15" fill="url(#tgLeaf)"/>' +
      '<circle cx="-6" cy="-138" r="14" fill="url(#tgLeaf)"/>' +
      '<circle cx="15" cy="-133" r="13" fill="url(#tgLeaf)"/>' +
      '<circle cx="40" cy="-112" r="12" fill="url(#tgLeaf)"/>' +
      '<circle cx="12" cy="-92" r="14" fill="url(#tgLeaf)"/>' +
      '</g>' +
      '<g id="treeSparkle" fill="#eafcff" opacity="0">' +
      '<circle cx="-20" cy="-118" r="1.6"/><circle cx="8" cy="-132" r="1.9"/><circle cx="26" cy="-110" r="1.4"/>' +
      '<circle cx="-34" cy="-98" r="1.3"/><circle cx="2" cy="-106" r="1.7"/>' +
      '</g>' +
      '</g>' +
      '<g id="treeSprout" transform="translate(180 206) scale(0.32)" filter="url(#tfGlow)">' +
      '<path d="M0 0 C-1 -8 -2 -14 -1 -20" stroke="#3ec6d8" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M-1 -18 C-8 -22 -12 -28 -12 -34 C-6 -33 -2 -27 -1 -19 Z" fill="url(#tgLeaf)"/>' +
      '<path d="M-1 -20 C5 -24 9 -30 9 -36 C3 -34 -1 -28 -1 -20 Z" fill="url(#tgLeaf)" opacity=".85"/>' +
      '</g>' +
      '<g id="treeFireflies" opacity="0">' +
      '<circle class="ff" cx="120" cy="120" r="1.8" fill="#bfe9ff"/>' +
      '<circle class="ff" style="animation-delay:-1.2s" cx="250" cy="95" r="1.5" fill="#d8f6ff"/>' +
      '<circle class="ff" style="animation-delay:-2.3s" cx="205" cy="150" r="1.3" fill="#a9e6ff"/>' +
      '<circle class="ff" style="animation-delay:-.6s" cx="140" cy="70" r="1.6" fill="#cdefff"/>' +
      '<circle class="ff" style="animation-delay:-1.9s" cx="285" cy="140" r="1.2" fill="#bfe9ff"/>' +
      '<circle class="ff" style="animation-delay:-3s" cx="95" cy="165" r="1.4" fill="#d8f6ff"/>' +
      '</g>';
    treeBuilt = true;
  }
  function paintTree(db) {
    const svg = $('#treeSVG');
    if (!svg) return;
    buildTree();
    /* 26 dB 起长，60 dB 到最大（封顶），再大不再变高；1.5 次幂让临界点前后差异更明显 */
    const target = clamp(Math.pow(clamp((db - 26) / 34, 0, 1), 1.5), 0.06, 1);
    treeScale += (target - treeScale) * 0.18;
    const s = treeScale;
    const g = $('#treeG');
    if (g) {
      g.setAttribute('transform', 'translate(180 206) scale(' + s.toFixed(3) + ')');
      g.setAttribute('opacity', clamp((s - 0.24) * 8, 0, 1).toFixed(2));
    }
    const sp = $('#treeSprout');
    if (sp) {
      sp.setAttribute('transform', 'translate(180 206) scale(' + clamp(0.26 + s * 1.1, 0.26, 0.7).toFixed(3) + ')');
      sp.setAttribute('opacity', clamp((0.34 - s) * 6, 0, 1).toFixed(2));
    }
    const au = svg.querySelector('#treeG ellipse'); if (au) au.setAttribute('opacity', (0.15 + 0.65 * s).toFixed(2));
    /* 环境光不随树缩放：地面光池扩散 + 树冠外 Bloom，越大越亮 */
    const pool = $('#treePool');
    if (pool) {
      pool.setAttribute('rx', (26 + 46 * s).toFixed(1));
      pool.setAttribute('ry', (6 + 5 * s).toFixed(1));
      pool.setAttribute('opacity', (0.18 + 0.55 * s).toFixed(2));
    }
    const bloom = $('#treeBloom');
    if (bloom) {
      bloom.setAttribute('cy', (206 - 104 * s).toFixed(1));
      bloom.setAttribute('opacity', (0.08 + 0.5 * s).toFixed(2));
    }
    /* 光芒随成长逐层点亮：光环 ×3 + 放射光芒线 */
    const h1 = $('#treeHalo1'); if (h1) h1.setAttribute('opacity', clamp((s - 0.26) * 3.4, 0, 1).toFixed(2));
    const h2 = $('#treeHalo2'); if (h2) h2.setAttribute('opacity', clamp((s - 0.48) * 3, 0, 1).toFixed(2));
    const h3 = $('#treeHalo3'); if (h3) h3.setAttribute('opacity', clamp((s - 0.68) * 3, 0, 1).toFixed(2));
    const rays = $('#treeRays'); if (rays) rays.setAttribute('opacity', clamp((s - 0.38) * 2.2, 0, 0.9).toFixed(2));
    /* 树冠越养越茂密：底层 6 团之上补 6 团 + 星光 */
    const cp2 = $('#treeCanopy2'); if (cp2) cp2.setAttribute('opacity', clamp((s - 0.45) * 2.4, 0, 1).toFixed(2));
    const spk = $('#treeSparkle'); if (spk) spk.setAttribute('opacity', clamp((s - 0.62) * 2.8, 0, 0.95).toFixed(2));
    const rg = $('#treeRing'); if (rg) rg.setAttribute('opacity', (0.15 + 0.5 * s).toFixed(2));
    const ff = $('#treeFireflies'); if (ff) ff.setAttribute('opacity', s > 0.4 ? 0.9 : 0);
    const stg = $('#treeStage'); if (stg) stg.classList.toggle('tree-firefly-anim', s > 0.55);
    const beam = $('#treeBeam'); if (beam) beam.setAttribute('opacity', db >= 60 ? 0.85 : 0);
    let idx = 0;
    for (let i = 0; i < TREE_STAGES.length; i++) if (db >= TREE_STAGES[i].min) idx = i;
    const caps = { 0: '在微光中苏醒', 1: '枝叶伸展', 2: '根系深入大地', 3: '荫庇一方', 4: '与天地同辉 · 长成最大' };
    const name = $('#treeStageName'), sub = $('#treeStageSub');
    if (name) name.textContent = '阶段 ' + (idx + 1) + ' · ' + TREE_STAGES[idx].n;
    if (sub) sub.textContent = caps[idx];
    $$('#treeStages span').forEach((el, i) => el.classList.toggle('on', i <= idx));
  }
  window.__paintTree = paintTree;   /* 调试 / 验收入口 */

  let micMode = 'compact';
  function updateMicUI() {
    const on = Sound.active && micMode === 'compact';
    if ($('#btnMicHome')) {
      const b = $('#btnMicHome');
      b.innerHTML = on ? '<span class="dot"></span>检测中' : '开启麦克风';
      b.disabled = on;
      b.classList.toggle('live', on);
      $('#btnMicStop').disabled = !on;
    }
  }

  async function startCompactMic() {
    micMode = 'compact';
    const ok = await Sound.start({
      onFrame(f) {
        const db = f.db;
        $('#dbVal').textContent = Math.round(db);
        $('#soundState').textContent = db < 48 ? '声音偏小' : db <= 78 ? '声量适宜' : '声音偏大';
        paintTree(db);
        const st = Sound.stats();
        $('#stabVal').textContent = st.stab + '%';
        $('#durVal').textContent = st.dur + 's';
        $('#gradeVal').textContent = st.grade;
      },
      onStop(st) {
        updateMicUI();
        $('#soundState').textContent = '已停止';
        const ph = $('#meterPh'); if (ph) ph.style.display = '';
        paintTree(st.avg || 30);
        if (st.dur > 3 && st.avg >= 35) {
          saveSoundRecord(st, '早读检测');
          const sub = $('#treeStageSub');
          if (sub) sub.textContent = '本次成长 · 平均 ' + st.avg + ' dB / 峰值 ' + st.peak + ' dB';
          toast('检测完成：平均 ' + st.avg + ' dB，稳定性 ' + st.stab + '%', '🔊');
        }
      }
    });
    if (!ok) { micMode = 'compact'; updateMicUI(); return; }
    updateMicUI();
    const ph = $('#meterPh'); if (ph) ph.style.display = 'none';
    $('#micHint').innerHTML = '<b>正在检测：</b>读书声越大，灵树长得越大；超过 <b>60 dB</b> 即长成最大的「不朽」之树。目标区间 60–75 dB。';
  }

  function saveSoundRecord(st, mode) {
    S.sound.unshift({ date: today(), time: new Date().toTimeString().slice(0, 5), avg: st.avg, peak: st.peak, stab: st.stab, grade: st.grade, mode });
    S.sound = S.sound.slice(0, 24);
    if (!S.flags.sound) {
      S.flags.sound = true;
      addStars(1);
      toast('声量检测已计入今日进度', '✓');
    }
    save();
    if (currentView === 'home') renderHome();
    if (currentView === 'sound') renderSound();
  }

  /* 今日平均音量：当日全部检测的算术平均，供老师快速掌握早读整体状态 */
  function todayAvgDb() {
    const list = S.sound.filter(r => r.date === today());
    if (!list.length) return null;
    return Math.round(list.reduce((a, r) => a + r.avg, 0) / list.length * 10) / 10;
  }

  function renderSound() {
    const list = S.sound.filter(r => r.date === today());
    const avg = todayAvgDb();
    $('#soundCount').textContent = list.length ? (list.length + ' 次 · 今日平均 ' + avg + ' dB') : '0 次';
    $('#soundAvg').innerHTML = list.length
      ? '今日共检测 <b>' + list.length + '</b> 次，平均音量 <b style="color:var(--blue-700);">' + avg + ' dB</b>' +
        (avg < 45 ? '（偏安静，学生可能没放开声音）' : avg <= 70 ? '（状态良好，朗读氛围适中）' : '（偏大声，注意保护嗓子）') +
        '　最新峰值 <b>' + list[0].peak + ' dB</b>'
      : '<span style="color:var(--muted);">尚无检测记录</span>';
    $('#soundHist').innerHTML = list.length
      ? list.map(r => '<div class="hist-row"><span>' + r.time + ' · ' + esc(r.mode) + '</span><b>' + r.avg + ' dB / ' + r.grade + '</b></div>').join('')
      : '<div style="font-size:12px;color:var(--muted);">尚无记录，点击“开启麦克风”开始。</div>';
    updateBigUI();
    drawSoundWave($('#soundWave'), []);
  }

  function updateBigUI() {
    const on = Sound.active && micMode === 'big';
    $('#btnMicBig').disabled = on;
    $('#btnMicBig').textContent = on ? '检测中…' : '开启麦克风';
    $('#btnMicBigStop').disabled = !on;
  }

  let bigSamples = [];
  async function startBigMic() {
    micMode = 'big';
    bigSamples = [];
    const ok = await Sound.start({
      onFrame(f) {
        $('#dbBig').textContent = Math.round(f.db);
        $('#stateBig').textContent = f.db < 48 ? '声音偏小' : f.db <= 78 ? '声量适宜' : '声音偏大';
        bigSamples.push({ t: f.t, db: f.db });
        if (bigSamples.length > 1200) bigSamples.shift();
        drawSoundWave($('#soundWave'), bigSamples);
        const st = Sound.stats();
        $('#stabBig').textContent = st.stab + '%';
        $('#durBig').textContent = st.dur + 's';
        $('#peakBig').textContent = st.peak + ' dB';
        $('#gradeBig').textContent = st.grade;
      },
      onStop(st) {
        updateBigUI();
        $('#stateBig').textContent = '已停止';
        if (st.dur > 3 && st.avg >= 35) {
          saveSoundRecord(st, Sound.mode === 'challenge' ? '30秒挑战' : '自由检测');
          if (Sound.mode === 'challenge') {
            const ratio = Sound.samples.filter(s => s.db >= 60 && s.db <= 78).length / Math.max(1, Sound.samples.length);
            const pass = ratio >= 0.85 && st.sd <= 8 && st.dur >= 26;
            modal({
              title: pass ? '30 秒挑战通过' : '30 秒挑战未达标',
              html: '<p>平均声量 <b>' + st.avg + ' dB</b>，峰值 <b>' + st.peak + ' dB</b>，稳定性 <b>' + st.stab + '%</b>。</p>' +
                '<p>适宜区间占比 <b>' + Math.round(ratio * 100) + '%</b>（达标线 85%），波动 ±' + st.sd.toFixed(1) + ' dB。</p>' +
                '<p style="color:#7b96ad;font-size:12.5px;">建议：起句稍提气，句末不要塌；若波动大，先练“数枣”一口气匀速数 20 个。</p>',
              actions: [{ label: '再试一次', cls: 'btn-primary', fn: startBigMic }]
            });
          }
        }
      }
    });
    if (!ok) { micMode = 'compact'; updateBigUI(); return; }
    updateBigUI();
  }

  function drawSoundWave(canvas, samples) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 240;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 目标区间 60–75 dB → 映射 30..100 dB 到画布
    const yOf = db => h - clamp((db - 30) / 70, 0, 1) * (h - 20) - 10;
    ctx.fillStyle = 'rgba(255,159,67,.10)';
    ctx.fillRect(0, yOf(78), w, yOf(60) - yOf(78));
    ctx.strokeStyle = 'rgba(255,159,67,.55)';
    ctx.setLineDash([5, 5]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, yOf(60)); ctx.lineTo(w, yOf(60)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, yOf(78)); ctx.lineTo(w, yOf(78)); ctx.stroke();
    ctx.setLineDash([]);

    if (!samples.length) {
      ctx.fillStyle = '#a9c1d4';
      ctx.font = (w < 380 ? 12 : 13) + 'px ' + getComputedStyle(document.body).fontFamily;
      ctx.textAlign = 'center';
      ctx.fillText('开启麦克风后，此处显示实时声量曲线', w / 2, h * 0.26);
      return;
    }
    const t1 = samples[samples.length - 1].t;
    const t0 = Math.max(0, t1 - 30);
    const xOf = t => (t - t0) / Math.max(3, t1 - t0) * w;

    ctx.beginPath();
    let started = false;
    samples.forEach(s => {
      if (s.t < t0) return;
      const x = xOf(s.t), y = yOf(s.db);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    });
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#8fd0f7'); g.addColorStop(.7, '#54a3e6'); g.addColorStop(1, '#ff9f43');
    ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();

    // 当前点
    const last = samples[samples.length - 1];
    ctx.beginPath(); ctx.arc(xOf(last.t), yOf(last.db), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ff9f43'; ctx.fill();
    ctx.beginPath(); ctx.arc(xOf(last.t), yOf(last.db), 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,159,67,.18)'; ctx.fill();
  }

  /* ---------------- 公告栏 ----------------
     公告文案为内置示例（NOTICES）。日期改为相对今天的动态值，
     并明确标注「示例」，避免固定的 12-03 / 12-04 日后显示为过期通知。 */
  function renderNotice() {
    const label = document.querySelector('.notice-label');
    if (label) {
      label.textContent = '系统公告 · 示例';
      label.title = '内置示例公告，非实时通知';
    }
    const pad2 = n => String(n).padStart(2, '0');
    const mmdd = d => pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    const now = new Date();
    const items = NOTICES.map((n, i) => {
      const back = i < 2 ? 0 : (i < 4 ? 1 : 2);
      const d = new Date(now.getTime() - back * 86400000);
      return '<span><b>' + esc(mmdd(d)) + '</b>' + esc(n.text) + '</span><span class="sep">·</span>';
    }).join('');
    $('#noticeTrack').innerHTML = items + items;
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    load();
    rollWeek(); rollDay();
    renderNotice();
    renderHome();
    RENDER.home = renderHome;
    RENDER.zaodu = renderZaodu;
    RENDER.sound = renderSound;

    document.addEventListener('click', e => {
      const nav = e.target.closest('[data-view]');
      if (nav) { showView(nav.dataset.view); return; }
      if (e.target.closest('#btnSfx')) { toggleSound(); return; }
      if (e.target.closest('#btnMicHome')) { startCompactMic(); return; }
      if (e.target.closest('#btnMicStop')) {
        const st = Sound.stop(false);
        micMode = 'compact'; updateMicUI();
        if (st) $('#soundState').textContent = '已停止';
        $('#micHint').innerHTML = '检测结束。若平均声量低于 55 dB，可先做三次深呼吸再开口；高于 80 dB 则适当降调。';
        return;
      }
      if (e.target.closest('#btnMicBig')) { startBigMic(); return; }
      if (e.target.closest('#btnMicBigStop')) {
        Sound.stop(false); micMode = 'big'; updateBigUI();
        return;
      }
      if (e.target.closest('#btnIdiomBig')) { idiomBig(); return; }
      if (e.target.closest('#btnIdiomDone')) {
        if (S.idiomDate === today()) { toast('今日成语已积累，明日再来', '📚'); return; }
        S.idiomDate = today(); save(); renderIdioms();
        toast('今日 15 个成语已计入积累', '📚');
        return;
      }
      /* v1.9.18：一键开始早读交给 teacher.js 的 ZAODU_TEACHER.startToday()
         （新版权块窗口 + 上一项/下一项连续推进），此处不再打开旧阅读器。 */
    });

    // 声量模式切换
    document.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]');
      if (m) {
        Sound.mode = m.dataset.mode;
        $$('#soundModeSwitch button').forEach(b => b.classList.toggle('on', b === m));
        if (Sound.mode === 'challenge') {
          const lbl = document.querySelector('.target-label');
          if (lbl) lbl.textContent = '挑战区间 60–75 dB · 30 秒';
          toast('30 秒挑战：开始后请持续朗读，中途停顿会重新计时', '⏱');
        }
      }
    });

    // 键盘：数字键答题由各模块自行绑定
    window.addEventListener('resize', () => {
      if (currentView === 'sound') drawSoundWave($('#soundWave'), bigSamples);
      if (window._radarDraw) window._radarDraw();
    });

    if (location.protocol === 'file:') {
      $('#micHint').textContent = '当前以本地文件方式打开，浏览器会禁用麦克风。请通过预览面板或本地 http 服务打开本页面，声量功能方可使用。';
    }
    const initial = (location.hash || '').replace('#', '');
    showView(VIEWS.indexOf(initial) >= 0 ? initial : 'home');
    updateSoundBtn();
    // 浏览器要求“用户手势”后才能出声：首次点击时预热音频上下文
    document.addEventListener('pointerdown', function warm() {
      SFX.ac();
      document.removeEventListener('pointerdown', warm);
    });
    window.addEventListener('hashchange', () => {
      const h = (location.hash || '').replace('#', '');
      if (VIEWS.indexOf(h) >= 0 && h !== currentView) showView(h);
    });
  }

  /* 对外接口 */
  const APP = {
    $, $$, clamp, esc, fmtTime, shuffle, norm, starsHTML, ymd, today,
    get state() { return S; },
    save, addStars, toast, modal, burst, openReader, showView, regTimer, stopAllTimers,
    resolveText, saveSoundRecord, drawSoundWave, Sound,
    SFX, titleUp, academyDone, toggleSound, sealChar,
    setFlag(name) { S.flags[name] = true; save(); renderHome(); },
    /* 重置学习/游戏进度到初始态（不清班级、成绩、教师/班主任数据） */
    resetState() {
      var fresh = DEFAULT();
      Object.keys(S).forEach(function (k) { delete S[k]; });
      Object.assign(S, fresh);
      save();
      try { renderHome(); } catch (e) { }
    },
    renderers: RENDER,
    renderHome, renderSound,
    get currentView() { return currentView; }
  };
  window.APP = APP;
  document.addEventListener('DOMContentLoaded', boot);
})();
