/* =========================================================
   斩词 · 浏览器图片识词（纯静态，在线 / 离线都可用）
   内置 Tesseract.js 引擎、WASM core 与英文语言包，不依赖 CDN
   ========================================================= */
(function () {
  'use strict';
  var ZC = window.ZC;
  if (!ZC) return;

  var LOCAL_BASE = (function () {
    try { return new URL('js/vendor/tesseract/', document.baseURI).href; }
    catch (e) { return 'js/vendor/tesseract/'; }
  })();

  /* 优先加载本地内置引擎；只有本地文件缺失时才尝试 CDN */
  var LIB_CDNS = [
    LOCAL_BASE + 'tesseract.min.js',
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    'https://fastly.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js'
  ];

  /* 识别引擎配置（依次尝试）：本地离线引擎优先 */
  var ENGINES = [
    {
      name: '本地离线引擎',
      options: {
        workerPath: LOCAL_BASE + 'worker.min.js',
        corePath: LOCAL_BASE + 'tesseract-core-lstm.wasm.js',
        langPath: LOCAL_BASE + 'tessdata/'
      }
    },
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
  var OCR_FIX = { gipao: 'qipao', xil: '', ist: '', bre: '', aeb: '', fii: '', herel: '', ein: '', rar: '' };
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
      'loading language traineddata': '正在加载内置英文语言包…',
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
      throw ocrError('识词引擎加载失败：请确认 js/vendor/tesseract 内的引擎文件完整（离线部署需要这些文件），也可以直接粘贴文本。', 'ENGINE_LOAD');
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

  function otsuThreshold(hist, total) {
    var sum = 0;
    for (var i = 0; i < 256; i++) sum += i * hist[i];
    var sumB = 0, wB = 0, best = 0, threshold = 127;
    for (var t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB) continue;
      var wF = total - wB;
      if (!wF) break;
      sumB += t * hist[t];
      var mB = sumB / wB;
      var mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; threshold = t; }
    }
    return threshold;
  }

  /* 在缩小图上检测纸张区域：去掉桌面背景，让文字占比更大 */
  function detectPaperBox(img, w, h) {
    var aw = Math.min(520, w), ah = Math.max(1, Math.round(h * aw / w));
    var cv = document.createElement('canvas');
    cv.width = aw; cv.height = ah;
    var cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0, aw, ah);
    var data = cx.getImageData(0, 0, aw, ah).data;
    var gray = new Uint8ClampedArray(aw * ah);
    var hist = new Array(256).fill(0);
    for (var i = 0, j = 0; i < data.length; i += 4, j++) {
      var g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
      gray[j] = g; hist[g]++;
    }
    var thr = otsuThreshold(hist, aw * ah);
    var rows = new Uint32Array(ah), cols = new Uint32Array(aw);
    var bright = 0;
    for (var y = 0; y < ah; y++) {
      for (var x = 0; x < aw; x++) {
        if (gray[y * aw + x] > thr) { rows[y]++; cols[x]++; bright++; }
      }
    }
    var ratio = bright / (aw * ah);
    if (ratio < 0.3 || ratio > 0.997) return null; // 没有明显桌面背景 / 已经是整页白底
    var spans = new Array(ah);
    for (var sy = 0; sy < ah; sy++) {
      var lx = -1, rx = -1;
      for (var sx = 0; sx < aw; sx++) {
        if (gray[sy * aw + sx] > thr) { if (lx < 0) lx = sx; rx = sx; }
      }
      spans[sy] = lx >= 0 ? [lx, rx] : null;
    }
    // 对顶部/底部空行用最近的有效 span 补全，避免裁切边缘残留
    var lastSpan = null;
    for (var s1 = 0; s1 < ah; s1++) { if (spans[s1]) lastSpan = spans[s1]; else if (lastSpan) spans[s1] = lastSpan; }
    lastSpan = null;
    for (var s2 = ah - 1; s2 >= 0; s2--) { if (spans[s2]) lastSpan = spans[s2]; else if (lastSpan) spans[s2] = lastSpan; }
    var minX = aw, minY = ah, maxX = -1, maxY = -1;
    for (var yy = 0; yy < ah; yy++) if (rows[yy] > aw * 0.16) { minY = Math.min(minY, yy); maxY = Math.max(maxY, yy); }
    for (var xx = 0; xx < aw; xx++) if (cols[xx] > ah * 0.16) { minX = Math.min(minX, xx); maxX = Math.max(maxX, xx); }
    if (maxX < minX || maxY < minY) return null;
    var bw = (maxX - minX + 1) / aw, bh = (maxY - minY + 1) / ah;
    if (bw < 0.35 || bh < 0.35) return null;
    if (bw > 0.985 && bh > 0.985) return null;
    var mx = Math.round((maxX - minX + 1) * 0.025), my = Math.round((maxY - minY + 1) * 0.025);
    return {
      x: Math.max(0, Math.round(minX / aw * w) - mx),
      y: Math.max(0, Math.round(minY / ah * h) - my),
      w: Math.min(w, Math.round((maxX - minX + 1) / aw * w) + mx * 2),
      h: Math.min(h, Math.round((maxY - minY + 1) / ah * h) + my * 2),
      spans: spans, aw: aw, ah: ah, fullW: w, fullH: h
    };
  }

  /* 估计文本倾斜角（投影方差最大）；只取中间区域，避免纸张边缘/黑边干扰 */
  function estimateSkew(gray, w, h) {
    var step = Math.max(1, Math.floor(Math.max(w, h) / 700));
    var x0 = Math.floor(w * 0.1), x1 = Math.floor(w * 0.9);
    var y0 = Math.floor(h * 0.1), y1 = Math.floor(h * 0.9);
    var hist = new Array(256).fill(0);
    var total = 0;
    for (var y = y0; y < y1; y += step) {
      for (var x = x0; x < x1; x += step) { hist[gray[y * w + x]]++; total++; }
    }
    var thr = 127, acc = 0;
    var cut = total * 0.2; // 取最暗的 20% 视为文字笔画，避免阴影/背景干扰投影
    for (var tv = 0; tv < 256; tv++) {
      acc += hist[tv];
      if (acc >= cut) { thr = tv; break; }
    }
    var dark = [];
    for (var yy = y0; yy < y1; yy += step) {
      for (var xx = x0; xx < x1; xx += step) {
        if (gray[yy * w + xx] <= thr) dark.push(xx, yy);
      }
    }
    if (dark.length < 200) { window.__skewDebug = { thr: thr, dark: dark.length, bestAngle: 0 }; return 0; }
    var bestAngle = 0, bestVar = -1;
    var angleVars = {};
    var cx = w / 2, cy = h / 2;
    for (var deg = -12; deg <= 12; deg++) {
      var rad = deg * Math.PI / 180;
      var cos = Math.cos(rad), sin = Math.sin(rad);
      var rowVals = new Int32Array(dark.length / 2);
      var minR = 1e9, maxR = -1e9;
      var nPts = 0;
      for (var k = 0; k < dark.length; k += 2) {
        var dx = dark[k] - cx, dy = dark[k + 1] - cy;
        var row = Math.round((dy * cos - dx * sin) + h);
        rowVals[nPts++] = row;
        if (row < minR) minR = row;
        if (row > maxR) maxR = row;
      }
      if (nPts === 0) continue;
      var bins = new Float64Array(maxR - minR + 1);
      for (var rv = 0; rv < nPts; rv++) {
        var idx = rowVals[rv] - minR;
        if (idx >= 0 && idx < bins.length) bins[idx]++;
      }
      var mean = 0;
      for (var b = 0; b < bins.length; b++) mean += bins[b];
      mean /= bins.length;
      var varAcc = 0;
      for (var b2 = 0; b2 < bins.length; b2++) { var d = bins[b2] - mean; varAcc += d * d; }
      if (varAcc > bestVar) { bestVar = varAcc; bestAngle = deg; }
      angleVars[deg] = Math.round(varAcc);
    }
    window.__skewDebug = { thr: thr, dark: dark.length, bestAngle: bestAngle, bestVar: bestVar, angles: angleVars };
    return Math.abs(bestAngle) >= 1 ? bestAngle : 0;
  }

  function rotateCanvas(canvas, deg) {
    if (!deg) return canvas;
    var rad = deg * Math.PI / 180;
    var w = canvas.width, h = canvas.height;
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.drawImage(canvas, -w / 2, -h / 2);
    return out;
  }

  /* 光照归一化 + 对比度拉伸 + 轻微锐化，改善手机拍照的阴影和模糊 */
  function enhanceGray(gray, w, h) {
    var integral = new Float64Array((w + 1) * (h + 1));
    for (var y = 1; y <= h; y++) {
      var rowsum = 0;
      for (var x = 1; x <= w; x++) {
        rowsum += gray[(y - 1) * w + (x - 1)];
        integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowsum;
      }
    }
    var r = Math.max(12, Math.round(Math.min(w, h) / 32));
    var out = new Uint8ClampedArray(w * h);
    var hist = new Array(256).fill(0);
    for (var yy = 0; yy < h; yy++) {
      var y1 = Math.max(0, yy - r), y2 = Math.min(h - 1, yy + r);
      for (var xx = 0; xx < w; xx++) {
        var x1 = Math.max(0, xx - r), x2 = Math.min(w - 1, xx + r);
        var area = (x2 - x1 + 1) * (y2 - y1 + 1);
        var sum = integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
          integral[y1 * (w + 1) + (x2 + 1)] -
          integral[(y2 + 1) * (w + 1) + x1] +
          integral[y1 * (w + 1) + x1];
        var mean = sum / area;
        var v = gray[yy * w + xx] * 205 / (mean + 1);
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        out[yy * w + xx] = v | 0;
        hist[v | 0]++;
      }
    }
    var total = w * h, acc = 0, lo = 0, hi = 255;
    for (var a = 0; a < 256; a++) { acc += hist[a]; if (acc >= total * 0.02) { lo = a; break; } }
    acc = 0;
    for (var a2 = 0; a2 < 256; a2++) { acc += hist[a2]; if (acc >= total * 0.98) { hi = a2; break; } }
    var range = Math.max(1, hi - lo);
    // 3x3 均值模糊用于 unsharp mask
    var blur = new Uint8ClampedArray(w * h);
    for (var by = 0; by < h; by++) {
      for (var bx = 0; bx < w; bx++) {
        var s = 0, c = 0;
        for (var oy = -1; oy <= 1; oy++) {
          var py = by + oy; if (py < 0 || py >= h) continue;
          for (var ox = -1; ox <= 1; ox++) {
            var px = bx + ox; if (px < 0 || px >= w) continue;
            s += out[py * w + px]; c++;
          }
        }
        blur[by * w + bx] = s / c;
      }
    }
    var res = new Uint8ClampedArray(w * h);
    for (var k = 0; k < out.length; k++) {
      var v2 = (out[k] - lo) / range * 255;
      v2 = v2 + 0.55 * (v2 - blur[k]);
      res[k] = v2 < 0 ? 0 : v2 > 255 ? 255 : v2;
    }
    return res;
  }

  /* 图片预处理：纸张裁切 + 倾斜校正 + 光照归一化 + 对比度/锐化，另生成自适应二值图 */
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
          var box = detectPaperBox(img, w, h);
          var sx = box ? box.x : 0, sy = box ? box.y : 0;
          var sw = box ? box.w : w, sh = box ? box.h : h;
          var maxSide = 2800, minSide = 2000;
          var scale = Math.min(1, maxSide / Math.max(sw, sh));
          if (Math.max(sw, sh) < minSide) scale = Math.min(2.8, minSide / Math.max(sw, sh));
          var outW = Math.max(1, Math.round(sw * scale));
          var outH = Math.max(1, Math.round(sh * scale));
          var canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          // 用纸张每一行的亮区范围掩掉背景/黑边，保留纸面文字
          if (box && box.spans && box.fullW) {
            var maskData = ctx.getImageData(0, 0, outW, outH);
            var md = maskData.data;
            for (var my0 = 0; my0 < outH; my0++) {
              var origY = box.y + my0 / scale;
              var ay = Math.round(origY * box.ah / box.fullH);
              if (ay < 0) ay = 0; if (ay >= box.ah) ay = box.ah - 1;
              var span = box.spans[ay];
              if (!span) continue;
              var lx = Math.round((span[0] / box.aw * box.fullW - box.x) * scale);
              var rx = Math.round(((span[1] + 1) / box.aw * box.fullW - box.x) * scale);
              var rowStart = my0 * outW * 4;
              for (var mx0 = 0; mx0 < outW; mx0++) {
                if (mx0 >= lx && mx0 <= rx) continue;
                var pi = rowStart + mx0 * 4;
                md[pi] = md[pi + 1] = md[pi + 2] = 255;
                md[pi + 3] = 255;
              }
            }
            ctx.putImageData(maskData, 0, 0);
          }

          var imageData = ctx.getImageData(0, 0, outW, outH);
          var d = imageData.data;
          var gray = new Uint8ClampedArray(outW * outH);
          for (var i = 0, j = 0; i < d.length; i += 4, j++) {
            gray[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
          }
          // 拍照倾斜由 OCR 多角度尝试处理（见 recognize 的 angleSweep），这里不再自动旋转
          var skew = 0;
          // 光照归一化 + 对比度 + 锐化
          gray = enhanceGray(gray, outW, outH);
          var processed = new ImageData(outW, outH);
          var pd = processed.data;
          for (var k = 0; k < gray.length; k++) {
            var p = k * 4;
            pd[p] = pd[p + 1] = pd[p + 2] = gray[k];
            pd[p + 3] = 255;
          }
          var pCanvas = document.createElement('canvas');
          pCanvas.width = outW; pCanvas.height = outH;
          pCanvas.getContext('2d').putImageData(processed, 0, 0);

          var bw = adaptiveThreshold(gray, outW, outH);
          var bCanvas = document.createElement('canvas');
          bCanvas.width = outW; bCanvas.height = outH;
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
          Promise.all([toBlob(pCanvas, 'image/jpeg', 0.95), toBlob(bCanvas, 'image/png')])
            .then(function (blobs) {
              resolve({ blob: blobs[0], binaryBlob: blobs[1], width: outW, height: outH, skew: skew, cropped: !!box });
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

  /* 用词库做一次“唯一编辑距离 1”纠错：jssue → issue，gtand → stand */
  function correctOcrWord(t, conf) {
    if (!ZC.bankMap || t.length < 4 || !/^[a-z]+$/.test(t)) return t;
    if (ZC.findBank && ZC.findBank(t)) return t;
    if (typeof conf === 'number' && conf >= 88) return t;
    var cands = new Set();
    for (var i = 0; i < t.length; i++) {
      cands.add(t.slice(0, i) + t.slice(i + 1));
      for (var c = 97; c <= 122; c++) {
        var ch = String.fromCharCode(c);
        if (ch !== t[i]) cands.add(t.slice(0, i) + ch + t.slice(i + 1));
      }
      if (i + 1 < t.length) cands.add(t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2));
    }
    var hits = [];
    cands.forEach(function (x) {
      if (x.length >= 3 && ZC.bankMap.has(x) && hits.indexOf(x) === -1) hits.push(x);
    });
    if (hits.length === 1) return hits[0];
    if (hits.length > 1 && ZC.wordFreq) {
      hits.sort(function (a, b) { return (ZC.wordFreq.get(b) || 0) - (ZC.wordFreq.get(a) || 0); });
      if ((ZC.wordFreq.get(hits[0]) || 0) > (ZC.wordFreq.get(hits[1]) || 0)) return hits[0];
    }
    return t;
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
      t = correctOcrWord(t, w.confidence);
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

  function cropBlob(blob, x0, y0, x1, y1) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var sx = Math.round(w * x0), sy = Math.round(h * y0);
          var sw = Math.max(1, Math.round(w * (x1 - x0))), sh = Math.max(1, Math.round(h * (y1 - y0)));
          var cv = document.createElement('canvas');
          cv.width = sw; cv.height = sh;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, sw, sh);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('裁切图片失败')); }, 'image/jpeg', 0.95);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('裁切图片失败')); };
      img.src = url;
    });
  }

  function rotateBlob(blob, deg) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var rad = deg * Math.PI / 180;
          var cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
          var nw = Math.round(w * cos + h * sin), nh = Math.round(w * sin + h * cos);
          var cv = document.createElement('canvas');
          cv.width = nw; cv.height = nh;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, nw, nh);
          ctx.translate(nw / 2, nh / 2);
          ctx.rotate(rad);
          ctx.drawImage(img, -w / 2, -h / 2);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('旋转图片失败')); }, 'image/jpeg', 0.95);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('旋转图片失败')); };
      img.src = url;
    });
  }

  async function recognize(file, onProgress, options) {
    options = options || {};
    var profiles = options.mode === 'document' ? DOC_PROFILES : PROFILES;
    currentProgress = onProgress || null;
    try {
      if (onProgress) onProgress(0.02, '正在读取并优化图片…', true);
      var prepared = await prepareFile(file);
      ZC.ocr.lastPrep = { width: prepared.width, height: prepared.height, skew: prepared.skew, cropped: prepared.cropped };
      if (onProgress) onProgress(0.04, '正在加载内置识词引擎…', true);
      await loadLibrary();
      var engines = orderedEngines();
      var lastErr = null;
      for (var i = 0; i < engines.length; i++) {
        var engine = engines[i];
        try {
          if (onProgress) onProgress(0.06, '正在初始化识词引擎…', true);
          var w = await withTimeout(ensureWorker(engine), 150000, '引擎加载');
          if (options.angleSweep) {
            var sweepAngles = [-15, -10, -5, 0, 5, 10, 15];
            var bestSweep = null;
            var sweepDebug = [];
            var passTexts = [];
            for (var ai = 0; ai < sweepAngles.length; ai++) {
              try {
                if (w.setParameters) {
                  try { await w.setParameters(DOC_PROFILES[0].params); } catch (eSet) { /* ignore */ }
                }
                progressBase = 0.55 + ai * 0.08;
                progressSpan = 0.07;
                if (onProgress) onProgress(progressBase, '正在识别（角度 ' + sweepAngles[ai] + '° · ' + (ai + 1) + '/' + sweepAngles.length + '）…', true);
                var sBlob = sweepAngles[ai] === 0 ? prepared.blob : await rotateBlob(prepared.blob, sweepAngles[ai]);
                var sResult = await withTimeout(w.recognize(sBlob), 90000, '文字识别');
                var sText = (sResult && sResult.data && sResult.data.text) || '';
                if (!sText.trim()) continue;
                passTexts.push(sText);
                var sScore = scoreText(sText);
                var sWords = (sResult && sResult.data && Array.isArray(sResult.data.words)) ? sResult.data.words : [];
                sweepDebug.push({ angle: sweepAngles[ai], bank: sScore.bank, total: sScore.total });
                if (!bestSweep ||
                  sScore.bank > bestSweep.score.bank ||
                  (sScore.bank === bestSweep.score.bank && sScore.total > bestSweep.score.total)) {
                  bestSweep = { text: sText, score: sScore, words: sWords, angle: sweepAngles[ai] };
                }
              } catch (eSweep) {
                lastErr = eSweep;
              }
            }
            ZC.ocr.lastSweep = sweepDebug;
            var overall = bestSweep;
            var regionBank = 0;
            // 单词表/表格照片：整页 PSM3 可能读不出左侧单词列，补一次左侧列 PSM6 识别
            if (!overall || overall.score.bank < 30) {
              try {
                var leftBlob = await cropBlob(prepared.blob, 0.02, 0.02, 0.52, 0.98);
                var regionAngles = [-5, 0, 5];
                var regionProfiles = [
                  { name: '单词列 PSM4', params: { tessedit_pageseg_mode: '4', tessedit_char_whitelist: WHITELIST, preserve_interword_spaces: '1', user_defined_dpi: '300' } },
                  { name: '单词列 PSM6', params: PROFILES[0].params }
                ];
                for (var rp = 0; rp < regionProfiles.length; rp++) {
                  for (var ri = 0; ri < regionAngles.length; ri++) {
                    try {
                      if (w.setParameters) {
                        try { await w.setParameters(regionProfiles[rp].params); } catch (eSet2) { /* ignore */ }
                      }
                      progressBase = 0.90 + (rp * regionAngles.length + ri) * 0.012;
                      progressSpan = 0.012;
                      if (onProgress) onProgress(progressBase, '正在识别单词列（' + (rp + 1) + '/' + regionProfiles.length + ' · ' + regionAngles[ri] + '°）…', true);
                      var rBlob = regionAngles[ri] === 0 ? leftBlob : await rotateBlob(leftBlob, regionAngles[ri]);
                      var rResult = await withTimeout(w.recognize(rBlob), 90000, '文字识别');
                      var rText = (rResult && rResult.data && rResult.data.text) || '';
                      if (!rText.trim()) continue;
                      passTexts.push(rText);
                      var rScore = scoreText(rText);
                      regionBank = Math.max(regionBank, rScore.bank);
                      var rWords = (rResult && rResult.data && Array.isArray(rResult.data.words)) ? rResult.data.words : [];
                      ZC.ocr.lastSweep.push({ angle: regionAngles[ri], bank: rScore.bank, total: rScore.total, region: 'left' });
                      if (!overall || rScore.bank > overall.score.bank ||
                        (rScore.bank === overall.score.bank && rScore.total > overall.score.total)) {
                        overall = { text: rText, score: rScore, words: rWords, angle: regionAngles[ri], source: 'left-column' };
                      }
                    } catch (eR) { lastErr = eR; }
                  }
                }
              } catch (eCrop) { lastErr = eCrop; }
            }
            // 页面照片质量差时，把页面上下分带识别，降低透视/小字影响；
            // 已经能从单词列稳定读到词的，不再分带，避免引入额外噪声
            if (!overall || (regionBank < 8 && overall.score.bank < 20)) {
              var bands = [{ y0: 0, y1: 0.56 }, { y0: 0.44, y1: 1 }];
              var bandAngles = [0, -5, 5];
              for (var bi = 0; bi < bands.length; bi++) {
                try {
                  var bandBlob = await cropBlob(prepared.blob, 0, bands[bi].y0, 1, bands[bi].y1);
                  for (var bai = 0; bai < bandAngles.length; bai++) {
                    if (w.setParameters) {
                      try { await w.setParameters(DOC_PROFILES[0].params); } catch (eSet3) { /* ignore */ }
                    }
                    progressBase = 0.93 + bi * 0.01 + bai * 0.003;
                    progressSpan = 0.008;
                    if (onProgress) onProgress(progressBase, '正在分带识别（' + (bi + 1) + '/' + bands.length + '）…', true);
                    var bBlob = bandAngles[bai] === 0 ? bandBlob : await rotateBlob(bandBlob, bandAngles[bai]);
                    var bResult = await withTimeout(w.recognize(bBlob), 90000, '文字识别');
                    var bText = (bResult && bResult.data && bResult.data.text) || '';
                    if (!bText.trim()) continue;
                    passTexts.push(bText);
                    var bScore = scoreText(bText);
                    var bWords = (bResult && bResult.data && Array.isArray(bResult.data.words)) ? bResult.data.words : [];
                    ZC.ocr.lastSweep.push({ angle: bandAngles[bai], bank: bScore.bank, total: bScore.total, region: 'band' });
                    if (!overall || bScore.bank > overall.score.bank ||
                      (bScore.bank === overall.score.bank && bScore.total > overall.score.total)) {
                      overall = { text: bText, score: bScore, words: bWords, angle: bandAngles[bai], source: 'band' };
                    }
                  }
                } catch (eB) { lastErr = eB; }
              }
            }
            if (!overall) {
              await resetWorker();
              throw ocrError('没有从图片里识别到英文单词。试试更清晰、正对拍摄的照片，或直接用「粘贴文本」导入。', 'NO_TEXT');
            }
            // 单词表照片：合并多次识别/裁切命中的词库词，避免单次角度漏掉整行
            if (options.bankOnly && regionBank < 8 && overall.score.bank < 25 && passTexts.length) {
              var seenMerged = {};
              var mergedWords = [];
              passTexts.forEach(function (pt) {
                var plist = ZC.buildImportList(pt);
                plist.forEach(function (x) {
                  if (x.bank && !seenMerged[x.key]) { seenMerged[x.key] = 1; mergedWords.push(x.key); }
                });
              });
              if (mergedWords.length > overall.score.bank) {
                overall = { text: mergedWords.join(' '), score: { bank: mergedWords.length, total: mergedWords.length }, words: [], angle: 0, source: 'merged-bank' };
              }
            }
            ZC.ocr.lastSweep = sweepDebug;
            if (onProgress) onProgress(0.98, '识别完成，正在提取单词…', true);
            return {
              text: overall.source === 'merged-bank' ? overall.text : cleanRecognizedText(overall.words, overall.text),
              words: overall.words || [],
              engine: engine.name + ' · ' + (overall.source === 'merged-bank' ? '多轮合并' : (overall.source === 'left-column' ? '单词列' : '倾斜校正')) + ' ' + overall.angle + '°',
              backend: 'cdn'
            };
          }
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
    prepareImage: preprocessImage,
    reset: resetWorker,
    isReady: function () { return !!worker; },
    backend: 'cdn',
    engine: function () { return workerEngineName; },
    description: '浏览器内置离线识词（Tesseract.js + 本地英文语言包）'
  };
})();
