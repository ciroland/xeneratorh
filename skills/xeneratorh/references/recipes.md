# Recipes

Copy-paste building blocks. All times are seconds; CSS delays are scene-local, `onFrame` times are absolute.

## Contents
1. Kinetic headline with highlighted word
2. Captions synced to a voiceover (word-by-word)
3. Typewriter
4. Lower third (alpha-ready)
5. Logo sting
6. Ken Burns on a photo
7. Video clip with title overlay
8. Counters, progress ring, countdown
9. Bar, line and donut charts
10. Cross-fade and push transitions
11. Sticker / emoji pop and confetti (seeded)
12. Before / after split

---

## 1. Kinetic headline with highlighted word

```html
<h1 class="hook">
  <span class="in-rise" data-split="words" style="--d:.2s">Stop making</span>
  <span class="hl"><span class="in-rise" data-split="words" style="--d:.6s">boring</span></span>
  <span class="in-rise" data-split="words" style="--d:.8s">videos.</span>
</h1>
<style>
  .hl { position: relative; display: inline-block; isolation: isolate; color: #0b0a14; }
  .hl::before { content: ""; position: absolute; inset: 6% -12px 2%; background: #c6ff3d; border-radius: 16px; z-index: -1;
                animation: xen-in-wipe .55s cubic-bezier(.65,0,.35,1) 1.1s both; }
</style>
```
Underline variant: `.hl::after { height: .12em; bottom: 0; ... animation: xen-in-grow-x ... }` with `transform-origin: left`.

## 2. Captions synced to a voiceover

