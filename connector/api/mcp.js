// Xeneratorh remote MCP server (Claude connector).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createMcpHandler } from 'mcp-handler';
import { waitUntil } from '@vercel/functions';
import { z } from 'zod';
import { preview, renderVideo, UserError, LIMITS, isPublicUrl } from '../lib/render.js';
import { putFile, listPrefix, readText } from '../lib/store.js';

const VERSION = '1.0.0';
const DAILY_LIMIT = +(process.env.XEN_DAILY_LIMIT || 100);
const CONTENT = new URL('../content/', import.meta.url);
const read = (p) => fs.readFileSync(fileURLToPath(new URL(p, CONTENT)), 'utf8');
const TEMPLATES = ['reel', 'explainer', 'logo', 'chart', 'blank'];
const GUIDES = { start: 'guide.md', runtime: 'runtime-api.md', design: 'design.md', recipes: 'recipes.md' };
const MIME = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', gif: 'image/gif' };

const text = (s) => ({ content: [{ type: 'text', text: s }] });
const fail = (s) => ({ content: [{ type: 'text', text: s }], isError: true });
const today = () => new Date().toISOString().slice(0, 10);
const newId = () => Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
const idTime = (id) => parseInt(id.slice(0, id.length - 12), 36);
const slug = (s) => (s || 'video').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 48) || 'video';

