/* ============================================================
   通用独立窗口（Windows 风格）· 早读任务面板 / 其他板块调用
   - 页面内浮动面板：可拖动、可缩放、可最大化、可关闭
   - 顶部标题栏 + 字号滑轨（拖动调节），内容区为模块化卡片
   - 不依赖 window.open（避免本地 file:// 弹窗被拦截）
   接口：window.FLOATWIN.open({ title, meta, size, min, max,
            blocks: [ {kind:'overview'|'card'|'group', title, meta, badge,
                        stats:[{k,v}], lines:[...]} ],
            lines: [...] (兼容旧调用，自动降级为单卡),
            extra })
   ============================================================ */
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* 模块化卡片渲染：卡片头（序号 / 标题 / 徽标 / 副信息）+ 内容行 */
  function blockHtml(b, idx) {
    var kind = b.kind || 'card';
    var cls = 'fwm fwm-' + kind;
    var head = '';
    if (b.title || b.badge || b.meta) {
      head = '<div class="fwm-hd">' +
        (kind !== 'overview' ? '<span class="fwm-no">' + String(idx).padStart(2, '0') + '</span>' : '') +
        '<div class="fwm-tt"><b>' + esc(b.title || '') + '</b>' +
        (b.meta ? '<small>' + esc(b.meta) + '</small>' : '') + '</div>' +
        (b.badge ? '<span class="fwm-badge">' + esc(b.badge) + '</span>' : '') +
        '</div>';
    }
    var stats = (b.stats || []).length
      ? '<div class="fwm-stats">' + b.stats.map(function (s) {
        return '<div class="fwm-stat"><b>' + esc(s.v) + '</b><span>' + esc(s.k) + '</span></div>';
      }).join('') + '</div>' : '';
    /* v1.9.19：纵向模块化投屏内容，交给统一板块渲染器（大字、单列、序号） */
    var lines = b.layout === 'stack'
      ? '<div class="fwm-wb"></div>'
      : ((b.lines || []).length
        ? '<div class="fwm-lines">' + b.lines.map(function (l) {
          return String(l) === '' ? '<div class="fwm-gap"></div>' : '<p>' + esc(l) + '</p>';
        }).join('') + '</div>' : '');
    return '<section class="' + cls + '">' + head + stats + lines + '</section>';
  }

  function renderBlocks(blocks) {
    var n = 0;
    return (blocks || []).map(function (b) {
      if (b.kind !== 'overview') n++;
      return blockHtml(b, n);
    }).join('');
  }
  /* 旧版纯文本行 → 单张模块化卡片，保证旧调用不白屏 */
  function linesToBlocks(lines, title) {
    return [{ kind: 'overview', title: title || '内容展示', meta: '拖动标题栏可移动 · 右下角可缩放', lines: lines || [] }];
  }

  var zTop = 10;
  function open(opt) {
    opt = opt || {};
    var size = opt.size || 26, min = opt.min || 16, max = opt.max || 60;
    var blocks = (opt.blocks && opt.blocks.length) ? opt.blocks : linesToBlocks(opt.lines, opt.title);
    close(); // 一次只开一个

    var win = document.createElement('div');
    win.className = 'floatwin';
    win.innerHTML =
      '<div class="fw-bar">' +
        '<span class="fw-dots"><i></i><i></i><i></i></span>' +
        '<span class="fw-title">' + esc(opt.title || '独立窗口') + '</span>' +
        '<span class="fw-meta">' + esc(opt.meta || '') + '</span>' +
        '<span class="fw-grow"></span>' +
        '<div class="fw-fs fs-slider-wrap"><span class="fs-ic">A</span>' +
          '<input type="range" class="fs-slider" min="' + min + '" max="' + max + '" step="1" value="' + size + '" aria-label="拖动调整字号" title="拖动调整字号">' +
          '<span class="fs-val fw-fsv">' + size + ' 号</span></div>' +
        '<button class="fw-max" title="最大化/还原">□</button>' +
        '<button class="fw-close" data-close="1" title="关闭（Esc 也可）">✕</button>' +
      '</div>' +
      '<div class="fw-body"><div class="fw-content"></div></div>' +
      '<div class="fw-foot"><span>拖动标题栏移动 · 右下角可缩放 · 字号滑轨实时生效 · Esc 关闭</span></div>' +
      '<div class="fw-resize" title="拖动缩放"></div>';

    var root = document.getElementById('floatWinRoot');
    if (!root) { root = document.createElement('div'); root.id = 'floatWinRoot'; document.body.appendChild(root); }
    /* v1.9.19：窗口必须始终留在 #floatWinRoot 内，否则 close() 找不到它 → 关不掉 */
    root.appendChild(win);
    win.style.zIndex = String(++zTop);

    var body = $('.fw-content', win);
    function paint(bs, curSize) {
      body.innerHTML = renderBlocks(bs);
      body.style.setProperty('--fw-fs', curSize + 'px');
      /* 纵向模块化板块：复用早读投屏渲染器，保证成语 / 实词虚词 / 课文大字一致 */
      bs.forEach(function (b, i) {
        if (b.layout !== 'stack') return;
        var host = body.children[i] && body.children[i].querySelector('.fwm-wb');
        if (!host) return;
        var R = window.ZAODU_TEACHER && window.ZAODU_TEACHER.renderWinBlocks;
        if (R) { R(host, b.lines || [], { layout: 'stack' }); return; }
        host.innerHTML = '<div class="fwm-lines">' + (b.lines || []).map(function (l) {
          return String(l) === '' ? '<div class="fwm-gap"></div>' : '<p>' + esc(l) + '</p>';
        }).join('') + '</div>';
      });
    }
    paint(blocks, size);

    // 字号滑轨
    var range = $('.fw-fs .fs-slider', win);
    paintRange(range);
    range.addEventListener('input', function () {
      size = Math.max(min, Math.min(max, Number(range.value)));
      $('.fw-fsv', win).textContent = size + ' 号';
      body.style.setProperty('--fw-fs', size + 'px');
    });
    range.addEventListener('mousedown', function (e) { e.stopPropagation(); });

    // 全部/收起（extra）
    if (opt.extra) {
      var tb = document.createElement('button');
      tb.className = 'fw-extra';
      tb.textContent = opt.extra.label;
      $('.fw-bar', win).insertBefore(tb, $('.fw-grow', win));
      var full = false;
      tb.addEventListener('click', function (e) {
        e.stopPropagation();
        full = !full;
        if (full) {
          paint(linesToBlocks(opt.extra.lines, opt.title), opt.extra.allSize || size);
          size = opt.extra.allSize || size;
          range.value = size; $('.fw-fsv', win).textContent = size + ' 号';
        } else {
          paint(opt.extra.baseBlocks || linesToBlocks(opt.extra.baseLines, opt.title), size);
        }
        tb.textContent = full ? opt.extra.backLabel : opt.extra.label;
      });
    }
    // 关闭
    $('.fw-close', win).addEventListener('click', function (e) { e.stopPropagation(); close(); });
    // 最大化
    $('.fw-max', win).addEventListener('click', function (e) {
      e.stopPropagation();
      win.classList.toggle('max');
    });
    // 拖动
    var bar = $('.fw-bar', win), dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    bar.addEventListener('mousedown', function (e) {
      if (e.target.closest('.fw-fs,.fw-close,.fw-max,.fw-extra')) return;
      if (win.classList.contains('max')) return;
      dragging = true; sx = e.clientX; sy = e.clientY;
      var r = win.getBoundingClientRect(); ox = r.left; oy = r.top;
      /* v1.9.19：只在本容器内调整顺序 + z-index 置顶，绝不改父节点 */
      root.appendChild(win);
      win.style.zIndex = String(++zTop);
      e.preventDefault();
    });
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    function onMove(e) {
      if (!dragging) return;
      var x = Math.max(0, Math.min(window.innerWidth - 160, ox + e.clientX - sx));
      var y = Math.max(0, Math.min(window.innerHeight - 60, oy + e.clientY - sy));
      win.style.left = x + 'px'; win.style.top = y + 'px';
      win.style.right = 'auto'; win.style.bottom = 'auto';
    }
    function onUp() { dragging = false; }
    // 缩放
    var rz = $('.fw-resize', win), sizing = false, sw = 0, sh = 0, rsx = 0, rsy = 0;
    rz.addEventListener('mousedown', function (e) {
      sizing = true; rsx = e.clientX; rsy = e.clientY;
      var r = win.getBoundingClientRect(); sw = r.width; sh = r.height;
      e.preventDefault(); e.stopPropagation();
    });
    function onSize(e) {
      if (!sizing) return;
      win.style.width = Math.max(360, sw + e.clientX - rsx) + 'px';
      win.style.height = Math.max(240, sh + e.clientY - rsy) + 'px';
    }
    function onSizeUp() { sizing = false; }
    document.addEventListener('mousemove', onSize);
    document.addEventListener('mouseup', onSizeUp);
    // Esc
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    win._cleanup = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('mousemove', onSize);
      document.removeEventListener('mouseup', onSizeUp);
      document.removeEventListener('keydown', onKey);
    };
    win.classList.add('show');
    return win;
  }

  function close() {
    /* v1.9.19：兼容历史遗留——被拖到 body 下的游离窗口也能关掉 */
    var wins = [].slice.call(document.querySelectorAll('.floatwin'));
    wins.forEach(function (w) { if (w._cleanup) w._cleanup(); w.remove(); });
    var root = document.getElementById('floatWinRoot');
    if (root) [].slice.call(root.children).forEach(function (w) { if (w._cleanup) w._cleanup(); w.remove(); });
  }

  /* 滑轨填充色随拖动实时更新（全站所有 .fs-slider 通用） */
  function paintRange(r) {
    var lo = Number(r.min), hi = Number(r.max), v = Number(r.value);
    var pct = hi > lo ? Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)) : 0;
    r.style.backgroundSize = pct + '% 100%';
  }
  document.addEventListener('input', function (e) {
    var r = e.target && e.target.classList && e.target.classList.contains('fs-slider') ? e.target : null;
    if (r) paintRange(r);
  }, true);
  document.addEventListener('DOMContentLoaded', function () { $$('.fs-slider').forEach(paintRange); });

  window.FLOATWIN = { open: open, close: close, blockHtml: blockHtml, paintRange: paintRange };
})();
