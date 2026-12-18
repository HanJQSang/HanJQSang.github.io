/* ============================================================
   理解性默写 · 统一题库与教师后台（离线单文件）
   ------------------------------------------------------------
   依赖：data-keju.js(PIAN/PIAN_BOOK) · data-bs60.js(BS60/BS60_INDEX/bs60Find)
         xls-import.js(XLS_READ，可选，用于 .xls 上传)
   数据源：
   - 内置题：PIAN + BS60 完全合并为同一题池，按书目/篇目归一归档，保持只读
   - 教师题：localStorage yuwen_poem_bank_v1
   对外：window.POEM_BANK
   - catalog()        五册 + 课外诗文目录（书目 / 篇目 / 作者 / 类别 / 自读标记）
   - questions(opt)   统一题池（PIAN + BS60 + 教师题），按书目/篇目过滤
   - openAdmin()      题库管理面板（模板下载 / 上传 / 增删改）
   - guard(fn,title)  教师密码门（复用 yuwen_tw_auth_v1）
   同步：写入后派发 yuwen:poem-bank-change，早读与诗词雅集即时刷新
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'yuwen_poem_bank_v1';
  var AUTHKEY = 'yuwen_tw_auth_v1', SESSKEY = 'yuwen_tw_session_v1';
  var EVT = 'yuwen:poem-bank-change';
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 教材篇目目录（人教社统编版，用户核定） ---------- */
  var CATALOG = [
    { book: '必修上', groups: [
      { cat: '文言文', items: [['劝学', '荀子'], ['师说', '韩愈'], ['赤壁赋', '苏轼'], ['登泰山记', '姚鼐']] },
      { cat: '诗词', items: [['芣苢', '《诗经·周南》'], ['插秧歌', '杨万里']] },
      { cat: '诗词（三单元）', items: [['短歌行', '曹操'], ['归园田居（其一）', '陶渊明', 1], ['梦游天姥吟留别', '李白'], ['登高', '杜甫'], ['琵琶行并序', '白居易'], ['念奴娇·赤壁怀古', '苏轼'], ['永遇乐·京口北固亭怀古', '辛弃疾', 1], ['声声慢', '李清照', 1]] },
      { cat: '古诗词诵读', items: [['静女', '《诗经·邶风》'], ['涉江采芙蓉', '《古诗十九首》'], ['虞美人', '李煜'], ['鹊桥仙', '秦观']] }
    ] },
    { book: '必修下', groups: [
      { cat: '文言文', items: [['子路、曾皙、冉有、公西华侍坐', '《论语》'], ['齐桓晋文之事', '《孟子》'], ['庖丁解牛', '《庄子》'], ['烛之武退秦师', '《左传》'], ['鸿门宴', '司马迁'], ['谏逐客书', '李斯'], ['与妻书', '林觉民'], ['促织', '蒲松龄'], ['谏太宗十思疏', '魏征'], ['答司马谏议书', '王安石'], ['阿房宫赋', '杜牧'], ['六国论', '苏洵', 1]] },
      { cat: '古诗词诵读', items: [['登岳阳楼', '杜甫'], ['桂枝香·金陵怀古', '王安石'], ['念奴娇·过洞庭', '张孝祥'], ['游园（皂罗袍）', '汤显祖']] }
    ] },
    { book: '选必上', groups: [
      { cat: '文言文', items: [['《论语》十二章', '《论语》'], ['大学之道', '《礼记》'], ['人皆有不忍人之心', '《孟子》'], ['《老子》四章', '《老子》'], ['五石之瓠', '《庄子》'], ['兼爱', '《墨子》']] },
      { cat: '古诗词诵读', items: [['无衣', '《诗经·秦风》'], ['春江花月夜', '张若虚'], ['将进酒', '李白'], ['江城子·乙卯正月二十日夜记梦', '苏轼']] }
    ] },
    { book: '选必中', groups: [
      { cat: '文言文', items: [['屈原列传', '司马迁'], ['苏武传', '班固'], ['过秦论', '贾谊'], ['五代史伶官传序', '欧阳修']] },
      { cat: '古诗词诵读', items: [['燕歌行并序', '高适'], ['李凭箜篌引', '李贺'], ['锦瑟', '李商隐'], ['书愤', '陆游']] }
    ] },
    { book: '选必下', groups: [
      { cat: '文言文', items: [['陈情表', '李密'], ['项脊轩志', '归有光', 1], ['兰亭集序', '王羲之'], ['归去来兮辞并序', '陶渊明'], ['种树郭橐驼传', '柳宗元', 1], ['石钟山记', '苏轼', 1]] },
      { cat: '诗词', items: [['氓', '《诗经·卫风》'], ['离骚（节选）', '屈原'], ['孔雀东南飞并序', '佚名'], ['蜀道难', '李白'], ['蜀相', '杜甫'], ['望海潮', '柳永'], ['扬州慢', '姜夔']] },
      { cat: '古诗词诵读', items: [['拟行路难（其四）', '鲍照'], ['客至', '杜甫'], ['登快阁', '黄庭坚'], ['临安春雨初霁', '陆游']] }
    ] }
  ];
  /* 记录带 * 的自读课文，供模板下拉提示使用 */
  var STARRED = { '归园田居（其一）': 1, '永遇乐·京口北固亭怀古': 1, '声声慢': 1, '六国论': 1, '项脊轩志': 1, '种树郭橐驼传': 1, '石钟山记': 1 };

  /* ---------- 书目/篇目归一化：两套题库统一归入五册目录 ---------- */
  var ALIAS = {
    '琵琶行（并序）': '琵琶行并序', '琵琶行（选段）': '琵琶行并序', '琵琶行并序': '琵琶行并序',
    '声声慢（寻寻觅觅）': '声声慢', '声声慢·寻寻觅觅': '声声慢',
    '虞美人（春花秋月何时了）': '虞美人', '虞美人·春花秋月何时了': '虞美人',
    '鹊桥仙（纤云弄巧）': '鹊桥仙', '鹊桥仙·纤云弄巧': '鹊桥仙',
    '江城子·乙卯日夜记梦': '江城子·乙卯正月二十日夜记梦',
    '江城子（乙卯正月二十日夜记梦）': '江城子·乙卯正月二十日夜记梦',
    '过秦论（上）': '过秦论',
    '燕歌行': '燕歌行并序',
    '离骚（帝高阳……道夫先路）': '离骚（节选）', '离骚': '离骚（节选）',
    '望海潮（东南形胜）': '望海潮', '望海潮·东南形胜': '望海潮',
    '扬州慢（淮左名都）': '扬州慢', '扬州慢·淮左名都': '扬州慢',
    '论语（十二章）': '《论语》十二章', '论语（十二章选）': '《论语》十二章',
    '子路曾皙冉有公西华侍坐': '子路、曾皙、冉有、公西华侍坐',
    '报任安书': '报任安书（古者富贵……俗人言也）', '报任安书（选段）': '报任安书（古者富贵……俗人言也）',
    '屈原列传（节选）': '屈原列传',
    '礼记·礼运（大道之行也）': '礼运（大道之行……是谓大同）', '礼运（大同）': '礼运（大道之行……是谓大同）',
    '归去来兮辞（并序）': '归去来兮辞并序', '归去来兮辞（选段）': '归去来兮辞并序',
    '登岳阳楼记': '登岳阳楼',
    '菩萨蛮·小山重叠金明灭': '菩萨蛮（小山重叠金明灭）',
    '苏幕遮·燎沉香消溽暑': '苏幕遮（燎沉香）', '苏幕遮·燎沉香': '苏幕遮（燎沉香）',
    '念奴娇·过洞庭湖': '念奴娇·过洞庭',
    '贺新郎·国脉微如缕': '贺新郎（国脉微如缕）',
    '长亭送别': '长亭送别（【正宫】【端正好】）', '长亭送别（端正好）': '长亭送别（【正宫】【端正好】）',
    '咏喇叭（朝天子）': '朝天子·咏喇叭',
    '季氏将伐颛臾': '季氏将伐颛臾',
    '试题集锦·综合情境默写': '试题集锦·综合情境默写'
  };
  function normKey(s) {
    return String(s == null ? '' : s).replace(/[\s\u3000]/g, '')
      .replace(/[・∙•·]/g, '·').replace(/[（）]/g, '()')
      .replace(/[【】]/g, '[]').toLowerCase();
  }
  var ALIAS_K = {}, INDEX_K = {};
  Object.keys(ALIAS).forEach(function (k) { ALIAS_K[normKey(k)] = ALIAS[k]; });
  try {
    Object.keys(window.BS60_INDEX || {}).forEach(function (k) { INDEX_K[normKey(k)] = window.BS60_INDEX[k]; });
  } catch (e) { }
  var BASE_ITEMS = [];
  CATALOG.forEach(function (b) {
    b.groups.forEach(function (g) {
      g.items.forEach(function (it) { BASE_ITEMS.push({ t: it[0], a: it[1], book: b.book, cat: g.cat, star: !!it[2] }); });
    });
  });
  function findItem(name) {
    if (!name) return null;
    var k = normKey(name);
    for (var i = 0; i < BASE_ITEMS.length; i++) if (normKey(BASE_ITEMS[i].t) === k) return BASE_ITEMS[i];
    return null;
  }
  function canon(title, fallbackBook, fallbackAuthor, fallbackCat) {
    var t = String(title == null ? '' : title).trim();
    if (!t) return null;
    var k = normKey(t), name = t;
    if (INDEX_K[k]) name = INDEX_K[k];
    if (ALIAS[name]) name = ALIAS[name];
    else if (ALIAS_K[normKey(name)]) name = ALIAS_K[normKey(name)];
    else if (ALIAS[t]) name = ALIAS[t];
    else if (ALIAS_K[k]) name = ALIAS_K[k];
    var hit = findItem(name) || findItem(t);
    if (hit) return { book: hit.book, pian: hit.t, author: hit.a || fallbackAuthor || '', cat: hit.cat, star: !!hit.star };
    return { book: fallbackBook || '课外诗文', pian: name || t, author: fallbackAuthor || '', cat: fallbackCat || '课外篇目', star: false };
  }
  /* 课外诗文：两套题库中不属于五册目录的旧题统一放入这里，避免丢题 */
  try {
    (window.PIAN || []).forEach(function (p) {
      if ((window.PIAN_BOOK || {})[p.t] === '课外诗文' && !findItem(p.t)) BASE_ITEMS.push({ t: p.t, a: p.a || '', book: '课外诗文', cat: '课外篇目' });
    });
  } catch (e) { }
  try {
    (window.BS60 || []).forEach(function (e) {
      var c = canon(e.t, '', e.author || '');
      if (c && !findItem(c.pian) && !findItem(e.t)) BASE_ITEMS.push({ t: c.pian, a: c.author || e.author || '', book: c.book || '课外诗文', cat: c.cat || '课外篇目' });
    });
  } catch (e) { }

  function catalog() {
    var out = CATALOG.map(function (b) { return { book: b.book, groups: b.groups }; });
    var seen = {}, extra = [];
    CATALOG.forEach(function (b) {
      b.groups.forEach(function (g) { g.items.forEach(function (it) { seen[normKey(it[0])] = 1; }); });
    });
    BASE_ITEMS.forEach(function (x) {
      if (x.book === '课外诗文' && !seen[normKey(x.t)]) {
        seen[normKey(x.t)] = 1;
        extra.push([x.t, x.a || '', x.star ? 1 : 0]);
      }
    });
    if (extra.length) out.push({ book: '课外诗文', groups: [{ cat: '课外篇目', items: extra }] });
    return out;
  }
  function pianInfo(pian) {
    var c = canon(pian);
    return c ? { book: c.book, pian: c.pian, author: c.author, cat: c.cat, star: !!c.star } : null;
  }
  function bookPians(book) {
    var out = [];
    catalog().forEach(function (b) {
      if (b.book !== book) return;
      b.groups.forEach(function (g) { g.items.forEach(function (it) { out.push({ t: it[0], a: it[1], cat: g.cat, star: !!it[2] }); }); });
    });
    return out;
  }

  /* ---------- 教师自定义题（localStorage） ---------- */
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.items)) return d;
    } catch (e) { }
    return { version: 1, items: [], updated: '' };
  }
  function save(d) {
    d.updated = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { throw new Error('本机存储空间不足，无法保存题库'); }
    try { window.dispatchEvent(new CustomEvent(EVT, { detail: { count: d.items.length } })); } catch (e) { }
  }
  function uid() { return 'pb' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
  function normRow(r) {
    var o = {
      id: String(r.id || uid()),
      book: String(r.book || '').trim(),
      pian: String(r.pian || r.t || '').trim(),
      author: String(r.author || r.a || '').trim(),
      cat: String(r.cat || '').trim(),
      q: String(r.q || '').trim(),
      a: String(r.a || r.ans || '').replace(/\{\}/g, '＿＿').trim(),
      alt: String(r.alt || '').replace(/\{\}/g, '＿＿').trim(),
      src: String(r.src || '教师自编').trim(),
      ts: Number(r.ts) || Date.now()
    };
    if (!o.book) o.book = (pianInfo(o.pian) || {}).book || '课外诗文';
    if (!o.cat) o.cat = (pianInfo(o.pian) || {}).cat || '教师补充';
    if (!o.author) o.author = (pianInfo(o.pian) || {}).author || '';
    return o;
  }
  function valid(r) { return !!(r.pian && r.q && r.a); }
  function add(rows) {
    var d = load(), arr = (Array.isArray(rows) ? rows : [rows]).map(normRow).filter(valid);
    var made = [];
    arr.forEach(function (r) { r.id = uid(); d.items.push(r); made.push(r); });
    if (made.length) save(d);
    return made;
  }
  function update(id, row) {
    var d = load(), i = d.items.findIndex(function (x) { return x.id === id; });
    if (i < 0) return null;
    var r = normRow(Object.assign({}, d.items[i], row)); r.id = id;
    d.items[i] = r; save(d); return r;
  }
  function remove(id) {
    var d = load(), n = d.items.length;
    d.items = d.items.filter(function (x) { return x.id !== id; });
    if (d.items.length !== n) { save(d); return true; }
    return false;
  }
  function clear() { var d = load(); if (!d.items.length) return 0; var n = d.items.length; d.items = []; save(d); return n; }
  function custom(opt) {
    opt = opt || {};
    return load().items.map(function (r) {
      var c = canon(r.pian, r.book, r.author, r.cat) || {};
      return Object.assign({}, r, {
        book: c.book || r.book || '课外诗文',
        pian: c.pian || r.pian,
        author: c.author || r.author || '',
        cat: c.cat || r.cat || '教师补充'
      });
    }).filter(function (r) {
      if (opt.book && r.book !== opt.book) return false;
      if (opt.pian && r.pian !== opt.pian) return false;
      if (opt.q && (r.pian + r.q + r.a + r.author).indexOf(opt.q) < 0) return false;
      return true;
    });
  }

  /* ---------- 统一题池（完全合并） ----------
     PIAN（早读） + BS60（诗词雅集） + 教师自定义题，统一归入书目/篇目。
     内置题只读并保留原顺序；教师题始终追加，保存后两边即时同步。 */
  function questions(opt) {
    opt = opt || {};
    var out = [], book = opt.book || '', q = opt.q || '', pian = '';
    if (opt.pian) { var pc = canon(opt.pian); pian = pc ? pc.pian : opt.pian; }
    function hit(b, p, text) {
      if (book && b !== book) return false;
      if (pian && p !== pian) return false;
      if (q && String(text).indexOf(q) < 0) return false;
      return true;
    }
    function addBuiltin(c, qq, ans, alt, from) {
      out.push({ t: c.pian, a: c.author || '', q: qq, ans: ans || '', alt: alt || '',
        book: c.book, pian: c.pian, cat: c.cat, src: from, builtin: true });
    }
    try {
      (window.PIAN || []).forEach(function (p) {
        var c = canon(p.t, (window.PIAN_BOOK || {})[p.t] || '', p.a || '') || {};
        (p.x || []).forEach(function (x) {
          if (hit(c.book, c.pian, c.pian + x[0] + (x[1] || ''))) addBuiltin(c, x[0], x[1] || '', '', '内置·早读题库');
        });
      });
    } catch (e) { }
    try {
      (window.BS60 || []).forEach(function (e) {
        var c = canon(e.t, '', e.author || '') || {};
        (e.items || []).forEach(function (it) {
          if (hit(c.book, c.pian, c.pian + it.q + (it.a || ''))) addBuiltin(c, it.q, it.a || '', it.alt || '', '内置·必背题库');
        });
      });
    } catch (e) { }
    custom({ book: book, pian: pian, q: q }).forEach(function (r) {
      out.push({ t: r.pian, a: r.author || '', q: r.q, ans: r.a, alt: r.alt || '',
        book: r.book, pian: r.pian, cat: r.cat, src: r.src || '教师补充', builtin: false, id: r.id });
    });
    return out;
  }

  /* ---------- 模板 CSV（UTF-8 BOM，Excel 直接打开） ---------- */
  var HEAD = ['书目', '篇目', '作者', '类别', '题干（空格/下划线表示填空）', '参考答案（多句用逗号分隔）', '可选答案（无则留空）', '来源'];
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function templateCSV() {
    var rows = [HEAD,
      ['必修上', '劝学', '荀子', '文言文', '《劝学》中“____，____”两句强调广泛学习、每日反省的重要性。', '君子博学而日参省乎己，则知明而行无过矣', '', '示例·可删除'],
      ['选必下', '客至', '杜甫', '古诗词诵读', '《客至》中“____，____”写主人喜客来访、开门迎入的情景。', '花径不曾缘客扫，蓬门今始为君开', '', '示例·可删除']];
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  function downloadTemplate() {
    var blob = new Blob([templateCSV()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '理解性默写题库模板.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function parseCSV(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  function rowsToQuestions(rows) {
    var out = [], head = (rows[0] || []).map(function (x) { return String(x).replace(/\s/g, ''); });
    var idx = function (names, fallback) {
      for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; }
      return fallback;
    };
    var ib = idx(['书目', '教材', '册次'], 0), ip = idx(['篇目', '篇名', '课文'], 1), ia = idx(['作者'], 2),
        ic = idx(['类别', '分类'], 3), iq = idx(['题干', '题目', '题面'], 4), ians = idx(['参考答案', '答案'], 5),
        ialt = idx(['可选答案', '备选答案'], 6), isrc = idx(['来源', '备注'], 7);
    var start = /题目|题干|答案/.test(head.join('')) ? 1 : 0;
    rows.slice(start).forEach(function (r) {
      var o = { book: r[ib] || '', pian: r[ip] || '', author: r[ia] || '', cat: r[ic] || '', q: r[iq] || '', a: r[ians] || '', alt: r[ialt] || '', src: r[isrc] || '模板导入' };
      if (String(o.src).indexOf('示例') >= 0 || String(o.q).indexOf('示例') >= 0) return;
      out.push(o);
    });
    return out;
  }
  function parseFile(file, cb, err) {
    if (!file) return err && err('请先选择文件');
    var name = String(file.name || '').toLowerCase();
    if (/\.csv$|\.txt$/.test(name)) {
      var fr = new FileReader();
      fr.onload = function () {
        var buf = fr.result, text = '';
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
          if ((text.match(/\ufffd/g) || []).length > 2) text = new TextDecoder('gbk').decode(buf);
        } catch (e) { try { text = new TextDecoder('gbk').decode(buf); } catch (e2) { text = String(buf); } }
        try { cb(rowsToQuestions(parseCSV(text))); } catch (e) { err && err('CSV 解析失败：' + e.message); }
      };
      fr.onerror = function () { err && err('文件读取失败'); };
      fr.readAsArrayBuffer(file);
      return;
    }
    if (/\.xls$/.test(name)) {
      if (!window.XLS_READ) return err && err('表格解析器尚未就绪，请改用 CSV 模板');
      var fr2 = new FileReader();
      fr2.onload = function () {
        try {
          var book = XLS_READ.read(fr2.result), sheet = book.sheets[0];
          if (!sheet) throw new Error('未找到工作表');
          cb(rowsToQuestions(sheet.rows || []));
        } catch (e) { err && err('Excel 读取失败：' + e.message + '（可另存为 CSV 后上传）'); }
      };
      fr2.onerror = function () { err && err('文件读取失败'); };
      fr2.readAsArrayBuffer(file);
      return;
    }
    err && err('仅支持 .csv / .xls；.xlsx 请先另存为 CSV 或 Excel 97-2003 工作簿');
  }

  /* ---------- 通用弹窗（本模块自足，兼容 okText/onOk 调用） ----------
     注意：不依赖全局 modal（app.js 仅暴露 APP.modal，且参数格式为 actions），
     也不复用 #modalRoot（其遮罩 z-index 仅 110，会被题库面板 9999 盖住）。
     onOk(m) 返回 true 关闭；返回 false 保持弹窗（供密码错误重试）。 */
  function modal(opt) {
    opt = opt || {};
    var mask = document.createElement('div');
    mask.className = 'pb-modal-mask';
    mask.innerHTML = '<div class="pb-modal">' +
      '<div class="pb-head"><b>' + esc(opt.title || '') + '</b><button class="pb-x" data-pb-x title="关闭">×</button></div>' +
      '<div class="pb-modal-body">' + (opt.html || '') + '</div>' +
      '<div class="pb-foot">' +
      '<button class="pb-btn" data-pb-cancel>' + esc(opt.cancelText || '取消') + '</button>' +
      '<button class="pb-btn primary" data-pb-ok>' + esc(opt.okText || '确定') + '</button>' +
      '</div></div>';
    document.body.appendChild(mask);
    function close() {
      if (!mask.parentNode) return;
      mask.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    mask.querySelector('[data-pb-x]').onclick = close;
    mask.querySelector('[data-pb-cancel]').onclick = close;
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    mask.querySelector('[data-pb-ok]').onclick = function () {
      var keep = false;
      try { keep = (typeof opt.onOk === 'function' && opt.onOk(mask) === false); } catch (err) { keep = true; }
      if (!keep) close();
    };
    var first = mask.querySelector('input,textarea,select');
    if (first) { try { first.focus(); } catch (e) { } }
    return close;
  }

  /* ---------- 教师密码门（复用教师工作台登录密码） ---------- */
  function hashPwd(s) {
    var h = 5381; s = String(s || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(36);
  }
  function hasPwd() { try { var a = JSON.parse(localStorage.getItem(AUTHKEY)); return !!(a && a.hash); } catch (e) { return false; } }
  function authed() { try { return sessionStorage.getItem(SESSKEY) === '1'; } catch (e) { return false; } }
  function gate(cb) {
    if (!hasPwd()) { cb(); return; }
    if (authed()) { cb(); return; }
    var html = '<div class="pb-gate"><p>题库管理属于教师后台操作，请输入教师系统登录密码。</p>' +
      '<input type="password" id="pbPwd" placeholder="教师系统密码" autocomplete="current-password"></div>';
    modal({ title: '题库管理 · 教师验证', html: html, okText: '验证', onOk: function (m) {
      var p = m.querySelector('#pbPwd').value, a = null;
      try { a = JSON.parse(localStorage.getItem(AUTHKEY)); } catch (e) { }
      if (a && a.hash && hashPwd(p) === a.hash) { try { sessionStorage.setItem(SESSKEY, '1'); } catch (e) { } cb(); return true; }
      APP.toast && APP.toast('密码不正确', '⚠'); return false;
    } });
  }

  /* ---------- 管理面板 ---------- */
  function panel() {
    var d = load();
    var host = document.createElement('div');
    host.className = 'pb-shell';
    host.innerHTML = '<div class="pb-mask"></div><div class="pb-box">' +
      '<div class="pb-head"><b>理解性默写题库 · 教师后台</b><button class="pb-x" title="关闭">×</button></div>' +
      '<div class="pb-stat" id="pbStat"></div>' +
      '<div class="pb-tools">' +
      '<button class="pb-btn primary" id="pbTpl">⇩ 下载模板</button>' +
      '<label class="pb-btn">⇧ 上传题库<input type="file" id="pbFile" accept=".csv,.xls,.txt" hidden></label>' +
      '<button class="pb-btn" id="pbAdd">＋ 手动新增</button>' +
      '<button class="pb-btn danger" id="pbClear">清空自定义</button>' +
      '<span class="pb-note">模板按「书目 → 篇目」填写；上传后自动同步到诗词雅集与早读安排。</span></div>' +
      '<div class="pb-filter"><select id="pbBook"><option value="">全部书目</option></select>' +
      '<select id="pbPian"><option value="">全部篇目</option></select>' +
      '<input id="pbQ" placeholder="搜索题干 / 篇名 / 答案"><button class="pb-btn" id="pbReset">重置</button></div>' +
      '<div class="pb-list" id="pbList"></div>' +
      '<div class="pb-foot"><button class="pb-btn primary" id="pbClose">完成</button></div></div>';
    document.body.appendChild(host);
    var $b = function (s) { return host.querySelector(s); };
    function close() { host.remove(); }
    host.querySelector('.pb-x').onclick = close;
    $b('#pbClose').onclick = close;
    host.querySelector('.pb-mask').onclick = close;

    function stat() {
      var c = custom().length, z = 0, s = 0, p = 0;
      try { (window.PIAN || []).forEach(function (x) { z += (x.x || []).length; }); } catch (e) { }
      try { (window.BS60 || []).forEach(function (x) { s += (x.items || []).length; }); } catch (e) { }
      catalog().forEach(function (b) { b.groups.forEach(function (g) { p += g.items.length; }); });
      $b('#pbStat').innerHTML = '<span>合并内置题库 <b>' + (z + s) + '</b> 题（早读 ' + z + ' / 必背 ' + s + '）</span><span>篇目 <b>' + p + '</b> 篇</span><span>教师自定义 <b>' + c + '</b> 题</span><span>同步范围：诗词雅集题库检测 / 早读理解性默写</span>';
    }
    function fillBooks() {
      var sel = $b('#pbBook'), cur = sel.value;
      sel.innerHTML = '<option value="">全部书目</option>' + catalog().map(function (x) { return '<option>' + x.book + '</option>'; }).join('');
      sel.value = cur;
      fillPians();
    }
    function fillPians() {
      var book = $b('#pbBook').value, sel = $b('#pbPian'), cur = sel.value, list = [];
      if (book) list = bookPians(book).map(function (x) { return x.t; });
      else catalog().forEach(function (b) { b.groups.forEach(function (g) { g.items.forEach(function (it) { if (list.indexOf(it[0]) < 0) list.push(it[0]); }); }); });
      custom().forEach(function (r) { if (list.indexOf(r.pian) < 0) list.push(r.pian); });
      sel.innerHTML = '<option value="">全部篇目</option>' + list.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('');
      if (list.indexOf(cur) >= 0) sel.value = cur;
    }
    function render() {
      stat();
      var rows = custom({ book: $b('#pbBook').value, pian: $b('#pbPian').value, q: $b('#pbQ').value.trim() });
      $b('#pbList').innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="pb-row" data-id="' + r.id + '">' +
          '<div class="pb-meta"><span class="pb-tag">' + esc(r.book) + '</span><span class="pb-tag alt">' + esc(r.pian) + '</span>' +
          (r.star ? '' : '') + '<span>' + esc(r.author) + '</span><span class="pb-src">' + esc(r.src) + '</span>' +
          '<button class="pb-mini" data-edit="1">编辑</button><button class="pb-mini del" data-del="1">删除</button></div>' +
          '<div class="pb-q">' + esc(r.q).replace(/_{2,}|＿＿/g, '<u>＿＿</u>') + '</div>' +
          '<div class="pb-a">答案：' + esc(r.a) + (r.alt ? '　／　可选：' + esc(r.alt) : '') + '</div></div>';
      }).join('') : '<div class="pb-empty">暂无自定义题目。可下载模板填写后上传，或点「手动新增」。</div>';
      $b('#pbList').querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          var id = b.closest('.pb-row').dataset.id;
          if (!confirm('确定删除这道题？')) return;
          remove(id); render(); APP.toast && APP.toast('已删除，早读与题库检测同步更新', '✓');
        };
      });
      $b('#pbList').querySelectorAll('[data-edit]').forEach(function (b) {
        b.onclick = function () { form(b.closest('.pb-row').dataset.id); };
      });
    }
    function form(id) {
      var r = id ? load().items.find(function (x) { return x.id === id; }) : null;
      var books = catalog().map(function (b) { return b.book; }).concat(['课外诗文']);
      var html = '<div class="pb-form">' +
        '<label>书目<select id="pfBook">' + books.map(function (b) { return '<option' + (r && r.book === b ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>' +
        '<label>篇目<select id="pfPian"></select></label>' +
        '<label>作者<input id="pfAuthor" value="' + esc(r ? r.author : '') + '" placeholder="如：杜甫"></label>' +
        '<label>题干<textarea id="pfQ" rows="3" placeholder="用 ____ 或 ＿＿ 表示填空">' + esc(r ? r.q : '') + '</textarea></label>' +
        '<label>参考答案<input id="pfA" value="' + esc(r ? r.a : '') + '" placeholder="多句用逗号分隔"></label>' +
        '<label>可选答案<input id="pfAlt" value="' + esc(r ? r.alt : '') + '" placeholder="可有可无"></label>' +
        '<label>来源<input id="pfSrc" value="' + esc(r ? r.src : '教师自编') + '"></label>' +
        '<div class="pb-tip" id="pfTip"></div></div>';
      modal({ title: id ? '编辑题目' : '新增题目', html: html, okText: '保存', onOk: function (m) {
        var mval = function (s) { return m.querySelector(s).value.trim(); };
        var row = { book: mval('#pfBook'), pian: mval('#pfPian'), author: mval('#pfAuthor'), q: mval('#pfQ'), a: mval('#pfA'), alt: mval('#pfAlt'), src: mval('#pfSrc') };
        if (!row.pian || !row.q || !row.a) { APP.toast && APP.toast('书目、篇目、题干、答案不能为空', '⚠'); return false; }
        if (id) update(id, row); else add([row]);
        render(); APP.toast && APP.toast('已保存并同步到早读安排', '✓');
        return true;
      } });
      var bs = document.querySelector('#pfBook'), ps = document.querySelector('#pfPian');
      if (!bs || !ps) return;
      function fill() {
        var list = bookPians(bs.value).map(function (x) { return x.t; });
        if (r && r.book === bs.value && list.indexOf(r.pian) < 0) list.push(r.pian);
        custom({ book: bs.value }).forEach(function (x) { if (list.indexOf(x.pian) < 0) list.push(x.pian); });
        ps.innerHTML = list.map(function (t) { return '<option' + (r && r.pian === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
        if (r) ps.value = r.pian;
      }
      bs.onchange = fill; fill();
    }
    $b('#pbBook').onchange = function () { fillPians(); render(); };
    $b('#pbPian').onchange = render;
    $b('#pbQ').oninput = render;
    $b('#pbReset').onclick = function () { $b('#pbBook').value = ''; $b('#pbPian').value = ''; $b('#pbQ').value = ''; fillPians(); render(); };
    $b('#pbTpl').onclick = downloadTemplate;
    $b('#pbAdd').onclick = function () { form(null); };
    $b('#pbFile').onchange = function () {
      var f = this.files[0];
      parseFile(f, function (rows) {
        if (!rows.length) { APP.toast && APP.toast('模板里没有可导入的题目', '⚠'); return; }
        var made = add(rows);
        render();
        APP.toast && APP.toast('成功导入 ' + made.length + ' 题' + (rows.length > made.length ? '，跳过 ' + (rows.length - made.length) + ' 行' : '') + '，已同步到早读', '✓');
      }, function (msg) { APP.toast && APP.toast(msg, '⚠'); });
      this.value = '';
    };
    $b('#pbClear').onclick = function () {
      var n = clear(); render(); APP.toast && APP.toast(n ? '已清空 ' + n + ' 道自定义题（内置题不受影响）' : '暂无自定义题目', '✓');
    };
    fillBooks(); render();
    return host;
  }
  function openAdmin() { gate(panel); }

  /* ---------- 样式（仅本模块，不污染原有页面） ---------- */
  (function () {
    var css = '.pb-shell{position:fixed;inset:0;z-index:9999;font-family:inherit}' +
      '.pb-mask{position:absolute;inset:0;background:rgba(8,16,28,.62)}' +
      '.pb-box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1080px,94vw);max-height:88vh;overflow:auto;background:#fff;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.35);padding:22px 26px;color:#16211c}' +
      '.pb-head{display:flex;align-items:center;justify-content:space-between;font-size:21px;font-weight:700;margin-bottom:12px}' +
      '.pb-x{border:0;background:none;font-size:28px;line-height:1;cursor:pointer;color:#64748b}' +
      '.pb-stat{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:#5a6b60;background:#eef8f3;padding:10px 14px;border-radius:10px;margin-bottom:12px}' +
      '.pb-stat b{color:#0e7a52;font-size:15px}' +
      '.pb-tools,.pb-filter{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}' +
      '.pb-btn{display:inline-flex;align-items:center;justify-content:center;padding:8px 15px;border-radius:9px;border:1px solid #cfe0d8;background:#fff;color:#20352d;cursor:pointer;font-size:14px;font-family:inherit}' +
      '.pb-btn:hover{border-color:#0e7a52;background:#f3faf6}.pb-btn.primary{background:#0e7a52;color:#fff;border-color:#0e7a52}.pb-btn.danger{color:#b64242;border-color:#e8c6c6}' +
      '.pb-note{font-size:12px;color:#7a8a80}' +
      '.pb-filter select,.pb-filter input,.pb-form select,.pb-form input,.pb-form textarea{border:1px solid #d3e0da;border-radius:8px;padding:8px 10px;font-size:14px;font-family:inherit;background:#fff;color:#16211c}' +
      '.pb-filter input{flex:1;min-width:180px}' +
      '.pb-list{max-height:48vh;overflow:auto;border-top:1px solid #e5eee9;padding-top:8px}' +
      '.pb-row{border:1px solid #e5eee9;border-radius:10px;padding:10px 12px;margin-bottom:8px;background:#fbfdfc}' +
      '.pb-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#7a8a80;margin-bottom:5px}' +
      '.pb-tag{padding:2px 8px;border-radius:99px;background:#e6f6ee;color:#0e7a52}.pb-tag.alt{background:#eef2ff;color:#4056a8}.pb-src{margin-left:auto}' +
      '.pb-mini{border:1px solid #cfe0d8;background:#fff;border-radius:7px;padding:2px 9px;cursor:pointer;font-size:12px}.pb-mini.del{color:#b64242;border-color:#e8c6c6}' +
      '.pb-q{font-size:15px;line-height:1.55;margin:3px 0}.pb-q u{color:#c2410c;text-decoration-thickness:2px}.pb-a{font-size:13px;color:#0e7a52}' +
      '.pb-empty{text-align:center;color:#8b9b92;padding:36px 10px;font-size:14px}' +
      '.pb-foot{display:flex;justify-content:flex-end;margin-top:12px}' +
      '.pb-form{display:flex;flex-direction:column;gap:10px}.pb-form label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#5a6b60}.pb-form textarea{resize:vertical}' +
      '.pb-gate p{font-size:14px;color:#5a6b60}.pb-gate input{width:100%;border:1px solid #d3e0da;border-radius:8px;padding:10px;font-size:15px}' +
      '.pb-tip{font-size:12px;color:#8b9b92}' +
      '.pb-modal-mask{position:fixed;inset:0;z-index:10000;background:rgba(8,16,28,.55);display:flex;align-items:center;justify-content:center;padding:20px}' +
      '.pb-modal{width:min(540px,94vw);background:#fff;border-radius:16px;padding:22px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);color:#16211c;max-height:88vh;overflow:auto}' +
      '.pb-modal .pb-modal-body{margin:6px 0 16px}';
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  })();

  window.POEM_BANK = {
    KEY: KEY, EVT: EVT, catalog: catalog, bookPians: bookPians, pianInfo: pianInfo,
    load: load, save: save, add: add, update: update, remove: remove, clear: clear,
    custom: custom, questions: questions, templateCSV: templateCSV, downloadTemplate: downloadTemplate,
    parseCSV: parseCSV, parseFile: parseFile, rowsToQuestions: rowsToQuestions,
    openAdmin: openAdmin, guard: gate, STARRED: STARRED
  };
})();
