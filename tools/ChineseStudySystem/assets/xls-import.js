/* ============================================================
   离线 .xls（BIFF8 / OLE2 复合文档）轻量解析器 · v1.9.17
   ------------------------------------------------------------
   教室电脑离线使用，不能依赖任何在线库。这里实现读取老师常用的
   Excel 97-2003 .xls 所需的子集：
     OLE2：FAT / DIFAT / 目录项 / 大扇区流 / 小扇区流(mini FAT)
     BIFF：BOUNDSHEET / SST(+CONTINUE) / LABELSST / LABEL /
           NUMBER / RK / MULRK / BLANK / MULBLANK / FORMULA(仅数值)
   接口：XLS_READ.read(arrayBuffer) → { sheets:[{name, rows:[[cell,...]]}] }
        单元格值统一为字符串或数字；空单元格为 ''。
   ============================================================ */
(function () {
  'use strict';
  var ENDMARK = 0xFFFFFFFE, FREE = 0xFFFFFFFF, FATSECT = 0xFFFFFFFD;

  function Reader(buf) {
    this.dv = new DataView(buf); this.u8 = new Uint8Array(buf);
  }
  Reader.prototype.u16 = function (o) { return this.dv.getUint16(o, true); };
  Reader.prototype.u32 = function (o) { return this.dv.getUint32(o, true); };
  Reader.prototype.i16 = function (o) { return this.dv.getInt16(o, true); };
  Reader.prototype.f64 = function (o) { return this.dv.getFloat64(o, true); };

  /* ---------- OLE2 ---------- */
  function oleStreams(R) {
    var ssize = 1 << R.u16(30), msize = 1 << R.u16(32);
    var dirStart = R.u32(48), miniCut = R.u32(56), miniFatStart = R.u32(60), numDifat = R.u32(72), difatStart = R.u32(68);
    function sec(id) { return (id + 1) * ssize; }
    var difat = [], i, j;
    for (i = 0; i < 109; i++) { var s = R.u32(76 + i * 4); if (s < ENDMARK) difat.push(s); }
    s = difatStart;
    while (s < ENDMARK && numDifat-- > 0) {
      var o = sec(s);
      for (j = 0; j < ssize / 4 - 1; j++) { var v = R.u32(o + j * 4); if (v < ENDMARK) difat.push(v); }
      s = R.u32(o + ssize - 4);
    }
    var fat = [];
    difat.forEach(function (fs) {
      var o = sec(fs);
      for (var k = 0; k < ssize / 4; k++) fat.push(R.u32(o + k * 4));
    });
    function chain(start, f, limit) {
      var out = [], cur = start, guard = 0;
      while (cur < ENDMARK && guard++ < (limit || 100000)) { out.push(cur); cur = f[cur]; }
      return out;
    }
    function readBig(start, size) {
      var cs = chain(start, fat), out = new Uint8Array(cs.length * ssize), p = 0;
      for (var k = 0; k < cs.length && p < out.length; k++) {
        var o = sec(cs[k]), n = Math.min(ssize, out.length - p);
        out.set(R.u8.subarray(o, o + n), p); p += n;
      }
      return size ? out.subarray(0, Math.min(size, out.length)) : out;
    }
    var dirBuf = readBig(dirStart, 0);
    var dview = new DataView(dirBuf.buffer, dirBuf.byteOffset, dirBuf.byteLength);
    var entries = [];
    for (i = 0; i + 128 <= dirBuf.length; i += 128) {
      var nl = dview.getUint16(i + 64, true), name = '';
      for (j = 0; j + 2 <= nl; j += 2) name += String.fromCharCode(dview.getUint16(i + j, true));
      name = name.replace(/\0+$/, '');
      entries.push({ name: name, type: dirBuf[i + 66], start: dview.getUint32(i + 116, true), size: dview.getUint32(i + 120, true) });
    }
    var root = entries[0] || { start: ENDMARK, size: 0 };
    var miniFat = [], mfChain = chain(miniFatStart, fat);
    mfChain.forEach(function (fs) {
      var o = sec(fs);
      for (var k = 0; k < ssize / 4; k++) miniFat.push(R.u32(o + k * 4));
    });
    var miniStream = root.start < ENDMARK ? readBig(root.start, root.size) : new Uint8Array(0);
    function readMini(start, size) {
      var cs = chain(start, miniFat), out = new Uint8Array(cs.length * msize), p = 0;
      for (var k = 0; k < cs.length; k++) {
        var o = cs[k] * msize, n = Math.min(msize, Math.max(0, miniStream.length - o));
        if (n > 0) out.set(miniStream.subarray(o, o + n), p);
        p += msize;
      }
      return size ? out.subarray(0, Math.min(size, out.length)) : out;
    }
    return {
      entries: entries,
      entry: function (n) { return entries.filter(function (e) { return e.name === n; })[0]; },
      read: function (e) { return e.size < miniCut ? readMini(e.start, e.size) : readBig(e.start, e.size); }
    };
  }

  /* ---------- BIFF ---------- */
  function biffRecords(buf) {
    var dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), recs = [], p = 0;
    while (p + 4 <= buf.length) {
      var id = dv.getUint16(p, true), sz = dv.getUint16(p + 2, true);
      if (p + 4 + sz > buf.length) break;
      recs.push({ id: id, d: p + 4, n: sz, dv: dv, buf: buf });
      p += 4 + sz;
    }
    return recs;
  }
  function rkNum(raw) {
    var mult = (raw & 1) ? true : false, v;
    if (raw & 2) v = raw >> 2; /* 有符号 30 位整数 */
    else v = new DataView(new ArrayBuffer(8)).getFloat64 ? (function () {
      var d = new DataView(new ArrayBuffer(8)); d.setUint32(0, 0, true); d.setUint32(4, raw & 0xFFFFFFFC, true);
      return d.getFloat64(0, true);
    })() : 0;
    return mult ? v / 100 : v;
  }
  /* SST：跨 CONTINUE 的字符串用「段感知」方式读取 */
  function parseSST(recs, idx) {
    var segs = [], i = idx, dv = recs[idx].dv, d = recs[idx].d, n = recs[idx].n;
    segs.push({ d: d, n: n });
    while (i + 1 < recs.length && recs[i + 1].id === 0x003C) { i++; segs.push({ d: recs[i].d, n: recs[i].n }); }
    var total = dv.getUint32(d + 4, true), out = [];
    var si = 0, off = 8; // 跳过 cstTotal/cstUnique
    function byteAt(s, o) { return recs[s].buf ? recs[s].buf[0] : 0; }
    /* 用统一缓冲区：把各段按「续串时需要读 1 字节选项」拼成带边界的读取器 */
    var parts = segs.map(function (sg, k) { return { buf: k === 0 ? dv : recs[idx + k].dv, off: sg.d, len: sg.n }; });
    var cur = 0, pos = 8;
    function remaining() { return cur < parts.length ? parts[cur].len - pos : 0; }
    function nextSeg() { cur++; pos = 0; }
    function u16at(p, o) { return parts[p].buf.getUint16(parts[p].off + o, true); }
    function u8at(p, o) { return parts[p].buf.getUint8(parts[p].off + o); }
    while (out.length < total && cur < parts.length) {
      if (remaining() < 3) { nextSeg(); if (cur >= parts.length) break; continue; }
      var cch = u16at(cur, pos), flags = u8at(cur, pos + 2), pos0 = pos + 3, wide = flags & 1;
      var cRun = 0, cbExt = 0;
      if (flags & 8) { if (remaining() < 5) { nextSeg(); continue; } cRun = u16at(cur, pos0); pos0 += 2; }
      if (flags & 4) { if (remaining() < 7) { nextSeg(); continue; } cbExt = parts[cur].buf.getUint32(parts[cur].off + pos0, true); pos0 += 4; }
      var s = '', need = cch;
      while (need > 0 && cur < parts.length) {
        var avail = Math.floor((parts[cur].len - pos0) / (wide ? 2 : 1));
        if (avail <= 0) {
          nextSeg();
          if (cur >= parts.length) break;
          /* CONTINUE 段首 1 字节是字符串续读选项 */
          wide = !!(u8at(cur, 0) & 1); pos0 = 1; continue;
        }
        var take = Math.min(need, avail);
        for (var q = 0; q < take; q++) {
          s += wide ? String.fromCharCode(u16at(cur, pos0 + q * 2)) : String.fromCharCode(u8at(cur, pos0 + q));
        }
        pos0 += take * (wide ? 2 : 1); need -= take;
        if (need > 0) { nextSeg(); if (cur < parts.length) { wide = !!(u8at(cur, 0) & 1); pos0 = 1; } }
      }
      out.push(s);
      /* 跳过富文本 run 与扩展数据 */
      var skip = cRun * 4 + cbExt, p = cur, o = pos0;
      while (skip > 0 && p < parts.length) {
        var av = parts[p].len - o;
        if (av <= 0) { p++; o = 0; continue; }
        var t = Math.min(skip, av); skip -= t; o += t;
      }
      cur = p; pos = o;
      if (cur < parts.length && parts[cur].len - pos < 2 && out.length < total) { nextSeg(); }
    }
    return { strings: out, next: i + 1 };
  }
  function biffSheet(recs, from, sst) {
    var rows = [], cur = [], maxCol = 0;
    function put(c, v) { while (cur.length <= c) cur.push(''); cur[c] = v; if (c > maxCol) maxCol = c; }
    for (var i = from; i < recs.length; i++) {
      var r = recs[i], d = r.d, dv = r.dv;
      if (r.id === 0x000A) break; // EOF
      if (r.id === 0x0203 && r.n >= 14) { // NUMBER
        put(dv.getUint16(d + 2, true), dv.getFloat64(d + 6, true));
      } else if (r.id === 0x00FD && r.n >= 10) { // LABELSST
        put(dv.getUint16(d + 2, true), sst[dv.getUint32(d + 6, true)] || '');
      } else if (r.id === 0x027E && r.n >= 10) { // RK
        put(dv.getUint16(d + 2, true), rkNum(dv.getUint32(d + 6, true)));
      } else if (r.id === 0x00BD && r.n >= 6) { // MULRK
        var cnt = Math.floor((r.n - 6) / 6), c0 = dv.getUint16(d + 2, true);
        for (var k = 0; k < cnt; k++) {
          var o = d + 4 + k * 6;
          if (o + 6 > d + r.n) break;
          put(dv.getUint16(o, true), rkNum(dv.getUint32(o + 2, true)));
        }
        if (c0 > maxCol) { /* noop */ }
      } else if (r.id === 0x0204 && r.n >= 8) { // LABEL (BIFF5/8 字符串)
        var cch = dv.getUint16(d + 6, true), s = '';
        for (var q = 0; q < cch && d + 8 + q < d + r.n; q++) s += String.fromCharCode(r.buf[d + 8 + q]);
        put(dv.getUint16(d + 2, true), s);
      } else if (r.id === 0x0006 && r.n >= 14) { // FORMULA：结果在前 8 字节
        var v = r.buf[d + 6] === 3 ? '' : dv.getFloat64(d + 6, true);
        put(dv.getUint16(d + 2, true), v);
      } else if (r.id === 0x0201 || r.id === 0x00BE) { // BLANK / MULBLANK：占位
        /* 空单元格不影响稀疏行 */
      }
    }
    /* 行是稀疏的：这里按 ROW / 行号归组更准确，改用 ROW 记录切分 */
    return rows;
  }
  /* 用 ROW 记录划分行，再填充单元格，保证列对齐 */
  function buildSheet(recs, from, sst) {
    var out = [], cells = {}, maxC = 0, curRow = -1, i;
    function flush() {
      if (curRow < 0) return;
      var row = [];
      for (var c = 0; c <= maxC; c++) row.push(cells[c] === undefined ? '' : cells[c]);
      while (out.length <= curRow) out.push([]);
      out[curRow] = row;
    }
    function put(row, col, v) {
      if (row !== curRow) { flush(); curRow = row; cells = {}; maxC = 0; }
      cells[col] = v; if (col > maxC) maxC = col;
    }
    for (i = from; i < recs.length; i++) {
      var r = recs[i], d = r.d, dv = r.dv;
      if (r.id === 0x000A) break;
      if (r.id === 0x0208 && r.n >= 4) { // ROW
        var rw = dv.getUint16(d, true);
        if (rw !== curRow) { flush(); curRow = rw; cells = {}; maxC = 0; }
      } else if (r.id === 0x0203 && r.n >= 14) {
        put(dv.getUint16(d, true), dv.getUint16(d + 2, true), dv.getFloat64(d + 6, true));
      } else if (r.id === 0x00FD && r.n >= 10) {
        put(dv.getUint16(d, true), dv.getUint16(d + 2, true), sst[dv.getUint32(d + 6, true)] || '');
      } else if (r.id === 0x027E && r.n >= 10) {
        put(dv.getUint16(d, true), dv.getUint16(d + 2, true), rkNum(dv.getUint32(d + 6, true)));
      } else if (r.id === 0x00BD && r.n >= 8) { // MULRK：row / colFirst / [xf,rk]... / colLast
        var rr = dv.getUint16(d, true), c0 = dv.getUint16(d + 2, true), cnt = Math.floor((r.n - 6) / 6);
        for (var k = 0; k < cnt; k++) {
          var o = d + 4 + k * 6;
          if (o + 6 > d + r.n) break;
          put(rr, c0 + k, rkNum(dv.getUint32(o + 2, true)));
        }
      } else if (r.id === 0x0204 && r.n >= 8) {
        var cch = dv.getUint16(d + 6, true), s = '';
        for (var q = 0; q < cch && d + 8 + q < d + r.n; q++) s += String.fromCharCode(r.buf[d + 8 + q]);
        put(dv.getUint16(d, true), dv.getUint16(d + 2, true), s);
      } else if (r.id === 0x0006 && r.n >= 14) {
        put(dv.getUint16(d, true), dv.getUint16(d + 2, true), r.buf[d + 6] === 3 ? '' : dv.getFloat64(d + 6, true));
      }
    }
    flush();
    return out;
  }

  function read(arrayBuffer) {
    var R = new Reader(arrayBuffer), ole = oleStreams(R);
    var e = ole.entry('Workbook') || ole.entry('Book');
    if (!e) throw new Error('未找到 Workbook 流（不是 Excel 97-2003 的 .xls）');
    var buf = ole.read(e), recs = biffRecords(buf), sst = [], bounds = [], i;
    for (i = 0; i < recs.length; i++) {
      if (recs[i].id === 0x00FC) { var p = parseSST(recs, i); sst = p.strings; i = p.next - 1; }
      else if (recs[i].id === 0x0085 && recs[i].n >= 6) { // BOUNDSHEET
        var d = recs[i].d, dv = recs[i].dv, nl = recs[i].buf[d + 6], wide = recs[i].buf[d + 7] & 1, nm = '';
        for (var q = 0; q < nl; q++) nm += wide ? String.fromCharCode(dv.getUint16(d + 8 + q * 2, true)) : String.fromCharCode(recs[i].buf[d + 8 + q]);
        bounds.push({ name: nm, off: dv.getUint32(d, true) });
      }
    }
    var sheets = bounds.map(function (b) {
      var start = 0;
      for (var k = 0; k < recs.length; k++) if (recs[k].d - 4 >= b.off) { start = k; break; }
      return { name: b.name, rows: buildSheet(recs, start, sst) };
    });
    return { sheets: sheets };
  }
  window.XLS_READ = { read: read, _debug: function (ab) { var o = oleStreams(new Reader(ab)); var e = o.entry('Workbook') || o.entry('Book'); return { entry: e, size: e ? o.read(e).length : 0, entries: o.entries, stream: e ? o.read(e) : null }; } };
})();
