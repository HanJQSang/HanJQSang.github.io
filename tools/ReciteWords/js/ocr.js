/* =========================================================
   斩词 · 浏览器图片识词（纯静态，可部署 GitHub Pages）
   使用 Tesseract.js 在线加载识别引擎（首次约 4MB 语言包，之后走缓存）
   无需任何后端 / 本地服务
   ========================================================= */
(function () {
  'use strict';
  var ZC = window.ZC;
  if (!ZC) return;

  /* 库文件 CDN（依次尝试） */
  var LIB_CDNS = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
    'https://fastly.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.1.1/tesseract.min.js'
  ];

  /* 识别引擎配置（依次尝试）：worker / 核心 wasm / 英文语言包 */
  var ENGINES = [
    {
      name: '默认 CDN',
      options: {}
    },
    {
      name: 'jsDelivr',
      options: {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5',
        langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0'
      }
    },
    {
      name: 'fastly',
      options: {
        workerPath: 'https://fastly.jsdelivr.net/npm/tesseract.js@5/dist/worker.min.js',
        corePath: 'https://fastly.jsdelivr.net/npm/tesseract.js-core@5',
        langPath: 'https://fastly.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0'
      }
    },
    {
      name: 'unpkg',
      options: {
        workerPath: 'https://unpkg.com/tesseract.js@5/dist/worker.min.js',
        corePath: 'https://unpkg.com/tesseract.js-core@5',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0'
      }
    }
  ];

  var libPromise = null;
  var worker = null;
  var workerEngineName = null;
  var currentProgress = null;
  var lastEngineName = null;
  var progressBase = 0.62;
  var progressSpan = 0.33;

  /* 识词的两套 Tesseract 参数：单词表/整块文本 vs 稀疏文字，取匹配词库更多的结果 */
  var WHITELIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'- ";
  var OCR_FIX = { gipao: 'qipao', xil: '', ist: '', bre: '', aeb: '', fii: '', herel: '' };
  var PROFILES = [
    {
      name: '整块排版',
      params: {
        tessedit_pageseg_mode: '6',
        tessedit_char_whitelist: WHITELIST,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300'
      }
    },
    {
      name: '增强对比',
      binary: true,
      params: {
        tessedit_pageseg_mode: '6',
        tessedit_char_whitelist: WHITELIST,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300'
      }
    }
  ];
  /* 整页试卷/文档：PSM 3 自动分栏 + 原图/二值图两轮，标题、正文更完整 */
  var DOC_PROFILES = [
    {
      name: '整页排版',
      params: {
        tessedit_pageseg_mode: '3',
        tessedit_char_whitelist: WHITELIST,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300'
      }
    },
    {
      name: '整页增强',
      binary: true,
      params: {
        tessedit_pageseg_mode: '3',
        tessedit_char_whitelist: WHITELIST,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300'
      }
    }
  ];

  function ocrError(message, code) {
    var e = new Error(message);
    e.code = code || 'OCR_FAIL';
    return e;
  }

  function saveEngineName(name) {
    lastEngineName = name;
    try { window.localStorage.setItem('zhanci_ocr_engine', name); } catch (e) { /* ignore */ }
  }
  function loadEngineName() {
    if (lastEngineName) return lastEngineName;
    try { lastEngineName = window.localStorage.getItem('zhanci_ocr_engine') || null; } catch (e) { lastEngineName = null; }
    return lastEngineName;
  }

  function statusLabel(status) {
    var map = {
      'loading tesseract core': '正在下载识别核心…',
      'initializing tesseract': '正在初始化识别引擎…',
      'loading language traineddata': '正在下载英文语言包（首次约 4MB）…',
      'initializing api': '正在准备识别…',
      'recognizing text': '正在识别文字…'
    };
    return map[status] || '正在准备识词引擎…';
  }
  function mapProgress(status, p) {
    p = typeof p === 'number' ? Math.max(0, Math.min(1, p)) : 0;
    if (status === 'recognizing text') return progressBase + p * progressSpan;
    if (status === 'loading language traineddata') return 0.18 + p * 0.32;
    if (status === 'loading tesseract core') return 0.04 + p * 0.1;
    if (status === 'initializing tesseract') return 0.16;
    if (status === 'initializing api') return 0.55;
    return 0.1;
  }

  function loadScript(url, timeout) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        try { script.remove(); } catch (e) { /* ignore */ }
        reject(new Error('加载超时'));
      }, timeout || 15000);
      script.src = url;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      script.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { script.remove(); } catch (e) { /* ignore */ }
        reject(new Error('加载失败'));
      };
      document.head.appendChild(script);
    });
  }

  function loadLibrary() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (libPromise) return libPromise;
    libPromise = (async function () {
      var lastErr = null;
      for (var i = 0; i < LIB_CDNS.length; i++) {
        try {
          await loadScript(LIB_CDNS[i], 15000);
          if (window.Tesseract) return window.Tesseract;
        } catch (e) { lastErr = e; lastErr = lastErr; }
      }
      throw ocrError('识词引擎加载失败，请检查网络后重试（首次使用需要下载约 4MB 识别数据）。也可以直接粘贴文本。', 'ENGINE_LOAD');
    })();
    libPromise.catch(function () { libPromise = null; });
    return libPromise;
  }

  /* 局部自适应二值化：应对手机拍照的光照不均 / 阴影 */
  function adaptiveThreshold(gray, w, h) {
    var integral = new Float64Array((w + 1) * (h + 1));
    for (var y = 1; y <= h; y++) {
      var rowsum = 0;
      for (var x = 1; x <= w; x++) {
        rowsum += gray[(y - 1) * w + (x - 1)];
        integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowsum;
      }
    }
    var out = new Uint8ClampedArray(w * h);
    var win = Math.max(15, Math.round(Math.min(w, h) / 28));
    if (win % 2 === 0) win++;
    var r = win >> 1;
    for (var yy = 0; yy < h; yy++) {
      var y1 = Math.max(0, yy - r);
      var y2 = Math.min(h - 1, yy + r);
      for (var xx = 0; xx < w; xx++) {
        var x1 = Math.max(0, xx - r);
        var x2 = Math.min(w - 1, xx + r);
        var area = (x2 - x1 + 1) * (y2 - y1 + 1);
        var sum = integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
          integral[y1 * (w + 1) + (x2 + 1)] -
          integral[(y2 + 1) * (w + 1) + x1] +
          integral[y1 * (w + 1) + x1];
        var mean = sum / area;
        out[yy * w + xx] = gray[yy * w + xx] < mean * 0.9 ? 0 : 255;
      }
    }
    return out;
  }

  /* 图片预处理：缩放到合适尺寸 + 灰度对比度拉伸；另外生成一张自适应二值图用于第二轮识别 */
  function preprocessImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          URL.revokeObjectURL(url);
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) { reject(new Error('图片尺寸异常')); return; }
          var maxSide = 2600;
          var minSide = 1400;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          if (Math.max(w, h) < minSide) scale = Math.min(2.5, minSide / Math.max(w, h));
          var outW = Math.max(1, Math.round(w * scale));
          var outH = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);

          var imageData = ctx.getImageData(0, 0, outW, outH);
          var d = imageData.data;
          var gray = new Uint8ClampedArray(outW * outH);
          var hist = new Array(256).fill(0);
          for (var i = 0, j = 0; i < d.length; i += 4, j++) {
            var g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
            gray[j] = g;
            hist[g]++;
          }
          var total = outW * outH;
          var acc = 0, lo = 0, hi = 255;
          for (var v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { lo = v; break; } }
          acc = 0;
          for (var v2 = 0; v2 < 256; v2++) { acc += hist[v2]; if (acc >= total * 0.98) { hi = v2; break; } }
          var range = Math.max(1, hi - lo);
          for (var k = 0; k < gray.length; k++) {
            var val = Math.round((gray[k] - lo) / range * 255);
            val = val < 0 ? 0 : val > 255 ? 255 : val;
            var p = k * 4;
            d[p] = d[p + 1] = d[p + 2] = val;
            d[p + 3] = 255;
          }
          ctx.putImageData(imageData, 0, 0);

          // 二值图
          var bw = adaptiveThreshold(gray, outW, outH);
          var bCanvas = document.createElement('canvas');
          bCanvas.width = outW;
          bCanvas.height = outH;
          var bCtx = bCanvas.getContext('2d');
          var bImage = bCtx.createImageData(outW, outH);
          var bd = bImage.data;
          for (var m = 0; m < bw.length; m++) {
            var p2 = m * 4;
            bd[p2] = bd[p2 + 1] = bd[p2 + 2] = bw[m];
            bd[p2 + 3] = 255;
          }
          bCtx.putImageData(bImage, 0, 0);

          var toBlob = function (cv, type, quality) {
            return new Promise(function (res, rej) {
              cv.toBlob(function (b) { b ? res(b) : rej(new Error('图片处理失败')); }, type, quality);
            });
          };
          Promise.all([toBlob(canvas, 'image/jpeg', 0.94), toBlob(bCanvas, 'image/png')])
            .then(function (blobs) {
              resolve({ blob: blobs[0], binaryBlob: blobs[1], width: outW, height: outH });
            })
            .catch(reject);
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('图片读取失败，请换一张 JPG / PNG 图片'));
      };
      img.src = url;
    });
  }

  function orderedEngines() {
    var saved = loadEngineName();
    var list = ENGINES.slice();
    if (saved) {
      list.sort(function (a, b) {
        return (a.name === saved ? -1 : 0) - (b.name === saved ? -1 : 0);
      });
    }
    return list;
  }

  async function resetWorker() {
    var w = worker;
    worker = null;
    workerEngineName = null;
    if (w) {
      try { await w.terminate(); } catch (e) { /* ignore */ }
    }
  }

  async function ensureWorker(engine) {
    if (worker && workerEngineName === engine.name) return worker;
    await resetWorker();
    var options = Object.assign({}, engine.options, {
      logger: function (m) {
        if (!currentProgress) return;
        currentProgress(mapProgress(m.status, m.progress), statusLabel(m.status), true);
      }
    });
    var Tesseract = window.Tesseract;
    var w = await Tesseract.createWorker('eng', 1, options);
    worker = w;
    workerEngineName = engine.name;
    saveEngineName(engine.name);
    return w;
  }

  function prepareFile(file) {
    if (!file) return Promise.reject(new Error('请选择一张图片'));
    if (!/^image\//.test(file.type || '')) return Promise.reject(new Error('请选择图片文件（JPG / PNG / WebP）'));
    return preprocessImage(file);
  }

  function scoreText(text) {
    try {
      var list = (ZC.buildImportList ? ZC.buildImportList(text) : []);
      var bank = 0;
      list.forEach(function (x) { if (x.bank) bank++; });
      return { bank: bank, total: list.length };
    } catch (e) {
      return { bank: 0, total: 0 };
    }
  }

  /* 用 Tesseract 词级置信度 + 行结构清洗结果：去掉页眉/水印/中文误识产生的乱码词，
     保留真实标题和正文（标题中的低置信首字母大写词不会被误删） */
  function cleanRecognizedText(words, fallbackText) {
    if (!Array.isArray(words) || !words.length) return fallbackText;
    // 先合并被 Tesseract 拆出的所有格 s（Truant + s → Truants）
    var merged = [];
    words.forEach(function (w) {
      var raw = String(w.text || '').replace(/^[^A-Za-z]+|[^A-Za-z'’-]+$/g, '');
      if (raw === 's' && merged.length) {
        var prev = merged[merged.length - 1];
        var pb = prev.bbox, b = w.bbox;
        if (!pb || !b || (Math.abs(((pb.y0 + pb.y1) / 2) - ((b.y0 + b.y1) / 2)) < 18 && b.x0 - pb.x1 < 30)) {
          prev.text += 's';
          if (pb && b) { pb.x1 = Math.max(pb.x1, b.x1); pb.y1 = Math.max(pb.y1, b.y1); }
          return;
        }
      }
      var t = raw;
      if (OCR_FIX[t.toLowerCase()] !== undefined) {
        t = OCR_FIX[t.toLowerCase()];
        if (!t) return;
      }
      merged.push({ text: t, confidence: w.confidence, bbox: w.bbox });
    });
    words = merged;
    var lines = [];
    function addTo(line, t, w, conf) {
      line.words.push({ t: t, conf: conf, lower: /[a-z]/.test(t) && !/[A-Z]/.test(t), cap: /^[A-Z][a-z'’-]/.test(t) });
    }
    words.forEach(function (w) {
      var t = String(w.text || '').replace(/^[^A-Za-z]+|[^A-Za-z'’-]+$/g, '');
      if (!t || !/^[A-Za-z][A-Za-z'’-]*$/.test(t)) return;
      if (!/[aeiouy]/i.test(t)) return;
      var conf = typeof w.confidence === 'number' ? w.confidence : 100;
      var bb = w.bbox || null;
      var line = null;
      if (bb && typeof bb.y0 === 'number') {
        var cy = (bb.y0 + bb.y1) / 2;
        for (var i = lines.length - 1; i >= 0 && i >= lines.length - 6; i--) {
          var lb = lines[i].bbox;
          var lcy = (lb.y0 + lb.y1) / 2;
          var h = Math.max(10, Math.min(lb.y1 - lb.y0, bb.y1 - bb.y0));
          if (Math.abs(cy - lcy) <= h * 0.65) { line = lines[i]; break; }
        }
      }
      if (!line) {
        line = { words: [], bbox: bb ? { y0: bb.y0, y1: bb.y1 } : null };
        lines.push(line);
      } else if (bb) {
        line.bbox.y0 = Math.min(line.bbox.y0, bb.y0);
        line.bbox.y1 = Math.max(line.bbox.y1, bb.y1);
      }
      addTo(line, t, w, conf);
    });
    var out = [];
    lines.forEach(function (line) {
      if (!line.words.length) return;
      var plausible = 0;
      var capCount = 0;
      line.words.forEach(function (x) {
        if (x.cap) capCount++;
        if (x.lower && x.t.length >= 3) plausible++;
        else if (x.cap && x.conf >= 40) plausible++;
        else if (ZC.findBank && ZC.findBank(x.t)) plausible++;
      });
      var titleRatio = line.words.length ? capCount / line.words.length : 0;
      if (!plausible) return; // 整行没有可信英文词，判定为页眉/水印乱码
      line.words.forEach(function (x) {
        if (!x.lower) {
          if (!x.cap) {
            if (x.conf < 50) return;
          } else if (x.conf < 5 && titleRatio < 0.5) {
            return; // 正文行里的孤立低置信首字母大写词（多为乱码）
          }
        }
        out.push({ t: x.t, conf: x.conf });
      });
    });
    // 去掉正文开始前的页眉噪声（例如中文标题被误识成零散英文）
    var start = 0;
    while (start < out.length - 1) {
      var first = out[start];
      var strong = (first.conf >= 80 && first.t.length >= 3) ||
        (first.conf >= 70 && /^[A-Z][a-z]/.test(first.t)) ||
        (ZC.findBank && first.t.length >= 4 && ZC.findBank(first.t));
      if (!strong) start++;
      else break;
    }
    var kept = out.slice(start).map(function (x) { return x.t; });
    return kept.length ? kept.join(' ') : fallbackText;
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(ocrError('识词超时（' + label + '），可能是网络太慢。请重试，或改用粘贴文本。', 'TIMEOUT'));
      }, ms);
      promise.then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }

  async function recognize(file, onProgress, options) {
    options = options || {};
    var profiles = options.mode === 'document' ? DOC_PROFILES : PROFILES;
    currentProgress = onProgress || null;
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw ocrError('当前设备没有联网。图片识词需要联网加载识别引擎（首次约 4MB），可以连接网络后重试，或直接粘贴文本。', 'OFFLINE');
      }
      if (onProgress) onProgress(0.02, '正在读取并优化图片…', true);
      var prepared = await prepareFile(file);
      if (onProgress) onProgress(0.04, '正在加载识词引擎（首次约 4MB）…', true);
      await loadLibrary();
      var engines = orderedEngines();
      var lastErr = null;
      for (var i = 0; i < engines.length; i++) {
        var engine = engines[i];
        try {
          if (onProgress) onProgress(0.06, '正在初始化识词引擎…', true);
          var w = await withTimeout(ensureWorker(engine), 150000, '引擎加载');
          var best = null;
          for (var pi = 0; pi < profiles.length; pi++) {
            var profile = profiles[pi];
            try {
              if (w.setParameters) {
                try { await w.setParameters(profile.params); } catch (eSet) { /* ignore */ }
              }
              progressBase = 0.60 + pi * 0.18;
              progressSpan = 0.17;
              if (onProgress) onProgress(progressBase, '正在识别文字（' + (pi + 1) + '/' + profiles.length + ' · ' + profile.name + '）…', true);
              var passBlob = (profile.binary && prepared.binaryBlob) ? prepared.binaryBlob : prepared.blob;
              var result = await withTimeout(w.recognize(passBlob), 90000, '文字识别');
              var text = (result && result.data && result.data.text) || '';
              if (!text.trim()) continue;
              var score = scoreText(text);
              var words = (result && result.data && Array.isArray(result.data.words)) ? result.data.words : [];
              if (!best ||
                score.bank > best.bank ||
                (score.bank === best.bank && score.total > best.total)) {
                best = { text: text, score: score, profile: profile.name, words: words };
              }
            } catch (ePass) {
              lastErr = ePass;
            }
          }
          if (!best) {
            await resetWorker();
            throw ocrError('没有从图片里识别到英文单词。试试更清晰、正对拍摄的照片，或直接用「粘贴文本」导入。', 'NO_TEXT');
          }
          if (onProgress) onProgress(0.98, '识别完成，正在提取单词…', true);
          return {
            text: cleanRecognizedText(best.words, best.text),
            words: best.words || [],
            engine: engine.name + ' · ' + best.profile,
            backend: 'cdn'
          };
        } catch (e) {
          lastErr = e;
          await resetWorker();
          if (e.code === 'NO_TEXT') break;
        }
      }
      if (lastErr) throw lastErr;
      throw ocrError('图片识别失败，请稍后重试或改用粘贴文本。', 'OCR_FAIL');
    } catch (e) {
      if (onProgress) onProgress(0, '', false);
      throw e;
    } finally {
      currentProgress = null;
    }
  }

  ZC.ocr = {
    recognize: recognize,
    reset: resetWorker,
    isReady: function () { return !!worker; },
    backend: 'cdn',
    engine: function () { return workerEngineName; },
    description: '浏览器在线识词（Tesseract.js，需要联网）'
  };
})();