const INSTRUCTIONS = `Xeneratorh turns HTML/CSS/JS animations into real video files (MP4, WebM, MOV with alpha, GIF): vertical reels for TikTok/Reels/Shorts, 16:9 explainers and intros, logo reveals, lower thirds, kinetic typography and animated charts.
Always call get_guide (topic "start") before writing the first composition in a conversation, then get_template for the closest template. Check the result with preview_frames before render_video, then poll get_render_status until done and share the download link.`;

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      'get_guide',
      {
        title: 'Get Xeneratorh guide',
        description: 'Returns how to write a Xeneratorh video composition. topic "start" (read this first: workflow, limits, skeleton, rules), "runtime" (full xen.js API: scenes, motion classes, onFrame helpers, media, GSAP), "design" (formats, safe zones, typography, color, pacing, checklist) or "recipes" (captions synced to voiceover, typewriter, lower thirds, logo sting, Ken Burns, counters, line/donut charts, transitions, confetti, before/after).',
        inputSchema: z.object({
          topic: z.enum(['start', 'runtime', 'design', 'recipes']).default('start').describe('Which guide to read.'),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ topic }) => text(read(GUIDES[topic || 'start'])),
    );

    server.registerTool(
      'get_template',
      {
        title: 'Get video template',
        description: 'Returns the full HTML of a working Xeneratorh template to adapt: "reel" (1080×1920 kinetic typography, highlight wipe, counter, CTA), "explainer" (1920×1080 title card, 3 step cards with SVG line-draw icons, outro), "logo" (1080×1080 logo reveal, alpha-ready, 60 fps), "chart" (1920×1080 animated bar chart driven by a data array) or "blank".',
        inputSchema: z.object({
          name: z.enum(TEMPLATES).describe('Template name.'),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ name }) => text(read(`templates/${name}.html`)),
    );

    server.registerTool(
      'preview_frames',
      {
        title: 'Preview video frames',
        description: `Renders key frames of a composition and returns them as one contact-sheet image (left→right, top→bottom), plus page errors and failed asset loads. Use it to check layout, text fit, safe zones and timing before render_video. Give explicit "times" (seconds) to inspect exact moments, or "count" evenly spaced frames (max ${LIMITS.maxSheetFrames}). detail "high" gives bigger tiles.`,
        inputSchema: z.object({
          html: z.string().describe('The complete HTML composition (with <meta name="xen" …>).'),
          times: z.array(z.number().min(0)).max(LIMITS.maxSheetFrames).optional().describe('Exact seconds to capture.'),
          count: z.number().int().min(1).max(LIMITS.maxSheetFrames).default(8).describe('Number of evenly spaced frames when times is omitted.'),
          detail: z.enum(['normal', 'high']).default('normal'),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      },
      async ({ html, times, count, detail }) => {
        try {
          const r = await preview(html, { times, count, detail });
          const info = [
            `Composition: ${r.config.width}×${r.config.height} @ ${r.config.fps} fps, ${r.config.duration}s.`,
            `Frames at: ${r.times.map((t) => t + 's').join(', ')}.`,
            r.logs.length ? `Page logs:\n- ${r.logs.join('\n- ')}` : 'No page errors.',
          ].join('\n');
          return { content: [{ type: 'image', data: r.image.toString('base64'), mimeType: 'image/jpeg' }, { type: 'text', text: info }] };
        } catch (e) {
          return fail(e instanceof UserError ? e.message : `Preview failed: ${e.message}`);
        }
      },
    );

    server.registerTool(
      'render_video',
      {
        title: 'Render video',
        description: `Starts rendering a composition to a video file in the cloud and returns a job_id immediately. Then call get_render_status until status is "done" to get the download link. Limits: max 1920×1080 / 1080×1920, ${LIMITS.maxDuration}s, ${LIMITS.maxFps} fps, ${LIMITS.maxFrames} frames. Assets must be public https URLs. Links expire after 7 days.`,
        inputSchema: z.object({
          html: z.string().describe('The complete HTML composition (with <meta name="xen" …>).'),
          format: z.enum(['mp4', 'webm', 'mov', 'gif']).default('mp4').describe('mp4 (H.264) for social/YouTube; webm (VP9) for web; mov (ProRes) for editors — use transparent:true for alpha; gif for previews.'),
          transparent: z.boolean().default(false).describe('Transparent background (hides [data-bg] elements). Use with mov or webm.'),
          audio_url: z.string().url().optional().describe('Public https URL of an audio track (mp3/wav/m4a). Overrides <audio data-xen>.'),
          title: z.string().max(80).optional().describe('Short title used for the file name.'),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
      },
      async ({ html, format, transparent, audio_url, title }) => {
        if (!/<meta[^>]+name=["']xen["']/i.test(html || '')) return fail('Missing <meta name="xen" …>. Call get_guide first.');
        if (audio_url && !(await isPublicUrl(audio_url))) return fail('audio_url must be a public https URL.');
        const used = (await listPrefix(`daily/${today()}/`, DAILY_LIMIT + 1)).length;
        if (used >= DAILY_LIMIT) {
          return fail(`The free daily render quota (${DAILY_LIMIT} videos for all users) is used up. It resets at 00:00 UTC. Offer the user the HTML: they can render it locally with the open-source skill at https://github.com/ciroland/xeneratorh.`);
        }
        const id = newId();
        await putFile(`daily/${today()}/${id}`, '1', 'text/plain');
        const name = slug(title);
        const job = renderVideo(html, { format, transparent, audioUrl: audio_url })
          .then((r) => putFile(`jobs/${id}/${name}.${r.ext}`, r.buffer, MIME[r.ext]).then(() =>
            putFile(`jobs/${id}/log.txt`, `frames=${r.frames} seconds=${r.seconds.toFixed(1)}\n${r.logs.join('\n')}`, 'text/plain')))
          .catch((e) => putFile(`jobs/${id}/error.txt`, e instanceof UserError ? e.message : `Render failed: ${e.message}`, 'text/plain'))
          .catch((e) => console.error('[xen] could not store job result', e));
        waitUntil(job);
        const m = html.match(/<meta[^>]+name=["']xen["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
        const g = (k, d) => +(m.match(new RegExp(k + '\\s*=\\s*([\\d.]+)'))?.[1] || d);
        const frames = Math.round(g('duration', 5) * g('fps', 30));
        const eta = Math.round(15 + frames / (format === "mov" ? 1.6 : 2.2));
        return text(`Render started.\njob_id: ${id}\nstatus: rendering\nestimated_seconds: ${eta}\nCall get_render_status with this job_id in about ${Math.min(30, Math.max(10, Math.round(eta / 3)))} seconds.`);
      },
    );

    server.registerTool(
      'get_render_status',
      {
        title: 'Get render status',
        description: 'Checks a render started with render_video. Returns status "rendering", "done" (with download_url) or "failed" (with the reason — fix the composition and render again).',
        inputSchema: z.object({ job_id: z.string().regex(/^[a-z0-9]{8,40}$/).describe('The job_id returned by render_video.') }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ job_id }) => {
        const blobs = await listPrefix(`jobs/${job_id}/`);
        const err = blobs.find((b) => b.pathname.endsWith('/error.txt'));
        if (err) return text(`status: failed\nreason: ${await readText(err)}`);
        const video = blobs.find((b) => /\.(mp4|webm|mov|gif)$/.test(b.pathname));
        if (video) {
          const log = blobs.find((b) => b.pathname.endsWith('/log.txt'));
          const logText = log ? await readText(log) : '';
          return text(`status: done\ndownload_url: ${video.url}\nsize_mb: ${(video.size / 1048576).toFixed(2)}\nexpires: 7 days after rendering\n${logText ? 'render_log: ' + logText.split('\n').slice(0, 6).join(' | ') : ''}`);
        }
        const started = idTime(job_id);
        const elapsed = isFinite(started) ? Math.round((Date.now() - started) / 1000) : null;
        if (elapsed == null || elapsed > 360) return text('status: failed\nreason: The job was not found or did not finish (it may have exceeded the time limit). Shorten the video or lower fps and render again.');
        return text(`status: rendering\nelapsed_seconds: ${elapsed}\nCheck again in 10–15 seconds.`);
      },
    );
  },
  {
    serverInfo: { name: 'xeneratorh', version: VERSION },
    instructions: INSTRUCTIONS,
  },
);

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
