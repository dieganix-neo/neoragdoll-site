// Video sharing backed by Cloudflare Workers KV (free plan, no card needed).
// Videos are stored as chunks and every key expires 7 days after the upload starts.
// Starting an upload needs the upload password (functions/_lib/upload-password.js); watching needs nothing.
// Needs a KV namespace bound as VIDEOS in the Pages project settings.
import { refuseUpload } from '../../_lib/upload-password.js';

const TTL = 7 * 24 * 60 * 60;            // 7 days, in seconds
const MAX_BYTES = 200 * 1024 * 1024;     // 200 MB per video
const MAX_CHUNK = 24 * 1024 * 1024;      // KV values can be up to 25 MiB
const TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const ID = /^[a-z0-9]{12}$/;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const fail = (error, status = 400) => json({ error }, status);
const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

export async function onRequest(context) {
  const { request, env, params } = context;
  const kv = env.VIDEOS;
  if (!kv) return fail('Video storage is not set up yet.', 500);
  const url = new URL(request.url);
  const [id, action] = params.path || [];
  const method = request.method;

  // Start an upload: POST /api/videos
  if (!id) {
    if (method !== 'POST') return fail('Not found', 404);
    const { type, password } = await request.json().catch(() => null) || {};
    const no = await refuseUpload(context, password);
    if (no) return fail(...no);
    if (!TYPES.includes(type)) return fail('Choose MP4, WebM or MOV.');
    const newId = randomId(), uploadId = randomId();
    const expiration = Math.floor(Date.now() / 1000) + TTL;
    await kv.put('meta:' + newId, JSON.stringify({ type, uploadId, expiration, complete: false }), { expiration });
    return json({ id: newId, uploadId });
  }

  if (!ID.test(id)) return fail('Not found', 404);
  const meta = await kv.get('meta:' + id, 'json');
  if (!meta) return fail('This video has expired or does not exist.', 404);

  // Watch: GET /api/videos/:id (supports Range requests so seeking works)
  if (!action && (method === 'GET' || method === 'HEAD')) {
    if (!meta.complete) return fail('Not found', 404);
    return serve(request, kv, id, meta);
  }

  // Everything below is part of an upload and needs the upload id.
  if (url.searchParams.get('uploadId') !== meta.uploadId) return fail('Upload not found', 404);
  if (meta.complete && action !== 'abort') return fail('Upload already finished.');
  const left = meta.expiration - Math.floor(Date.now() / 1000);
  if (left < 120) return fail('Upload took too long. Start again.');

  if (action === 'part' && method === 'PUT') {
    const part = Number(url.searchParams.get('part'));
    if (!Number.isInteger(part) || part < 1 || part > 1000) return fail('Bad part number.');
    const body = await request.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX_CHUNK) return fail('Video piece is too large.');
    if (part > 25) return fail('Videos can be up to 200 MB.'); // pieces are at least 8 MB
    await kv.put(`chunk:${id}:${part}`, body, { expiration: meta.expiration });
    return json({ part, size: body.byteLength });
  }

  if (action === 'complete' && method === 'POST') {
    const { parts } = await request.json().catch(() => ({}));
    if (!Array.isArray(parts) || !parts.length) return fail('No video data received.');
    const sizes = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p || p.part !== i + 1 || !(p.size > 0)) return fail('Upload is incomplete. Try again.');
      sizes.push(p.size);
    }
    const total = sizes.reduce((a, b) => a + b, 0);
    if (total > MAX_BYTES) {
      await removeAll(kv, id, parts.length);
      return fail('Videos can be up to 200 MB.');
    }
    await kv.put('meta:' + id, JSON.stringify({ ...meta, complete: true, sizes, total }), { expiration: meta.expiration });
    return json({ url: url.origin + '/v/' + id, expires: new Date(meta.expiration * 1000).toISOString() });
  }

  if (action === 'abort' && method === 'POST') {
    await removeAll(kv, id, 25);
    return json({ ok: true });
  }

  return fail('Not found', 404);
}

async function removeAll(kv, id, count) {
  await kv.delete('meta:' + id);
  const deletes = [];
  for (let i = 1; i <= Math.min(count, 25); i++) deletes.push(kv.delete(`chunk:${id}:${i}`));
  await Promise.all(deletes);
}

async function serve(request, kv, id, meta) {
  const { sizes, total, type } = meta;
  let start = 0, end = total - 1, status = 200;
  const range = request.headers.get('range');
  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (match && (match[1] || match[2])) {
    if (match[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), total - 1);
    } else {
      start = Math.max(0, total - Number(match[2]));
    }
    if (start > end || start >= total) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${total}` } });
    }
    status = 206;
  }
  const headers = {
    'content-type': type,
    'accept-ranges': 'bytes',
    'content-length': String(end - start + 1),
    'cache-control': 'private, max-age=3600',
  };
  if (status === 206) headers['content-range'] = `bytes ${start}-${end}/${total}`;
  if (request.method === 'HEAD') return new Response(null, { status, headers });

  // Work out which stored pieces cover the requested bytes.
  const pieces = [];
  let offset = 0;
  for (let i = 0; i < sizes.length; i++) {
    const from = offset, to = offset + sizes[i] - 1;
    if (to >= start && from <= end) pieces.push({ part: i + 1, sliceStart: Math.max(start, from) - from, sliceEnd: Math.min(end, to) - from + 1 });
    offset += sizes[i];
  }
  const { readable, writable } = new TransformStream();
  (async () => {
    const writer = writable.getWriter();
    try {
      for (const p of pieces) {
        const data = await kv.get(`chunk:${id}:${p.part}`, 'arrayBuffer');
        if (!data) throw new Error('missing piece');
        await writer.write(new Uint8Array(data, p.sliceStart, p.sliceEnd - p.sliceStart));
      }
      await writer.close();
    } catch (e) {
      await writer.abort(e);
    }
  })();
  return new Response(readable, { status, headers });
}
