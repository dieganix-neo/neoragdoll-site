// Gives the page the same window.chrome.webview it has on Windows, and edges to resize the window with.
(() => {
  const listeners = [];
  window.neoMac = true;
  window.chrome = { webview: { postMessage: text => webkit.messageHandlers.neo.postMessage(text), addEventListener: (_, f) => listeners.push(f) } };
  window.neoReceive = data => { for (const f of listeners) f({ data }); };
  window.neoEdges = () => addEventListener('DOMContentLoaded', () => {
    if (document.querySelector('.edge')) return;          // this page has its own
    const place = { 10: 'left:0;top:0;bottom:0;width:4px;cursor:ew-resize', 11: 'right:0;top:0;bottom:0;width:4px;cursor:ew-resize', 12: 'left:0;right:0;top:0;height:4px;cursor:ns-resize', 15: 'left:0;right:0;bottom:0;height:4px;cursor:ns-resize', 16: 'left:0;bottom:0;width:12px;height:12px;cursor:nesw-resize', 17: 'right:0;bottom:0;width:12px;height:12px;cursor:nwse-resize' };
    for (const [at, style] of Object.entries(place)) {
      const edge = document.createElement('i'); edge.style.cssText = 'position:fixed;z-index:50;' + style;
      edge.addEventListener('pointerdown', e => { if (e.button === 0) { e.stopPropagation(); window.chrome.webview.postMessage('drag|' + at); } });
      document.body.append(edge);
    }
  });
})();
