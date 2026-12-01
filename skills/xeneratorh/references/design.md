# Designing for video (not for web pages)

A video frame is seen once, for a moment, often on a phone with the sound off. Design for
glanceability: fewer words, bigger type, stronger contrast, one idea per scene.

## Contents
- Format specs and safe zones
- Typography
- Color and contrast
- Composition and hierarchy
- Motion language
- Pacing by format
- Quality checklist

## Format specs and safe zones

| Format | Size | Safe area (keep text/logos inside) |
|---|---|---|
| TikTok / Reels / Shorts 9:16 | 1080×1920 | top 11% (≈210 px), bottom 22% (≈420 px), right 14% (≈150 px), left 6% (≈65 px). Platform UI covers the rest. |
| YouTube / landscape 16:9 | 1920×1080 | title safe 10% margins (192×108 px), action safe 5% |
| Square 1:1 | 1080×1080 | 8% margins |
| Portrait feed 4:5 | 1080×1350 | 8% margins |

Press **S** in the preview to see the overlay. Backgrounds and decorative motion can (and
should) bleed to the edges; only information must stay inside.

## Typography

- **Sizes (1080-wide vertical):** headline 110–180 px, sub-headline 60–80 px, body/captions 44–64 px, never below 36 px.
  **(1920×1080):** headline 100–180 px, sub 56–80 px, body 32–44 px, never below 26 px.
- **Max ~6–8 words per line, ~3 lines per scene.** Split long sentences across scenes.
- Tight leading for headlines (`line-height: .9–1.0`) and negative tracking (`letter-spacing: -0.03em` to `-0.05em`).
- Heavy weights (700–900) read best in motion. Pair one display face with one neutral sans.
- Good free pairings (Google Fonts): Inter Tight 900 + Inter · Space Grotesk + Inter ·
  Fraunces 800 + Inter · Archivo Black + Archivo · Bricolage Grotesque + DM Sans · Syne + Manrope.
- Use `font-variant-numeric: tabular-nums` for counters so digits don't jitter.
- Load with `&display=block` so the renderer never captures fallback fonts.

## Color and contrast

- Pick 1 background, 1 ink, 1 accent (+1 secondary at most). Use the accent for the single most important word or number per scene.
- Text contrast ≥ 4.5:1; over images/video add a gradient scrim (`linear-gradient(transparent, rgba(0,0,0,.65))`) or a solid text box.
- Dark backgrounds glow better (blobs, gradients); light "paper" backgrounds feel editorial. Both work — commit to one.
- Avoid pure `#000`/`#fff` large fields; use `#0b0a14`, `#f4f1ea`-style tinted neutrals.
- Use the user's brand colors and fonts when given — ask for a logo/brand hex if it's a brand video.

## Composition and hierarchy

- One focal point per scene. Everything else is smaller, dimmer or later.
- Left-aligned text blocks look editorial and read fast; centered works for single short lines, logos and CTAs.
- Build depth with layers: background (slow loop) → mid-ground shapes → text → accents. Different layers move at different speeds.
- Keep elements in consistent positions across scenes so the eye doesn't hunt.
- Leave breathing room: 60–120 px gaps between blocks at 1080 px wide.

## Motion language

- **Ease, don't lerp.** Entrances decelerate (expo-out), exits accelerate (expo-in). Linear only for constant motion (tickers, spins, scrolling credits).
- **Direction means something:** up = positive/new, left = next/forward, scale-up = emphasis.
- **Stagger** siblings 60–120 ms (words 50–90 ms, chars 25–40 ms). Too much stagger feels slow.
- **Overlap transitions:** start the next scene's entrance while (or right after) the previous exits; avoid empty frames.
- **Continuity:** reuse one motion family per video (e.g. all `rise` + `blur` exits). Mixing 6 styles looks amateur.
- **Ambient life:** slow background drift/zoom (scale 1 → 1.05 over the scene) keeps holds from feeling frozen.
- **Overshoot sparingly:** `pop`/back-out for buttons, badges and logo marks; not for paragraphs.
- 60 fps for logos and fast motion; 30 fps is standard for social content.

## Pacing by format

| Format | Cut rhythm | Notes |
|---|---|---|
| Reel / TikTok hook | new beat every 0.8–2 s | First frame must already show the hook. Big captions. Loop-friendly ending. |
| Reel body | 2–4 s per idea | One sentence per scene, counter/visual per claim. |
| YouTube explainer | 3–8 s per scene | Narration-driven; let diagrams build step by step. |
| Logo sting | 3–6 s total | Build 1.5–2.5 s, hold 1–2 s. |
| Lower third | in 0.5 s, hold 3–5 s, out 0.4 s | Name bold, role lighter, accent bar. |
| Data viz | 1.2–2 s per bar/series, stagger 0.15–0.3 s | Hold the final state ≥ 2 s so numbers can be read. |

## Quality checklist (run on the contact sheet)

- [ ] Frame at t≈0.3 s already shows something meaningful.
- [ ] All text inside the safe zone, nothing clipped or overflowing, no orphan single word on a line.
- [ ] Every text block is readable for its full reading time.
- [ ] No scene has empty frames between exit and next entrance (unless intentional).
- [ ] Numbers end on the exact final values; units/labels are correct.
- [ ] Colors consistent with the brand; contrast is strong.
- [ ] Last frame is a clean hold (logo / CTA / final number).
