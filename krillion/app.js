import { badge } from '/krillion/art.js?v=20261230022325';
import { makeScene, SCALE } from '/krillion/scene.js?v=20261230022325';
import { setSound, sounds, wake } from '/krillion/sound.js?v=20261230022325';
import { scene as controller } from '/gamepad.js?v=20261230022325';

const $ = id => document.getElementById(id), body = document.body;
const SECONDS = 25, PROMPTS = 7;
const TIERS = [
  { name: 'PLAIN SAILING', short: 'PLAIN', points: 10, colour: '#a9bdd6', says: ['Everyone and their nan said that.', 'First thing in your head. First in everyone’s.', 'Barely got your feet wet.'] },
  { name: 'SHOAL', short: 'SHOAL', points: 30, colour: '#4fe0ff', says: ['Swimming with the others.', 'Sensible. A bit too sensible.', 'You’ve got company down here.'] },
  { name: 'RARE', short: 'RARE', points: 60, colour: '#ff8a3d', says: ['Now that’s a proper answer.', 'Not many people get this far.', 'Nicely dug up.'] },
  { name: 'DEEP CUT', short: 'DEEP CUT', points: 85, colour: '#a987ff', says: ['Where did you pull that from?', 'It’s dark down here, and quiet.', 'Hardly anyone would say that.'] },
  { name: 'ONE IN A KRILLION', short: 'KRILLION', points: 100, colour: '#ffcf5c', says: ['As rare as it gets.', 'The krill are bowing to you.', 'Nobody says that. You did.'] },
];
const FACTS = [[90, 'swimming pool sharks: none'], [200, 'sunlight is running out'], [332, 'deepest scuba dive: 332m'], [450, 'red looks black from here'], [560, 'emperor penguins turn back'], [830, 'the Burj Khalifa would just fit'], [1000, 'THE MIDNIGHT ZONE'], [1280, 'leatherback turtles stop here'], [1500, 'most things here make their own light'], [1850, 'Grand Canyon: this deep'], [2250, 'sperm whales hold their breath to here'], [2990, 'the deepest a whale has gone: 2,992m'], [3400, 'it is 2°C, all year'], [3800, 'the Titanic lies here'], [4000, 'THE ABYSS'], [4400, 'sea cucumbers rule this floor'], [5000, 'the pressure of a car on your thumb'], [5550, 'half the planet looks like this'], [6000, 'THE TRENCHES'], [6500, 'only a few submarines come this far'], [6850, 'snailfish live here, somehow'], [7000, 'a perfect dive ends here']];
const ZONES = [[0, 'still on the boat'], [300, 'the sunny shallows'], [1000, 'the twilight zone'], [2000, 'the midnight zone'], [3000, 'the long dark'], [4000, 'the abyss'], [5000, 'the abyssal plain'], [6000, 'the trenches'], [7000, 'the very bottom']];
const zone = d => ZONES.findLast(z => d >= z[0])[1];
const metres = d => Math.round(d).toLocaleString('en-GB') + 'm';
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const pick = list => list[Math.floor(Math.random() * list.length)];

const saved = { best: 0, bestAt: 0, dives: 0, seen: [], sound: true };
try { Object.assign(saved, JSON.parse(localStorage.getItem('neo-krillion') || localStorage.getItem('neo-kriilion'))); } catch {}   // it was first spelt with two i's
const remember = () => { try { localStorage.setItem('neo-krillion', JSON.stringify(saved)); } catch {} };

