/*! Xeneratorh runtime v1.0.0 | MIT | https://github.com/ciroland/xeneratorh
 *
 * Turns an HTML page into a deterministic video timeline.
 *  - Open the page in a browser  -> preview player (play, scrub, frame-step, safe zones).
 *  - Open it with ?xen-render=1  -> render mode: render.mjs seeks frame by frame.
 *
 * Every animation is a pure function of time t, so frame N always looks the same:
 *  - CSS @keyframes (including the built-in .in-* / .out-* / .loop-* classes) are paused
 *    and seeked through the Web Animations API.
 *  - xen.onFrame(fn) callbacks receive t for counters, charts, canvas, etc.
 *  - GSAP timelines registered with xen.timeline(tl) are seeked too.
 */
(function () {
  'use strict';
  if (window.xen) return;

  const params = new URLSearchParams(location.search);
  const RENDER = params.has('xen-render');
  const TRANSPARENT = params.has('xen-transparent');

  // ---------------------------------------------------------------- config
  function readConfig() {
    const cfg = { width: 1920, height: 1080, fps: 30, duration: 5, background: '' };
    const meta = document.querySelector('meta[name="xen"]');
    if (meta) {
      meta.content.split(',').forEach((pair) => {
        const i = pair.indexOf('=');
        if (i < 0) return;
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        cfg[k] = v !== '' && !isNaN(+v) ? +v : v;
      });
    }
    return cfg;
  }
  const config = readConfig();

  // ---------------------------------------------------------------- motion CSS
  const props = ['in', 'out', 'loop', 'd', 'dur', 'ease', 'out-at', 'out-dur', 'out-ease',
    'loop-d', 'loop-dur', 'loop-ease', 'loop-dir'];
  const css = `
${props.map((p) => `@property --${p} { syntax: '*'; inherits: false; }`).join('\n')}
.x, [class^="in-"], [class*=" in-"], [class^="out-"], [class*=" out-"], [class^="loop-"], [class*=" loop-"] {
  animation-name: var(--in, none), var(--out, none), var(--loop, none);
  animation-duration: var(--dur, .8s), var(--out-dur, .5s), var(--loop-dur, 3s);
  animation-delay: var(--d, 0s), var(--out-at, 99999s), var(--loop-d, 0s);
  animation-timing-function: var(--ease, cubic-bezier(.16,1,.3,1)), var(--out-ease, cubic-bezier(.7,0,.84,0)), var(--loop-ease, ease-in-out);
  animation-fill-mode: both, forwards, both;
  animation-iteration-count: 1, 1, infinite;
  animation-direction: normal, normal, var(--loop-dir, alternate);
}
.in-fade  { --in: xen-in-fade }
.in-up    { --in: xen-in-up }
.in-down  { --in: xen-in-down }
.in-left  { --in: xen-in-left }
.in-right { --in: xen-in-right }
.in-pop   { --in: xen-in-pop; --ease: cubic-bezier(.34,1.56,.64,1) }
.in-zoom  { --in: xen-in-zoom }
.in-blur  { --in: xen-in-blur }
.in-mask  { --in: xen-in-mask }
.in-wipe  { --in: xen-in-wipe }
.in-rise  { --in: xen-in-rise }
.in-spin  { --in: xen-in-spin; --ease: cubic-bezier(.34,1.56,.64,1) }
.in-flip  { --in: xen-in-flip }
.in-grow-x { --in: xen-in-grow-x; transform-origin: left center }
.in-grow-y { --in: xen-in-grow-y; transform-origin: center bottom }
.in-draw  { --in: xen-in-draw; --ease: cubic-bezier(.65,0,.35,1); stroke-dasharray: 1 }
.out-fade  { --out: xen-out-fade }
.out-up    { --out: xen-out-up }
.out-down  { --out: xen-out-down }
.out-left  { --out: xen-out-left }
.out-scale { --out: xen-out-scale }
.out-zoom  { --out: xen-out-zoom }
.out-blur  { --out: xen-out-blur }
.out-wipe  { --out: xen-out-wipe }
.loop-float { --loop: xen-loop-float }
.loop-pulse { --loop: xen-loop-pulse }
.loop-drift { --loop: xen-loop-drift; --loop-dur: 6s }
.loop-spin  { --loop: xen-loop-spin; --loop-dur: 8s; --loop-ease: linear; --loop-dir: normal }
@keyframes xen-in-fade  { from { opacity: 0 } }
@keyframes xen-in-up    { from { opacity: 0; transform: translateY(var(--dist, 60px)) } }
@keyframes xen-in-down  { from { opacity: 0; transform: translateY(calc(-1 * var(--dist, 60px))) } }
@keyframes xen-in-left  { from { opacity: 0; transform: translateX(var(--dist, 80px)) } }
@keyframes xen-in-right { from { opacity: 0; transform: translateX(calc(-1 * var(--dist, 80px))) } }
@keyframes xen-in-pop   { from { opacity: 0; transform: scale(.5) } }
@keyframes xen-in-zoom  { from { opacity: 0; transform: scale(1.3) } }
@keyframes xen-in-blur  { from { opacity: 0; filter: blur(24px); transform: scale(1.06) } }
@keyframes xen-in-mask  { from { clip-path: inset(100% 0 0 0); transform: translateY(.4em) } to { clip-path: inset(0 0 0 0); transform: none } }
@keyframes xen-in-wipe  { from { clip-path: inset(0 100% 0 0) } to { clip-path: inset(0 0 0 0) } }
@keyframes xen-in-rise  { from { opacity: 0; transform: translateY(.7em) rotate(6deg) } }
@keyframes xen-in-spin  { from { opacity: 0; transform: rotate(-120deg) scale(.4) } }
@keyframes xen-in-flip  { from { opacity: 0; transform: perspective(900px) rotateX(85deg) } }
@keyframes xen-in-grow-x { from { transform: scaleX(0) } }
@keyframes xen-in-grow-y { from { transform: scaleY(0) } }
@keyframes xen-in-draw  { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
@keyframes xen-out-fade  { to { opacity: 0 } }
@keyframes xen-out-up    { to { opacity: 0; transform: translateY(calc(-1 * var(--dist, 60px))) } }
@keyframes xen-out-down  { to { opacity: 0; transform: translateY(var(--dist, 60px)) } }
@keyframes xen-out-left  { to { opacity: 0; transform: translateX(calc(-1 * var(--dist, 80px))) } }
@keyframes xen-out-scale { to { opacity: 0; transform: scale(.85) } }
@keyframes xen-out-zoom  { to { opacity: 0; transform: scale(1.25) } }
@keyframes xen-out-blur  { to { opacity: 0; filter: blur(20px) } }
@keyframes xen-out-wipe  { from { clip-path: inset(0 0 0 0) } to { clip-path: inset(0 0 0 100%) } }
@keyframes xen-loop-float { from { transform: translateY(0) } to { transform: translateY(-16px) } }
@keyframes xen-loop-pulse { from { transform: scale(1) } to { transform: scale(1.06) } }
@keyframes xen-loop-drift { from { transform: translate(0, 0) } to { transform: translate(40px, -24px) } }
@keyframes xen-loop-spin  { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
.xen-split-w { display: inline-block; white-space: nowrap }
.xen-split-c { display: inline-block }
.xen-transparent [data-bg] { display: none !important }
`;
  const style = document.createElement('style');
  style.id = 'xen-runtime-css';
  style.textContent = css;
  (document.head || document.documentElement).prepend(style);
  if (TRANSPARENT) document.documentElement.classList.add('xen-transparent');

  // ---------------------------------------------------------------- helpers
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ease = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outQuart: (t) => 1 - Math.pow(1 - t, 4),
    inOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2),
    inExpo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    outExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inOutExpo: (t) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
    outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    inOutBack: (t) => { const c2 = 1.70158 * 1.525; return t < 0.5 ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2 : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2; },
    outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  };
  const getEase = (e) => (typeof e === 'function' ? e : ease[e] || ease.outCubic);
  const progress = (t, start, dur, e = 'outCubic') => getEase(e)(clamp01(dur <= 0 ? (t >= start ? 1 : 0) : (t - start) / dur));
  const lerp = (a, b, p) => a + (b - a) * p;
  const range = (t, start, dur, from, to, e) => lerp(from, to, progress(t, start, dur, e));
  const format = (n, o = {}) => {
    const d = o.decimals || 0;
    const s = Number(n).toLocaleString(o.locale || 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (o.prefix || '') + s + (o.suffix || '');
  };
  const toSeconds = (v) => {
    if (v == null || v === '') return 0;
    const s = String(v).trim();
    return s.endsWith('ms') ? parseFloat(s) / 1000 : parseFloat(s) || 0;
  };

  // ---------------------------------------------------------------- scenes
  const SCENE_SEL = '[data-start]:not(video):not(audio)';
  const sceneCache = new WeakMap();
  function sceneOf(el) {
    if (!el || !el.closest) return null;
    if (sceneCache.has(el)) return sceneCache.get(el);
    const s = el.closest(SCENE_SEL);
    sceneCache.set(el, s);
    return s;
  }
  const sceneStart = (s) => (s ? toSeconds(s.dataset.start) : 0);
  const local = (t, el) => t - sceneStart(sceneOf(el));

  // ---------------------------------------------------------------- text split
  function split(el, mode) {
    if (el.dataset.xenSplitDone) return el;
    mode = mode || el.dataset.split || 'words';
    const motion = [...el.classList].filter((c) => /^(in|out|loop)-/.test(c));
    motion.forEach((c) => el.classList.remove(c));
    el.classList.remove('x');
    const base = toSeconds(el.style.getPropertyValue('--d') || getComputedStyle(el).getPropertyValue('--d'));
    const stagger = el.dataset.stagger != null ? toSeconds(el.dataset.stagger) : mode === 'chars' ? 0.03 : 0.07;
    el.style.removeProperty('--d');
    let i = 0;
    const make = (text, cls) => {
      const span = document.createElement('span');
      span.className = [cls, 'x', ...motion].join(' ');
      span.textContent = text;
      span.style.setProperty('--d', (base + i * stagger).toFixed(3) + 's');
      span.style.setProperty('--i', i);
      i++;
      return span;
    };
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            if (mode === 'chars') {
              const w = document.createElement('span');
              w.className = 'xen-split-w';
              [...part].forEach((ch) => w.appendChild(make(ch, 'xen-split-c')));
              frag.appendChild(w);
            } else {
              frag.appendChild(make(part, 'xen-split-w'));
            }
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    walk(el);
    el.dataset.xenSplitDone = '1';
    el.style.setProperty('--count', i);
    return el;
  }

  // ---------------------------------------------------------------- timeline
  const frameFns = [];
  const timelines = [];
  const waits = [];
  let current = 0;
  let playing = false;

  function onFrame(fn) { frameFns.push(fn); return api; }
  function timeline(tl, offset = 0) { if (tl && tl.pause) tl.pause(); timelines.push({ tl, offset }); return api; }
  function wait(p) { waits.push(Promise.resolve(p)); return api; }

  function seekMedia(el, t, precise) {
    const localT = t - toSeconds(el.dataset.start);
    const dur = isFinite(el.duration) ? el.duration : Infinity;
    const loop = el.loop;
    const target = loop && isFinite(dur) && dur > 0 ? ((localT % dur) + dur) % dur : Math.max(0, Math.min(localT, dur - 0.001));
    if (!precise) {
      // Preview: let media play natively, correct drift only.
      if (playing && localT >= 0 && (loop || localT < dur)) {
        if (Math.abs(el.currentTime - target) > 0.25) el.currentTime = target;
        if (el.paused) el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (!playing && Math.abs(el.currentTime - target) > 0.04) el.currentTime = target;
      }
      return null;
    }
    el.pause();
    if (Math.abs(el.currentTime - target) < 0.0005) return null;
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); el.removeEventListener('seeked', done); resolve(); };
      const timer = setTimeout(done, 3000);
      el.addEventListener('seeked', done);
      el.currentTime = target;
    });
  }

  function seek(t) {
    current = t;
    // Scene visibility
    document.querySelectorAll(SCENE_SEL).forEach((s) => {
      const start = toSeconds(s.dataset.start);
      const end = s.dataset.end != null ? toSeconds(s.dataset.end) : Infinity;
      const on = t >= start && t < end;
      if (s.dataset.xenOn !== String(on)) { s.style.visibility = on ? '' : 'hidden'; s.dataset.xenOn = String(on); }
    });
    // CSS animations / transitions / WAAPI
    for (const a of document.getAnimations()) {
      const target = a.effect && a.effect.target;
      if (target && target.closest && target.closest('#xen-ui')) continue;
      a.pause();
      a.currentTime = (t - sceneStart(sceneOf(target))) * 1000;
    }
    // GSAP (or anything with .seek(seconds))
    for (const { tl, offset } of timelines) {
      if (typeof tl.seek === 'function') tl.seek(Math.max(0, t - offset), false);
      else if (typeof tl === 'function') tl(t - offset);
    }
    // onFrame callbacks
    for (const fn of frameFns) {
      try { fn(t, api); } catch (e) { console.error('[xen] onFrame error:', e); }
    }
    // Video / audio
    const pending = [];
    document.querySelectorAll('video').forEach((v) => { const p = seekMedia(v, t, RENDER); if (p) pending.push(p); });
    if (!RENDER) document.querySelectorAll('audio[data-xen]').forEach((a) => seekMedia(a, t, false));
    return pending.length ? Promise.all(pending).then(() => t) : Promise.resolve(t);
  }

  // ---------------------------------------------------------------- stage
  const stage = () => document.querySelector('[data-xen-stage], #stage') || document.body;
  const UI_H = 56;

  function layoutStage() {
    const s = stage();
    const W = config.width, H = config.height;
    Object.assign(s.style, { width: W + 'px', height: H + 'px', overflow: 'hidden', boxSizing: 'border-box' });
    if (config.background && !TRANSPARENT) s.style.background = config.background;
    document.documentElement.style.margin = document.body.style.margin = '0';
    if (RENDER) {
      Object.assign(s.style, { position: 'absolute', left: '0', top: '0', transform: 'none' });
      document.body.style.background = 'transparent';
      document.documentElement.style.background = 'transparent';
      document.body.style.overflow = 'hidden';
      return;
    }
    document.body.style.background = '#0d0d12';
    document.body.style.overflow = 'hidden';
    const sc = Math.min((innerWidth - 32) / W, (innerHeight - UI_H - 32) / H);
    Object.assign(s.style, {
      position: 'absolute',
      transformOrigin: '0 0',
      transform: `scale(${sc})`,
      left: (innerWidth - W * sc) / 2 + 'px',
      top: (innerHeight - UI_H - H * sc) / 2 + 'px',
      boxShadow: '0 20px 80px rgba(0,0,0,.5)',
    });
  }

  // ---------------------------------------------------------------- preview player
  function startPreview() {
    const fps = config.fps, D = config.duration;
    const ui = document.createElement('div');
    ui.id = 'xen-ui';
    ui.innerHTML = `
      <button data-a="play" title="Play / pause (space)">▶</button>
      <input data-a="scrub" type="range" min="0" max="${D}" step="${1 / fps}" value="0">
      <span data-a="time"></span>
      <button data-a="safe" title="Safe zones (S)">Safe</button>`;
    Object.assign(ui.style, {
      position: 'fixed', left: '0', right: '0', bottom: '0', height: UI_H + 'px', display: 'flex', alignItems: 'center',
      gap: '14px', padding: '0 18px', background: '#16161d', color: '#e8e8ee', font: '13px/1 ui-monospace, Menlo, Consolas, monospace',
      zIndex: '2147483647', borderTop: '1px solid #2a2a35', boxSizing: 'border-box',
    });
    ui.querySelectorAll('button').forEach((b) => Object.assign(b.style, {
      background: '#262631', color: '#fff', border: '1px solid #3a3a48', borderRadius: '8px', padding: '7px 12px', cursor: 'pointer', font: 'inherit',
    }));
    const scrub = ui.querySelector('[data-a="scrub"]');
    scrub.style.flex = '1';
    scrub.style.accentColor = '#8b7bff';
    const timeEl = ui.querySelector('[data-a="time"]');
    const playBtn = ui.querySelector('[data-a="play"]');
    document.body.appendChild(ui);

    let t0 = 0;
    const show = (t) => {
      scrub.value = t;
      timeEl.textContent = `${t.toFixed(2)}s / ${D.toFixed(2)}s  f${Math.round(t * fps)}`;
    };
    const setPlaying = (p) => {
      playing = p;
      playBtn.textContent = p ? '❚❚' : '▶';
      if (p) { if (current >= D - 1 / fps) current = 0; t0 = performance.now() - current * 1000; }
      seek(current);
    };
    const tick = () => {
      if (playing) {
        let t = (performance.now() - t0) / 1000;
        if (t >= D) { t = 0; t0 = performance.now(); }
        seek(t);
        show(t);
      }
      requestAnimationFrame(tick);
    };
    const goTo = (t) => { t = Math.max(0, Math.min(D, t)); if (playing) t0 = performance.now() - t * 1000; seek(t); show(t); };

    playBtn.onclick = () => setPlaying(!playing);
    scrub.oninput = () => goTo(+scrub.value);
    ui.querySelector('[data-a="safe"]').onclick = toggleSafe;
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' && e.target !== scrub) return;
      if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + (e.shiftKey ? 1 : 1 / fps)); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - (e.shiftKey ? 1 : 1 / fps)); }
      else if (e.key === 'Home') goTo(0);
      else if (e.key.toLowerCase() === 's') toggleSafe();
    });
    addEventListener('resize', layoutStage);
    const startAt = params.has('t') ? +params.get('t') : 0;
    goTo(startAt);
    if (!params.has('paused') && !params.has('t')) setPlaying(true);
    requestAnimationFrame(tick);
  }

  function toggleSafe() {
    const s = stage();
    const old = s.querySelector('#xen-safe');
    if (old) { old.remove(); return; }
    const W = config.width, H = config.height;
    const o = document.createElement('div');
    o.id = 'xen-safe';
    Object.assign(o.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '2147483646' });
    const box = (l, t, r, b, color, label) => {
      const d = document.createElement('div');
      Object.assign(d.style, {
        position: 'absolute', left: l + 'px', top: t + 'px', right: r + 'px', bottom: b + 'px',
        border: `3px dashed ${color}`, color, font: '600 22px/1.2 system-ui, sans-serif', padding: '8px',
      });
      d.textContent = label;
      o.appendChild(d);
    };
    if (H > W) {
      // Vertical (Reels / TikTok / Shorts): platform UI covers top, bottom and right edge.
      box(Math.round(W * 0.06), Math.round(H * 0.11), Math.round(W * 0.14), Math.round(H * 0.22), '#ff4d6d', 'Safe zone (platform UI outside)');
    } else {
      box(Math.round(W * 0.05), Math.round(H * 0.05), Math.round(W * 0.05), Math.round(H * 0.05), '#ffd166', 'Action safe 90%');
      box(Math.round(W * 0.1), Math.round(H * 0.1), Math.round(W * 0.1), Math.round(H * 0.1), '#06d6a0', 'Title safe 80%');
    }
    s.appendChild(o);
  }

  // ---------------------------------------------------------------- boot
  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));

  async function boot() {
    if (document.readyState !== 'complete') await new Promise((r) => addEventListener('load', r, { once: true }));
    document.querySelectorAll('[data-split]').forEach((el) => split(el));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? 0 : new Promise((r) => { img.onload = img.onerror = r; }))));
    await Promise.all([...document.querySelectorAll('video, audio[data-xen]')].map((m) => {
      m.muted = m.tagName === 'VIDEO' ? true : m.muted;
      m.preload = 'auto';
      return m.readyState >= 2 ? 0 : new Promise((r) => {
        m.addEventListener('loadeddata', r, { once: true });
        m.addEventListener('error', r, { once: true });
        setTimeout(r, 15000);
      });
    }));
    let n;
    do { n = waits.length; await Promise.all(waits); } while (waits.length !== n);
    layoutStage();
    await seek(0);
    api.isReady = true;
    resolveReady(api);
    if (!RENDER) startPreview();
  }

  const api = {
    version: '1.0.0',
    config,
    rendering: RENDER,
    transparent: TRANSPARENT,
    isReady: false,
    ready,
    get time() { return current; },
    seek,
    onFrame,
    timeline,
    wait,
    split,
    local,
    ease,
    progress,
    range,
    lerp,
    clamp01,
    format,
  };
  window.xen = api;
  window.__xen = api;
  boot().catch((e) => console.error('[xen] boot failed:', e));
})();
