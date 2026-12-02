// Headless rendering of xen.js compositions: contact sheets (sync) and full videos.
import fs from 'node:fs/promises';
import fss from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL, fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';

const CONTENT = fileURLToPath(new URL('../content/', import.meta.url));
const XEN_JS = fss.readFileSync(path.join(CONTENT, 'xen.js'), 'utf8');

export const LIMITS = {
  maxHtmlBytes: 1_500_000,
  maxDuration: 30,       // seconds
  maxFps: 60,
  maxFrames: 540,        // ~0.47 s per 1080p frame on a 1-vCPU function
  maxSide: 1920,
  maxPixels: 1920 * 1080,
  maxSheetFrames: 12,
};

// ------------------------------------------------------------------ errors
export class UserError extends Error {}

// ------------------------------------------------------------------ network guard
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') ||
    (v.startsWith('::ffff:') && isPrivateIp(v.slice(7)));
}
const hostCache = new Map();
export async function isPublicUrl(u) {
  let url;
  try { url = new URL(u); } catch { return false; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) return false;
  if (net.isIP(host)) return !isPrivateIp(host);
  if (hostCache.has(host)) return hostCache.get(host);
  let ok = false;
  try {
    const addrs = await dns.lookup(host, { all: true });
    ok = addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address));
  } catch { ok = false; }
  hostCache.set(host, ok);
  return ok;
}

// ------------------------------------------------------------------ browser
const CHROME_ARGS = ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars',
  '--font-render-hinting=none', '--force-color-profile=srgb', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];

function localChrome() {
  const env = process.env;
  const c = process.platform === 'win32'
    ? [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((r) => [
      path.join(r, 'Google/Chrome/Application/chrome.exe'), path.join(r, 'Microsoft/Edge/Application/msedge.exe')])
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return env.XEN_CHROME || c.find((p) => fss.existsSync(p));
}

async function launch() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import('@sparticuz/chromium')).default;
    return puppeteer.launch({
      args: [...chromium.args, ...CHROME_ARGS],
      executablePath: await chromium.executablePath(),
      headless: 'shell',
      defaultViewport: null,
      protocolTimeout: 120000,
    });
  }
  const exe = localChrome();
  if (!exe) throw new Error('No local Chrome found (set XEN_CHROME).');
  return puppeteer.launch({ executablePath: exe, headless: true, args: CHROME_ARGS, protocolTimeout: 120000 });
}

// One render at a time per instance (Chrome is heavy; Fluid compute may share instances).
let chain = Promise.resolve();
function exclusive(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

// ------------------------------------------------------------------ project setup
function prepareHtml(html) {
  if (typeof html !== 'string' || !html.trim()) throw new UserError('html is empty.');
  if (Buffer.byteLength(html) > LIMITS.maxHtmlBytes) throw new UserError(`html is larger than ${LIMITS.maxHtmlBytes} bytes. Use image URLs instead of inlining big base64 assets.`);
  if (!/<meta[^>]+name=["']xen["']/i.test(html)) throw new UserError('Missing <meta name="xen" content="width=…, height=…, fps=…, duration=…">. Call get_guide first.');
  if (!/<script[^>]+src=["'][^"']*xen\.js["']/i.test(html)) {
    html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, '<script src="xen.js"></script>\n</body>') : html + '\n<script src="xen.js"></script>';
  }
  return html.replace(/(<script[^>]+src=["'])[^"']*xen\.js(["'])/i, '$1xen.js$2');
}

async function makeProject(html) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xen-'));
  await fs.writeFile(path.join(dir, 'index.html'), prepareHtml(html));
  await fs.writeFile(path.join(dir, 'xen.js'), XEN_JS);
  return dir;
}

async function openPage(browser, dir, { transparent = false, logs }) {
  const page = await browser.newPage();
  const dirUrl = pathToFileURL(dir + path.sep).href;
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const u = req.url();
    try {
      if (u.startsWith('data:') || u.startsWith('blob:')) return req.continue();
      if (u.startsWith('file:')) return u.startsWith(dirUrl) ? req.continue() : req.abort('accessdenied');
      if (await isPublicUrl(u)) return req.continue();
      logs.push(`blocked request to ${u}`);
      return req.abort('accessdenied');
    } catch { /* request already handled */ }
  });
  page.on('console', (m) => { if (m.type() === 'error' && logs.length < 30) logs.push(`console error: ${m.text()}`); });
  page.on('pageerror', (e) => { if (logs.length < 30) logs.push(`page error: ${e.message}`); });
  page.on('requestfailed', (r) => { if (logs.length < 30 && !r.url().startsWith('data:')) logs.push(`failed to load ${r.url()} (${r.failure()?.errorText})`); });
  await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });
  const q = '?xen-render=1' + (transparent ? '&xen-transparent=1' : '');
  await page.goto(pathToFileURL(path.join(dir, 'index.html')).href + q, { waitUntil: 'load', timeout: 60000 });
  const ok = await page.waitForFunction(() => window.__xen && window.__xen.isReady, { timeout: 60000 }).then(() => true).catch(() => false);
  if (!ok) throw new UserError('The composition did not become ready (xen.js not loaded or a script error). ' + logs.slice(0, 5).join(' | '));
  const cfg = await page.evaluate(() => window.__xen.config);
  validateConfig(cfg);
  await page.setViewport({ width: cfg.width, height: cfg.height, deviceScaleFactor: 1 });
  await page.evaluate(() => window.__xen.seek(0));
  return { page, cfg };
}

