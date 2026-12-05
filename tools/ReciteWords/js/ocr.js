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
    if (status === 'recognizing text') return 0.62 + p * 0.33;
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

  /* 图片预处理：缩放到合适尺寸 + 灰度 + 对比度拉伸，提升识别率 */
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
          var maxSide = 2400;
          var minSide = 1200;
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
          canvas.toBlob(function (blob) {
            if (!blob) { reject(new Error('图片处理失败')); return; }
            resolve({ blob: blob, width: outW, height: outH });
          }, 'image/jpeg', 0.92);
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

  async function recognize(file, onProgress) {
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
          var w = await ensureWorker(engine);
          w = worker;
          if (onProgress) onProgress(0.62, '正在识别文字…', true);
          var result = await w.recognize(prepared.blob);
          var text = (result && result.data && result.data.text) || '';
          if (!text.trim()) {
            await resetWorker();
            throw ocrError('没有从图片里识别到英文单词。试试更清晰、正对拍摄的照片，或直接用「粘贴文本」导入。', 'NO_TEXT');
          }
          if (onProgress) onProgress(0.98, '识别完成，正在提取单词…', true);
          return { text: text, engine: engine.name, backend: 'cdn' };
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
