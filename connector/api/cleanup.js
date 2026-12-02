// Daily cron: deletes rendered videos older than 7 days and old quota markers.
import { listPrefix, deleteBlobs } from '../lib/store.js';

const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const cutoff = Date.now() - MAX_AGE_MS;
  const old = [];
  for (const prefix of ['jobs/', 'daily/']) {
    const blobs = await listPrefix(prefix, 20000);
    for (const b of blobs) if (new Date(b.uploadedAt).getTime() < cutoff) old.push(b.url);
  }
  await deleteBlobs(old);
  return Response.json({ deleted: old.length });
}