function validateConfig(c) {
  const w = +c.width, h = +c.height, fps = +c.fps, d = +c.duration;
  if (!(w > 0 && h > 0 && fps > 0 && d > 0)) throw new UserError('Invalid <meta name="xen"> values.');
  if (w > LIMITS.maxSide || h > LIMITS.maxSide || w * h > LIMITS.maxPixels) throw new UserError(`Max size is 1920×1080 (or 1080×1920). Got ${w}×${h}.`);
  if (fps > LIMITS.maxFps) throw new UserError(`Max fps is ${LIMITS.maxFps}.`);
  if (d > LIMITS.maxDuration) throw new UserError(`Max duration is ${LIMITS.maxDuration}s on this free service. Got ${d}s.`);
  if (Math.round(d * fps) > LIMITS.maxFrames) throw new UserError(`Max ${LIMITS.maxFrames} frames (duration × fps). Lower fps to 30 or 24, or shorten the video.`);
}

async function shot(page, t, type = 'jpeg', transparent = false) {
  await page.evaluate((tt) => window.__xen.seek(tt), t);
  return page.screenshot({
    type: transparent ? 'png' : type,
    quality: !transparent && type === 'jpeg' ? 90 : undefined,
    omitBackground: transparent,
    optimizeForSpeed: true,
    captureBeyondViewport: false,
  });
}

async function ffmpeg(args, input) {
  const p = spawn(ffmpegPath, args, { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
  const done = new Promise((resolve, reject) => {
    p.on('error', reject);
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error('ffmpeg failed: ' + err.trim().split('\n').slice(-3).join(' ')))));
  });
  if (input) {
    try { await input(p); } catch (e) { done.catch(() => {}); throw e; }
  }
  await done;
}

