---
name: xeneratorh
description: Create real videos (MP4, WebM, MOV with alpha, GIF) from HTML, CSS and JavaScript — vertical reels for TikTok/Instagram/Shorts, 16:9 YouTube explainers and intros, logo reveals and motion graphics, lower thirds, kinetic typography, animated charts and counters. Writes an animated HTML composition, previews it in the browser, checks frames visually and renders it frame by frame to a video file with Node (Chrome + ffmpeg installed automatically). Use this skill whenever the user wants to make, animate, edit or export a video, reel, short, intro, outro, promo, ad, animated logo, motion graphic, title card, subtitles/captions, or data animation — even if they don't mention HTML — including requests in Spanish like "hazme un video", "crea un reel", "anima mi logo", "video para TikTok", "intro para YouTube", "gráfico animado".
---

# Xeneratorh — videos from HTML

You build a video as a single HTML page whose every frame is a pure function of time,
then render it to a file. The page uses the bundled runtime `xen.js`, which pauses all CSS
animations and seeks them (plus your JS callbacks) to exact timestamps, so rendering is
deterministic: frame 137 always looks the same, at any speed.

Paths below (`scripts/`, `assets/`, `references/`) are relative to this skill's directory.
Requires Node 18+. On the first render, `scripts/render.mjs` installs puppeteer and
ffmpeg-static into `~/.xeneratorh` and uses the installed Chrome/Edge (or downloads one).
Tell the user the first run takes a minute.

## Workflow

### 1. Brief (keep it short)
Work out format, length, content, look and audio. Ask only about what you truly can't infer;
otherwise choose good defaults and say what you chose.

| Use case | Size | fps | Typical length |
|---|---|---|---|
| Reel / TikTok / Shorts | 1080×1920 | 30 | 7–30 s |
| YouTube / explainer / promo | 1920×1080 | 30 | 10–60 s |
| Square post | 1080×1080 | 30 | 6–15 s |
| Logo reveal / sting | 1080×1080 or 1920×1080 | 60 | 3–6 s |
| Lower third / overlay | 1920×1080, `--transparent` | 30 | 4–8 s |

### 2. Storyboard before code
Write a short scene table and show it to the user for anything longer than ~10 s:

```
Scene | Time      | On screen                     | Motion
1     | 0.0–2.8s  | Hook: "Stop making boring…"   | words rise, highlight wipe
2     | 2.8–6.2s  | 87% counter + caption         | number counts up, bar grows
3     | 6.2–9.0s  | CTA "Follow for more"         | mask reveal, button pops
```

Timing rules that make videos feel professional:
- **Hook in the first second.** Something moves at t = 0.1–0.3 s; never open on an empty frame.
- **Reading time:** on-screen text stays fully visible ≥ (words ÷ 3.5) + 0.6 s.
- **Nothing is static longer than ~2 s** — add a subtle loop (`loop-float`, `loop-drift`), a counter or a camera-like scale.
- **Entrances 0.5–0.9 s, exits 0.3–0.5 s.** Exits are faster than entrances.
- **Stagger related items** by 60–120 ms instead of moving them all at once.
- Hold the final frame (logo, CTA) for 1–2 s so it can be read.

### 3. Scaffold from a template
```bash
node scripts/new.mjs <template> <folder>     # copies index.html + xen.js into <folder>
```
Templates (open them — they are working examples of every technique):
- `reel` — 9:16 kinetic typography, highlight wipe, counter, CTA, safe zones
- `explainer` — 16:9 title card, 3 step cards with SVG line-draw icons, outro
- `logo` — 1:1 logo reveal (ring draw, spin-in mark, char-by-char name), alpha-ready
- `chart` — 16:9 animated bar chart with counters driven by a data array
- `blank` — minimal starting point

Pick the closest one and rewrite it for the brief. Keep the file standalone (one HTML +
`xen.js` + any assets next to it) so the user can open, edit and re-render it.

### 4. Write the composition
Core structure:

```html
<meta name="xen" content="width=1080, height=1920, fps=30, duration=9, background=#0b0a14">
...
<main id="stage">
  <div class="bg" data-bg>…persistent background…</div>
  <section class="scene out-blur" data-start="0" data-end="2.8" style="--out-at: 2.4s">
    <h1 class="in-rise" data-split="words" style="--d: .2s">Stop making boring videos</h1>
  </section>
  <section class="scene" data-start="2.8" data-end="6.2">…</section>
</main>
<script src="xen.js"></script>
<script>xen.onFrame((t) => { /* JS-driven animation from t (seconds) */ });</script>
```

