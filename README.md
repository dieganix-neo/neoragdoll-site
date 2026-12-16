# neoragdoll.co.uk

Static site plus Cloudflare Pages Functions, hosted on Cloudflare Pages.

- `index.html`, `tools.html` and the `.js` files are the site.
- `functions/api/videos/[[path]].js` handles "Share a video" uploads and playback.
- `functions/v/[id].js` is the watch page for a shared video.
- Videos are stored in Workers KV (binding name `VIDEOS`) and are deleted automatically 7 days after upload. Max 200 MB each.

Cloudflare Pages settings: no build command, output directory `/`.