// ------------------------------------------------------------------ preview
export function preview(html, { times, count = 8, detail = 'normal' } = {}) {
  return exclusive(async () => {
    const logs = [];
    const dir = await makeProject(html);
    const browser = await launch();
    try {
      const { page, cfg } = await openPage(browser, dir, { logs });
      const D = +cfg.duration;
      let ts = Array.isArray(times) && times.length ? times.map(Number).filter((n) => n >= 0 && n <= D)
        : Array.from({ length: Math.min(Math.max(1, count), LIMITS.maxSheetFrames) }, (_, i) => +((D * (i + 0.5)) / Math.min(Math.max(1, count), LIMITS.maxSheetFrames)).toFixed(2));
      ts = ts.slice(0, LIMITS.maxSheetFrames);
      if (!ts.length) throw new UserError(`No valid times (duration is ${D}s).`);
      for (let i = 0; i < ts.length; i++) await fs.writeFile(path.join(dir, `f${String(i).padStart(3, '0')}.png`), await shot(page, ts[i], 'png'));
      const vertical = cfg.height > cfg.width;
      const big = detail === 'high';
      const tileW = vertical ? (big ? 540 : 270) : (big ? 960 : 480);
      const cols = Math.min(ts.length, vertical ? (big ? 3 : 6) : (big ? 2 : 4));
      const rows = Math.ceil(ts.length / cols);
      const out = path.join(dir, 'sheet.jpg');
      await ffmpeg(['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, 'f%03d.png'),
        '-vf', `scale=${tileW}:-2,pad=iw+8:ih+8:4:4:color=0x111111,tile=${cols}x${rows}:color=0x111111`, '-frames:v', '1', '-q:v', '3', out]);
      return { image: await fs.readFile(out), times: ts, config: cfg, logs };
    } finally {
      await browser.close().catch(() => {});
      fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

// ------------------------------------------------------------------ full render
export function renderVideo(html, { format = 'mp4', transparent = false, audioUrl, deadlineMs = 280000 } = {}) {
  return exclusive(async () => {
    const started = Date.now();
    const logs = [];
    const dir = await makeProject(html);
    const browser = await launch();
    try {
      const { page, cfg } = await openPage(browser, dir, { transparent, logs });
      const fps = +cfg.fps, D = +cfg.duration;
      const total = Math.round(D * fps);
      const ext = { mp4: 'mp4', webm: 'webm', gif: 'gif', mov: 'mov' }[format];
      if (!ext) throw new UserError('format must be mp4, webm, mov or gif.');
      const out = path.join(dir, `out.${ext}`);

      // Audio: explicit URL, or <audio data-xen src="https://...">
      let audio = null;
      if (format !== 'gif') {
        let src = audioUrl, start = 0, volume = 1;
        if (!src) {
          const a = await page.evaluate(() => {
            const el = document.querySelector('audio[data-xen]');
            return el ? { src: el.currentSrc || el.src, start: parseFloat(el.dataset.start || 0), volume: el.dataset.volume != null ? parseFloat(el.dataset.volume) : 1 } : null;
          });
          if (a) ({ src, start, volume } = a);
        }
        if (src) {
          if (!(await isPublicUrl(src))) throw new UserError('Audio must be a public https URL.');
          audio = { src, start, volume };
        }
      }

      const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
      if (audio) {
        if (audio.start > 0) args.push('-itsoffset', String(audio.start));
        args.push('-i', audio.src);
      }
      const maps = audio ? ['-map', '0:v:0', '-map', '1:a:0'] : [];
      const af = audio ? ['-af', `volume=${audio.volume},afade=t=out:st=${Math.max(0, D - 0.8).toFixed(2)}:d=0.8`, '-t', String(D)] : [];
      if (format === 'mp4') args.push(...maps, '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', ...(audio ? ['-c:a', 'aac', '-b:a', '160k', ...af] : []), '-movflags', '+faststart', out);
      else if (format === 'webm') args.push(...maps, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-pix_fmt', transparent ? 'yuva420p' : 'yuv420p', ...(transparent ? ['-auto-alt-ref', '0'] : []), ...(audio ? ['-c:a', 'libopus', '-b:a', '128k', ...af] : []), out);
      else if (format === 'mov') args.push(...maps, '-c:v', 'prores_ks', '-profile:v', transparent ? '4444' : '3', '-pix_fmt', transparent ? 'yuva444p10le' : 'yuv422p10le', '-vendor', 'apl0', ...(audio ? ['-c:a', 'pcm_s16le', ...af] : []), out);
      else args.push('-vf', `fps=${Math.min(fps, 20)},scale=${Math.min(cfg.width, 720)}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, out);

      await ffmpeg(args, async (p) => {
        p.stdin.on('error', () => {});
        try {
          for (let i = 0; i < total; i++) {
            if (Date.now() - started > deadlineMs) throw new UserError(`Render took too long (${Math.round(deadlineMs / 1000)}s limit). Shorten the video, lower fps to 30 or simplify heavy effects (large blur/filters).`);
            const buf = await shot(page, i / fps, 'jpeg', transparent);
            if (!p.stdin.write(buf)) await once(p.stdin, 'drain');
          }
          p.stdin.end();
        } catch (e) {
          p.kill('SIGKILL');
          throw e;
        }
      });

      const buf = await fs.readFile(out);
      return { buffer: buf, ext, config: cfg, frames: total, seconds: (Date.now() - started) / 1000, logs };
    } finally {
      await browser.close().catch(() => {});
      fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
}
