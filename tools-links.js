// Gives every tool its own link: /tools/cool-letters and so on.
// Opening a tool updates the address bar, closing it goes back to /tools,
// the browser's Back and Forward buttons work, and each tool gets a
// "Copy link" button. Cool Letters links can carry your text (?text=...).
(() => {
  const tools = [
    { slug: 'cool-letters', button: 'letters-open', dialog: '#letters-dialog' },
    { slug: 'file-converter', button: 'convert', dialog: 'dialog[aria-labelledby="converter-title"]' },
    { slug: 'file-compressor', button: 'compress-open', dialog: '#compress-dialog' },
    { slug: 'background-remover', button: 'background-open', dialog: '#background-dialog' },
    { slug: 'share-a-video', button: 'video-open', dialog: '#video-dialog' },
    { slug: 'rocket-league', button: 'rank-open', dialog: '#rank' },
    { slug: 'unit-converter', button: 'units-open', dialog: '#units-dialog' },
    { slug: 'chess', button: 'chess-open', dialog: '#chess-dialog' },
    { slug: 'seed-map', button: 'seedmap-open', dialog: '#seedmap-dialog' },
    { slug: 'nether-calculator', button: 'nether-open', dialog: '#nether-dialog' },
    { slug: 'world-map', button: 'worldmap-open', dialog: '#worldmap-dialog' },
    { slug: 'xray-pack', button: 'xray-open', dialog: '#xray-dialog' },
    { slug: 'notes', button: 'notes-open', dialog: '#notes-dialog' },
    { slug: 'reaction-test', button: 'reaction-open', dialog: '#reaction-dialog' },
    { slug: 'cps-test', button: 'cps-open', dialog: '#cps-dialog' },
  ];
  // Apps for your computer have no page of their own. On Windows the button downloads them; anywhere else it
  // first shows which versions there are, and how a Mac opens them the first time.
  for (const b of document.querySelectorAll('[data-download]')) {
    if (neoApps.onWindows) { b.addEventListener('click', () => { location.href = b.dataset.download; }); continue; }
    b.title = 'Download';
    b.addEventListener('click', () => showApp(b.dataset.download.split('/').pop(), b.querySelector('b')?.textContent || b.textContent.trim()));
  }
  function showApp(slug, name) {
    const box = document.createElement('dialog'), steps = neoApps.steps(slug);
    box.id = 'app-dialog'; box.className = 'themed'; box.setAttribute('aria-label', name); box.dataset.c = 'cyan';
    box.innerHTML = `<div class="dialog-head"><form method="dialog"><button class="tool-back" aria-label="Back to All Apps"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button></form><h2></h2></div>
      <div class="panel"><p>${neoApps.about(slug)}</p>${neoApps.ways(slug).map(([to, words], i) => `<a class="go${i ? ' quiet' : ''}" href="${to}">${words}</a>`).join('')}</div>
      ${steps.length ? `<div class="panel" data-c="gold"><h3>First time on a Mac</h3><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol></div>` : ''}`;
    box.querySelector('h2').textContent = name;
    box.addEventListener('close', () => box.remove());
    document.body.append(box); box.showModal();
  }
  // These have their own sites.
  for (const b of document.querySelectorAll('[data-link]')) b.addEventListener('click', () => { location.href = b.dataset.link; });
  for (const t of tools) t.el = document.querySelector(t.dialog);
  const bySlug = slug => tools.find(t => t.slug === slug);
  const slugFromPath = () => (location.pathname.match(/^\/tools\/([a-z-]+)\/?$/) || [])[1] || null;
  let syncing = false;   // true while we open or close a dialog because of the address bar

  function linkFor(t) {
    const url = new URL(`/tools/${t.slug}`, location.origin);
    if (t.slug === 'cool-letters') {
      const text = document.getElementById('letters-input')?.value.trim();
      if (text) url.searchParams.set('text', text);
    }
    if (t.slug === 'chess' && ['review', 'trainer', 'puzzles'].includes(window.neoChess?.mode())) url.searchParams.set('mode', window.neoChess.mode());
    if (t.slug === 'unit-converter' && window.neoUnits) url.searchParams.set('q', window.neoUnits.query());
    if (t.slug === 'seed-map' && location.pathname.startsWith('/tools/seed-map')) url.search = location.search;
    if (t.slug === 'nether-calculator' && window.neoNether) url.search = window.neoNether.query();
    if (t.slug === 'xray-pack' && window.neoXray?.query()) url.search = `blocks=${window.neoXray.query()}`;
    if (t.slug === 'world-map' && window.neoWorldMap) return window.neoWorldMap.link();
    return url.href;
  }

  // In a window of NEO OS: tell the desktop when the tool is closed, and what a link to it is.
  const inOS = document.documentElement.classList.contains('in-os');
  if (inOS) window.neoToolLink = () => { const t = tools.find(t => t.el?.open); return t && linkFor(t); };

  for (const t of tools) {
    if (!t.el) continue;
    if (inOS) {
      t.el.addEventListener('cancel', e => e.preventDefault());
      t.el.addEventListener('close', () => { if (!syncing) dispatchEvent(new Event('neo-closed')); });
    }
    t.el.tabIndex = -1;
    // Opening a tool puts its address in the bar.
    new MutationObserver(() => {
      // The browser focuses the first button, the back arrow, and may ring it.
      if (t.el.open && document.activeElement?.classList.contains('tool-back')) t.el.focus({ preventScroll: true });
      if (syncing) return;
      if (t.el.open && slugFromPath() !== t.slug) history.pushState({ tool: t.slug }, '', `/tools/${t.slug}`);
    }).observe(t.el, { attributes: true, attributeFilter: ['open'] });
    // Closing it goes back to /tools.
    t.el.addEventListener('close', () => {
      if (syncing || slugFromPath() !== t.slug) return;
      if (history.state?.tool === t.slug && history.state?.pushed) history.back();
      else history.replaceState(null, '', '/tools');
    });
    // A "Copy link" button next to the close button.
    const head = t.el.querySelector('.dialog-head');
    const close = head?.querySelector('button');
    if (head && close) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'copy-link';
      b.setAttribute('aria-label', 'Copy a link to this app');
      b.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg><span>Copy link</span>';
      b.addEventListener('click', async () => {
        const label = b.querySelector('span');
        try {
          await navigator.clipboard.writeText(linkFor(t));
          label.textContent = 'Copied!';
        } catch {
          label.textContent = linkFor(t);
        }
        b.classList.add('done');
        clearTimeout(b._t);
        b._t = setTimeout(() => { label.textContent = 'Copy link'; b.classList.remove('done'); }, 1600);
      });
      head.append(b);
      // The close button becomes a back arrow at the start of the top bar.
      head.prepend(close.closest('form') || close);
      close.classList.add('tool-back');
      close.setAttribute('aria-label', 'Back to All Apps');
      close.innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
    }
  }

  function closeAll() {
    for (const t of tools) if (t.el?.open) t.el.close();
  }
  function openFromAddress(first) {
    const t = bySlug(slugFromPath());
    syncing = true;
    if (!t) closeAll();
    else if (!t.el?.open) {
      closeAll();
      if (t.slug === 'cool-letters') {
        const text = new URLSearchParams(location.search).get('text');
        const input = document.getElementById('letters-input');
        if (text && input) {
          input.value = text.slice(0, 300);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      if (t.slug === 'unit-converter') {
        const q = new URLSearchParams(location.search).get('q');
        if (q) window.neoUnits?.run(q.slice(0, 120));
      }
      if (t.slug === 'nether-calculator') window.neoNether?.run(new URLSearchParams(location.search));
      document.getElementById(t.button)?.click();
      if (first) history.replaceState({ tool: t.slug }, '', location.pathname + location.search);
    }
    syncing = false;
  }

  // Remember which history entries we pushed, so closing a tool can step back instead of piling up entries.
  const push = history.pushState.bind(history);
  history.pushState = (state, title, url) => push({ ...(state || {}), pushed: true }, title, url);

  addEventListener('popstate', () => openFromAddress(false));
  // Wait until every tool's script has loaded (some load as modules, after this one).
  const start = () => { if (slugFromPath()) openFromAddress(true); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