// ---------- the sea and what hangs in it ----------
const scene = makeScene($('sea'));
let height = 0, width = 0, focus = 0;
const HOME = () => -(height * .24) / SCALE;          // the surface sits at 62% of the screen
let camera = 0, moving = null, cardDepth = 0, drop = null;
function measure() {
  const v = window.visualViewport;
  height = Math.round(v?.height || innerHeight); width = innerWidth;
  document.documentElement.style.setProperty('--screen', height + 'px');
  document.documentElement.style.setProperty('--top', Math.round(v?.offsetTop || 0) + 'px');
  body.classList.toggle('short', height < 560);
  focus = Math.round(height * .38);
  scene.resize(width, height, focus);
  if (body.classList.contains('home') && !moving) camera = HOME();
}
const place = (el, depth, extra = '') => { el.style.transform = `translateY(${(focus + (depth - camera) * SCALE).toFixed(1)}px)${extra}`; };
for (const [d, says] of FACTS) $('marks').insertAdjacentHTML('beforeend', `<span class="fact ${FACTS.findIndex(f => f[0] === d) % 2 ? 'r' : 'l'}" style="top:${d * SCALE}px">${says}</span>`);
$('marks').insertAdjacentHTML('beforeend', `<div id="ruler" style="height:${7100 * SCALE}px">${Array.from({ length: 71 }, (_, i) => `<span style="top:${i * 100 * SCALE}px">${i ? '-' : ''}${metres(i * 100)}</span>`).join('')}</div><span id="you" hidden>YOU</span>`);
$('lines').innerHTML = TIERS.map(t => `<div class="line" style="top:${t.points * 10 * SCALE}px;--c:${t.colour}"><span>${t.short} · ${t.points}</span></div>`).join('');
const lines = [...document.querySelectorAll('.line')];
const facts = [...document.querySelectorAll('.fact')];

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 30 && !moving && !drop) return;    // thirty a second is plenty when nothing is sinking
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (moving) {
    const f = Math.min(1, (now - moving.start) / moving.time);
    camera = moving.from + (moving.to - moving.from) * moving.ease(f);
    if (f === 1) { const done = moving.done; moving = null; done(); }
  }
  scene.depth = camera;
  if (drop) drop.step(now, dt);
  scene.draw(dt);
  place($('marks'), 0);
  if (!$('card').hidden) place($('card'), cardDepth);
}
const smooth = f => f < .5 ? 4 * f ** 3 : 1 - (-2 * f + 2) ** 3 / 2;
const moveTo = (to, time, ease = smooth) => new Promise(done => { moving = { from: camera, to, start: performance.now(), time: calm.matches ? 1 : time, ease, done }; });