The essentials (full API in `references/runtime-api.md`):
- **Scenes:** any element with `data-start`/`data-end` (seconds) is visible only in that window,
  and **animation delays inside it are relative to its start**. Retiming a scene = change two numbers.
- **Motion classes:** `in-*` entrance, `out-*` exit, `loop-*` ambient loop. Control with CSS
  variables: `--d` delay, `--dur` duration, `--ease`, `--dist`, `--out-at`, `--out-dur`.
  - in: `fade up down left right pop zoom blur mask wipe rise spin flip grow-x grow-y draw`
  - out: `fade up down left scale zoom blur wipe` · loop: `float pulse drift spin`
- **Scene exit:** put `out-*` on the `<section>` itself with `--out-at` = scene length − ~0.4 s.
- **Text split:** `data-split="words"` or `"chars"` on an element with an `in-*` class staggers each
  piece (`data-stagger=".05"` to change the gap).
- **Your own keyframes** work too — any CSS `@keyframes` animation is seeked automatically.
- **JS-driven values** (counters, chart bars, canvas, SVG paths): `xen.onFrame((t) => …)` with
  helpers `xen.range(t, start, dur, from, to, ease)`, `xen.progress(…)`, `xen.format(n, {decimals, prefix, suffix})`.
  Times in `onFrame` are absolute (add the scene's `data-start`).
- **GSAP** (optional): build a paused timeline and register it with `xen.timeline(tl)`.

Things that break determinism — avoid them:
- CSS `transition`, `setTimeout`/`setInterval`, `requestAnimationFrame` loops, `Date.now()`,
  `Math.random()` without a seed. Everything must derive from `t`.
- One element can't run an `in-*` and a `loop-*` that both animate `transform` — the loop wins.
  Put the loop on a wrapper or child.
- `--d`, `--dur`, `--ease`, `--in`, `--out`, `--loop`, `--out-at` and friends are reserved,
  non-inheriting properties; name your own variables differently.

Design guidance for each format, safe zones, typography and color: `references/design.md`.
Recipes (kinetic type, captions synced to a voiceover, lower thirds, logo stings, charts,
counters, maps of numbers, image Ken Burns, video clips, audio): `references/recipes.md`.

### 5. Check your work visually — always
Before the final render, look at frames. A contact sheet costs one image:

```bash
node scripts/render.mjs <folder>/index.html --sheet 8        # -> index-sheet.png
node scripts/render.mjs <folder>/index.html --stills 0.3,2.5,6 # exact moments, full size
```

Open the PNG(s) and check: text fits and doesn't overflow or wrap badly, nothing important
sits outside the safe zone, contrast is readable, scenes don't overlap or leave empty frames,
and the counters/bars end at the right values. Fix and re-check. Also read the console output:
the renderer prints page errors and failed asset loads.

### 6. Render
```bash
node scripts/render.mjs <folder>/index.html                       # MP4 (H.264, CRF 18)
node scripts/render.mjs <folder>/index.html --out reel.mp4 --fps 60
node scripts/render.mjs logo.html --transparent --format mov       # ProRes 4444 with alpha
node scripts/render.mjs logo.html --transparent --format webm      # VP9 with alpha (web)
node scripts/render.mjs index.html --format gif --to 4             # GIF of the first 4 s
```
Audio: add `<audio data-xen src="music.mp3" data-start="0" data-volume="0.8">` in the page
(plays in preview, muxed into the render with a short fade-out) or pass `--audio file.mp3`.
Other flags: `--from/--to` (partial render), `--crf`, `--workers`, `--chrome <path>`, `--no-audio`.

Then tell the user where the file is, its length and size, and how to preview/edit:
open `index.html` in a browser — it plays with a timeline (space = play/pause, ←/→ = frame
step, Shift+←/→ = 1 s, S = safe-zone overlay, `?t=3.5` in the URL = jump to 3.5 s).

## Editing an existing video
Re-open the folder's `index.html`, change text/timing/colors, run `--sheet` again, re-render.
Keep the same output name unless the user wants versions.

## Troubleshooting
- **"xen.js did not become ready"** — the `<script src="xen.js">` path is wrong or a script threw; see `[page error]` lines.
- **Fonts look like defaults** — Google Fonts need internet; use `&display=block`, or bundle `.woff2` files next to the HTML with `@font-face`.
- **Video/image missing** — use relative paths next to the HTML; remote URLs must allow CORS for canvas use.
- **Blank or frozen frames with a `<video>`** — every `<video>` is seeked automatically; use `muted playsinline`, a local H.264 MP4 or WebM file, and check `data-start`.
- **Render too slow** — lower `--workers` if RAM is tight, or reduce heavy `filter: blur()` on large layers.
