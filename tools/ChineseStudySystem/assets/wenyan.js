/* ============================================================
   文言文实词与虚词训练
   闯关地图 / 答题解析 / 雷达报告 / 错题本 / 每日一练 / 翰林榜
   ============================================================ */
(function () {
  'use strict';
  const { $, $$, esc, toast, modal, burst, shuffle, clamp, fmtTime, starsHTML } = APP;
  const S = APP.state;

  let stage = 'map';
  let quiz = null;
  let report = null;
  let ticker = null;

  const DIMS = ['一词多义', '虚词用法', '古今异义', '词类活用', '语境推断'];
  const CAUSES = ['词义混淆', '语境误判', '古今异义', '活用误判'];

  function qById(id) { return WENYAN_QUESTIONS.find(q => q.id === id); }
  function levelInfo(id) { return WENYAN_LEVELS.find(l => l.id === id); }
  function lvRec(id) { return S.levels[id] || null; }
  function unlocked(id) { return id === 1 || (lvRec(id - 1) && lvRec(id - 1).passed); }

  function render() {
    updateHeader();
    const box = $('#wyStage');
    if (!box) return;
    if (stage === 'quiz') renderQuiz(box);
    else if (stage === 'report') renderReport(box);
    else if (stage === 'wrong') renderWrong(box);
    else if (stage === 'rank') renderRank(box);
    else renderMap(box);
  }

  function updateHeader() {
    const t = (function () {
      let x = TITLES[0];
      TITLES.forEach(y => { if (S.stars >= y.star) x = y; });
      return x;
    })();
    if ($('#wyTitleName')) $('#wyTitleName').textContent = t.name;
    if ($('#wyTitleDesc')) $('#wyTitleDesc').textContent = t.desc;
    if ($('#wyTitleSeal')) $('#wyTitleSeal').textContent = APP.sealChar(t.name);
    if ($('#wyStars')) $('#wyStars').textContent = S.stars;
    if ($('#wrongBadge')) $('#wrongBadge').textContent = S.wrong.filter(w => !w.mastered).length;
    if ($('#sideWrong')) $('#sideWrong').textContent = S.wrong.filter(w => !w.mastered).length;
    if ($('#sideStars')) $('#sideStars').textContent = S.stars;
    if ($('#sidePassed')) $('#sidePassed').textContent = Object.keys(S.levels).filter(k => S.levels[k].passed).length + '/4';
    const acc = (function () {
      let c = 0, tt = 0;
      Object.keys(S.tagStats).forEach(k => { c += S.tagStats[k].c; tt += S.tagStats[k].t; });
      return tt ? Math.round(c / tt * 100) + '%' : '—';
    })();
    if ($('#sideAcc')) $('#sideAcc').textContent = acc;

    const dist = $('#tagDist');
    if (dist) {
      dist.innerHTML = DIMS.map(d => {
        const st = S.tagStats[d];
        const p = st && st.t ? Math.round(st.c / st.t * 100) : 0;
        return '<div><div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-soft);"><span>' + d + '</span><b style="color:var(--blue-700);">' + (st ? p + '%' : '—') + '</b></div>' +
          '<div style="height:5px;border-radius:99px;background:#eaf3fb;margin-top:3px;overflow:hidden;"><i style="display:block;height:100%;width:' + p + '%;border-radius:99px;background:linear-gradient(90deg,#8fd0f7,#ffb166);"></i></div></div>';
      }).join('');
    }
  }

  /* ---------------- 闯关地图 ---------------- */
  /* 水墨 3D 书院：平直正脊 + 两坡渐暗 + 檐口受光 + 翼角起翘（并入轮廓，不另画钩子） */
  const N1 = function (n) { return (Math.round(n * 10) / 10).toString(); };

  function inkDefs(u) {
    return '<defs>' +
      '<linearGradient id="' + u + 'r" x1=".08" y1="0" x2=".92" y2="1">' +
      '<stop offset="0" stop-color="#93aab6"/><stop offset=".38" stop-color="#4e6c7b"/>' +
      '<stop offset=".72" stop-color="#27414d"/><stop offset="1" stop-color="#12222b"/></linearGradient>' +
      '<linearGradient id="' + u + 'e" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#b3c6cf"/><stop offset="1" stop-color="#74909d"/></linearGradient>' +
      '<linearGradient id="' + u + 'w" x1="0" y1="0" x2=".1" y2="1">' +
      '<stop offset="0" stop-color="#fefcf5"/><stop offset=".66" stop-color="#f5eedd"/>' +
      '<stop offset="1" stop-color="#ded0b2"/></linearGradient>' +
      '<linearGradient id="' + u + 'p" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#5c3227"/><stop offset=".3" stop-color="#a86d4c"/>' +
      '<stop offset=".62" stop-color="#8a4c36"/><stop offset="1" stop-color="#43211d"/></linearGradient>' +
      '<linearGradient id="' + u + 'b" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#f5edd8"/><stop offset="1" stop-color="#c2b18b"/></linearGradient>' +
      '<linearGradient id="' + u + 'z" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#31495a"/><stop offset="1" stop-color="#0e1c25"/></linearGradient>' +
      '<radialGradient id="' + u + 'g">' +
      '<stop offset="0" stop-color="#ffcf8a" stop-opacity=".85"/>' +
      '<stop offset=".55" stop-color="#ffcf8a" stop-opacity=".26"/>' +
      '<stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient>' +
      '<filter id="' + u + 'f" x="-40%" y="-60%" width="180%" height="220%">' +
      '<feGaussianBlur stdDeviation="2.4"/></filter>' +
      '</defs>';
  }

  /* 远山与地面：两笔墨，晕开不抢主体 */
  function inkScene(u) {
    return '<g filter="url(#' + u + 'f)" opacity=".55">' +
      '<ellipse cx="20" cy="63" rx="22" ry="5.2" fill="#cfe0e9"/>' +
      '<ellipse cx="74" cy="60.5" rx="24" ry="4.6" fill="#dae8ee"/>' +
      '</g>' +
      '<path d="M0 78 Q26 73 48 77 Q70 72 96 78 L96 92 L0 92 Z" fill="#e7eff3" opacity=".92"/>' +
      '<path d="M0 78 Q26 73 48 77 Q70 72 96 78" stroke="#c2d4de" stroke-width=".9" fill="none" opacity=".8"/>';
  }

  /* 屋顶：檐口一段直、两端翼角上翘，正脊横贯微翘 */
  function inkRoof(u, x0, x1, yEave, yTip, rf) {
    const mid = (x0 + x1) / 2, half = (x1 - x0) / 2;
    const rw = half * (rf || 0.58), r0 = mid - rw, r1 = mid + rw;
    const d = yEave - yTip, up = 2.2;                 // 起翘高
    const k = Math.min(5.6, half * .24);              // 翼角段长
    const L = x0, R = x1, LJ = x0 + k, RJ = x1 - k;   // 檐口内端点
    const n = Math.max(5, Math.round(half / 3.4));
    /* 主轮廓：左翼角 → 左坡 → 正脊 → 右坡 → 右翼角 → 檐底（近平） */
    let s = '<path d="M' + N1(L - 1.4) + ' ' + N1(yEave - up) +
      ' Q' + N1(L - .3) + ' ' + N1(yEave - up + 1.2) + ' ' + N1(LJ) + ' ' + N1(yEave + .8) +
      ' Q' + N1((LJ + r0) / 2 - 1.2) + ' ' + N1((yEave + yTip) / 2 + .6) + ' ' + N1(r0) + ' ' + N1(yTip) +
      ' H' + N1(r1) +
      ' Q' + N1((RJ + r1) / 2 + 1.2) + ' ' + N1((yEave + yTip) / 2 + .6) + ' ' + N1(RJ) + ' ' + N1(yEave + .8) +
      ' Q' + N1(R + .3) + ' ' + N1(yEave - up + 1.2) + ' ' + N1(R + 1.4) + ' ' + N1(yEave - up) +
      ' L' + N1(R + 1.2) + ' ' + N1(yEave + 1.8) +
      ' Q' + N1(R - half * .34) + ' ' + N1(yEave + 2.9) + ' ' + N1(mid) + ' ' + N1(yEave + 3) +
      ' Q' + N1(L + half * .34) + ' ' + N1(yEave + 2.9) + ' ' + N1(L - 1.2) + ' ' + N1(yEave + 1.8) + ' Z"' +
      ' fill="url(#' + u + 'r)"/>';
    /* 瓦垄：自正脊垂下，近檐处略外张 */
    for (let i = 1; i < n; i++) {
      const t = i / n, sx = r0 + (r1 - r0) * t;
      const ex = x0 + (x1 - x0) * t;
      const xe = sx + (ex - sx) * .62, ye = yEave + 1.9 + (1 - Math.abs(t - .5) * 2);
      s += '<path d="M' + N1(sx) + ' ' + N1(yTip + 1.3) + ' Q' + N1((sx + xe) / 2) + ' ' + N1(yEave - d * .48) +
        ' ' + N1(xe) + ' ' + N1(ye) + '" stroke="#bcd0db" stroke-opacity=".2" stroke-width=".65" fill="none"/>';
    }
    /* 檐口：受光的瓦头立面（贴着檐底的一道亮线） */
    s += '<path d="M' + N1(L + 2.4) + ' ' + N1(yEave + 2.7) +
      ' Q' + N1(L + half * .34) + ' ' + N1(yEave + 3.5) + ' ' + N1(mid) + ' ' + N1(yEave + 3.6) +
      ' Q' + N1(R - half * .34) + ' ' + N1(yEave + 3.5) + ' ' + N1(R - 2.4) + ' ' + N1(yEave + 2.7) +
      '" stroke="url(#' + u + 'e)" stroke-width="1.3" fill="none" opacity=".33"/>';
    /* 檐下投影 */
    s += '<path d="M' + N1(LJ) + ' ' + N1(yEave + 4.6) + ' Q' + N1(mid) + ' ' + N1(yEave + 6) +
      ' ' + N1(RJ) + ' ' + N1(yEave + 4.6) + '" stroke="#0b1a24" stroke-opacity=".24" stroke-width="1.9" fill="none"/>';
    /* 正脊：两端微微上翘 */
    s += '<path d="M' + N1(r0 - .9) + ' ' + N1(yTip - 1.7) + ' L' + N1(r0 + 1.1) + ' ' + N1(yTip + .6) +
      ' H' + N1(r1 - 1.1) + ' L' + N1(r1 + .9) + ' ' + N1(yTip - 1.2) +
      '" fill="none" stroke="#102430" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>';
    return s;
  }

  function inkPost(u, x, y0, y1, w) {
    return '<rect x="' + N1(x) + '" y="' + N1(y0) + '" width="' + N1(w || 3) + '" height="' + N1(y1 - y0) +
      '" fill="url(#' + u + 'p)"/>';
  }

  function inkWindow(x, y, w, h, on) {
    return '<rect x="' + N1(x) + '" y="' + N1(y) + '" width="' + N1(w) + '" height="' + N1(h) + '" rx=".4" fill="' +
      (on ? '#ffe1a6' : '#f9f4e6') + '" stroke="#3d5766" stroke-width=".7"/>' +
      '<path d="M' + N1(x + w / 2) + ' ' + N1(y) + ' v' + N1(h) + ' M' + N1(x) + ' ' + N1(y + h / 2) + ' h' + N1(w) +
      '" stroke="#3d5766" stroke-width=".45"/>';
  }

  function inkDoor(x, y, w, h) {
    return '<rect x="' + N1(x) + '" y="' + N1(y) + '" width="' + N1(w) + '" height="' + N1(h) + '" fill="#25343d" opacity=".85"/>' +
      '<path d="M' + N1(x) + ' ' + N1(y) + ' h' + N1(w) + '" stroke="#c8b98f" stroke-width=".65" opacity=".8"/>' +
      '<path d="M' + N1(x + w / 2) + ' ' + N1(y) + ' v' + N1(h) + '" stroke="#0e1a21" stroke-width=".55"/>' +
      '<circle cx="' + N1(x + w / 2 - 1.9) + '" cy="' + N1(y + h * .58) + '" r=".5" fill="#dcc99e"/>' +
      '<circle cx="' + N1(x + w / 2 + 1.9) + '" cy="' + N1(y + h * .58) + '" r=".5" fill="#dcc99e"/>';
  }

  function inkLantern(u, cx, top, r) {
    return '<path d="M' + N1(cx) + ' ' + N1(top) + ' v2.2" stroke="#6b4a33" stroke-width=".7"/>' +
      '<circle cx="' + N1(cx) + '" cy="' + N1(top + 2.2 + r) + '" r="' + N1(r + 3.4) + '" fill="url(#' + u + 'g)"/>' +
      '<ellipse class="lamp" cx="' + N1(cx) + '" cy="' + N1(top + 2.2 + r) + '" rx="' + N1(r) + '" ry="' + N1(r + .7) +
      '" fill="#ef8a4a"/>' +
      '<path d="M' + N1(cx) + ' ' + N1(top + 2.2 + r * 2) + ' v2" stroke="#6b4a33" stroke-width=".7"/>';
  }

  function inkPlatform(u, x, y, w, h) {
    return '<rect x="' + N1(x) + '" y="' + N1(y) + '" width="' + N1(w) + '" height="' + N1(h) + '" rx="1.1" fill="url(#' + u + 'b)"/>' +
      '<rect x="' + N1(x) + '" y="' + N1(y) + '" width="' + N1(w) + '" height="1.3" rx=".6" fill="#fffdf6" opacity=".6"/>' +
      '<rect x="' + N1(x) + '" y="' + N1(y + h - 1.2) + '" width="' + N1(w) + '" height="1.2" fill="#a89877" opacity=".45"/>' +
      '<path d="M' + N1(x - 2) + ' ' + N1(y + h + 2) + ' h' + N1(w + 4) + '" stroke="#bdad8a" stroke-width="1" stroke-linecap="round"/>';
  }

  /* 蒙学馆：单檐书斋，矮阔；竹影在左、一拳石在右 */
  function inkMeng(u, on) {
    return (on ? '<ellipse cx="48" cy="70" rx="19" ry="8" fill="url(#' + u + 'g)" opacity=".45"/>' : '') +
      '<g stroke="#6e9079" stroke-width="1.05" stroke-linecap="round" fill="none" opacity=".85">' +
      '<path d="M8.8 84 C9.4 76 9.3 66.5 8.6 58"/>' +
      '<path d="M8.9 75.4 h1.5 M9 68.6 h1.5 M9.2 61.6 h1.5"/>' +
      '<path d="M9 62.4 q4.6 -1.4 6.6 -5"/>' +
      '<path d="M9 68.4 q-4.4 -.7 -5.9 -3.7"/>' +
      '<path d="M9.3 74.4 q4.6 -.9 6.2 -4"/>' +
      '<path d="M14.6 84 C15.2 76.6 15.2 69.4 14.5 64"/>' +
      '<path d="M14.6 74.8 h1.4 M14.7 68.6 h1.4"/>' +
      '<path d="M14.6 68.4 q-4.2 -.8 -5.9 -3.2"/>' +
      '<path d="M14.6 74.2 q4.2 -.9 5.6 -3.4"/>' +
      '</g>' +
      '<g fill="#6e9079" opacity=".78">' +
      '<path d="M15.6 62.4 q3.6 -2.6 7 -3.4 q-2.4 3.4 -7 3.4 Z"/>' +
      '<path d="M8.4 58.6 q-3.8 -1.8 -5.6 -5.4 q3.8 1 5.6 5.4 Z"/>' +
      '<path d="M9.6 66.6 q4 -.2 6.4 -2.4 q-2.8 1.6 -6.4 2.4 Z"/>' +
      '<path d="M8.6 72.4 q-3.4 -.4 -5.2 -2.6 q3.2 .4 5.2 2.6 Z"/>' +
      '<path d="M16 71.4 q3.6 -2 5.4 -5 q-2.6 3.4 -5.4 5 Z"/>' +
      '<path d="M16 77.6 q3.2 -1.8 4.4 -4.6 q-2 3 -4.4 4.6 Z"/>' +
      '</g>' +
      '<path d="M75.6 76.6 q2 -3 4.4 -3.2 q3 -.2 3.6 2 q.6 2.4 -2.6 2.8 q-3.4 .4 -5.2 -1.4 Z" fill="#a9bac2" opacity=".45"/>' +
      '<path d="M77.4 74.2 q2 1.4 4.6 .6" stroke="#7f949e" stroke-width=".5" fill="none" opacity=".5"/>' +
      inkPlatform(u, 23, 77.4, 50, 6.6) +
      '<rect x="27" y="55.4" width="42" height="22" fill="url(#' + u + 'w)"/>' +
      '<path d="M27 55.4 V77.4 H69 V55.4" fill="none" stroke="#dccdaa" stroke-width=".45" opacity=".6"/>' +
      inkPost(u, 27, 55.2, 77.4, 2.8) + inkPost(u, 40.6, 55.2, 77.4, 2) +
      inkPost(u, 55.4, 55.2, 77.4, 2) + inkPost(u, 66.2, 55.2, 77.4, 2.8) +
      inkWindow(31, 63, 7.4, 9, on) + inkWindow(57, 63, 7.4, 9, on) +
      inkDoor(42.4, 62.2, 11, 15.2) +
      '<rect x="25" y="55.4" width="46" height="2.8" fill="#0b1a24" opacity=".12"/>' +
      inkRoof(u, 19, 77, 54, 40, .6) +
      (on ? inkLantern(u, 22.2, 58.4, 2) : '');
  }

  /* 文昌阁：三重檐楼阁 + 宝顶，窄高 */
  function inkWen(u, on) {
    return (on ? '<ellipse cx="48" cy="70" rx="16" ry="7.5" fill="url(#' + u + 'g)" opacity=".4"/>' : '') +
      inkPlatform(u, 27, 76, 42, 6.2) +
      /* 一层 */
      '<rect x="31.5" y="62" width="33" height="14" fill="url(#' + u + 'w)"/>' +
      inkPost(u, 31.5, 61.8, 76, 2.5) + inkPost(u, 45.6, 61.8, 76, 1.8) + inkPost(u, 59.6, 61.8, 76, 2.5) +
      inkDoor(43, 65.6, 10, 10.4) +
      inkWindow(34.8, 66.4, 5.4, 6.2, on) + inkWindow(55.4, 66.4, 5.4, 6.2, on) +
      '<rect x="29.6" y="62" width="37" height="2.4" fill="#0b1a24" opacity=".12"/>' +
      inkRoof(u, 27, 69, 62, 56, .5) +
      /* 二层 */
      '<rect x="36" y="47.6" width="24" height="8.4" fill="url(#' + u + 'w)"/>' +
      inkPost(u, 36, 47.4, 56, 2.1) + inkPost(u, 57.8, 47.4, 56, 2.1) +
      inkWindow(41, 49.6, 6, 4.8, on) + inkWindow(48.8, 49.6, 6, 4.8, on) +
      inkRoof(u, 32, 64, 47.6, 41.8, .46) +
      /* 三层 */
      '<rect x="39.6" y="34" width="16.8" height="7.8" fill="url(#' + u + 'w)"/>' +
      inkWindow(44.4, 35.6, 7.2, 4.8, on) +
      inkRoof(u, 36.4, 59.6, 34, 28.2, .4) +
      /* 宝顶 */
      '<path d="M48 27.6 v-2.4" stroke="#102430" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M46.4 26.2 h3.2" stroke="#c08b3e" stroke-width=".9" stroke-linecap="round"/>' +
      '<circle cx="48" cy="23.4" r="1.7" fill="#c08b3e"/>' +
      (on ? inkLantern(u, 29.6, 64.4, 1.7) + inkLantern(u, 66.4, 64.4, 1.7) : '');
  }

  /* 明德堂：三开间大殿 + 匾额 + 三级台阶 */
  function inkMing(u, on) {
    return (on ? '<ellipse cx="48" cy="74" rx="25" ry="8.5" fill="url(#' + u + 'g)" opacity=".4"/>' : '') +
      '<path d="M31 82.6 h34 v2.6 h2.8 v2.6 h2.8 v2.6 h-45.2 v-2.6 h2.8 v-2.6 h2.8 Z" fill="#d8c9a5"/>' +
      '<path d="M29.4 88 h37.2" stroke="#c3b28c" stroke-width=".8" opacity=".7"/>' +
      inkPlatform(u, 12, 75.8, 72, 6.8) +
      '<rect x="16" y="53" width="64" height="22.8" fill="url(#' + u + 'w)"/>' +
      inkPost(u, 16, 52.8, 75.8, 3.4) + inkPost(u, 36.2, 52.8, 75.8, 2.6) +
      inkPost(u, 57, 52.8, 75.8, 2.6) + inkPost(u, 76.6, 52.8, 75.8, 3.4) +
      inkWindow(22.4, 65, 8.4, 9.2, on) + inkWindow(61.2, 65, 8.4, 9.2, on) +
      inkDoor(41, 62.4, 11, 13.4) +
      '<rect x="14" y="53" width="68" height="3" fill="#0b1a24" opacity=".12"/>' +
      inkRoof(u, 10, 86, 52, 36.8, .58) +
      /* 匾额 */
      '<rect x="38.8" y="56" width="18.4" height="5.2" rx=".6" fill="#1b2c38" stroke="#c08b3e" stroke-width=".85"/>' +
      '<path d="M42.8 58.6 h2.4 M48 58.6 h2.4 M53.2 58.6 h2.4" stroke="#e2cea2" stroke-width=".95" stroke-linecap="round"/>' +
      (on ? inkLantern(u, 11.4, 55.4, 2) + inkLantern(u, 84.6, 55.4, 2) : '');
  }

  /* 状元第：三间四柱牌坊（明间起楼、次间低、云头收顶） */
  function inkZhuang(u, on) {
    return (on ? '<ellipse cx="48" cy="76" rx="25" ry="8.5" fill="url(#' + u + 'g)" opacity=".4"/>' : '') +
      inkPlatform(u, 11, 80, 74, 5) +
      '<g fill="url(#' + u + 'p)">' +
      '<rect x="13.6" y="45" width="4.4" height="35"/>' +
      '<rect x="34.4" y="38.6" width="4.6" height="41.4"/>' +
      '<rect x="57" y="38.6" width="4.6" height="41.4"/>' +
      '<rect x="78" y="45" width="4.4" height="35"/></g>' +
      '<ellipse cx="15.8" cy="80" rx="4.5" ry="1.8" fill="#b3a382"/>' +
      '<ellipse cx="36.7" cy="80" rx="4.2" ry="1.7" fill="#b3a382"/>' +
      '<ellipse cx="59.3" cy="80" rx="4.2" ry="1.7" fill="#b3a382"/>' +
      '<ellipse cx="80.2" cy="80" rx="4.5" ry="1.8" fill="#b3a382"/>' +
      '<rect x="13.4" y="51" width="25.2" height="3.6" rx=".5" fill="url(#' + u + 'z)"/>' +
      '<rect x="57.4" y="51" width="25.2" height="3.6" rx=".5" fill="url(#' + u + 'z)"/>' +
      '<rect x="13.4" y="51" width="25.2" height="1" fill="#dceaf2" opacity=".16"/>' +
      '<rect x="57.4" y="51" width="25.2" height="1" fill="#dceaf2" opacity=".16"/>' +
      '<rect x="30.4" y="38.6" width="35.2" height="4" rx=".5" fill="url(#' + u + 'z)"/>' +
      '<rect x="30.4" y="57" width="35.2" height="4" rx=".5" fill="url(#' + u + 'z)"/>' +
      '<rect x="35.8" y="43.4" width="24.4" height="12" rx=".9" fill="#1b2c38" stroke="#c08b3e" stroke-width="1"/>' +
      '<path d="M40.4 47.4 v4.2 M45.6 47.4 v4.2 M50.8 47.4 v4.2" stroke="#e2cea2" stroke-width="1.2" stroke-linecap="round"/>' +
      inkRoof(u, 26.6, 69.4, 38.6, 27.8, .58) +
      /* 柱头斗：小斗一个，不做圆球 */
      '<path d="M13.2 45 l1 -2.4 h4.2 l1 2.4 Z" fill="url(#' + u + 'z)"/>' +
      '<path d="M77.6 45 l1 -2.4 h4.2 l1 2.4 Z" fill="url(#' + u + 'z)"/>' +
      '<path d="M14.2 42.6 h4.2" stroke="#dceaf2" stroke-width=".5" opacity=".22"/>' +
      '<path d="M78.6 42.6 h4.2" stroke="#dceaf2" stroke-width=".5" opacity=".22"/>' +
      (on ? inkLantern(u, 23.2, 54.4, 2.2) + inkLantern(u, 72.8, 54.4, 2.2) : '');
  }

  /* 供地图内嵌使用：不带外层 <svg>，坐标仍是 0–96 / 0–92 */
  function schoolBody(kind, id) {
    const u = 'k' + Math.random().toString(36).slice(2, 7);
    const on = kind !== 'lock';
    const body = id === 1 ? inkMeng(u, on) : id === 2 ? inkWen(u, on) :
      id === 3 ? inkMing(u, on) : inkZhuang(u, on);
    return inkDefs(u) + inkScene(u) + body;
  }
  function schoolSVG(kind, id) {
    return '<svg viewBox="0 0 96 92" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">' +
      schoolBody(kind, id) + '</svg>';
  }

  /* ---------------- 大富翁式水墨修仙地图 ---------------- */
  /* 云海仙山为底，一线石径盘旋而上；一格一节点，书院落在云台之上 */
  const BOARD_LAND = [
    { k: 'start', x: 86,  y: 598, t: '入山门' },
    { k: 'lvl', id: 1, x: 192, y: 596 },
    { k: 'act', ic: 'daily', x: 298, y: 578, t: '每日一练' },
    { k: 'lvl', id: 2, x: 402, y: 552 },
    { k: 'act', ic: 'wrong', x: 504, y: 518, t: '错题本' },
    { k: 'lvl', id: 3, x: 604, y: 484 },
    { k: 'act', ic: 'rank', x: 696, y: 440, t: '翰林榜' },
    { k: 'lvl', id: 4, x: 776, y: 384 },
    { k: 'act', ic: 'know', x: 682, y: 300, t: '考点讲解' },
    { k: 'goal', x: 800, y: 150, t: '翰林院' }
  ];
  /* 手机竖版：三行折返，最后一段登顶 */
  const BOARD_PORT = [
    { k: 'start', x: 72,  y: 690, t: '入山门' },
    { k: 'lvl', id: 1, x: 226, y: 688 },
    { k: 'act', ic: 'daily', x: 380, y: 674, t: '每日一练' },
    { k: 'lvl', id: 2, x: 388, y: 556 },
    { k: 'act', ic: 'wrong', x: 236, y: 552, t: '错题本' },
    { k: 'lvl', id: 3, x: 84,  y: 548 },
    { k: 'act', ic: 'rank', x: 76,  y: 406, t: '翰林榜' },
    { k: 'lvl', id: 4, x: 230, y: 402 },
    { k: 'act', ic: 'know', x: 384, y: 396, t: '考点讲解' },
    { k: 'goal', x: 266, y: 194, t: '翰林院' }
  ];
  const isPort = () => window.matchMedia('(max-width: 640px)').matches;
  let BOARD = isPort() ? BOARD_PORT : BOARD_LAND;
  let vbW = isPort() ? 460 : 960;
  let vbH = isPort() ? 760 : 652;
  const SEAL_NO = ['', '壹', '贰', '叁', '肆'];

  function bpr(n) { return (Math.round(n * 10) / 10).toString(); }

  /* Catmull-Rom → 三次贝塞尔，保证曲线穿过每个格子 */
  function bpCurve(pts) {
    let d = 'M' + bpr(pts[0].x) + ' ' + bpr(pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || pts[i + 1];
      d += ' C' + bpr(p1.x + (p2.x - p0.x) / 6) + ' ' + bpr(p1.y + (p2.y - p0.y) / 6) + ' ' +
        bpr(p2.x - (p3.x - p1.x) / 6) + ' ' + bpr(p2.y - (p3.y - p1.y) / 6) + ' ' +
        bpr(p2.x) + ' ' + bpr(p2.y);
    }
    return d;
  }

  function bpDefs(u) {
    return '<defs>' +
      '<linearGradient id="' + u + 'gd" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#b0762c"/><stop offset=".38" stop-color="#f3d699"/>' +
      '<stop offset=".7" stop-color="#d59a4c"/><stop offset="1" stop-color="#f7dfae"/></linearGradient>' +
      '<radialGradient id="' + u + 'pt" cx=".34" cy=".18" r=".95">' +
      '<stop offset="0" stop-color="#fffefb"/><stop offset=".4" stop-color="#f5eeda"/>' +
      '<stop offset=".78" stop-color="#ddcfae"/><stop offset="1" stop-color="#b9aa89"/></radialGradient>' +
      '<linearGradient id="' + u + 'ps" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#ddd2b5"/><stop offset=".22" stop-color="#e9dfc6"/>' +
      '<stop offset=".62" stop-color="#c1b193"/><stop offset="1" stop-color="#8e7f63"/></linearGradient>' +
      '<linearGradient id="' + u + 'pz" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#5a4b32" stop-opacity="0"/><stop offset=".55" stop-color="#5a4b32" stop-opacity=".16"/>' +
      '<stop offset="1" stop-color="#4a3d29" stop-opacity=".42"/></linearGradient>' +
      '<radialGradient id="' + u + 'au">' +
      '<stop offset="0" stop-color="#ffe0a0" stop-opacity=".95"/>' +
      '<stop offset=".45" stop-color="#ffc678" stop-opacity=".34"/>' +
      '<stop offset="1" stop-color="#ffc678" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + u + 'gl">' +
      '<stop offset="0" stop-color="#fff6dd" stop-opacity=".92"/>' +
      '<stop offset=".6" stop-color="#ffe4ae" stop-opacity=".38"/>' +
      '<stop offset="1" stop-color="#ffdaa0" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + u + 'tw" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="#fffaf0" stop-opacity=".78"/>' +
      '<stop offset=".55" stop-color="#fffaf0" stop-opacity=".5"/>' +
      '<stop offset="1" stop-color="#fffaf0" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + u + 'ph"><stop offset="0" stop-color="#ffdfa4" stop-opacity=".85"/>' +
      '<stop offset="1" stop-color="#ffdfa4" stop-opacity="0"/></radialGradient>' +
      '<filter id="' + u + 'sh" x="-45%" y="-45%" width="190%" height="200%">' +
      '<feDropShadow dx="0" dy="4.5" stdDeviation="4.4" flood-color="#22333c" flood-opacity=".34"/></filter>' +
      '<filter id="' + u + 'sh2" x="-40%" y="-40%" width="180%" height="200%">' +
      '<feDropShadow dx="0" dy="2.4" stdDeviation="2" flood-color="#22333c" flood-opacity=".3"/></filter>' +
      '<filter id="' + u + 'bs" x="-45%" y="-90%" width="190%" height="300%">' +
      '<feGaussianBlur stdDeviation="9"/></filter>' +
      '</defs>';
  }

  /* 带宣纸描边的文字：任何底图上都可读 */
  function bpTxt(x, y, size, txt, fill, cls, extra) {
    return '<text' + (cls ? ' class="' + cls + '"' : '') + ' x="' + bpr(x) + '" y="' + bpr(y) +
      '" text-anchor="middle" font-size="' + size + '" fill="' + fill +
      '" stroke="#fffdf4" stroke-width="2.8" stroke-opacity=".85" paint-order="stroke"' +
      (extra || '') + '>' + esc(txt) + '</text>';
  }

  /* 名牌：宣纸小牌，压住石径也不打架 */
  function bpChip(x, y, txt, o) {
    const size = o.size || 12, col = o.fill || '#1e2f3b', bg = o.bg || '#fffdf3';
    const pad = size > 11 ? 11 : 8;
    const w = Math.round(txt.length * size * 1.02 + pad * 2 + (o.stars ? 40 : 0));
    const h = size + 9;
    let stars = '';
    if (o.stars !== undefined) {
      const sx = x + w / 2 - pad - 26;
      for (let i = 0; i < 3; i++) {
        stars += '<text x="' + bpr(sx + i * 9) + '" y="' + bpr(y + size * .3) + '" text-anchor="middle" font-size="9" fill="' +
          (i < o.stars ? '#cf8b28' : '#b3c0c6') + '">' + (i < o.stars ? '★' : '☆') + '</text>';
      }
    }
    return '<g>' +
      '<rect x="' + bpr(x - w / 2) + '" y="' + bpr(y - h * .62) + '" width="' + w + '" height="' + h + '" rx="' + bpr(h / 2) + '"' +
      ' fill="' + bg + '" opacity="' + (o.op || '.9') + '"/>' +
      '<rect x="' + bpr(x - w / 2) + '" y="' + bpr(y - h * .62) + '" width="' + w + '" height="' + h + '" rx="' + bpr(h / 2) + '"' +
      ' fill="none" stroke="' + (o.line || '#c4ad84') + '" stroke-opacity=".55" stroke-width=".9"/>' +
      '<text class="bp-kai" x="' + bpr(o.stars !== undefined ? x - w / 2 + pad + (w - pad * 2 - 40) / 2 : x) + '" y="' + bpr(y + size * .34) +
      '" text-anchor="middle" font-size="' + size + '" fill="' + col + '"' +
      (o.bold ? ' font-weight="600"' : '') + ' letter-spacing="' + (o.ls || '1') + '">' + esc(txt) + '</text>' +
      stars + '</g>';
  }

  /* 朱砂小印：盖在石台正面 */
  function bpSeal(x, y, ch, color, s) {
    const w = s || 15;
    return '<g class="bp-seal" transform="translate(' + bpr(x) + ' ' + bpr(y) + ')">' +
      '<rect x="' + bpr(-w / 2) + '" y="' + bpr(-w / 2) + '" width="' + w + '" height="' + w + '" rx="2.2" fill="' + color + '" opacity=".86"/>' +
      '<rect x="' + bpr(-w / 2 + 1.8) + '" y="' + bpr(-w / 2 + 1.8) + '" width="' + bpr(w - 3.6) + '" height="' + bpr(w - 3.6) +
      '" rx="1" fill="none" stroke="#fff8ea" stroke-opacity=".5" stroke-width=".7"/>' +
      '<text x="0" y="' + bpr(w * .27) + '" text-anchor="middle" font-size="' + bpr(w * .62) + '" fill="#fff8ea" class="bp-kai">' + ch + '</text></g>';
  }

  /* 云台：台身与台面分开绘制，便于让建筑被台沿遮住 */
  function bpBaseWall(u, x, y, R, h) {
    const H = h || 20, ry = bpr(R * .28), top = y - 6;
    return '<g filter="url(#' + u + 'sh)">' +
      '<path d="M' + bpr(x - R) + ' ' + bpr(top) + ' v' + H + ' a' + bpr(R) + ' ' + ry + ' 0 0 0 ' + bpr(R * 2) + ' 0 v-' + H + ' Z" fill="url(#' + u + 'ps)"/>' +
      '</g>' +
      '<path d="M' + bpr(x - R) + ' ' + bpr(top) + ' v' + H + ' a' + bpr(R) + ' ' + ry + ' 0 0 0 ' + bpr(R * 2) + ' 0 v-' + H + ' Z" fill="url(#' + u + 'pz)" opacity=".55"/>' +
      '<path d="M' + bpr(x - R * .62) + ' ' + bpr(top + 3) + ' v' + bpr(H - 1) + '" stroke="#6d6049" stroke-width=".7" opacity=".16"/>' +
      '<path d="M' + bpr(x + R * .2) + ' ' + bpr(top + 4) + ' v' + bpr(H - 1) + '" stroke="#6d6049" stroke-width=".7" opacity=".14"/>' +
      '<path d="M' + bpr(x - R - 1) + ' ' + bpr(top + 4) + ' q-12 -1 -15 -10 q10 1 15 5" fill="#ffffff" opacity=".7"/>' +
      '<path d="M' + bpr(x + R + 1) + ' ' + bpr(top + 4) + ' q12 -1 15 -10 q-10 1 -15 5" fill="#ffffff" opacity=".7"/>' +
      '<ellipse cx="' + bpr(x) + '" cy="' + bpr(top + H + ry * .55) + '" rx="' + bpr(R * .92) + '" ry="' + bpr(R * .16) + '" fill="#2c3f47" opacity=".1"/>';
  }

  function bpBaseTop(u, x, y, R) {
    const ry = bpr(R * .28), top = y - 6;
    return '<ellipse cx="' + bpr(x) + '" cy="' + bpr(top) + '" rx="' + bpr(R) + '" ry="' + ry + '" fill="url(#' + u + 'pt)"/>' +
      '<ellipse cx="' + bpr(x) + '" cy="' + bpr(top) + '" rx="' + bpr(R * .68) + '" ry="' + bpr(R * .185) +
      '" fill="none" stroke="#9c8b69" stroke-width=".7" stroke-opacity=".26"/>' +
      '<ellipse cx="' + bpr(x) + '" cy="' + bpr(top) + '" rx="' + bpr(R) + '" ry="' + ry + '" fill="none" stroke="#6b5c42" stroke-width="1.2" stroke-opacity=".5"/>' +
      '<path d="M' + bpr(x - R + 1.5) + ' ' + bpr(top) + ' a' + bpr(R) + ' ' + ry + ' 0 0 0 ' + bpr(R * 2 - 3) + ' 0" fill="none" stroke="#fffdf4" stroke-width="1.6" stroke-opacity=".5"/>' +
      '<ellipse cx="' + bpr(x) + '" cy="' + bpr(top - 1.4) + '" rx="' + bpr(R * .62) + '" ry="' + bpr(R * .15) + '" fill="#fffdf6" opacity=".34"/>';
  }

  function bpBase(u, x, y, R, h) {
    return bpBaseWall(u, x, y, R, h) + bpBaseTop(u, x, y, R);
  }

  function bpRing(x, y, R, color, w, dash) {
    return '<ellipse cx="' + bpr(x) + '" cy="' + bpr(y - 6) + '" rx="' + bpr(R * .8) + '" ry="' + bpr(R * .232) +
      '" fill="none" stroke="' + color + '" stroke-width="' + w + '"' + (dash ? ' stroke-dasharray="2.8 3.8"' : '') + '/>';
  }

  function bpIcon(k, x, y, c) {
    const s = 'stroke="' + c + '" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"';
    if (k === 'daily') {
      return '<g transform="translate(' + x + ' ' + y + ')" ' + s + '>' +
        '<path d="M-8 -6 h16 v12 h-16 Z"/><path d="M-8 -2 h16"/><path d="M-4 -8 v-3 M4 -8 v-3"/></g>';
    }
    if (k === 'wrong') {
      return '<g transform="translate(' + x + ' ' + y + ')" ' + s + '>' +
        '<path d="M-9 -7 h7 v14 h-7 Z M2 -7 h7 v14 h-7 Z"/><path d="M-4 -3 h3 M-4 1 h3 M3 -3 h3 M3 1 h3"/></g>';
    }
    if (k === 'rank') {
      return '<g transform="translate(' + x + ' ' + y + ')" ' + s + '>' +
        '<path d="M-7 -8 h14 v13 h-14 Z"/><path d="M-3.6 -4.6 h7.2 M-3.6 -1 h7.2 M-3.6 2.6 h4.2"/></g>';
    }
    return '<g transform="translate(' + x + ' ' + y + ')" ' + s + '>' +
      '<path d="M-8 -7 h5.4 v14 h-5.4 Z M-2.6 -7 h5.4 v14 h-5.4 Z M2.6 -7 h5.4 v14 h-5.4 Z"/>' +
      '<path d="M-9 0 h18"/></g>';
  }

  function bpStars(st, x, y) {
    let s = '';
    for (let i = 0; i < 3; i++) {
      s += bpTxt(x - 12 + i * 12, y, 10, i < st ? '★' : '☆', i < st ? '#cf8b28' : '#aabbc2', '');
    }
    return s;
  }

  /* 骰子：一点朱红，点睛大富翁 */
  function bpDice(u, x, y) {
    return '<g class="bp-dice" transform="translate(' + bpr(x) + ' ' + bpr(y) + ')" filter="url(#' + u + 'sh2)">' +
      '<rect x="-9.5" y="-9.5" width="19" height="19" rx="4.2" fill="#fffaf0"/>' +
      '<rect x="-9.5" y="-9.5" width="19" height="19" rx="4.2" fill="none" stroke="#b8a685" stroke-width="1"/>' +
      '<circle cx="-4" cy="-4" r="1.85" fill="#c0563a"/><circle cx="4" cy="-4" r="1.85" fill="#c0563a"/>' +
      '<circle cx="0" cy="0" r="1.85" fill="#c0563a"/>' +
      '<circle cx="-4" cy="4" r="1.85" fill="#c0563a"/><circle cx="4" cy="4" r="1.85" fill="#c0563a"/>' +
      '</g>';
  }

  /* 修士棋子：斗笠 + 长袍 + 脚下云气 */
  function bpPawn(u, x, y, big) {
    const k = big ? 1.16 : 1;
    return '<g transform="translate(' + bpr(x) + ' ' + bpr(y) + ') scale(' + k + ')">' +
      '<ellipse cx="0" cy="3" rx="17" ry="5" fill="url(#' + u + 'ph)"/>' +
      '<ellipse cx="0" cy="2.6" rx="8.4" ry="2.4" fill="#22333c" opacity=".18"/>' +
      '<path d="M-6.4 2.2 q0 -13.6 6.4 -13.6 q6.4 0 6.4 13.6 Z" fill="#2c4a56"/>' +
      '<path d="M-2.8 2.2 q0 -13.6 2.8 -13.6 q2.8 0 2.8 13.6 Z" fill="#40646f" opacity=".72"/>' +
      '<path d="M-6.2 2.2 q6.2 2.2 12.4 0" stroke="#14242d" stroke-width=".9" fill="none"/>' +
      '<circle cx="0" cy="-16.2" r="4" fill="#f9ecd4"/>' +
      '<path d="M-7.8 -18.8 q7.8 -5.4 15.6 0 q-1.6 2.4 -15.6 0 Z" fill="#c0563a"/>' +
      '<path d="M-7.8 -18.8 h15.6" stroke="#8d3a22" stroke-width=".7"/>' +
      '<path d="M3.6 -22.6 q3 -6 7 -7" stroke="#c0563a" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
      '</g>';
  }

  function bpNode(u, n, state, info) {
    const x = n.x, y = n.y;
    if (n.k === 'lvl') {
      const R = 40, s = .82, done = state === 'done', cur = state === 'cur', lock = state === 'lock';
      const glow = done ? '#c9543a' : cur ? '#e09a3a' : '#9fb0b8';
      return '<g data-lvl="' + n.id + '" class="bp-hit bp-lvl ' + state + '">' +
        (cur ? '<ellipse class="bp-halo" cx="' + x + '" cy="' + (y - 8) + '" rx="' + (R + 30) + '" ry="' + bpr((R + 30) * .32) +
          '" fill="url(#' + u + 'au)"/>' : '') +
        (done ? '<ellipse cx="' + x + '" cy="' + (y - 6) + '" rx="' + (R + 20) + '" ry="' + bpr((R + 20) * .29) + '" fill="#e8b06a" opacity=".16"/>' : '') +
        bpBaseWall(u, x, y, R, 23) +
        '<ellipse cx="' + x + '" cy="' + (y - 4) + '" rx="' + bpr(R * .78) + '" ry="' + bpr(R * .2) + '" fill="#5b4d33" opacity=".16"/>' +
        '<g class="bp-bld" transform="translate(' + bpr(x - 39.4) + ' ' + bpr(y - 78) + ') scale(' + s + ')" opacity="' + (lock ? '.66' : '1') + '"' +
        (lock ? ' style="filter:grayscale(.55) saturate(.6)"' : '') + '>' +
        schoolBody(done ? 'done' : cur ? 'current' : 'lock', n.id) + '</g>' +
        bpBaseTop(u, x, y, R) +
        bpRing(x, y, R, glow, done || cur ? 2.4 : 1.3, lock) +
        bpSeal(x, y + 3, SEAL_NO[n.id], lock ? '#a9b3b8' : '#bb4a30', 13.5) +
        bpChip(x, y + 46, info.school, { size: 12.5, fill: lock ? '#6f8188' : '#1e2f3b', bg: lock ? '#f3f1e8' : '#fffdf3',
          stars: info.stars, bold: true, ls: '1.6', op: lock ? '.86' : '.93' }) +
        '</g>';
    }
    if (n.k === 'goal') {
      const R = 48;
      return '<g data-goal="1" class="bp-hit bp-lvl goal">' +
        '<ellipse cx="' + x + '" cy="' + (y - 106) + '" rx="132" ry="106" fill="url(#' + u + 'gl)" opacity=".7"/>' +
        '<ellipse class="bp-halo" cx="' + x + '" cy="' + (y - 8) + '" rx="' + 82 + '" ry="' + 28 + '" fill="url(#' + u + 'au)"/>' +
        '<g stroke="#ffe8bb" stroke-width="1.2" fill="none" opacity=".52" stroke-linecap="round">' +
        '<path d="M' + (x - 74) + ' ' + (y - 62) + ' q12 -16 26 -20"/>' +
        '<path d="M' + (x + 52) + ' ' + (y - 70) + ' q14 -14 28 -16"/>' +
        '<path d="M' + (x - 38) + ' ' + (y - 122) + ' q8 -18 22 -24"/>' +
        '</g>' +
        bpBaseWall(u, x, y, R, 27) +
        '<g class="bp-bld" transform="translate(' + bpr(x - 41.4) + ' ' + bpr(y - 86) + ') scale(.86)">' + schoolBody('done', 3) + '</g>' +
        bpBaseTop(u, x, y, R) +
        bpRing(x, y, R, '#b8863a', 2.6) +
        bpChip(x, y + 52, '翰林院', { size: 14, fill: '#6d4d15', bg: '#fff8e4', ok: 1, line: '#c9a45c', bold: true, ls: '3', op: '.94' }) +
        bpTxt(x, y + 70, 9.5, '四关圆满 · 金榜题名', '#7c6b48', '', ' stroke-width="4" stroke-opacity=".92"') +
        '</g>';
    }
    if (n.k === 'start') {
      const R = 30;
      return '<g class="bp-hit bp-start">' +
        bpBase(u, x, y, R, 19) +
        '<path d="M' + (x - 9) + ' ' + (y - 13) + ' h18 v-8.4 a9 9 0 0 0 -18 0 Z" fill="#eadfc5" stroke="#a8946f" stroke-width="1.1"/>' +
        '<path d="M' + (x - 4.2) + ' ' + (y - 21.4) + ' v11 M' + (x + 4.2) + ' ' + (y - 21.4) + ' v11" stroke="#8a7350" stroke-width="1.2"/>' +
        bpChip(x, y + 42, '入山门', { size: 11, fill: '#41525a', bg: '#fffdf3', ls: '1.6', op: '.9' }) +
        '</g>';
    }
    const R = 27, done = state === 'done';
    const act = n.ic === 'daily' ? ' data-daily="1"' : n.ic === 'know' ? ' data-know="1"' : ' data-wy="' + (n.ic === 'wrong' ? 'wrong' : 'rank') + '"';
    return '<g class="bp-hit bp-act' + (done ? ' done' : '') + '"' + act + '>' +
      bpBase(u, x, y, R, 25) +
      bpRing(x, y, R, done ? '#c9543a' : '#8ba0a8', 1.5, !done) +
      bpIcon(n.ic, x, y - 7, done ? '#8c4a2f' : '#4a616c') +
      bpChip(x, y + 40, n.t, { size: 10.5, fill: done ? '#8a6642' : '#4e6672', bg: '#fffdf3', ls: '.6', op: '.88' }) +
      '</g>';
  }

  function renderMap(box) {
    stage = 'map';
    const port = isPort();
    BOARD = port ? BOARD_PORT : BOARD_LAND;
    vbW = port ? 460 : 960;
    vbH = port ? 760 : 652;
    const u = 'b' + Math.random().toString(36).slice(2, 7);
    let lastIdx = 0;
    BOARD.forEach((p, i) => { if (p.k === 'lvl' && lvRec(p.id) && lvRec(p.id).passed) lastIdx = i; });
    const allDone = lastIdx === 7;
    const curIdx = lastIdx === 0 ? 1 : (allDone ? 9 : lastIdx + 2);
    const ratio = lastIdx / (BOARD.length - 1);
    const d = bpCurve(BOARD);

    const nodes = BOARD.map((n, i) => {
      if (n.k === 'lvl') {
        const rec = lvRec(n.id);
        const st2 = rec && rec.passed ? 'done' : (i === curIdx ? 'cur' : 'lock');
        return bpNode(u, n, st2, { school: levelInfo(n.id).school, stars: rec ? rec.stars : 0 });
      }
      if (n.k === 'goal') return bpNode(u, n, 'goal', {});
      if (n.k === 'act') {
        const isn = n.ic === 'daily' ? S.daily.date === APP.today() && S.daily.count > 0 : false;
        return bpNode(u, n, isn ? 'done' : 'act', {});
      }
      return bpNode(u, n, 'start', {});
    }).join('');

    const dd = S.daily;
    const dailyDone = dd.date === APP.today() && dd.count > 0;
    const passedN = allDone ? 4 : Math.max(0, (curIdx - 1) / 2 | 0);

    box.innerHTML = '<div class="card wyb-card">' +
      '<div class="wyb-head">' +
      '<div><h2>问道云山 · 四大书院</h2>' +
      '<p>踏石径而上，过一关点亮一座书院；四关圆满，登翰林院。</p></div>' +
      '<button class="btn ' + (dailyDone ? 'btn-ghost' : 'btn-primary') + ' btn-sm" id="btnMapDaily">' +
      (dailyDone ? '今日已练 ✓' : '每日一练') + '</button></div>' +
      '<div class="wyb-scroll"><div class="wyb-frame"><div class="wyb-stage ' + (port ? 'port' : 'land') + '"><div class="wyb-bg"></div>' +
      '<svg class="wyb-svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMid meet">' +
      bpDefs(u) +
      /* 石径：墨晕投影 → 石边 → 石面 → 高光 → 石阶 → 已行金光 */
      '<path d="' + d + '" fill="none" stroke="#2f4a55" stroke-width="15" stroke-linecap="round" opacity=".1" filter="url(#' + u + 'bs)"/>' +
      '<path d="' + d + '" fill="none" stroke="#77694f" stroke-width="10.4" stroke-linecap="round" opacity=".66"/>' +
      '<path d="' + d + '" fill="none" stroke="#f8f1de" stroke-width="8.2" stroke-linecap="round" opacity=".93"/>' +
      '<path d="' + d + '" fill="none" stroke="#fffef9" stroke-width="3.2" stroke-linecap="round" opacity=".5"/>' +
      '<path d="' + d + '" fill="none" stroke="#ab9570" stroke-width="8.2" stroke-dasharray="2 19" opacity=".3"/>' +
      '<path class="bp-trail" data-ratio="' + ratio + '" d="' + d + '" fill="none" stroke="url(#' + u + 'gd)" ' +
      'stroke-width="6" stroke-linecap="round" opacity=".95" filter="url(#' + u + 'sh2)"/>' +
      /* 题跋：竖排小楷 + 朱印 */
      '<ellipse cx="' + (port ? 42 : 58) + '" cy="176" rx="' + (port ? 50 : 62) + '" ry="150" fill="url(#' + u + 'tw)"/>' +
      '<g class="bp-title" opacity=".94">' +
      '<text x="' + (port ? 40 : 54) + '" y="96" font-size="21" fill="#2b3f4a" class="bp-kai" letter-spacing="2">问</text>' +
      '<text x="54" y="124" font-size="21" fill="#2b3f4a" class="bp-kai" letter-spacing="2">道</text>' +
      '<text x="54" y="152" font-size="21" fill="#2b3f4a" class="bp-kai" letter-spacing="2">云</text>' +
      '<text x="54" y="180" font-size="21" fill="#2b3f4a" class="bp-kai" letter-spacing="2">山</text>' +
      '<text x="54" y="208" font-size="21" fill="#2b3f4a" class="bp-kai" letter-spacing="2">图</text>' +
      '<text x="74" y="236" font-size="9.5" fill="#4e6068" class="bp-kai" letter-spacing="1">乙巳冬月</text>' +
      '<rect x="42" y="248" width="25" height="25" rx="3" fill="#b8492f" opacity=".86"/>' +
      '<text x="54.5" y="266" text-anchor="middle" font-size="14" fill="#fff8ea" class="bp-kai">云</text>' +
      '</g>' +
      /* 飞鸟 */
      '<g stroke="#546d78" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".5">' +
      '<path d="M196 96 q6 -7 12 0 q6 -7 12 0"/>' +
      '<path d="M232 74 q5 -5 10 0 q5 -5 10 0"/>' +
      '<path d="M262 106 q4 -4 8 0 q4 -4 8 0"/>' +
      '</g>' +
      /* 朱砂落款 */
      '<g opacity=".8" transform="translate(' + (port ? vbW - 44 : vbW - 56) + ' ' + (port ? 96 : vbH - 56) + ') rotate(-4)">' +
      '<rect x="-19" y="-19" width="38" height="38" rx="3" fill="#b8492f" opacity=".82"/>' +
      '<text x="0" y="-1" text-anchor="middle" font-size="12" fill="#fff8ea" class="bp-kai">问道</text>' +
      '<text x="0" y="12" text-anchor="middle" font-size="12" fill="#fff8ea" class="bp-kai">云山</text>' +
      '</g>' +
      nodes + bpPawn(u, BOARD[curIdx].x - 22, BOARD[curIdx].y + 4, true) +
      bpDice(u, BOARD[curIdx].x - 4, BOARD[curIdx].y - 26) +
      '</svg></div></div></div>' +
      '<div class="wyb-foot">' +
      '<span class="wyb-tip">已通关 <b>' + passedN + '/4</b> · 点格子进入</span>' +
      '<span class="wyb-legend"><i class="lg-done"></i>已点亮<i class="lg-cur"></i>当前<i class="lg-lock"></i>未解锁</span>' +
      '<span class="wyb-swipe"' + (port ? ' style="display:none"' : '') + '>← 左右滑动看全图 →</span>' +
      '</div></div>';

    /* 小屏随棋子滚动，让当前格始终在视野内（视图刚显示时尺寸为 0，需重试） */
    (function follow(tries) {
      const sc = box.querySelector('.wyb-scroll');
      if (!sc || !document.body.contains(sc)) return;
      if (sc.clientWidth < 40 || sc.scrollWidth < 80) {
        if (tries < 40) setTimeout(() => follow(tries + 1), 60);
        return;
      }
      if (sc.scrollWidth <= sc.clientWidth + 10) return;
      const cw = sc.clientWidth;
      const tx = BOARD[curIdx].x / 960 * sc.scrollWidth - cw * .46;
      sc.scrollLeft = Math.max(0, Math.min(sc.scrollWidth - cw, tx));
    })(0);

    const trail = box.querySelector('.bp-trail');
    if (trail && trail.getTotalLength) {
      const L = trail.getTotalLength();
      trail.style.strokeDasharray = L;
      trail.style.strokeDashoffset = L * (1 - ratio);
    }

    $$('[data-lvl], .bp-act, [data-goal]').forEach(node => node.addEventListener('click', e => {
      if (node.hasAttribute('data-goal')) {
        if (allDone) { stage = 'rank'; render(); }
        else toast('四关圆满后方可登临翰林院', '🏮');
        return;
      }
      if (node.hasAttribute('data-daily')) {
        if (S.daily.date === APP.today() && S.daily.count > 0) { toast('今日一练已完成，可明天再来', '✓'); return; }
        startDaily();
        return;
      }
      const id = node.getAttribute('data-lvl');
      if (!id) return;
      const n = Number(id);
      if (!unlocked(n)) { toast('请先通过第 ' + (n - 1) + ' 关', '🔒'); return; }
      startLevel(n);
    }));
    const bd = $('#btnMapDaily');
    if (bd) bd.addEventListener('click', () => {
      if (S.daily.date === APP.today() && S.daily.count > 0) { toast('今日一练已完成，可明天再来', '✓'); return; }
      startDaily();
    });
  }

  /* ---------------- 出题 ---------------- */
  function startLevel(id) {
    const qs = WENYAN_QUESTIONS.filter(q => q.level === id).slice(0, 5);
    quiz = { mode: 'level', levelId: id, qs, idx: 0, answers: [], t0: Date.now(), title: levelInfo(id).name };
    stage = 'quiz'; render();
  }

  function pickDaily() {
    const wrongP = {};
    S.wrong.forEach(w => { if (!w.mastered) wrongP[w.id] = w.priority || 1; });
    const pool = WENYAN_QUESTIONS.map(q => {
      let w = 1;
      if (wrongP[q.id]) w += wrongP[q.id] * 2.2;
      const st = S.tagStats[q.tag];
      if (st && st.t >= 2 && st.c / st.t < 0.7) w += 1.4;
      return { q, w };
    });
    const out = [];
    const copy = pool.slice();
    while (out.length < 5 && copy.length) {
      const total = copy.reduce((a, b) => a + b.w, 0);
      let r = Math.random() * total, k = 0;
      for (; k < copy.length; k++) { r -= copy[k].w; if (r <= 0) break; }
      const pick = copy.splice(Math.min(k, copy.length - 1), 1)[0];
      out.push(pick.q);
    }
    return out;
  }

  function startDaily() {
    quiz = { mode: 'daily', qs: pickDaily(), idx: 0, answers: [], t0: Date.now(), title: '每日一练' };
    stage = 'quiz'; render();
  }

  function startWrong(ids) {
    const qs = ids.map(qById).filter(Boolean);
    if (!qs.length) { toast('错题本已清空，暂无需要重练的题目', '🎉'); return; }
    quiz = { mode: 'wrong', qs, idx: 0, answers: [], t0: Date.now(), title: '错题重练' };
    stage = 'quiz'; render();
  }

  /* ---------------- 答题 ---------------- */
  function renderQuiz(box) {
    if (!quiz) { renderMap(box); return; }
    const q = quiz.qs[quiz.idx];
    const ans = quiz.answers[quiz.idx];
    const steps = quiz.qs.map((_, i) => {
      const a = quiz.answers[i];
      return '<div class="qstep ' + (i === quiz.idx ? 'cur' : a ? (a.correct ? 'ok' : 'no') : '') + '"></div>';
    }).join('');

    box.innerHTML = '<div class="card pad-lg quiz">' +
      '<div class="quiz-head">' +
      '<span class="tag orange">' + esc(quiz.title) + '</span>' +
      '<div class="qsteps">' + steps + '</div>' +
      '<div class="quiz-timer" id="quizTimer">00:00</div>' +
      '<button class="btn btn-ghost btn-sm" id="btnQuitQuiz">退出</button>' +
      '</div>' +
      '<div class="qstem">' + esc(q.stem) + '</div>' +
      '<div class="qask">' + (quiz.idx + 1) + '. ' + esc(q.ask) + '</div>' +
      '<div class="opts" id="optWrap">' +
      q.options.map((o, i) => {
        let cls = 'opt';
        if (ans) { if (i === q.answer) cls += ' correct'; else if (i === ans.pick) cls += ' wrong'; else cls += ' dim'; }
        return '<button class="' + cls + '" data-opt="' + i + '"' + (ans ? ' disabled' : '') + '>' +
          '<span class="k">' + 'ABCD'[i] + '</span><span>' + esc(o) + '</span>' +
          (ans && i === q.answer ? '<span class="mark">✓</span>' : ans && i === ans.pick ? '<span class="mark">✕</span>' : '') +
          '</button>';
      }).join('') +
      '</div>' +
      '<div id="explainBox"></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
      '<button class="btn btn-ghost btn-sm" id="btnReveal">' + (ans ? '已作答' : '不会，直接看解析') + '</button>' +
      '<div style="flex:1"></div>' +
      '<button class="btn btn-primary" id="btnNextQ">' + (quiz.idx === quiz.qs.length - 1 ? '提交并生成报告' : '下一题 →') + '</button>' +
      '</div></div>';

    if (ans) showExplain(q, ans);
    else $('#btnNextQ').disabled = true;
    if (ans) $('#btnNextQ').disabled = false;

    $$('#optWrap .opt').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.opt))));
    $('#btnNextQ').addEventListener('click', nextQ);
    $('#btnQuitQuiz').addEventListener('click', () => { stage = 'map'; quiz = null; render(); });
    $('#btnReveal').addEventListener('click', () => {
      if (quiz.answers[quiz.idx]) return;
      answer(-1, true);
    });

    if (ticker) clearInterval(ticker);
    ticker = APP.regTimer(setInterval(() => {
      const el = $('#quizTimer');
      if (!el || !quiz) { clearInterval(ticker); return; }
      el.textContent = fmtTime((Date.now() - quiz.t0) / 1000);
    }, 500));
    const el = $('#quizTimer');
    if (el) el.textContent = fmtTime((Date.now() - quiz.t0) / 1000);
  }

  function showExplain(q, ans) {
    const box = $('#explainBox');
    if (!box) return;
    box.innerHTML = '<div class="explain">' +
      '<div class="explain-head"><b>解析 · “' + esc(q.word) + '”</b>' +
      '<span class="verdict ' + (ans.correct ? 'ok' : 'no') + '">' + (ans.correct ? '回答正确' : ans.pick === -1 ? '已查看解析' : '回答错误') + '</span>' +
      '<span class="tag grey" style="margin-left:auto;">考点 · ' + esc(q.tag) + '</span></div>' +
      '<div class="explain-body">' +
      '<div class="ex-col"><h4>词义详解</h4><p class="hi">' + esc(q.mean) + '</p>' +
      '<p style="font-size:12px;color:#8aa3b6;margin-top:6px;">词义溯源</p><p>' + esc(q.origin) + '</p></div>' +
      '<div class="ex-col"><h4>例句与出处</h4><div class="eg">' + esc(q.example) + '</div></div>' +
      '</div>' +
      '<div class="explain-foot">' +
      '<div><b>易错提示</b><span>' + esc(q.pitfall) + '</span></div>' +
      '<div class="mnemonic"><b>记忆口诀</b><span>' + esc(q.mnemonic) + '</span></div>' +
      '</div></div>';
    // 保证解析与“下一题”按钮不被底部公告栏遮挡
    setTimeout(() => {
      const r = box.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (r.bottom > vh - 110) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function answer(pick, reveal) {
    if (!quiz) return;
    const q = quiz.qs[quiz.idx];
    if (quiz.answers[quiz.idx]) return;
    const correct = pick === q.answer;
    const rec = { pick, correct, t: Date.now() - quiz.t0 };
    quiz.answers[quiz.idx] = rec;

    const st = S.tagStats[q.tag] || (S.tagStats[q.tag] = { c: 0, t: 0 });
    st.t++; if (correct) st.c++;

    if (!correct) {
      let w = S.wrong.find(x => x.id === q.id);
      if (!w) {
        w = { id: q.id, cause: q.cause, times: 1, priority: 1, rightStreak: 0, mastered: false, date: APP.today(), firstWrong: pick };
        S.wrong.push(w);
      } else {
        w.times++; w.priority = Math.min(5, (w.priority || 1) + 1);
        w.mastered = false; w.rightStreak = 0; w.firstWrong = w.firstWrong != null ? w.firstWrong : pick;
      }
    } else if (quiz.mode === 'wrong') {
      const w = S.wrong.find(x => x.id === q.id);
      if (w) {
        w.rightStreak = (w.rightStreak || 0) + 1;
        if (w.rightStreak >= 2) { w.mastered = true; w.priority = 0; toast('已攻克：连续两次答对，移出重点复习队列', '🎉'); }
        else { w.priority = Math.max(1, (w.priority || 1) - 1); toast('本次答对，再答对一次即“已攻克”', '✓'); }
      }
    }
    APP.save();
    renderQuiz($('#wyStage'));
    if (!reveal) {
      const verdict = correct ? '答对了' : '再想一步';
      toast(verdict + '，解析已展开', correct ? '✓' : '✎');
    }
  }

  function nextQ() {
    if (!quiz) return;
    if (!quiz.answers[quiz.idx]) { toast('请先作答或查看解析', '✎'); return; }
    if (quiz.idx >= quiz.qs.length - 1) { finish(); return; }
    quiz.idx++;
    renderQuiz($('#wyStage'));
    const box = $('#wyStage');
    if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------- 结算 ---------------- */
  function finish() {
    if (!quiz) return;
    const total = quiz.qs.length;
    const correct = quiz.answers.filter(a => a && a.correct).length;
    const time = Math.round((Date.now() - quiz.t0) / 1000);
    const stars = correct >= total ? 3 : correct >= Math.max(1, total - 1) ? 2 : 1;
    const weakMap = {};
    quiz.answers.forEach((a, i) => {
      if (!a || a.correct) return;
      const q = quiz.qs[i];
      weakMap[q.tag] = (weakMap[q.tag] || 0) + 1;
    });
    const weak = Object.keys(weakMap).map(k => ({ tag: k, n: weakMap[k] }));

    let feedback = '';
    let gain = 0;
    if (quiz.mode === 'level') {
      const rec = S.levels[quiz.levelId] || { stars: 0, passed: false };
      const best = Math.max(rec.stars || 0, stars);
      const passed = rec.passed || correct >= total - 1;
      S.levels[quiz.levelId] = { stars: best, passed, acc: Math.round(correct / total * 100), time, date: APP.today() };
      gain = rec.passed ? Math.max(0, stars - (rec.stars || 0)) : stars;
      if (passed && !rec.passed) {
        const lv = levelInfo(quiz.levelId);
        feedback = correct === total ? '本关全对，书院灯火通明。' : '已通关，可进入下一关。';
        burst(stars, lv.school + ' 已点亮', '获得 ' + stars + ' 星 · ' + (quiz.levelId < 4 ? '下一关已解锁' : '四关圆满'), true);
        setTimeout(() => APP.academyDone(lv.school, '书院点亮 · 灯火通明，可开启下一关'), 1850);
      } else if (rec.passed) {
        feedback = '重复练习同样有价值，本次正确率 ' + Math.round(correct / total * 100) + '%。';
      }
    } else if (quiz.mode === 'daily') {
      S.daily.count++;
      const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
      if (S.streak.last === APP.ymd(yesterday)) S.streak.days++;
      else if (S.streak.last !== APP.today()) S.streak.days = 1;
      S.streak.last = APP.today();
      gain = correct >= 5 ? 2 : correct >= 3 ? 1 : 0;
      feedback = correct >= 5 ? '今日积累已达目标，五题全对！' :
        correct >= 3 ? '今日积累已达目标，保持这个节奏。' : '今天手感一般，错题已归类，明天优先复习。';
      if (S.streak.days >= 7) feedback += ' 连续打卡 ' + S.streak.days + ' 天，荣获“勤学之星”称号。';
    }
    if (quiz.mode !== 'wrong') {
      if (gain) APP.addStars(gain);
      APP.setFlag('wy');
    }

    report = {
      mode: quiz.mode, levelId: quiz.levelId, title: quiz.title,
      correct, total, time, stars, weak, feedback, gain,
      answerList: quiz.answers.map((a, i) => ({ q: quiz.qs[i], a }))
    };
    S.lastQuiz = { date: APP.today(), correct, total };
    APP.save();
    stage = 'report';
    quiz = null;
    render();
  }

  /* ---------------- 雷达图 ---------------- */
  function radarData(rep) {
    const overall = (function () {
      let c = 0, t = 0;
      Object.keys(S.tagStats).forEach(k => { c += S.tagStats[k].c; t += S.tagStats[k].t; });
      return t ? Math.round(c / t * 100) : 0;
    })();
    const list = (rep && rep.answerList) || [];
    return DIMS.map(d => {
      if (d === '语境推断') {
        const qs = list.filter(x => x.q.level >= 2);
        if (qs.length) {
          const c = qs.filter(x => x.a && x.a.correct).length;
          return { label: d, value: Math.round(c / qs.length * 100), sample: qs.length, est: false };
        }
        return { label: d, value: overall ? Math.round(overall * 0.85) : 0, sample: 0, est: true };
      }
      const st = S.tagStats[d];
      if (st && st.t) return { label: d, value: Math.round(st.c / st.t * 100), sample: st.t, est: false };
      const qs = list.filter(x => x.q.tag === d);
      if (qs.length) {
        const c = qs.filter(x => x.a && x.a.correct).length;
        return { label: d, value: Math.round(c / qs.length * 100), sample: qs.length, est: false };
      }
      return { label: d, value: overall ? Math.round(overall * 0.85) : 0, sample: 0, est: true };
    });
  }

  function drawRadar(canvas, data) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 260;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2 + 4;
    const narrow = w < 340;
    const R = Math.min(w, h) * (narrow ? 0.325 : 0.385);
    const LR = R + (narrow ? 17 : 27);
    const n = data.length;
    const ang = i => -Math.PI / 2 + i * Math.PI * 2 / n;

    for (let ring = 4; ring >= 1; ring--) {
      const r = R * ring / 4;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = cx + Math.cos(ang(i)) * r, y = cy + Math.sin(ang(i)) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = ring % 2 ? 'rgba(230,243,254,.55)' : 'rgba(248,252,255,.6)';
      ctx.fill();
      ctx.strokeStyle = '#dcecf9'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang(i)) * R, cy + Math.sin(ang(i)) * R);
      ctx.strokeStyle = '#e2eff9'; ctx.stroke();
    }
    // 数据面
    ctx.beginPath();
    data.forEach((d, i) => {
      const r = R * clamp(d.value, 0, 100) / 100;
      const x = cx + Math.cos(ang(i)) * r, y = cy + Math.sin(ang(i)) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, R);
    g.addColorStop(0, 'rgba(255,159,67,.42)');
    g.addColorStop(1, 'rgba(84,163,230,.30)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#3f95d8'; ctx.lineWidth = 1.8; ctx.stroke();
    data.forEach((d, i) => {
      const r = R * clamp(d.value, 0, 100) / 100;
      const x = cx + Math.cos(ang(i)) * r, y = cy + Math.sin(ang(i)) * r;
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = d.est ? '#c7dced' : '#ff9f43'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
    });
    // 标签（窄屏时收紧半径并把文字夹在画布内，避免左右被裁切）
    const fam = getComputedStyle(document.body).fontFamily;
    data.forEach((d, i) => {
      const a = ang(i);
      const y = cy + Math.sin(a) * LR;
      ctx.font = (narrow ? 11 : 11.5) + 'px ' + fam;
      const tw = ctx.measureText(d.label).width;
      const align = Math.abs(Math.cos(a)) < 0.3 ? 'center' : Math.cos(a) > 0 ? 'left' : 'right';
      let x = cx + Math.cos(a) * LR;
      if (align === 'left') x = Math.min(x, w - tw - 3);
      else if (align === 'right') x = Math.max(x, tw + 3);
      else x = clamp(x, tw / 2 + 3, w - tw / 2 - 3);
      ctx.fillStyle = '#4a6d8a';
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(d.label, x, y);
      const wtxt = d.value + (d.est ? '' : '%');
      ctx.font = 'bold ' + (narrow ? 10 : 10.5) + 'px ' + fam;
      ctx.fillStyle = d.est ? '#a9c1d4' : '#1f6aa5';
      let vx = x;
      const vw = ctx.measureText(wtxt).width;
      if (align === 'left') vx = Math.min(x, w - vw - 3);
      else if (align === 'right') vx = Math.max(x, vw + 3);
      ctx.fillText(wtxt, vx, y + (narrow ? 12 : 13));
    });
  }

  function renderReport(box) {
    if (!report) { renderMap(box); return; }
    const r = report;
    const dims = radarData(r);
    const acc = Math.round(r.correct / r.total * 100);
    const passed = r.correct >= r.total - 1;
    const isLevel = r.mode === 'level';
    const passLabel = isLevel ? (passed ? '通关' : '未通关') : '已完成';
    const nextLv = r.mode === 'level' ? r.levelId + 1 : 0;
    const canNext = nextLv && nextLv <= 4 && unlocked(nextLv);

    box.innerHTML = '<div class="card pad-lg">' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap;">' +
      '<h2 style="margin:0;font-size:18px;">' + esc(r.title) + ' · 闯关报告</h2>' +
      '<span class="tag ' + (passed || !isLevel ? 'green' : 'orange') + '">' + passLabel + '</span>' +
      '<div class="stars" style="font-size:17px;">' + starsHTML(r.stars) + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:8px;">' +
      '<button class="btn btn-ghost btn-sm" id="btnBackMap">返回地图</button>' +
      (canNext ? '<button class="btn btn-primary btn-sm" id="btnNextLv">进入第 ' + nextLv + ' 关</button>' : '') +
      '</div></div>' +
      '<div class="report">' +
      '<div class="report-stats">' +
      '<div class="rstat"><span>正确率</span><b>' + acc + '<small>%</small></b></div>' +
      '<div class="rstat"><span>用时</span><b>' + fmtTime(r.time) + '</b></div>' +
      '<div class="rstat' + (r.weak.length ? ' warn' : '') + '"><span>薄弱知识点</span><b style="font-size:15px;line-height:1.5;">' +
      (r.weak.length ? r.weak.map(w => esc(w.tag) + '×' + w.n).join('、') : '无明显薄弱点') + '</b></div>' +
      '<div class="rstat"><span>答对题数</span><b>' + r.correct + '<small>/' + r.total + '</small></b></div>' +
      '</div>' +
      '<div class="radar-wrap"><canvas id="radarCanvas" style="width:100%;max-width:320px;height:250px;"></canvas>' +
      '<div class="radar-note">五维考点掌握度 · 灰点表示该考点暂无作答，按整体正确率估算</div></div>' +
      '</div>' +
      (r.feedback ? '<div class="sound-tip" style="margin-top:16px;"><b>学习反馈：</b>' + esc(r.feedback) + '</div>' : '') +
      '<div class="section-head" style="margin:20px 0 10px;"><h2 style="font-size:15px;">逐题回顾</h2><p>红色为你的选择</p></div>' +
      '<div class="wrong-list">' +
      r.answerList.map((x, i) => {
        const a = x.a || {};
        const q = x.q;
        return '<div class="wrong-item"><div><div class="wi-top">' +
          '<span class="wi-word">' + (i + 1) + '. ' + esc(q.word) + '</span>' +
          '<span class="badge-cause ' + (a.correct ? 'done' : '') + '">' + (a.correct ? '答对' : '答错 · ' + esc(q.cause)) + '</span>' +
          '<span class="pri">' + esc(q.tag) + '</span></div>' +
          '<div class="wi-stem">' + esc(q.stem) + '　你的选择：' + (a.pick >= 0 ? 'ABCD'[a.pick] + ' ' + esc(q.options[a.pick]) : '未作答') +
          '　正确：' + 'ABCD'[q.answer] + '</div></div>' +
          '<button class="btn btn-ghost btn-sm" data-review="' + q.id + '">看解析</button></div>';
      }).join('') + '</div></div>';

    const canvas = $('#radarCanvas');
    if (canvas) {
      drawRadar(canvas, dims);
      window._radarDraw = () => drawRadar(canvas, dims);
    }
    $('#btnBackMap').addEventListener('click', () => { stage = 'map'; report = null; render(); });
    const bn = $('#btnNextLv');
    if (bn) bn.addEventListener('click', () => startLevel(nextLv));
    $$('[data-review]').forEach(b => b.addEventListener('click', () => {
      const q = qById(b.dataset.review);
      if (!q) return;
      modal({
        title: '解析 · ' + q.word + '（' + q.tag + '）',
        html: '<p><b>词义：</b>' + esc(q.mean) + '</p>' +
          '<p><b>溯源：</b>' + esc(q.origin) + '</p>' +
          '<p><b>例句：</b>' + esc(q.example) + '</p>' +
          '<p><b>易错：</b>' + esc(q.pitfall) + '</p>' +
          '<p style="color:#b96a12;"><b>口诀：</b>' + esc(q.mnemonic) + '</p>'
      });
    }));
  }

  /* ---------------- 错题本 ---------------- */
  function renderWrong(box) {
    const list = S.wrong.slice().sort((a, b) => (a.mastered - b.mastered) || (b.priority - a.priority));
    const active = S.wrong.filter(w => !w.mastered);
    const byCause = {};
    active.forEach(w => { byCause[w.cause] = (byCause[w.cause] || 0) + 1; });

    box.innerHTML = '<div class="card pad-lg">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">' +
      '<h2 style="margin:0;font-size:18px;">错题本</h2>' +
      '<span class="tag orange">待复习 ' + active.length + '</span>' +
      '<span class="tag green">已攻克 ' + S.wrong.filter(w => w.mastered).length + '</span>' +
      '<div style="margin-left:auto;display:flex;gap:8px;">' +
      '<button class="btn btn-ghost btn-sm" id="btnWrongBack">返回地图</button>' +
      '<button class="btn btn-primary btn-sm" id="btnWrongAll">一键重练</button></div></div>' +
      '<div class="sound-tip" style="margin:12px 0 16px;">' +
      '<b>错因归类：</b>' + (active.length ? CAUSES.map(c => c + ' ' + (byCause[c] || 0) + ' 题').join('　') : '暂无待复习错题') +
      '　·　连续两次答对将标记“已攻克”，再次答错则提升复习优先级并在后续练习中增频。' +
      '</div>' +
      (list.length ? '<div class="wrong-list">' + list.map(w => {
        const q = qById(w.id);
        if (!q) return '';
        return '<div class="wrong-item"><div><div class="wi-top">' +
          '<span class="wi-word">' + esc(q.word) + '</span>' +
          '<span class="badge-cause ' + (w.mastered ? 'done' : '') + '">' + (w.mastered ? '已攻克' : esc(w.cause)) + '</span>' +
          '<span class="pri">优先级 ' + (w.priority || 0) + '　错 ' + w.times + ' 次</span>' +
          '</div><div class="wi-stem">' + esc(q.stem) + '　' + esc(q.ask) + '</div></div>' +
          '<button class="btn ' + (w.mastered ? 'btn-ghost' : 'btn-blue') + ' btn-sm" data-wrong="' + w.id + '">' + (w.mastered ? '再练一次' : '重练') + '</button></div>';
      }).join('') + '</div>' : '<div style="font-size:13px;color:var(--muted);padding:20px 0;text-align:center;">还没有错题，去闯关地图试试身手。</div>') +
      '</div>';

    $('#btnWrongBack').addEventListener('click', () => { stage = 'map'; render(); });
    $('#btnWrongAll').addEventListener('click', () => startWrong(active.map(w => w.id)));
    $$('[data-wrong]').forEach(b => b.addEventListener('click', () => startWrong([b.dataset.wrong])));
  }

  /* ---------------- 翰林榜 ---------------- */
  function renderRank(box) {
    const rows = RANK_SEED.slice();
    rows.push({ name: S.name === '我' ? '我' : S.name + '（我）', stars: S.stars, me: true, level: 0 });
    rows.sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
    const myRank = rows.findIndex(r => r.me) + 1;
    const now = new Date();
    const nextMon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((8 - now.getDay()) % 7 || 7));
    nextMon.setHours(0, 0, 0, 0);

    const rowHTML = (r, i) => {
      const medal = i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : '';
      return '<div class="rank-row ' + (r.me ? 'me' : '') + '">' +
        '<span class="no ' + medal + '">' + (i + 1) + '</span>' +
        '<span class="nm">' + esc(r.name) + (i < 20 ? '<span class="lv">翰林学士</span>' : '') + '</span>' +
        '<span class="st">' + r.stars + ' 星</span>' +
        '<span class="hn">' + (i < 3 ? '魁首之列' : i < 20 ? '入榜' : '待入榜') + '</span></div>';
    };

    box.innerHTML = '<div class="card pad-lg">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
      '<h2 style="margin:0;font-size:18px;">翰林榜 · 本周星数</h2>' +
      '<span class="tag orange">我的排名 第 ' + myRank + ' 名</span>' +
      '<span class="tag">' + S.stars + ' 星</span>' +
      '<div style="margin-left:auto;font-size:11.5px;color:var(--muted);">距重置还有 ' + Math.ceil((nextMon - now) / 3600000) + ' 小时</div>' +
      '<button class="btn btn-ghost btn-sm" id="btnRankBack">返回地图</button></div>' +
      '<div class="sound-tip" style="margin:12px 0 8px;">前二十名获“翰林学士”称号；榜单每周一 00:00 自动重置，人人重新起跑。</div>' +
      '<div class="rank-list" style="margin-top:10px;">' +
      rows.slice(0, 20).map(rowHTML).join('') +
      (myRank > 20 ? '<div style="text-align:center;color:#b7cfe2;font-size:12px;padding:2px;">· · ·</div>' + rowHTML(rows[myRank - 1], myRank - 1) : '') +
      '</div>' +
      (myRank > 20 ? '<div style="margin-top:10px;font-size:12.5px;color:#b96a12;">当前位于第 ' + myRank + ' 名，距进入前二十还差 ' + Math.max(1, rows[19].stars - S.stars + 1) + ' 星。</div>' : '') +
      '</div>';
    $('#btnRankBack').addEventListener('click', () => { stage = 'map'; render(); });
  }

  /* ---------------- 考点讲解 ---------------- */
  function showKnowledge() {
    const blocks = WENYAN_KNOWLEDGE.map(k =>
      '<div style="border:1px solid #e7f1fa;border-radius:14px;padding:12px 15px;margin-bottom:10px;background:#fbfdff;">' +
      '<div style="display:flex;align-items:center;gap:8px;"><b style="font-size:14.5px;color:#1f6aa5;">' + esc(k.tag) + '</b>' +
      '<span class="tag">' + k.points.length + ' 条要点</span></div>' +
      '<p style="margin:6px 0 8px;font-size:12.8px;color:#3d5a72;">' + esc(k.brief) + '</p>' +
      '<ul style="margin:0;padding-left:18px;font-size:12.5px;color:#4a6d8a;line-height:1.9;">' +
      k.points.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<div class="eg" style="margin-top:8px;font-size:12.5px;">' + k.examples.map(x => esc(x)).join('<br>') + '</div>' +
      '</div>').join('');
    const table = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;font-size:12px;color:#4a6d8a;margin-top:4px;">' +
      XUCI_TABLE.map(x => '<div><b style="color:#1f6aa5;font-size:14px;">' + esc(x.w) + '</b>　' + esc(x.use) + '</div>').join('') + '</div>';
    modal({
      wide: true,
      title: '文言考点讲解 · 知识卡',
      html: '<p style="font-size:12.5px;color:#7b96ad;margin:0 0 12px;">先通“理”，再刷“题”。五类考点各配判断依据与例句，可随时回看。</p>' +
        blocks +
        '<div style="border-top:1px dashed #dcebf7;margin-top:14px;padding-top:12px;">' +
        '<b style="font-size:14px;color:#1f6aa5;">附：18 个常见虚词速查</b>' + table + '</div>',
      actions: [{ label: '开始练习', cls: 'btn-primary', fn: () => { if (APP.currentView === 'wenyan') { stage = 'map'; render(); } } }]
    });
  }

  /* ---------------- 快捷键 ---------------- */
  document.addEventListener('keydown', e => {
    if (APP.currentView !== 'wenyan' || stage !== 'quiz' || !quiz) return;
    if (/^[1-4]$/.test(e.key)) {
      const i = Number(e.key) - 1;
      if (i < quiz.qs[quiz.idx].options.length) answer(i);
    }
    if (e.key === 'Enter' && quiz.answers[quiz.idx]) nextQ();
  });

  APP.renderers.wenyan = render;

  // 侧栏快捷入口
  document.addEventListener('click', e => {
    const q = e.target.closest('[data-wy]');
    if (q) {
      const k = q.dataset.wy;
      stage = k; render();
    }
    if (e.target.closest('#btnDaily')) {
      if (APP.currentView !== 'wenyan') return;
      if (S.daily.date === APP.today() && S.daily.count > 0) { toast('今日一练已完成，可明天再来', '✓'); return; }
      startDaily();
    }
    if (e.target.closest('#btnWrong')) { if (APP.currentView === 'wenyan') { stage = 'wrong'; render(); } }
    if (e.target.closest('#btnRank')) { if (APP.currentView === 'wenyan') { stage = 'rank'; render(); } }
    if (e.target.closest('[data-know]')) showKnowledge();
  });

  // 暴露给外部（首页快捷入口可复用）
  APP.wenyanGo = function (k) { stage = k; APP.showView('wenyan'); };
})();
