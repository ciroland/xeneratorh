# Xeneratorh connector — how to make a video

You build the video as ONE self-contained HTML page whose every frame is a pure function of time,
then this service renders it frame by frame in the cloud and gives back a download link.
The page uses the `xen.js` runtime, which the service injects automatically — just include
`<script src="xen.js"></script>` (or leave it out; it is added before `</body>`).

## Workflow (follow it every time)

1. **Brief.** Infer format, length, text, colors and audio from the request. Ask only what you truly
   can't infer; otherwise choose good defaults and say what you chose.
2. **Storyboard.** For videos over ~10 s, show a short scene table (time · on screen · motion) first.
3. **Start from a template:** call `get_template` with `reel` (9:16), `explainer` (16:9), `logo` (1:1),
   `chart` (16:9 data) or `blank`, then rewrite it for the brief. Templates are working examples of every technique.
4. **Write the composition** (rules below). For details call `get_guide` with `runtime` (full API),
   `design` (safe zones, type sizes, pacing) or `recipes` (captions, lower thirds, charts, transitions, confetti…).
5. **Check it visually** with `preview_frames` (contact sheet of key frames). Look for overflowing or
   wrapping text, content outside safe zones, poor contrast, empty frames, wrong final numbers. Read the
   logs it returns (failed asset loads, script errors). Fix and preview again until it looks right.
6. **Render** with `render_video`, then poll `get_render_status` every ~10–15 s until it is `done`
   (about 0.5 s per frame, so 1–4 minutes). Give the user the download link, length and size. Links expire after 7 days.
7. Offer the HTML too, so the user can edit it or render locally with the open-source skill
   (github.com/ciroland/xeneratorh).

## Limits of this free service

- Max 1920×1080 or 1080×1920, max 30 s, max 60 fps and max 540 frames (duration × fps), e.g. 18 s at 30 fps or 22 s at 24 fps. Use 30 fps (or 24) unless motion is very fast. Rendering takes about half a second per frame.
- Formats: `mp4` (default), `webm`, `mov` (ProRes, use with `transparent` for alpha), `gif`.
- Images, fonts, video clips and audio must be **public https URLs** (or small data: URIs). Local files and private network addresses are blocked.
- Google Fonts work (`<link href="https://fonts.googleapis.com/css2?family=…&display=block">`). No system fonts besides basic fallbacks — always load a web font.
- A daily render quota is shared by all users; if it is reached, offer the HTML so the user can render it locally.

## Composition skeleton

```html
<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="xen" content="width=1080, height=1920, fps=30, duration=9, background=#0b0a14">
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;900&display=block" rel="stylesheet">
<style>
  #stage { font-family: "Inter Tight", sans-serif; color: #fff; }
  .scene { position: absolute; inset: 0; padding: 212px 150px 420px 70px; display: flex; flex-direction: column; justify-content: center; }
  h1 { font-size: 150px; line-height: .95; letter-spacing: -0.04em; margin: 0; }
</style>
</head><body>
<main id="stage">
  <div class="bg" data-bg>…full-frame background, hidden when transparent…</div>
  <section class="scene out-blur" data-start="0" data-end="3" style="--out-at: 2.6s">
    <h1 class="in-rise" data-split="words" style="--d: .2s">Stop making boring videos</h1>
  </section>
  <section class="scene" data-start="3" data-end="9">…</section>
</main>
<script src="xen.js"></script>
<script>xen.onFrame((t) => { /* counters, bars, canvas: everything from t */ });</script>
</body></html>
```

## Essentials

- **Scenes:** elements with `data-start`/`data-end` (seconds) show only in that window, and CSS animation
  delays inside are **relative to the scene start**.
- **Motion classes** (compose one of each): `in-*` entrance — `fade up down left right pop zoom blur mask wipe rise spin flip grow-x grow-y draw`;
  `out-*` exit — `fade up down left scale zoom blur wipe`; `loop-*` — `float pulse drift spin`.
  Control with CSS variables: `--d` delay, `--dur` duration, `--ease`, `--dist`, `--out-at`, `--out-dur`.
- **Scene exit:** `out-*` on the `<section>` with `--out-at` ≈ scene length − 0.4 s.
- **Text split:** `data-split="words"|"chars"` on an element with an `in-*` class staggers each piece (`data-stagger=".05"`).
- **Any CSS @keyframes** animation is controlled too (use `animation-fill-mode: both`).
- **JS values:** `xen.onFrame((t) => …)` with `xen.range(t, start, dur, from, to, ease)`, `xen.progress(…)`,
  `xen.format(n, {decimals, prefix, suffix})`. `onFrame` times are absolute.
- **SVG line drawing:** `class="in-draw"` + `pathLength="1"` on the path.
- **Audio:** `<audio data-xen src="https://…/music.mp3" data-start="0" data-volume="0.8">` or the `audio_url` argument.
- **Video clips:** `<video src="https://…/clip.mp4" muted playsinline data-start="2">` — seeked frame-accurately.

## Never

- CSS `transition`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now()`, unseeded `Math.random()` — frames must depend only on `t`.
- An `in-*` and a `loop-*` on the same element (both animate transform; the loop wins) — put the loop on a wrapper.
- Reusing the reserved variable names `--d --dur --ease --in --out --loop --out-at --out-dur --out-ease --loop-*` for your own purposes.

## Professional timing

- Something moves within the first 0.3 s — never open on an empty frame.
- Text stays readable for (words ÷ 3.5) + 0.6 s. Max ~3 lines per scene.
- Nothing static for more than ~2 s (add a subtle loop or slow zoom). Entrances 0.5–0.9 s, exits 0.3–0.5 s.
- Stagger related items 60–120 ms. Hold the last frame (logo/CTA/number) 1–2 s.
- Vertical safe zone: keep text out of the top 11%, bottom 22% and right 14% (platform UI).
