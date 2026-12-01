#!/usr/bin/env node
/**
 * Xeneratorh renderer — turns a xen.js HTML composition into a video, frame by frame.
 *
 *   node render.mjs video.html                       -> video.mp4
 *   node render.mjs video.html --out reel.mp4 --fps 60
 *   node render.mjs video.html --sheet 8             -> contact sheet PNG of 8 frames (quick visual check)
 *   node render.mjs video.html --stills 0.5,2,4.2    -> PNG stills at those seconds
 *   node render.mjs logo.html --transparent --format mov   (ProRes 4444 with alpha)
 *
 * Options:
 *   --out <file>         Output path (default: <input>.<format>)
 *   --format <f>         mp4 (default) | webm | mov | gif
 *   --fps <n>            Override fps from <meta name="xen">
 *   --duration <s>       Override duration
 *   --from <s> --to <s>  Render only part of the timeline
 *   --width/--height     Override size
 *   --crf <n>            Quality (mp4 default 18, webm 30; lower = better)
 *   --transparent        Transparent background (mov or webm); hides [data-bg] elements
 *   --audio <file>       Audio track (overrides <audio data-xen>)
 *   --no-audio           Ignore audio
 *   --workers <n>        Parallel browser pages (default: auto, max 4)
 *   --stills <list>      Comma-separated seconds -> PNGs, then exit
 *   --sheet <n>          Contact sheet with n evenly spaced frames, then exit
 *   --chrome <path>      Use a specific Chrome/Chromium executable
 *
 * Dependencies (puppeteer + ffmpeg-static) are installed automatically on first run
 * into ~/.xeneratorh (override with XEN_HOME).
 */
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// ------------------------------------------------------------------ args
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    } else out._.push(a);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
if (!args._[0] || args.help) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^[\s\S]*?\/\*\*/, '').replace(/^ \* ?/gm, ''));
  process.exit(args._[0] ? 0 : 1);
}

// ------------------------------------------------------------------ deps
const XEN_HOME = process.env.XEN_HOME || path.join(os.homedir(), '.xeneratorh');
function loadDeps() {
  const tryFrom = (base) => {
    try {
      const req = createRequire(path.join(base, 'noop.js'));
      return { puppeteer: req('puppeteer'), ffmpegPath: req('ffmpeg-static') };
    } catch { return null; }
  };
  const here = path.dirname(fileURLToPath(import.meta.url));
  let deps = tryFrom(here) || tryFrom(XEN_HOME) || tryFrom(process.cwd());
  if (deps) return deps;
  console.log(`[xen] First run: installing puppeteer + ffmpeg-static into ${XEN_HOME} (one time, ~250 MB)...`);
  fs.mkdirSync(XEN_HOME, { recursive: true });
  const pkg = path.join(XEN_HOME, 'package.json');
  if (!fs.existsSync(pkg)) fs.writeFileSync(pkg, JSON.stringify({ name: 'xeneratorh-deps', private: true }, null, 2));
  execSync('npm install --no-audit --no-fund --loglevel=error puppeteer@^24 ffmpeg-static@^5', { cwd: XEN_HOME, stdio: 'inherit' });
  deps = tryFrom(XEN_HOME);
  if (!deps) throw new Error('Could not load puppeteer/ffmpeg-static after install. Try: cd ' + XEN_HOME + ' && npm install puppeteer ffmpeg-static');
  return deps;
}

// ------------------------------------------------------------------ main
const input = path.resolve(args._[0]);
if (!fs.existsSync(input)) { console.error(`[xen] File not found: ${input}`); process.exit(1); }
const { puppeteer, ffmpegPath } = loadDeps();

const transparent = !!args.transparent;
const format = String(args.format || (transparent ? 'mov' : 'mp4')).toLowerCase();
const stillsMode = args.stills !== undefined;
const sheetMode = args.sheet !== undefined;
const base = input.replace(/\.html?$/i, '');

const query = '?xen-render=1' + (transparent ? '&xen-transparent=1' : '');
const url = pathToFileURL(input).href + query;

let launchOpts = null;
const browsers = [];
const browser = await launchBrowser();
browsers.push(browser);
async function extraBrowser() { const b = await puppeteer.launch(launchOpts); browsers.push(b); return b; }

