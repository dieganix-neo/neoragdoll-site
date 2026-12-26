// The graph of a finished test: speed so far, raw speed of each second, and where the mistakes were.
const NS = 'http://www.w3.org/2000/svg';
function el(parent, tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return parent.appendChild(e);
}

export function drawChart(box, samples) {
  box.innerHTML = '<div class="legend"><span><i></i>wpm</span><span><i class="l-raw"></i>raw</span><span><i class="l-err">×</i>mistakes</span></div>';
  const W = Math.max(240, box.clientWidth), H = 224, left = 48, right = 12, top = 12, bottom = 32;
  const svg = el(box, 'svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': `Speed over the test, ending at ${Math.round(samples.at(-1).wpm)} words per minute` });
  const first = samples[0].at, last = samples.at(-1).at;
  const peak = Math.max(20, ...samples.map(s => Math.max(s.wpm, s.raw)));
  const step = [10, 20, 25, 50, 100, 200, 500].find(n => peak / n <= 4) || 1000;
  const max = Math.ceil(peak / step) * step;
  const x = t => last === first ? (left + W - right) / 2 : left + (t - first) / (last - first) * (W - left - right);
  const y = v => top + (1 - v / max) * (H - top - bottom);

  for (let v = 0; v <= max; v += step) {
    el(svg, 'line', { x1: left, x2: W - right, y1: y(v), y2: y(v), stroke: 'var(--sub)', 'stroke-opacity': .25, 'shape-rendering': 'crispEdges' });
    el(svg, 'text', { x: left - 10, y: Math.round(y(v)) + 6, 'text-anchor': 'end' }, v);
  }
  const every = [1, 2, 5, 10, 15, 20, 30, 60].find(n => last / n <= W / 60) || Math.ceil(last / 6);
  for (const s of samples) if (Number.isInteger(s.at) && (s.at === 1 || s.at % every === 0) && !(s.at === 1 && every > 5)) el(svg, 'text', { x: x(s.at), y: H - 8, 'text-anchor': 'middle' }, s.at);

  const path = key => samples.map((s, i) => `${i ? 'L' : 'M'}${x(s.at).toFixed(1)} ${y(s[key]).toFixed(1)}`).join('');
  const line = { fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  el(svg, 'path', { ...line, d: path('raw'), stroke: 'var(--sub)' });
  el(svg, 'path', { ...line, d: path('wpm'), stroke: 'var(--main)' });
  if (samples.length === 1) el(svg, 'circle', { cx: x(first), cy: y(samples[0].wpm), r: 4, fill: 'var(--main)' });
  for (const s of samples) if (s.errors) {
    const cx = x(s.at), cy = y(s.raw);
    el(svg, 'path', { d: `M${cx - 4} ${cy - 4}l8 8m0-8l-8 8`, stroke: 'var(--error)', 'stroke-width': 2 });
  }

  const guide = el(svg, 'line', { y1: top, y2: H - bottom, stroke: 'var(--text)', 'stroke-opacity': .5, visibility: 'hidden' });
  const dot = el(svg, 'circle', { r: 4, fill: 'var(--main)', stroke: 'var(--bg)', 'stroke-width': 2, visibility: 'hidden' });
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  box.append(tip);
  const show = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
    const s = samples.reduce((a, b) => Math.abs(x(b.at) - px) < Math.abs(x(a.at) - px) ? b : a);
    guide.setAttribute('x1', x(s.at)); guide.setAttribute('x2', x(s.at));
    dot.setAttribute('cx', x(s.at)); dot.setAttribute('cy', y(s.wpm));
    guide.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.replaceChildren(...[`${Math.round(s.at * 10) / 10}s`, `wpm ${Math.round(s.wpm)}`, `raw ${Math.round(s.raw)}`, `mistakes ${s.errors}`].map(t => Object.assign(document.createElement('div'), { textContent: t })));
    const cx = x(s.at) * r.width / W;
    tip.style.left = `${cx + 12 + tip.offsetWidth > r.width ? cx - 12 - tip.offsetWidth : cx + 12}px`;
  };
  const hide = () => { tip.hidden = true; guide.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
}