Get word timings from a transcription (e.g. Whisper `word_timestamps`, or the user's SRT) and
render them as data. Shows 3–5 words per line ("chunks"), highlights the active word.

```html
<div id="cap" class="captions"></div>
<style>
  .captions { position: absolute; left: 70px; right: 150px; bottom: 470px; text-align: center;
              font: 900 76px/1.1 "Inter Tight", sans-serif; text-transform: uppercase; letter-spacing: -.02em;
              text-shadow: 0 4px 0 rgba(0,0,0,.35); }
  .captions span { display: inline-block; margin: 0 .12em; transition: none; }
  .captions .on { color: #c6ff3d; transform: scale(1.12); }
</style>
<script>
  const words = [ // [text, start, end]
    ['Most', 0.10, 0.32], ['people', 0.32, 0.70], ['scroll', 0.70, 1.05], ['past', 1.05, 1.30],
    ['in', 1.30, 1.42], ['three', 1.42, 1.75], ['seconds.', 1.75, 2.40],
  ];
  const CHUNK = 4;
  const chunks = [];
  for (let i = 0; i < words.length; i += CHUNK) chunks.push(words.slice(i, i + CHUNK));
  const cap = document.getElementById('cap');
  let shown = -1;
  xen.onFrame((t) => {
    const ci = chunks.findIndex((c) => t >= c[0][1] - 0.05 && t < c[c.length - 1][2] + 0.25);
    if (ci !== shown) {
      cap.innerHTML = ci < 0 ? '' : chunks[ci].map((w) => `<span>${w[0]}</span>`).join(' ');
      shown = ci;
    }
    if (ci < 0) return;
    const c0 = chunks[ci][0][1];
    cap.querySelectorAll('span').forEach((el, i) => {
      const [, s, e] = chunks[ci][i];
      el.classList.toggle('on', t >= s && t < e + 0.05);
      const p = xen.progress(t, c0 + i * 0.04, 0.25, 'outBack');   // pop-in per word
      el.style.opacity = p > 0 ? 1 : 0;
      if (!el.classList.contains('on')) el.style.transform = `scale(${0.7 + 0.3 * p})`; else el.style.transform = '';
    });
  });
</script>
```
Add the voiceover with `<audio data-xen src="voice.mp3">` and set `duration` to the audio length + ~0.5 s.

## 3. Typewriter

```js
const el = document.querySelector('#type'); const full = el.textContent; el.textContent = '';
xen.onFrame((t) => {
  const n = Math.floor(xen.range(t, 0.5, full.length * 0.045, 0, full.length, 'linear'));
  const caret = Math.floor(t * 2) % 2 ? '' : '|';                 // blinking caret, from t
  el.textContent = full.slice(0, n) + caret;
});
```

## 4. Lower third (render with `--transparent --format mov`)

```html
<meta name="xen" content="width=1920, height=1080, fps=30, duration=6">
<section data-start="0" class="lt out-left" style="--out-at:5.4s; --out-dur:.4s">
  <div class="bar in-grow-y" style="--d:.1s; --dur:.4s"></div>
  <div class="name in-wipe" style="--d:.25s; --dur:.6s">Ana Rodríguez</div>
  <div class="role in-up" style="--d:.55s; --dist:16px">Head of Product · Xenera</div>
</section>
<style>
  .lt { position: absolute; left: 140px; bottom: 150px; padding-left: 34px; color: #fff; font-family: Inter, sans-serif; }
  .bar { position: absolute; left: 0; top: 0; bottom: 0; width: 10px; background: #ff5a1f; border-radius: 6px; }
  .name { font-weight: 800; font-size: 64px; background: #111; padding: 10px 24px; }
  .role { font-weight: 500; font-size: 32px; background: rgba(17,17,17,.85); padding: 10px 24px; display: inline-block; }
</style>
```

## 5. Logo sting

See `assets/templates/logo.html`. Pattern: shape draws (`in-draw`, 0.1 s) → mark spins/pops in
(`in-spin`/`in-pop`, 0.7 s) → light flash behind (custom keyframes, 0.9 s) → wordmark chars
mask up (`data-split="chars" in-mask`, 1.3 s) → tagline fades (2.1 s) → hold. To use the user's
logo: inline their SVG and put `in-draw` + `pathLength="1"` on outline paths, or use the image
with `in-pop`/`in-blur`. Render at 60 fps, plus a `--transparent` MOV for editors.

## 6. Ken Burns on a photo

```html
<section class="scene" data-start="0" data-end="5">
  <img class="kb" src="photo.jpg">
  <div class="scrim"></div>
</section>
<style>
  .kb { position: absolute; inset: -4%; width: 108%; height: 108%; object-fit: cover; animation: kb 5s linear both; }
  @keyframes kb { from { transform: scale(1) translate(0, 0) } to { transform: scale(1.12) translate(-2%, -1.5%) } }
  .scrim { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 40%, rgba(0,0,0,.7)); }
</style>
```

## 7. Video clip with title overlay

```html
<section class="scene" data-start="0" data-end="6">
  <video src="clip.mp4" muted playsinline data-start="0" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
  <h2 class="in-up" style="--d:.4s; position:absolute; left:120px; bottom:120px">Behind the scenes</h2>
</section>
```
Use `data-start` on the `<video>` = the time its first frame should appear (absolute). To start
partway into the clip, trim it first or shift `data-start` negative.

## 8. Counters, progress ring, countdown

```html
<svg width="320" height="320" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="44" fill="none" stroke="#ffffff22" stroke-width="8"/>
  <circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="#c6ff3d" stroke-width="8" stroke-linecap="round"
          pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90 50 50)"/>
</svg>
<div id="num">0</div>
<script>
  xen.onFrame((t) => {
    const p = xen.progress(t, 0.8, 1.6, 'outExpo');
    document.getElementById('ring').style.strokeDashoffset = 1 - 0.87 * p;
    document.getElementById('num').textContent = xen.format(87 * p) + '%';
  });
  // Countdown 3-2-1: show Math.ceil(3 - t) and re-trigger a pop per second:
  // el.style.transform = `scale(${1.4 - 0.4 * xen.progress(t % 1, 0, .35, 'outBack')})`
</script>
```

## 9. Bar, line and donut charts

**Bars:** see `assets/templates/chart.html` — data array → rows, `onFrame` sets widths and labels.
Vertical bars: same with `height` and `align-items: end`.

**Line chart (SVG draw + moving dot):**
```html
<svg viewBox="0 0 1000 400" width="1400"><path id="line" d="" fill="none" stroke="#3fb6ff" stroke-width="6" pathLength="1" stroke-dasharray="1"/><circle id="dot" r="10" fill="#3fb6ff"/></svg>
<script>
  const pts = [12, 18, 15, 26, 31, 29, 44, 52];                    // data
  const max = 60, W = 1000, H = 400;
  const xy = pts.map((v, i) => [i * W / (pts.length - 1), H - v / max * H]);
  const line = document.getElementById('line'), dot = document.getElementById('dot');
  line.setAttribute('d', 'M' + xy.map((p) => p.join(',')).join(' L'));
  xen.onFrame((t) => {
    const p = xen.progress(t, 0.6, 2.2, 'inOutCubic');
    line.style.strokeDashoffset = 1 - p;
    const pt = line.getPointAtLength(line.getTotalLength() * p);
    dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
  });
</script>
```

**Donut:** one `<circle pathLength="1" stroke-dasharray="1">` per slice, `stroke-dashoffset`
from `xen.progress`, rotated by the cumulative share (`transform="rotate(deg 50 50)"`).

## 10. Transitions between scenes

- **Cross-fade:** scene A `out-fade` with `--out-at: len−0.4s; --out-dur:.4s`; scene B `data-start` 0.4 s earlier than A's end, children `in-fade`.
- **Push:** A `out-left` (`--dist: 1920px`), B `in-left` (`--dist: 1920px`, `--ease: cubic-bezier(.65,0,.35,1)`), overlapping 0.5 s.
- **Wipe:** a full-frame colored panel between scenes: `in-wipe` then `out-wipe` on the same element, placed in its own short scene that overlaps both.
- **Zoom-through:** A `out-zoom` + B children `in-blur`.

## 11. Sticker pop and seeded confetti

```html
<div class="in-pop" style="--d:1.2s; position:absolute; right:180px; top:520px; font-size:160px">
  <div class="loop-float" style="--loop-dur:1.2s">🔥</div></div>
<canvas id="fx" width="1080" height="1920" style="position:absolute;inset:0"></canvas>
<script>
  const r = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  const bits = Array.from({ length: 120 }, () => ({ x: r() * 1080, vx: (r() - .5) * 600, vy: -900 - r() * 700, c: ['#c6ff3d','#7b5cff','#ff3d8b'][Math.floor(r()*3)], s: 8 + r() * 14, rot: r() * 6 }));
  const ctx = document.getElementById('fx').getContext('2d');
  xen.onFrame((t) => {
    ctx.clearRect(0, 0, 1080, 1920);
    const T = t - 6.8; if (T < 0) return;                          // burst time
    for (const b of bits) {
      const x = b.x + b.vx * T, y = 1500 + b.vy * T + 1400 * T * T;   // gravity
      ctx.save(); ctx.translate(x, y); ctx.rotate(b.rot + T * 8); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
    }
  });
</script>
```

## 12. Before / after split

```html
<div class="ba"><img src="before.jpg"><img id="after" src="after.jpg"><div id="handle"></div></div>
<style>.ba{position:absolute;inset:0}.ba img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#handle{position:absolute;top:0;bottom:0;width:6px;background:#fff;box-shadow:0 0 20px #0008}</style>
<script>
  xen.onFrame((t) => {
    const p = xen.range(t, 0.8, 2.4, 0.05, 0.95, 'inOutCubic');
    document.getElementById('after').style.clipPath = `inset(0 0 0 ${p * 100}%)`;
    document.getElementById('handle').style.left = `calc(${p * 100}% - 3px)`;
  });
</script>
```