// ---------- talking to the server ----------
async function ask(data) {
  for (let go = 0; ; go++) {
    try {
      const r = await fetch('/api/krillion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout?.(9000) });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error);
      return out;
    } catch (e) { if (go === 1) throw e; await wait(500); }
  }
}

// ---------- a dive ----------
let dive = null, nextDive = null, asking = null;
const fetchDive = () => ask({ action: 'dive', seen: saved.seen });
function hud(depth = dive.depth, score = dive.score) { $('depth').textContent = metres(depth); $('score').textContent = score; }
function steps() {
  $('steps').innerHTML = dive.prompts.map((_, i) => `<i class="${i < dive.at ? 'done' : i === dive.at ? 'now' : ''}" ${dive.log[i] ? `style="--c:${dive.log[i].tier == null ? '#35486e' : TIERS[dive.log[i].tier].colour}"` : ''}></i>`).join('');
  $('step-text').textContent = dive.at < PROMPTS ? `PROMPT ${dive.at + 1} OF ${PROMPTS}` : '';
}
// The keyboard on an iPad opens only while a tap is being handled, so the field takes the focus straight away.
const readyToType = () => { $('answer').value = ''; $('answer').readOnly = false; $('dock').classList.add('empty'); $('answer').focus({ preventScroll: true }); };

async function begin() {
  if (dive?.busy) return;
  wake(); readyToType();
  dive = { busy: true };
  const waiting = nextDive || fetchDive(); nextDive = null;
  let dealt;
  $('begin').textContent = '· · ·';
  try { dealt = await waiting; } catch { try { dealt = await fetchDive(); } catch { dive = null; $('begin').textContent = 'NO SIGNAL. TRY AGAIN'; $('answer').blur(); return; } }
  $('begin').textContent = '▼ BEGIN DESCENT ▼';
  sounds.start();
  dive = { busy: true, ...dealt, at: 0, depth: 0, score: 0, log: [] };
  $('end').hidden = true; body.classList.remove('home', 'over');
  document.querySelector('meta[name=theme-color]').content = '#0a1427';
  scene.burst(width * .5, 30, 22);
  hud(); steps();
  prompt();
}

async function prompt() {
  const p = dive.prompts[dive.at];
  $('reveal').hidden = true; body.classList.remove('sinking');
  $('card-count').textContent = `PROMPT ${dive.at + 1} OF ${PROMPTS}`; $('card-text').textContent = p.text;
  cardDepth = dive.depth + (dive.at ? -30 : 2); $('card').hidden = true; void $('card').offsetWidth; $('card').hidden = false;
  $('you').hidden = !dive.at; $('you').style.top = dive.depth * SCALE + 'px';
  scene.target = { x: .82, d: dive.depth + 20 };
  moveTo(dive.depth, dive.at ? 700 : 2200);
  $('echo').textContent = '';
  saved.seen = [...saved.seen.filter(id => id !== p.id), p.id].slice(-300); remember();
  $('toast').hidden = false;
  for (let n = 3; n; n--) { $('toast').innerHTML = `descending · the clock starts in <b>${n}</b>`; sounds.count(); await wait(750); }
  $('toast').hidden = true; sounds.count(true);
  body.classList.add('asking');
  scene.target = { x: .1, d: dive.depth + height * .33 / SCALE };
  $('answer').focus({ preventScroll: true });
  asking = { left: SECONDS * 1000, last: performance.now(), paused: false, second: SECONDS };
  asking.timer = setInterval(tick, 100); tick();
}

function tick() {
  const now = performance.now();
  if (!asking.paused) asking.left -= now - asking.last;
  asking.last = now;
  const left = Math.max(0, asking.left), second = Math.ceil(left / 1000);
  $('clock').textContent = second;
  $('bar').firstChild.style.transform = `scaleX(${left / SECONDS / 1000})`;
  body.classList.toggle('hurry', second <= 5);
  if (second !== asking.second) { asking.second = second; if (second <= 5 && second) sounds.tick(); }
  if (!left && !asking.paused) landed(null);
}
function stopAsking() { clearInterval(asking.timer); asking = null; body.classList.remove('asking', 'hurry'); $('answer').blur(); }

$('answer').addEventListener('input', () => { $('dock').classList.toggle('empty', !$('answer').value.trim()); $('echo').textContent = ''; sounds.key(); });
$('dock').addEventListener('submit', async e => {
  e.preventDefault();
  const said = $('answer').value.trim();
  if (!asking || asking.paused || !said) return;
  wake();
  asking.paused = true; $('answer').readOnly = true;   // the clock waits for the server
  let r;
  try { r = await ask({ action: 'answer', id: dive.prompts[dive.at].id, answer: said }); } catch { r = { ok: false, offline: true }; }
  if (!asking) return;
  if (r.ok) return landed({ ...r, said });
  $('echo').textContent = r.offline ? 'no signal. try again' : r.why === 'fit' ? `“${said}” doesn’t fit the prompt. try again` : `“${said}” isn’t on the sonar. try again`;
  sounds.wrong(); scene.surprise(); scene.burst(width / 2, camera + height * .5 / SCALE, 12);
  $('dock').classList.remove('shake'); void $('dock').offsetWidth; $('dock').classList.add('shake');
  $('answer').readOnly = false; asking.paused = false; asking.last = performance.now();
  $('answer').focus({ preventScroll: true }); $('answer').select();
});

async function landed(result) {
  stopAsking();
  const p = dive.prompts[dive.at], from = dive.depth;
  if (!result) {
    sounds.nothing(); $('card').hidden = true;
    dive.log.push({ text: p.text, tier: null, name: '' }); dive.at++; steps();
    let shown = null;
    try { shown = (await ask({ action: 'answer', id: p.id, answer: '' })).reveal; } catch {}
    return reveal(null, shown);
  }
  const tier = TIERS[result.tier], sink = result.points * 10, to = from + sink;
  // The answer drops out of the prompt, wobbling, and the camera goes after it
  lines.forEach(l => l.classList.remove('hit')); place($('lines'), from);
  body.classList.add('sinking');
  $('drop-text').textContent = `“${result.name}”`; $('drop').hidden = false;
  scene.burst(width / 2, from + 60, 14);
  const time = calm.matches ? 50 : 1500 + sink * 2.1, start = performance.now(), begins = cardDepth + ($('card').offsetHeight + 30) / SCALE;
  sounds.sink(time / 1000);
  let crossed = 0, puffed = 0;
  await new Promise(done => {
    drop = { step(now) {
      const f = Math.min(1, (now - start) / time), eased = f < .3 ? 1.6 * f * f : 1 - (1 - f) ** 2.6 * ((1 - 1.6 * .09) / .7 ** 2.6);
      const at = to > begins ? begins + (to - begins) * eased : begins + (to - begins) * f;
      camera = from + (to - from) * eased; scene.depth = camera;
      const lean = Math.sin(now / 190) * 5 * (1 - f);
      place($('drop'), at - 8, ` translateX(-50%) rotate(${lean.toFixed(2)}deg)`);
      place($('lines'), from);
      hud(from + sink * eased);
      while (crossed < TIERS.length && at - from >= TIERS[crossed].points * 10 - 2) { if (crossed <= result.tier) { lines[crossed].classList.add('hit'); sounds.line(crossed); } crossed++; }
      if (now - puffed > 110 && f < .95) { puffed = now; scene.puff(width / 2, at - 14); }
      scene.target = { x: .5 + 90 / width, d: at + 12 };
      if (f === 1) { drop = null; done(); }
    } };
  });
  await wait(calm.matches ? 0 : 260);
  dive.depth = to; dive.score += result.points;
  dive.log.push({ text: p.text, tier: result.tier, name: result.name, points: result.points }); dive.at++;
  $('card').hidden = $('drop').hidden = true; body.classList.remove('sinking');
  hud(); steps(); scene.burst(width / 2, to, 18); sounds.land(result.tier);
  $('you').hidden = false; $('you').style.top = to * SCALE + 'px';
  reveal(result, result.reveal, tier);
}

function reveal(result, shown, tier) {
  const box = $('reveal');
  scene.target = { x: .18, d: camera - 20 };
  box.style.setProperty('--c', tier?.colour || '#6b7fa8');
  box.classList.toggle('none', !tier);
  $('badge').hidden = !tier; if (tier) badge($('badge'), result.tier);
  $('tier').textContent = tier ? tier.name : 'OUT OF AIR';
  $('said').textContent = result ? `“${result.name}”` : '';
  if (result?.fixed) { const s = document.createElement('small'); s.textContent = `you typed “${result.said}”`; $('said').append(s); }
  $('points').innerHTML = result ? `<b>+${result.points} PTS</b> · sink ${metres(result.points * 10)}` : '+0 PTS';
  $('flavour').textContent = tier ? pick(tier.says) : 'The clock got there first.';
  $('others').replaceChildren(...!shown ? [] : [['most common', shown.common], ['rare', shown.rare], ['rarest', shown.rarest]].flatMap(([label, names]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label; dd.textContent = names.slice(0, 2).join(', '); return [dt, dd];
  }));
  $('next').textContent = dive.at < PROMPTS ? 'DESCEND ▼' : 'SEE YOUR DIVE ▼';
  box.hidden = true; void box.offsetWidth; box.hidden = false; box.scrollTop = 0;
  if (matchMedia('(hover:hover)').matches) $('next').focus({ preventScroll: true });
}
$('next').addEventListener('click', () => {
  if ($('reveal').hidden) return;
  wake();
  if (dive.at < PROMPTS) { readyToType(); prompt(); } else finish();
});

async function finish() {
  $('reveal').hidden = true; body.classList.add('over'); sounds.end();
  const record = dive.depth > saved.best;
  if (record) { saved.best = dive.depth; saved.bestAt = Date.now(); }
  saved.dives++; remember();
  $('end-depth').textContent = metres(dive.depth);
  $('end-zone').textContent = `${dive.score} points · ${zone(dive.depth)}${record ? ' · your deepest yet!' : ''}`;
  $('log').replaceChildren(...dive.log.map((l, i) => {
    const li = document.createElement('li'), el = (tag, says) => Object.assign(document.createElement(tag), { textContent: says });
    li.style.setProperty('--c', l.tier == null ? '#6b7fa8' : TIERS[l.tier].colour); li.style.setProperty('--i', i);
    li.append(el('i', ''), el('b', l.name || 'nothing'), el('em', `+${l.points || 0}`), el('small', l.text));
    return li;
  }));
  $('log-note').textContent = '';
  $('end').hidden = false; $('end').scrollTop = 0;
  dive.busy = false; nextDive = fetchDive(); nextDive.catch(() => {});
  const mine = dive;
  try {
    const { others } = await ask({ action: 'finish', token: dive.token, answers: dive.log.map(l => l.name) });
    if (mine !== dive) return;
    let any = false;
    others.forEach((o, i) => {
      if (!o.plays) return;
      any = true;
      const small = $('log').children[i].lastChild, percent = n => Math.max(1, Math.round(n / o.plays * 100)) + '%';
      const line = !dive.log[i].name ? '' : o.same ? `${o.plays < 20 ? o.same : percent(o.same)} of ${o.plays} earlier ${o.plays === 1 ? 'play' : 'plays'} said this too` : `nobody else has said this (${o.plays} ${o.plays === 1 ? 'play' : 'plays'})`;
      if (line) small.append(document.createElement('br'), line);
    });
    $('log-note').textContent = any ? '' : 'You’re the first to get these prompts.';
  } catch {}
}
$('again').addEventListener('click', async () => {
  if (dive?.busy) return;
  readyToType();
  $('you').hidden = true; $('end').hidden = true; body.classList.remove('over');
  camera = Math.min(camera, 900); moveTo(0, 1300);
  begin();
});
$('share').addEventListener('click', async () => {
  const squares = dive.log.map(l => ['⚪', '🔵', '🟠', '🟣', '🟡'][l.tier] || '⚫').join('');
  const says = `Krillion: I sank ${metres(dive.depth)}\n${squares}\n${location.origin}${location.hostname.startsWith('krillion.') ? '' : '/krillion/'}`;
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ text: says }); else { await navigator.clipboard.writeText(says); $('share').textContent = 'COPIED'; setTimeout(() => $('share').textContent = 'SHARE', 1500); } } catch {}
});

