// Watch page for a shared video: /v/<id>
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestGet({ params, env }) {
  const id = String(params.id || '');
  const meta = /^[a-z0-9]{12}$/.test(id) && env.VIDEOS ? await env.VIDEOS.get('meta:' + id, 'json') : null;
  const ok = meta && meta.complete;
  const until = ok ? new Date(meta.expiration * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const body = ok
    ? `<video src="/api/videos/${esc(id)}" controls playsinline preload="metadata"></video><p>This video is deleted on ${esc(until)}.</p>`
    : `<h1>Video not found</h1><p>It may have expired. Shared videos are deleted after 7 days.</p>`;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#000000"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><title>${ok ? 'Shared video' : 'Video not found'} | NEO</title>
<link rel="stylesheet" href="/font/neo-pixel.css?v=20261226030443"><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;gap:12px;background:#000;color:#ddd;font:16px/1.5 var(--font);padding:20px;text-align:center}video{max-width:100%;max-height:80svh;border-radius:14px;background:#111}a{color:red;font:24px/1.5 var(--font);text-decoration:none}h1{color:#fff;margin:0;font-size:32px}</style></head>
<body><div><a href="/">NEO</a></div><main>${body}</main></body></html>`, { status: ok ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
