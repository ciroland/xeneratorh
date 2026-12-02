// Local dev server: serves /mcp (and /api/mcp) plus the static pages. `npm run dev`
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mcp = await import('../api/mcp.js');
const PORT = +(process.env.PORT || 3939);

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/mcp' || url.pathname === '/api/mcp') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const fn = mcp[req.method] || mcp.POST;
    const response = await fn(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) for await (const c of response.body) res.write(c);
    return res.end();
  }
  const file = path.join(root, 'public', url.pathname === '/' ? 'index.html' : url.pathname === '/privacy' ? 'privacy.html' : url.pathname);
  if (file.startsWith(path.join(root, 'public')) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    return fs.createReadStream(file).pipe(res);
  }
  res.writeHead(404).end('Not found');
}).listen(PORT, () => console.log(`Xeneratorh connector dev server: http://localhost:${PORT}/mcp`));
