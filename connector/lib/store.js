// Storage for rendered videos and job state: Vercel Blob in production, local folder in dev.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { put, list, del } from '@vercel/blob';

const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL = path.join(os.tmpdir(), 'xen-local-blob');

export async function putFile(key, body, contentType) {
  if (useBlob) {
    const r = await put(key, body, { access: 'public', contentType, addRandomSuffix: false, allowOverwrite: true });
    return r.url;
  }
  const f = path.join(LOCAL, key);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, body);
  return pathToFileURL(f).href;
}

/** @returns {Promise<{pathname: string, url: string, size: number, uploadedAt: Date}[]>} */
export async function listPrefix(prefix, limit = 1000) {
  if (useBlob) {
    const out = [];
    let cursor;
    do {
      const r = await list({ prefix, limit: Math.min(1000, limit - out.length), cursor });
      out.push(...r.blobs);
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor && out.length < limit);
    return out;
  }
  const dir = path.join(LOCAL, prefix);
  const base = prefix.endsWith('/') ? dir : path.dirname(dir);
  const res = [];
  const walk = async (d) => {
    let ents = [];
    try { ents = await fs.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) await walk(full);
      else {
        const rel = path.relative(LOCAL, full).split(path.sep).join('/');
        if (!rel.startsWith(prefix)) continue;
        const st = await fs.stat(full);
        res.push({ pathname: rel, url: pathToFileURL(full).href, size: st.size, uploadedAt: st.mtime });
      }
    }
  };
  await walk(base);
  return res.slice(0, limit);
}

export async function readText(blob) {
  if (blob.url.startsWith('file:')) return fs.readFile(new URL(blob.url), 'utf8');
  const r = await fetch(blob.url + (blob.url.includes('?') ? '&' : '?') + 'n=' + Date.now(), { cache: 'no-store' });
  return r.text();
}

export async function deleteBlobs(urls) {
  if (!urls.length) return;
  if (useBlob) {
    for (let i = 0; i < urls.length; i += 500) await del(urls.slice(i, i + 500));
    return;
  }
  await Promise.all(urls.map((u) => fs.rm(new URL(u), { force: true })));
}
