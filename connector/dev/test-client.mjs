// Minimal MCP client over Streamable HTTP (2025 era) to exercise every tool.
//   node dev/test-client.mjs [url] [--render]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const URL_ = args.find((a) => a.startsWith('http')) || 'http://localhost:3939/mcp';
const doRender = args.includes('--render');
const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
fs.mkdirSync(outDir, { recursive: true });
let id = 0;

async function rpc(method, params) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
  const body = await r.text();
  if (!r.ok) throw new Error(`${method}: HTTP ${r.status} ${body.slice(0, 300)}`);
  const json = r.headers.get('content-type')?.includes('event-stream')
    ? JSON.parse(body.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).pop())
    : JSON.parse(body);
  if (json.error) throw new Error(`${method}: ${JSON.stringify(json.error)}`);
  return json.result;
}
const call = (name, a) => rpc('tools/call', { name, arguments: a });
const txt = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');

const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'xen-test', version: '0' } });
console.log('server:', init.serverInfo, '\ninstructions:', (init.instructions || '').slice(0, 80) + '…');
const tools = await rpc('tools/list', {});
for (const t of tools.tools) console.log(`tool ${t.name} — "${t.title}" ${JSON.stringify(t.annotations)}`);

const guide = await call('get_guide', { topic: 'start' });
console.log('get_guide chars:', txt(guide).length);
const tpl = txt(await call('get_template', { name: 'reel' }));
console.log('get_template chars:', tpl.length);

const t0 = Date.now();
const prev = await call('preview_frames', { html: tpl, count: 6 });
const img = prev.content.find((c) => c.type === 'image');
if (prev.isError || !img) throw new Error('preview failed: ' + txt(prev));
fs.writeFileSync(path.join(outDir, 'preview.jpg'), Buffer.from(img.data, 'base64'));
console.log(`preview_frames ok in ${((Date.now() - t0) / 1000).toFixed(1)}s:`, txt(prev).replace(/\n/g, ' | '));

const bad = await call('preview_frames', { html: '<html><body>no meta</body></html>' });
console.log('invalid html ->', bad.isError ? 'error OK:' : 'UNEXPECTED', txt(bad).slice(0, 90));

if (doRender) {
  const t1 = Date.now();
  const start = txt(await call('render_video', { html: tpl, format: 'mp4', title: 'Test reel' }));
  console.log(start.replace(/\n/g, ' | '));
  const job = start.match(/job_id: (\S+)/)[1];
  for (;;) {
    await new Promise((r) => setTimeout(r, 5000));
    const s = txt(await call('get_render_status', { job_id: job }));
    process.stdout.write(s.split('\n')[0] + ' ');
    if (!s.includes('status: rendering')) { console.log('\n' + s, `\n(total ${((Date.now() - t1) / 1000).toFixed(1)}s)`); break; }
  }
}
