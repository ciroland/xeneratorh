# Xeneratorh

**Videos con HTML, hechos por Claude.** Una skill para Claude que convierte una idea en un video real
(MP4, WebM, MOV con transparencia o GIF): reels verticales, explicativos para YouTube, intros de logo,
motion graphics y gráficos animados.

*English below.*

<p align="center">
  <img src="docs/reel.gif" height="420" alt="Reel 9:16">
  <img src="docs/logo.gif" height="420" alt="Logo reveal">
</p>
<p align="center">
  <img src="docs/explainer.gif" width="420" alt="Explicativo 16:9">
  <img src="docs/chart.gif" width="420" alt="Gráfico animado">
</p>

## Qué hace

Le pides a Claude algo como *"hazme un reel de 15 segundos para anunciar mi curso"* y la skill:

1. Arma un guion por escenas (tiempos, textos, animaciones).
2. Escribe el video como una página HTML animada usando plantillas y un motor de animación incluido (`xen.js`).
3. Revisa los fotogramas clave (hoja de contactos) y corrige textos que no caben, contraste, ritmo.
4. Exporta el video fotograma a fotograma con Chrome + ffmpeg. Un reel de 10 s tarda unos segundos.

Todo queda en una carpeta editable: abres `index.html` en el navegador y lo ves con una línea de tiempo
(espacio = play/pausa, flechas = fotograma a fotograma, S = zonas seguras de TikTok/Reels).

**Formatos:** 9:16 (TikTok, Reels, Shorts) · 16:9 (YouTube) · 1:1 · cualquier tamaño ·
24–60 fps · MP4 H.264 · WebM · MOV ProRes 4444 con alfa · GIF · música o voz en off.

## Conector para claude.ai (sin instalar nada)

En claude.ai ve a **Configuración → Conectores → Agregar conector personalizado** y pega:

```
https://xeneratorh.vercel.app/mcp
```

Claude escribe el video, revisa fotogramas clave y lo exporta en la nube; recibes un enlace de descarga
(dura 7 días). Gratis con límites: hasta 540 fotogramas (18 s a 30 fps), 1080p, cuota diaria compartida.
Código del servidor en [`connector/`](connector). Más info: [xeneratorh.vercel.app](https://xeneratorh.vercel.app).

## Instalación de la skill (local, sin límites)

Necesitas [Node.js](https://nodejs.org) 18 o superior. La primera vez que exportes un video se instalan
solas las dependencias (puppeteer y ffmpeg) en `~/.xeneratorh` y se usa tu Chrome o Edge.

**Claude Code (plugin):**
```
/plugin marketplace add ciroland/xeneratorh
/plugin install xeneratorh@xeneratorh
```

**Con el instalador de skills (Claude Code, Cursor, Codex y otros agentes):**
```bash
npx skills add ciroland/xeneratorh
```

**A mano:** copia la carpeta `skills/xeneratorh` dentro de `~/.claude/skills/` (o `.claude/skills/` de tu proyecto).

Después solo pide un video. Ejemplos:

- "Hazme un reel vertical de 12 segundos: 3 tips para grabar con el celular, colores negro y amarillo."
- "Anima mi logo (logo.svg) con un reveal de 4 segundos y expórtalo con fondo transparente."
- "Crea un video 16:9 que muestre estas ventas por mes como gráfico de barras animado."
- "Intro de 6 segundos para mi canal de YouTube con mi nombre y música (music.mp3)."

## Uso sin Claude

```bash
node skills/xeneratorh/scripts/new.mjs reel mi-video          # crea mi-video/index.html desde una plantilla
node skills/xeneratorh/scripts/render.mjs mi-video/index.html  # -> mi-video/index.mp4
node skills/xeneratorh/scripts/render.mjs mi-video/index.html --sheet 8   # hoja de contactos PNG
node skills/xeneratorh/scripts/render.mjs logo.html --transparent --format mov
```

Plantillas: `reel`, `explainer`, `logo`, `chart`, `blank`. Documentación del motor:
[`references/runtime-api.md`](skills/xeneratorh/references/runtime-api.md).

---

## English

**Xeneratorh** is a Claude skill that turns a prompt into a real video file using HTML, CSS and JS.
Claude storyboards the video, writes an animated HTML composition with the bundled `xen.js` runtime,
checks key frames visually, and renders it frame by frame with headless Chrome + ffmpeg.

- Deterministic: every frame is a pure function of time — CSS `@keyframes`, built-in motion classes
  (`in-up`, `in-mask`, `out-blur`, `loop-float`…), `xen.onFrame(t => …)` callbacks and GSAP timelines are all seeked exactly.
- Scenes with local timing (`data-start` / `data-end`), word/char text splitting, safe-zone overlay, in-browser preview player.
- Output: MP4 (H.264), WebM (VP9, optional alpha), MOV (ProRes 4444 with alpha), GIF, with optional audio track.
- Parallel rendering; dependencies install automatically on first run.

**Connector (claude.ai, nothing to install):** add `https://xeneratorh.vercel.app/mcp` under Settings → Connectors → Add custom connector.

**Install the skill (local, no limits):** `/plugin marketplace add ciroland/xeneratorh` then `/plugin install xeneratorh@xeneratorh` in Claude Code,
or `npx skills add ciroland/xeneratorh`, or copy `skills/xeneratorh` into `~/.claude/skills/`. Requires Node.js 18+.

Then ask: *"Make a 15-second vertical reel announcing my course, black and yellow, with a countdown."*

## Licencia / License

MIT © ciroland