function systemBrowsers() {
  const env = process.env;
  if (process.platform === 'win32') {
    const roots = [env['PROGRAMFILES'], env['PROGRAMFILES(X86)'], env['LOCALAPPDATA']].filter(Boolean);
    return roots.flatMap((r) => [
      path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(r, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    ]);
  }
  if (process.platform === 'darwin') {
    return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'];
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge'];
}

async function launchBrowser() {
  const opts = {
    headless: true,
    args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars',
      '--disable-web-security', '--font-render-hinting=none', '--force-color-profile=srgb', '--mute-audio',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    protocolTimeout: 120000,
  };
  const explicit = args.chrome || process.env.XEN_CHROME;
  if (explicit) { launchOpts = { ...opts, executablePath: explicit }; return puppeteer.launch(launchOpts); }
  try { const b = await puppeteer.launch(opts); launchOpts = opts; return b; } catch (e) {
    if (!/Could not find|Failed to launch/i.test(String(e.message))) throw e;
  }
  for (const exe of systemBrowsers()) {
    if (!fs.existsSync(exe)) continue;
    try { const b = await puppeteer.launch({ ...opts, executablePath: exe }); launchOpts = { ...opts, executablePath: exe }; console.log(`[xen] Using ${exe}`); return b; } catch { /* try next */ }
  }
  console.log('[xen] No Chrome found. Downloading chrome-headless-shell (one time)...');
  execSync('npx --yes puppeteer browsers install chrome-headless-shell', { cwd: XEN_HOME, stdio: 'inherit' });
  launchOpts = { ...opts, headless: 'shell' };
  return puppeteer.launch(launchOpts);
}

let exitCode = 0;
try {
  await run();
} catch (e) {
  console.error('[xen] Error:', e.message || e);
  exitCode = 1;
} finally {
  await Promise.all(browsers.map((b) => b.close().catch(() => {})));
}
process.exit(exitCode);

async function openPage(size, b = browser) {
  const page = await b.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[page ${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`));
  page.on('requestfailed', (r) => console.log(`[page] failed to load ${r.url()} (${r.failure()?.errorText})`));
  if (size) await page.setViewport({ width: size.width, height: size.height, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  const hasXen = await page.waitForFunction(() => window.__xen && window.__xen.isReady, { timeout: 90000 }).then(() => true).catch(() => false);
  if (!hasXen) throw new Error('xen.js did not become ready. Is <script src="xen.js"></script> included and loading? Check [page] errors above.');
  return page;
}

async function capture(page, t, type = 'jpeg') {
  await page.evaluate((tt) => window.__xen.seek(tt), t);
  return page.screenshot({
    type: transparent ? 'png' : type,
    quality: !transparent && type === 'jpeg' ? 95 : undefined,
    omitBackground: transparent,
    optimizeForSpeed: true,
    captureBeyondViewport: false,
  });
}

async function run() {
  // First page: read config, then fix the viewport to the composition size.
  const probe = await openPage(null);
  const cfg = await probe.evaluate(() => window.__xen.config);
  const width = +(args.width || cfg.width);
  const height = +(args.height || cfg.height);
  const fps = +(args.fps || cfg.fps);
  const duration = +(args.duration || cfg.duration);
  const from = +(args.from || 0);
  const to = Math.min(+(args.to || duration), duration);
  await probe.setViewport({ width, height, deviceScaleFactor: 1 });
  await probe.evaluate(() => window.__xen.seek(0));
  console.log(`[xen] ${path.basename(input)}: ${width}x${height} @ ${fps}fps, ${duration}s`);

  // ---- stills / contact sheet
  if (stillsMode || sheetMode) {
    let times;
    if (stillsMode) times = String(args.stills).split(',').map(Number).filter((n) => !isNaN(n));
    else {
      const n = Math.max(1, parseInt(args.sheet, 10) || 8);
      times = Array.from({ length: n }, (_, i) => +(from + ((to - from) * (i + 0.5)) / n).toFixed(2));
    }
    const dir = args.out && stillsMode ? path.resolve(args.out) : base + (sheetMode ? '-sheet-frames' : '-stills');
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (let i = 0; i < times.length; i++) {
      const buf = await capture(probe, times[i], 'png');
      const f = path.join(dir, sheetMode ? `f${String(i).padStart(3, '0')}.png` : `still-${times[i].toFixed(2)}s.png`);
      fs.writeFileSync(f, buf);
      files.push(f);
    }
    if (stillsMode) {
      files.forEach((f, i) => console.log(`[xen] ${times[i]}s -> ${f}`));
      return;
    }
    const cols = Math.min(times.length, height > width ? 6 : 4);
    const rows = Math.ceil(times.length / cols);
    const tileW = height > width ? 270 : 480;
    const sheet = args.out ? path.resolve(args.out) : base + '-sheet.png';
    await ffmpeg(['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, 'f%03d.png'),
      '-vf', `scale=${tileW}:-2,pad=iw+8:ih+8:4:4:color=0x111111,tile=${cols}x${rows}:color=0x111111`, '-frames:v', '1', sheet]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`[xen] Contact sheet (${times.length} frames, left->right, top->bottom): ${sheet}`);
    console.log(`[xen] Frame times: ${times.map((t) => t + 's').join(', ')}`);
    return;
  }

  // ---- full render
  const total = Math.max(1, Math.round((to - from) * fps));
  const ext = { mp4: 'mp4', webm: 'webm', mov: 'mov', gif: 'gif' }[format];
  if (!ext) throw new Error(`Unknown --format ${format}`);
  const outFile = path.resolve(args.out || `${base}.${ext}`);

  // Audio
  let audio = null;
  if (!args['no-audio'] && format !== 'gif') {
    if (args.audio) audio = { path: path.resolve(args.audio), start: 0, volume: 1 };
    else {
      const a = await probe.evaluate(() => {
        const el = document.querySelector('audio[data-xen]');
        if (!el) return null;
        const src = el.currentSrc || el.src || el.querySelector('source')?.src;
        return { src, start: parseFloat(el.dataset.start || 0), volume: el.dataset.volume != null ? parseFloat(el.dataset.volume) : 1 };
      });
      if (a && a.src) {
        if (a.src.startsWith('file:')) audio = { path: fileURLToPath(a.src), start: a.start, volume: a.volume };
        else audio = { path: a.src, start: a.start, volume: a.volume };
      }
    }
  }

  const clipLen = (to - from);
  const ffArgs = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  if (audio) {
    const offset = audio.start - from;
    if (offset > 0) ffArgs.push('-itsoffset', String(offset));
    else if (offset < 0) ffArgs.push('-ss', String(-offset));
    ffArgs.push('-i', audio.path);
  }
  const even = 'pad=ceil(iw/2)*2:ceil(ih/2)*2';
  const afilter = audio ? ['-af', `volume=${audio.volume},afade=t=out:st=${Math.max(0, clipLen - 0.8).toFixed(2)}:d=0.8`, '-t', String(clipLen)] : [];
  const maps = audio ? ['-map', '0:v:0', '-map', '1:a:0'] : [];
  if (format === 'mp4') {
    ffArgs.push(...maps, '-vf', even, '-c:v', 'libx264', '-preset', 'medium', '-crf', String(args.crf || 18), '-pix_fmt', 'yuv420p', '-r', String(fps));
    if (audio) ffArgs.push('-c:a', 'aac', '-b:a', '192k', ...afilter);
    ffArgs.push('-movflags', '+faststart', outFile);
  } else if (format === 'webm') {
    ffArgs.push(...maps, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(args.crf || 30), '-row-mt', '1', '-pix_fmt', transparent ? 'yuva420p' : 'yuv420p');
    if (transparent) ffArgs.push('-auto-alt-ref', '0');
    if (audio) ffArgs.push('-c:a', 'libopus', '-b:a', '160k', ...afilter);
    ffArgs.push(outFile);
  } else if (format === 'mov') {
    ffArgs.push(...maps, '-c:v', 'prores_ks', '-profile:v', transparent ? '4444' : '3', '-pix_fmt', transparent ? 'yuva444p10le' : 'yuv422p10le', '-vendor', 'apl0');
    if (audio) ffArgs.push('-c:a', 'pcm_s16le', ...afilter);
    ffArgs.push(outFile);
  } else if (format === 'gif') {
    const gw = Math.min(width, +(args['gif-width'] || 720));
    ffArgs.push('-vf', `fps=${Math.min(fps, 20)},scale=${gw}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, outFile);
  }

  const ff = spawn(ffmpegPath, ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}`))));
  });
  ff.stdin.on('error', () => {});

  // Workers
  const auto = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));
  const nWorkers = Math.max(1, Math.min(+(args.workers || auto), total));
  const pages = [probe];
  for (let i = 1; i < nWorkers; i++) pages.push(await openPage({ width, height }, await extraBrowser()));

  const results = new Map();
  const waiters = new Map();
  let next = 0;
  let written = 0;
  const WINDOW = nWorkers * 6;
  let windowWaiters = [];
  const started = Date.now();

  const deliver = (i, buf) => {
    results.set(i, buf);
    const w = waiters.get(i);
    if (w) { waiters.delete(i); w(); }
  };
  async function worker(page) {
    while (true) {
      const i = next++;
      if (i >= total) return;
      while (i - written > WINDOW) await new Promise((r) => windowWaiters.push(r));
      deliver(i, await capture(page, from + i / fps));
    }
  }
  async function writer() {
    let lastPct = -1;
    for (let i = 0; i < total; i++) {
      if (!results.has(i)) await new Promise((r) => waiters.set(i, r));
      const buf = results.get(i);
      results.delete(i);
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      written = i + 1;
      const ws = windowWaiters; windowWaiters = []; ws.forEach((r) => r());
      const pct = Math.floor((written / total) * 10);
      if (pct !== lastPct) {
        lastPct = pct;
        const el = (Date.now() - started) / 1000;
        process.stdout.write(`[xen] ${written}/${total} frames (${pct * 10}%) ${el.toFixed(1)}s\n`);
      }
    }
    ff.stdin.end();
  }

  console.log(`[xen] Rendering ${total} frames with ${nWorkers} worker(s) -> ${outFile}${audio ? ' (with audio)' : ''}`);
  await Promise.all([writer(), ...pages.map(worker)]);
  await ffDone;
  const size = fs.statSync(outFile).size;
  console.log(`[xen] Done in ${((Date.now() - started) / 1000).toFixed(1)}s: ${outFile} (${(size / 1048576).toFixed(2)} MB)`);
}

function ffmpeg(a) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, a, { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('error', reject);
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error('ffmpeg exited with code ' + c))));
  });
}
