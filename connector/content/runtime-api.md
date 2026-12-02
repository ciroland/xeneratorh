# xen.js runtime API

`xen.js` is a single dependency-free script. Include it after the stage markup:
`<script src="xen.js"></script>`, then your own scripts.

## Contents
- Config (`<meta name="xen">`)
- Stage and background
- Scenes
- Motion classes and variables
- Text splitting
- Custom CSS animations
- JavaScript API (`xen.*`)
- Media: video, images, audio
- GSAP
- Preview player
- URL parameters

## Config

```html
<meta name="xen" content="width=1080, height=1920, fps=30, duration=9, background=#0b0a14">
```

| Key | Default | Notes |
|---|---|---|
| `width`, `height` | 1920, 1080 | Pixel size of the video. Keep both even. |
| `fps` | 30 | 24, 25, 30, 50, 60. Use 60 for fast motion and logo stings. |
| `duration` | 5 | Seconds. |
| `background` | none | Applied to the stage unless rendering with `--transparent`. |

CLI flags (`--fps`, `--duration`, `--width`, `--height`) override these.

## Stage and background

The stage is `#stage` (or any `[data-xen-stage]`). The runtime sizes it to `width×height`,
sets `overflow: hidden`, and in preview scales it to fit the window. Position children with
`position: absolute` relative to the stage. Design in real pixels of the output size.

Elements with `data-bg` are hidden when rendering with `--transparent` — put full-frame
backgrounds there so the same file can produce an alpha version.

## Scenes

```html
<section class="scene" data-start="2.8" data-end="6.2">…</section>
```

- Visible only while `data-start ≤ t < data-end` (`visibility: hidden` otherwise; `data-end` optional).
- All CSS animations of the scene and its descendants use **scene-local time**: `--d: .3s` means 0.3 s after the scene starts.
- Scenes can overlap (e.g. a cross-fade: next scene starts 0.3 s before the previous ends, with `in-fade`/`out-fade`).
- Nested `data-start` elements create a new local clock relative to the page, not to the parent: always use absolute seconds in `data-start`.
- `xen.local(t, el)` returns the local time of the scene containing `el`.

## Motion classes and variables

Add classes to any element (HTML or SVG). They compose: one `in-*`, one `out-*`, one `loop-*`.

**Entrances `in-*`:** `fade`, `up`, `down`, `left` (enters moving left, from the right), `right`,
`pop` (scale with overshoot), `zoom` (from large), `blur`, `mask` (clip reveal rising),
`wipe` (clip left→right), `rise` (small rotate + rise, great for split words/chars), `spin`,
`flip` (3D X-axis), `grow-x` (scaleX from left — bars, underlines), `grow-y` (scaleY from bottom),
`draw` (SVG stroke drawing; needs `pathLength="1"` on the shape).

**Exits `out-*`:** `fade`, `up`, `down`, `left`, `scale`, `zoom`, `blur`, `wipe`.

**Loops `loop-*`:** `float` (bob up/down), `pulse` (scale 1↔1.06), `drift` (slow wander, 6 s), `spin` (linear 360°, 8 s).

| Variable | Default | Meaning |
|---|---|---|
| `--d` | `0s` | Entrance delay (scene-local) |
| `--dur` | `.8s` | Entrance duration |
| `--ease` | `cubic-bezier(.16,1,.3,1)` | Entrance easing (expo-out) |
| `--dist` | `60px` / `80px` | Travel distance for up/down/left/right (inherits — can set on a parent) |
| `--out-at` | never | Exit start time (scene-local) |
| `--out-dur` | `.5s` | Exit duration |
| `--out-ease` | `cubic-bezier(.7,0,.84,0)` | Exit easing (expo-in) |
| `--loop-d`, `--loop-dur`, `--loop-ease`, `--loop-dir` | `0s`, `3s`, `ease-in-out`, `alternate` | Loop control |

All of these except `--dist` are registered as **non-inheriting**, so a parent's delay never
leaks into children. Don't reuse these names for your own variables.

Useful easings: `cubic-bezier(.16,1,.3,1)` smooth expo-out (default) ·
`cubic-bezier(.34,1.56,.64,1)` back-out overshoot · `cubic-bezier(.65,0,.35,1)` in-out ·
`steps(12)` stop-motion / typewriter feel · `linear` for constant motion.

A loop and an entrance on the same element both animate `transform`; the loop overrides it.
Wrap: `<div class="in-pop"><div class="loop-float">…</div></div>`.

## Text splitting

```html
<h1 class="in-rise" data-split="words" data-stagger=".08" style="--d: .2s">Make it move</h1>
```