// ---------- a controller ----------
// Typing is done on the keyboard gamepad.js puts on the screen, which stays open while the clock runs
controller({
  root: () => $('help').open ? $('help') : body.classList.contains('home') && !dive ? [$('home'), document.querySelector('nav')] : !$('reveal').hidden ? $('reveal') : !$('end').hidden ? [$('end'), document.querySelector('nav')] : null,
  first: () => $('help').open ? $('close-help') : !$('reveal').hidden ? $('next') : body.classList.contains('home') ? $('begin') : $('again'),
  back() { if ($('help').open) $('help').close(); },
  typing: () => asking && $('answer'),
  controls: () => [['arrows', 'Choose a letter'], ['a', 'Type it'], ['x', 'Delete'], ['y', 'Space'], ['menu', 'Dive']],
});

// ---------- the rest ----------
$('begin').addEventListener('click', begin);
addEventListener('keydown', e => { if (e.key === 'Enter' && body.classList.contains('home') && !$('help').open && e.target === body) begin(); });
const showSound = () => { $('sound').ariaLabel = saved.sound ? 'Turn sound off' : 'Turn sound on'; $('sound').innerHTML = `<svg viewBox="0 0 12 12"><path d="M1 4h2V3h1V2h1V1h1v10H5v-1H4V9H3V8H1z${saved.sound ? 'M8 4h1v4H8zM10 2h1v8h-1z' : 'M8 4h1v1H8zM10 4h1v1h-1zM9 5h1v2H9zM8 7h1v1H8zM10 7h1v1h-1z'}"/></svg>`; setSound(saved.sound); };
$('sound').addEventListener('click', () => { saved.sound = !saved.sound; remember(); showSound(); wake(); });
$('tiers').innerHTML = TIERS.map(t => `<li style="--c:${t.colour}"><canvas></canvas>${t.name}<span>${t.points} pts · ${metres(t.points * 10)}</span></li>`).join('');
document.querySelectorAll('#tiers canvas').forEach(badge);
$('open-help').addEventListener('click', () => $('help').showModal());
$('close-help').addEventListener('click', () => $('help').close());
if (saved.best) { $('best').textContent = `your deepest dive: ${metres(saved.best)}`; $('dives').textContent = `DIVE #${saved.dives + 1} · UNLIMITED ∞`; }
showSound();
measure();
addEventListener('resize', measure);
visualViewport?.addEventListener('resize', measure); visualViewport?.addEventListener('scroll', measure);
nextDive = fetchDive(); nextDive.catch(() => {});
requestAnimationFrame(frame);
