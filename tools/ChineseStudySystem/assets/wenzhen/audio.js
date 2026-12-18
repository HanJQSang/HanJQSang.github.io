/* ============================================================
   文阵攻城 · 统一音量控制（最早加载，供游戏主逻辑 / 开场过场 /
   父页面工具条共同调用）
   ------------------------------------------------------------
   · 音乐音量、音效音量、静音三态统一保存于 yuwen_wz_audio_v1
   · 任何一路调节都即时作用于正在播放的音乐与后续所有音效
   · 设置页的「音乐音量 / 音效音量」滑块与本状态双向同步
   · stopAll() 由父页面退出时调用，暂停全部音频并挂起 AudioContext
   ============================================================ */
(function () {
  'use strict';
  var KEY = 'yuwen_wz_audio_v1';
  var DEF = { music: 16, sfx: 28, muted: false };
  var st = { music: DEF.music, sfx: DEF.sfx, muted: false };
  var hooks = [], stopped = false;

  function clampInt(v, d) {
    v = parseInt(v, 10);
    if (!isFinite(v)) v = d;
    return Math.max(0, Math.min(100, v));
  }
  try {
    var o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o && typeof o === 'object') {
      st.music = clampInt(o.music, DEF.music);
      st.sfx = clampInt(o.sfx, DEF.sfx);
      st.muted = !!o.muted;
    }
  } catch (e) { }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ music: st.music, sfx: st.sfx, muted: st.muted })); } catch (e) { }
  }
  function vol(v) { return Math.max(0, Math.min(1, v / 100)); }
  function musicVolume() { return (stopped || st.muted) ? 0 : vol(st.music); }
  function sfxVolume() { return (stopped || st.muted) ? 0 : vol(st.sfx); }
  /* 开场过场沿用原合成音量作基准，按音效音量等比例增减 */
  function sfxGain() { return sfxVolume() / vol(DEF.sfx); }
  function emit() {
    hooks.forEach(function (h) { try { if (h.apply) h.apply(); } catch (e) { } });
    /* 游戏内设置页 / 静音按钮改动也通知父页面工具条，保持双向同步 */
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ __wz: 'volume', state: state() }, '*');
      }
    } catch (e) { }
  }
  function syncCfg() {
    var m = document.getElementById('cfgMusic'), s = document.getElementById('cfgSfx');
    if (m) m.value = st.music;
    if (s) s.value = st.sfx;
  }
  function state() { return { music: st.music, sfx: st.sfx, muted: st.muted, stopped: stopped }; }
  function setMusic(v) { st.music = clampInt(v, DEF.music); save(); syncCfg(); emit(); return state(); }
  function setSfx(v) { st.sfx = clampInt(v, DEF.sfx); save(); syncCfg(); emit(); return state(); }
  function setMuted(b) { st.muted = !!b; save(); emit(); return state(); }
  function toggleMute() { return setMuted(!st.muted).muted; }
  function stopAll() {
    stopped = true;
    hooks.forEach(function (h) { try { if (h.stop) h.stop(); } catch (e) { } });
  }
  function register(h) { if (h && typeof h === 'object') hooks.push(h); emit(); }

  window.WZ_AUDIO = {
    state: state, musicVolume: musicVolume, sfxVolume: sfxVolume, sfxGain: sfxGain,
    setMusic: setMusic, setSfx: setSfx, setMuted: setMuted, toggleMute: toggleMute,
    stopAll: stopAll, register: register, syncCfg: syncCfg,
    /* 诊断用：返回各路背景音乐实际音量 / 播放状态 */
    snapshot: function () {
      var out = [];
      hooks.forEach(function (h) { try { if (h.info) out = out.concat(h.info()); } catch (e) { } });
      return out;
    }
  };

  function init() {
    syncCfg();
    var m = document.getElementById('cfgMusic'), s = document.getElementById('cfgSfx');
    if (m) m.addEventListener('input', function () { setMusic(m.value); });
    if (m) m.addEventListener('change', function () { setMusic(m.value); });
    if (s) s.addEventListener('input', function () { setSfx(s.value); });
    if (s) s.addEventListener('change', function () { setSfx(s.value); });
    /* iframe 被卸载 / 页面隐藏时兜底停音 */
    window.addEventListener('pagehide', stopAll);
    window.addEventListener('beforeunload', stopAll);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