`data-split="words" | "chars"`. The runtime wraps each piece in an inline-block span that gets
the element's `in-*`/`out-*`/`loop-*` classes, with `--d = base + i × stagger` and `--i = i`
(default stagger 0.07 s words, 0.03 s chars). The parent loses the motion classes. Nested inline
markup (`<b>`, `<span class="hl">`) is preserved. Call `xen.split(el, 'chars')` manually for
elements created by JS (before the first frame is rendered, i.e. synchronously in your script).

## Custom CSS animations

Any `@keyframes` animation is controlled by the runtime — write normal CSS:

```css
.sweep { animation: sweep 1.2s cubic-bezier(.65,0,.35,1) .4s both; }
@keyframes sweep { from { transform: translateX(-120%) } to { transform: translateX(120%) } }
```

Delays are scene-local. Infinite animations work. Pseudo-elements (`::before`, `::after`) work.
Use `animation-fill-mode: both` so the start state applies before the delay.
Don't use CSS `transition` — it depends on wall-clock time.

## JavaScript API

```js
xen.onFrame((t, xen) => { ... })  // called on every seek with absolute time t (s). Must be pure: same t → same output.
xen.range(t, start, dur, from, to, ease = 'outCubic')  // interpolated number
xen.progress(t, start, dur, ease = 'outCubic')         // 0..1
xen.lerp(a, b, p) · xen.clamp01(x)
xen.ease.{linear, inQuad, outQuad, inOutQuad, inCubic, outCubic, inOutCubic, outQuart, inOutQuart,
          inExpo, outExpo, inOutExpo, outBack, inOutBack, outElastic}
xen.format(n, { decimals: 0, prefix: '', suffix: '', locale: 'en-US' })  // "1,234.5" etc.
xen.local(t, el)          // scene-local time for el
xen.split(el, mode)       // manual text split
xen.timeline(gsapTimeline, offset = 0)  // seek a GSAP timeline (seconds)
xen.wait(promise)         // delay readiness (e.g. fetch data, decode an image) before frame 0
xen.config                // {width, height, fps, duration, background}
xen.rendering             // true inside the renderer
xen.transparent           // true when rendering with --transparent
xen.time                  // last seeked time
xen.ready                 // Promise resolved when fonts/images/media are loaded
```

`onFrame` example — counter + progress ring:

```js
const num = document.querySelector('#num');
const ring = document.querySelector('#ring');     // <circle pathLength="1" stroke-dasharray="1">
xen.onFrame((t) => {
  const p = xen.progress(t, 1.0, 1.8, 'outExpo');
  num.textContent = xen.format(1250000 * p, { prefix: '$' });
  ring.style.strokeDashoffset = 1 - p * 0.72;
});
```

For randomness use a seeded generator so frames are stable:

```js
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const r = rng(42); const stars = Array.from({ length: 80 }, () => ({ x: r(), y: r(), s: r() }));
```

Canvas: draw the whole frame inside `onFrame` from `t` (clear first). WebGL works the same way
(`preserveDrawingBuffer: true`).

## Media: video, images, audio

- `<video src="clip.mp4" muted playsinline data-start="2">` — every `<video>` is seeked to
  `t − data-start` (clamped; add `loop` to loop). Put it inside a scene to show/hide it. The renderer
  waits for each seek, so frames are exact. Prefer H.264 MP4 or WebM; keep clips next to the HTML.
- Images are awaited before frame 0. Use `<img>` or CSS backgrounds; preload large CSS backgrounds
  with a hidden `<img>` or `xen.wait(img.decode())`.
- `<audio data-xen src="music.mp3" data-start="0" data-volume="0.8">` — plays in sync in the preview;
  the renderer muxes it into the video (offset by `data-start`, volume, 0.8 s fade-out at the end).
  One `audio[data-xen]` track is used. For voiceover + music, mix them first into one file, or pass `--audio mix.mp3`.

## GSAP

```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
<script src="xen.js"></script>
<script>
  const tl = gsap.timeline({ paused: true });
  tl.from('.title', { y: 80, opacity: 0, duration: .8, ease: 'expo.out' }, 0.2);
  xen.timeline(tl);   // times inside the timeline are absolute seconds
</script>
```

## Preview player

Opening the HTML directly shows the composition scaled to the window with a control bar:
Space play/pause · ←/→ one frame · Shift+←/→ one second · Home start · S safe-zone overlay.
The scrubber jumps anywhere. Audio and video play in sync.

## URL parameters

- `?t=3.5` open paused at 3.5 s · `?paused` open paused at 0
- `?xen-render=1` render mode (used by the renderer; hides the UI, no scaling)
- `?xen-transparent=1` hides `[data-bg]` and the stage background
