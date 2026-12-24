// NEO Server dashboard: live stats and controls for the Minecraft server over RCON.
import { entityData, textOf } from './snbt.js?v=1';
import { startChat } from './chat.js?v=1';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KEY = 'neo-mc-pw';
const POLL_MS = 3000;
const CHAT_TAB_POLL_MS = 6000;   // the chat asks more often by itself, so this can slow down

let password = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
let DATA = null;           // items.json
let pub = null;            // public status
const S = {                // live server state
  online: null, players: [], max: 0, pdata: {}, tps: null, mspt: null, p95: null, frozen: false,
  time: null, gametime: null, rain: false, thunder: false, difficulty: '', rules: {}, info: {},
  hist: [], sel: null, ping: null, lastOk: 0,
};

/* ---------------- api ---------------- */
async function rcon(cmds) {
  const t0 = performance.now();
  const r = await fetch('/api/mc/rcon', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'neo-dashboard' },
    body: JSON.stringify({ password, cmds }),
  });
  let d = {};
  try { d = await r.json(); } catch {}
  S.ping = Math.round(performance.now() - t0);
  if (!r.ok || !d.ok) { const e = new Error(d.error || 'failed'); e.info = d; throw e; }
  return d.out;
}

// Power helper on the PC (works while the game server is off).
async function control(cmd) {
  const r = await fetch('/api/mc/control', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'neo-dashboard' },
    body: JSON.stringify({ password, cmd }),
  });
  let d = {};
  try { d = await r.json(); } catch {}
  if (!r.ok || !d.ok) { const e = new Error(d.error || 'failed'); e.info = d; throw e; }
  return d.out;
}

// Run commands from a control, show the reply, then refresh.
async function run(cmds, { quiet = false, btn = null, ok = null } = {}) {
  if (typeof cmds === 'string') cmds = [cmds];
  btn?.classList.add('busy');
  try {
    const out = await rcon(cmds);
    const text = out.filter(Boolean).pop() || '';
    const bad = /Unknown|Incorrect|No player|No entity|Invalid|Expected|Can't|cannot|not found|<--\[HERE\]/i.test(text);
    if (bad) toast(text, true);
    else if (ok) toast(ok);
    else if (!quiet) toast(text || 'Done');
    logLine(cmds.filter(c => typeof c === 'string'), out);
    setTimeout(poll, 250);
    return out;
  } catch (e) {
    handleErr(e);
  } finally { btn?.classList.remove('busy'); }
}

function handleErr(e) {
  if (e.message === 'auth') { lock('That password no longer works.'); return; }
  if (e.message === 'offline') { setOnline(false); return; }
  if (e.message === 'locked') { lock(e.info?.message); return; }
  if (e.message === 'setup') { toast('The dashboard is not set up yet: MC_BRIDGE is missing in Cloudflare.', true); return; }
  toast(e.info?.message || 'Could not reach the server.', true);
}

/* ---------------- toasts ---------------- */
function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg.length > 220 ? msg.slice(0, 220) + '…' : msg;
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, err ? 5000 : 2600);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}

/* ---------------- items ---------------- */
const itemsReady = fetch('/server/items.json').then(r => r.json()).then(d => { DATA = d; });
const strip = id => String(id || '').replace(/^minecraft:/, '');
function itemName(id) { return DATA?.items[strip(id)]?.[1] || strip(id).replace(/_/g, ' '); }
function icon(id, px = 32) {
  const it = DATA?.items[strip(id)];
  const i = it ? it[0] : -1;
  if (i < 0) return `<span class="ico" style="width:${px}px;height:${px}px"></span>`;
  const c = DATA.cols;
  return `<span class="ico" style="width:${px}px;height:${px}px;background-size:${c * px}px auto;background-position:${-(i % c) * px}px ${-Math.floor(i / c) * px}px"></span>`;
}
const MAXDMG = (() => {
  const m = {};
  const tools = { wooden: 59, stone: 131, copper: 190, iron: 250, golden: 32, diamond: 1561, netherite: 2031 };
  for (const [k, v] of Object.entries(tools)) for (const t of ['sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'spear']) m[`${k}_${t}`] = v;
  const armor = { leather: [55, 80, 75, 65], chainmail: [165, 240, 225, 195], iron: [165, 240, 225, 195], golden: [77, 112, 105, 91], diamond: [363, 528, 495, 429], netherite: [407, 592, 555, 481], copper: [121, 176, 165, 143] };
  for (const [k, v] of Object.entries(armor)) ['helmet', 'chestplate', 'leggings', 'boots'].forEach((p, i) => { m[`${k}_${p}`] = v[i]; });
  Object.assign(m, { turtle_helmet: 275, bow: 384, crossbow: 465, trident: 250, shield: 336, elytra: 432, fishing_rod: 64, shears: 238, flint_and_steel: 64, carrot_on_a_stick: 25, warped_fungus_on_a_stick: 100, mace: 500, brush: 64, wolf_armor: 64 });
  return m;
})();
function itemInfo(it) {
  const comp = it.components || {};
  const id = strip(it.id);
  const max = comp['minecraft:max_damage'] ?? MAXDMG[id];
  const dmg = comp['minecraft:damage'] || 0;
  const ench = comp['minecraft:enchantments']?.levels || comp['minecraft:enchantments'] || {};
  const stored = comp['minecraft:stored_enchantments']?.levels || comp['minecraft:stored_enchantments'] || {};
  const name = comp['minecraft:custom_name'] != null ? textOf(comp['minecraft:custom_name']) : itemName(id);
  return { id, count: it.count || 1, name, max, dmg, ench: { ...ench, ...stored }, custom: comp['minecraft:custom_name'] != null };
}
function enchName(k, lvl) {
  const n = DATA?.enchantments[strip(k)] || strip(k).replace(/_/g, ' ');
  const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][lvl] || lvl;
  return `${n} ${roman}`;
}

/* ---------------- login ---------------- */
async function checkPublic() {
  const el = $('#pubStatus');
  try {
    pub = await (await fetch('/api/mc/status')).json();
  } catch { pub = { online: false }; }
  if (pub.online) {
    el.innerHTML = `<span class="dot on"></span><span>Online · ${esc(pub.version || '')} · ${pub.players.online}/${pub.players.max} playing</span>`;
    if (pub.icon) { $('#srvIconImg').src = pub.icon; $('#srvIconImg').hidden = false; $('#brandIcon').src = pub.icon; }
  } else {
    el.innerHTML = '<span class="dot off"></span><span>Server is offline</span>';
  }
  return pub;
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('#pw').value;
  if (!pw) return;
  const btn = $('#loginBtn'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  $('#loginErr').textContent = '';
  password = pw;
  try {
    try { await rcon(['list']); } catch (err) {
      // Game server off: the power helper checks the same password instead.
      if (err.message !== 'offline' && err.message !== 'setup') throw err;
      try { power.state = (await control('status')).toLowerCase(); }
      catch (e2) { throw e2.message === 'offline' || e2.message === 'setup' ? err : e2; }
    }
    sessionStorage.setItem(KEY, pw);
    if ($('#remember').checked) localStorage.setItem(KEY, pw); else localStorage.removeItem(KEY);
    enter();
  } catch (err) {
    password = '';
    const m = err.message === 'auth' ? 'Wrong password.' : err.message === 'offline' ? 'The server and the PC helper are both unreachable. Is the PC on?'
      : err.message === 'locked' ? err.info.message : err.message === 'setup' ? 'Not set up yet: MC_BRIDGE is missing in Cloudflare.' : 'Could not reach the server.';
    $('#loginErr').textContent = m;
    $('.lock-box').classList.remove('shake'); void $('.lock-box').offsetWidth; $('.lock-box').classList.add('shake');
  } finally { btn.disabled = false; btn.textContent = 'Unlock dashboard'; }
});

function lock(msg) {
  password = ''; sessionStorage.removeItem(KEY); localStorage.removeItem(KEY);
  clearTimeout(pollTimer);
  chat.stop();
  clearTimeout(savesTimer); savesSig = ''; $('#saveList').innerHTML = '';
  $('#app').hidden = true; $('#lock').hidden = false;
  $('#loginErr').textContent = msg || '';
  $('#pw').value = '';
  checkPublic();
}
$('#lockBtn').onclick = () => lock();

async function enter() {
  await itemsReady;
  $('#lock').hidden = true; $('#app').hidden = false;
  if (!$('#brandIcon').src) $('#brandIcon').src = '/server/img/inventory.png';
  buildRules();
  renderPower();
  poll(true);
  chat.start();
  pollPower();
  loadSaves();
}

/* ---------------- polling ---------------- */
const RULES = [
  ['keep_inventory', 'Keep inventory', 'Keep items when you die'],
  ['advance_time', 'Daylight cycle', 'Time moves forward'],
  ['advance_weather', 'Weather cycle', 'Weather changes by itself'],
  ['mob_griefing', 'Mob griefing', 'Creepers break blocks, etc.'],
  ['pvp', 'PvP', 'Players can hurt each other'],
  ['immediate_respawn', 'Instant respawn', 'Skip the death screen'],
  ['natural_health_regeneration', 'Health regen', 'Heal when well fed'],
  ['fall_damage', 'Fall damage', ''],
  ['fire_damage', 'Fire damage', ''],
  ['drowning_damage', 'Drowning damage', ''],
  ['spawn_mobs', 'Mob spawning', 'All natural mob spawns'],
  ['spawn_monsters', 'Monster spawning', 'Hostile mobs'],
  ['spawn_phantoms', 'Phantoms', 'When nobody sleeps'],
  ['tnt_explodes', 'TNT explodes', ''],
  ['show_death_messages', 'Death messages', 'In chat'],
  ['locator_bar', 'Locator bar', 'Shows players on the XP bar'],
  ['players_sleeping_percentage', 'Sleep percentage', '% who must sleep', 'int'],
  ['random_tick_speed', 'Random tick speed', 'Crop growth speed (3)', 'int'],
  ['villager_job_radius', 'Villager job radius', 'In blocks (48 is normal)', 'int', 48],   // from neo-villager-jobs
];
const WX_RAIN = 'execute if predicate {type:"minecraft:weather_check",raining:true}';
const WX_THUNDER = 'execute if predicate {type:"minecraft:weather_check",thundering:true}';
let pollTimer = 0, polling = false, pollN = 0;

async function poll(first = false) {
  clearTimeout(pollTimer);
  if (!password) return;
  if (polling) { pollTimer = setTimeout(poll, 400); return; }
  polling = true;
  const slow = first || pollN % 10 === 0;
  const names = S.players.slice(0, 20);
  const cmds = ['list', 'tick query', 'time query time', WX_RAIN, WX_THUNDER, 'difficulty', ...names.map(n => `data get entity ${n}`)];
  if (slow) cmds.push(...RULES.map(r => `gamerule ${r[0]}`), 'version', 'seed', 'worldborder get', 'whitelist list', 'banlist players');
  cmds.push(chat.command());
  try {
    const out = await rcon(cmds);
    chat.read(out.pop());
    pollN++;
    parse(out, names, slow);
    setOnline(true);
    render();
    if (power.state !== 'running' && power.state !== 'unknown') { power.state = 'running'; renderPower(); }
  } catch (e) {
    if (e.message === 'offline') { setOnline(false); await pollPower(); } else handleErr(e);
  } finally {
    polling = false;
    if (password) pollTimer = setTimeout(poll, document.hidden ? 15000 : S.online === false ? 5000 : tab === 'chat' ? CHAT_TAB_POLL_MS : POLL_MS);
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && password) poll(); });

function parse(out, names, slow) {
  let k = 0;
  const list = out[k++];
  const m = /There are (\d+) of a max of (\d+) players online:\s*(.*)$/s.exec(list);
  if (m) { S.max = +m[2]; S.players = m[3].split(',').map(s => s.trim()).filter(Boolean); }
  const tq = out[k++];
  const avg = /Average time per tick: ([\d.]+)ms/.exec(tq), tr = /Target tick rate: ([\d.]+)/.exec(tq), p95 = /P95: ([\d.]+)ms/.exec(tq);
  const target = tr ? +tr[1] : 20;
  S.mspt = avg ? +avg[1] : null;
  S.tps = S.mspt != null ? Math.min(target, 1000 / Math.max(S.mspt, 0.001)) : null;
  S.p95 = p95 ? +p95[1] : null;
  S.frozen = /frozen/i.test(tq);
  const tm = /(-?\d+) tick/.exec(out[k++]); S.time = tm ? +tm[1] : null;
  S.rain = /passed/i.test(out[k++]); S.thunder = /passed/i.test(out[k++]);
  const df = /difficulty is (\w+)/i.exec(out[k++]); if (df) S.difficulty = df[1].toLowerCase();
  const pd = {};
  names.forEach(n => { const d = entityData(out[k++] || ''); if (d) pd[n] = d; });
  // players that just joined get their data on the next poll; keep old data meanwhile
  for (const n of S.players) if (!pd[n] && S.pdata[n]) pd[n] = S.pdata[n];
  S.pdata = pd;
  if (slow) {
    for (const r of RULES) { const g = /set to:? (\S+)/.exec(out[k++] || ''); if (g) S.rules[r[0]] = g[1]; }
    const ver = out[k++] || ''; S.info.version = (/name = ([^\s]+?)(?:data|$)/.exec(ver) || /id = (\S+?)name/.exec(ver) || [])[1] || pub?.version || '';
    S.info.seed = (/\[(-?\d+)\]/.exec(out[k++] || '') || [])[1] || '';
    S.info.border = (/(\d+) block/.exec(out[k++] || '') || [])[1] || '';
    S.info.whitelist = out[k++] || ''; S.info.bans = out[k++] || '';
  }
  S.hist.push({ t: Date.now(), tps: S.tps, mspt: S.mspt, n: S.players.length });
  if (S.hist.length > 240) S.hist.shift();
  if (!S.sel || !S.players.includes(S.sel)) S.sel = S.players[0] || null;
}

/* ---------------- power (start / stop the server) ---------------- */
const power = { state: 'unknown', helper: null, busy: '', host: '' };
async function pollPower() {
  try {
    power.state = (await control('status')).toLowerCase(); power.helper = true;
    const host = (await control('host')).toLowerCase();
    power.host = host === 'pc' || host === 'pi' ? host : '';
  }
  catch (e) {
    if (e.message === 'auth' || e.message === 'locked') { handleErr(e); return; }
    power.helper = e.message === 'setup' ? null : false;
    power.host = '';
    if (!S.online) power.state = 'down';
  }
  renderPower();
}
const POWER_TEXT = {
  running: ['on', 'Running'], starting: ['wait', 'Starting up…'], stopping: ['wait', 'Stopping…'], moving: ['wait', 'Moving…'],
  stopped: ['off', 'Stopped'], down: ['off', 'PC is off or asleep'], unknown: ['wait', 'Checking…'],
};
function renderPower() {
  let st = power.busy || power.state;
  if (S.online && !power.busy) st = 'running';
  const [dot, txt] = POWER_TEXT[st] || ['wait', st];
  $$('.pw-dot').forEach(d => { d.className = 'dot pw-dot ' + dot; });
  $$('.pw-text').forEach(t => { t.textContent = txt; });
  const can = power.helper !== false && !power.busy;
  $$('[data-power=start]').forEach(b => { b.hidden = st === 'running' || st === 'starting'; b.disabled = !can || st === 'down'; });
  $$('[data-power=stop],[data-power=restart]').forEach(b => { b.hidden = st !== 'running'; b.disabled = !can; });
  $$('[data-move]').forEach(b => { b.hidden = power.host !== (b.dataset.move === 'topi' ? 'pc' : 'pi'); b.disabled = !can; });
  $('#powerNote').textContent = power.host && !power.busy ? (power.host === 'pc' ? 'Hosted on your PC.' : 'Hosted on the Raspberry Pi.')
    : power.helper === null ? 'Power controls need MC_BRIDGE set in Cloudflare.'
    : power.helper === false && !S.online ? 'Can\'t reach the PC helper. The PC is probably off or asleep.'
    : st === 'starting' ? 'This takes about a minute. The page updates by itself.' : '';
}
async function powerDo(cmd, btn) {
  if (cmd !== 'start' && !await confirmBox(cmd === 'stop' ? 'Stop the server? Everyone is disconnected and the world is saved to GitHub.' : 'Restart the server? Everyone is disconnected for about a minute.', cmd === 'stop' ? 'Stop server' : 'Restart')) return;
  power.busy = cmd === 'stop' ? 'stopping' : 'starting'; renderPower();
  try {
    const out = await control(cmd);
    toast(out || (cmd === 'start' ? 'Starting the server' : cmd === 'stop' ? 'Stopping the server' : 'Restarting the server'));
  } catch (e) {
    if (e.message === 'setup' || e.message === 'offline') {
      if (cmd === 'stop' && S.online) { try { await rcon(['stop']); toast('Server is stopping'); } catch {} }
      else toast(e.message === 'setup' ? 'Power controls are not set up yet (MC_BRIDGE).' : 'Can\'t reach the PC helper.', true);
    } else handleErr(e);
  } finally {
    setTimeout(() => { power.busy = ''; pollPower(); poll(); }, cmd === 'stop' ? 6000 : 3000);
  }
}
async function moveHost(cmd) {
  const toPi = cmd === 'topi';
  if (!await confirmBox(toPi
    ? 'Move the server to the Raspberry Pi? Everyone is disconnected for about a minute. It stays on the Pi, even while your PC is on, until you press Move to PC or restart the PC.'
    : 'Move the server to your PC? Everyone is disconnected for about a minute. This only happens while your PC is on.', toPi ? 'Move to Pi' : 'Move to PC')) return;
  power.busy = 'moving'; renderPower();
  let wait = 3000;
  try { toast(await control(cmd)); wait = 45000; }
  catch (e) { handleErr(e); }
  setTimeout(() => { power.busy = ''; pollPower(); poll(); }, wait);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-move]'); if (b && !b.disabled) moveHost(b.dataset.move); });
document.addEventListener('click', e => { const b = e.target.closest('[data-power]'); if (b && !b.disabled) powerDo(b.dataset.power, b); });

function setOnline(on) {
  const was = S.online;
  S.online = on;
  $('#offline').hidden = on;
  $('#conn .dot').className = 'dot ' + (on ? 'on' : 'off');
  $('#connText').textContent = on ? 'Live' : 'Server offline';
  if (on) S.lastOk = Date.now();
  renderPower();
  if (was !== on && was !== null) toast(on ? 'Server is back online' : 'Lost connection to the server', !on);
}

/* ---------------- rendering ---------------- */
let tab = 'overview';
$$('.tab').forEach(b => b.onclick = () => go(b.dataset.tab));
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
function go(t) {
  tab = t;
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.view').forEach(v => { v.hidden = v.id !== 'v-' + t; });
  render();
  chat.shown(t === 'chat');
  if (t === 'restore') { savesSig = ''; loadSaves(); }
  if (t === 'console') setTimeout(() => $('#cmd').focus(), 50);
  scrollTo({ top: 0, behavior: 'smooth' });
}

function fmtTime(t) {
  const d = ((t % 24000) + 24000) % 24000;
  const h = Math.floor(d / 1000 + 6) % 24, mi = Math.floor((d % 1000) * 60 / 1000);
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
const dimOf = d => strip(d?.Dimension || 'overworld');
const DIMS = { overworld: 'Overworld', the_nether: 'Nether', the_end: 'End' };
const GM = ['Survival', 'Creative', 'Adventure', 'Spectator'];
const headUrl = (n, s = 64) => `https://mc-heads.net/avatar/${encodeURIComponent(n)}/${s}`;
const bodyUrl = n => `https://mc-heads.net/player/${encodeURIComponent(n)}/120`;
const maxHealth = d => { const a = (d.attributes || []).find(x => strip(x.id) === 'max_health'); return a ? a.base : 20; };

function render() {
  $('#tabCount').textContent = S.players.length || '';
  $('#brandVer').textContent = S.info.version ? 'Minecraft ' + S.info.version : 'Minecraft';
  if (tab === 'overview') renderOverview();
  if (tab === 'players') renderPlayers();
  if (tab === 'world') renderWorld();
  chat.players(S.players);
}

function renderOverview() {
  const q = v => v >= 19 ? 'good' : v >= 15 ? 'meh' : 'bad';
  $('#tpsVal').textContent = S.tps == null ? '–' : S.tps.toFixed(1);
  $('#tpsVal').className = S.tps == null ? '' : q(S.tps);
  $('#msptVal').textContent = S.mspt == null ? '–' : S.mspt.toFixed(1);
  const pct = clamp((S.mspt || 0) / 50 * 100, 0, 100);
  $('#msptBar').style.width = pct + '%';
  $('#msptBar').style.background = pct < 60 ? 'var(--ok)' : pct < 90 ? 'var(--warn)' : 'var(--red2)';
  $('#msptFoot').textContent = S.frozen ? 'Game is frozen' : `P95 ${S.p95 ?? '–'} ms · budget 50 ms`;
  $('#plVal').textContent = S.players.length; $('#plMax').textContent = '/ ' + (S.max || '–');
  if (S.time != null) {
    $('#timeVal').textContent = fmtTime(S.time);
    $('#dayVal').textContent = 'Day ' + (Math.floor(S.time / 24000) + 1);
    $('#dialHand').style.transform = `rotate(${((S.time % 24000) - 6000) / 24000 * 360}deg)`;
  }
  $('#wxIcon').textContent = S.thunder ? '⛈' : S.rain ? '🌧' : '☀';
  $('#wxVal').textContent = S.thunder ? 'Thunder' : S.rain ? 'Rain' : 'Clear';
  $('#diffVal').textContent = 'Difficulty ' + (S.difficulty ? S.difficulty[0].toUpperCase() + S.difficulty.slice(1) : '–');
  $('#pingVal').textContent = S.ping ?? '–';
  $('#verVal').textContent = S.info.version ? 'Version ' + S.info.version : '';
  $('#ovSub').textContent = S.online ? `Live · updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Waiting for the server';
  spark($('#tpsSpark'), S.hist.map(h => h.tps), 0, 20, '#a8c7fa');
  spark($('#plSpark'), S.hist.map(h => h.n), 0, Math.max(4, ...S.hist.map(h => h.n)), '#6dd58c');
  perfChart();
  $('#miniPlayers').innerHTML = S.players.length ? S.players.map(n => playerRow(n)).join('') : '<div class="empty">Nobody is online right now.</div>';
  $$('#miniPlayers .mp').forEach(b => b.onclick = () => { S.sel = b.dataset.p; go('players'); });
  drawMap();
}

function playerRow(n, on = false) {
  const d = S.pdata[n];
  const hp = d ? clamp(d.Health / maxHealth(d), 0, 1) * 100 : 0;
  const dim = d ? dimOf(d) : '';
  return `<button class="mp${on ? ' on' : ''}" data-p="${esc(n)}"><img class="head-img" src="${headUrl(n, 48)}" alt="" loading="lazy" data-fallback>
    <span class="nm"><b>${esc(n)}</b><small>${d ? GM[d.playerGameType] || '' : '…'}</small></span>
    ${d ? `<span class="dim-badge ${dim}">${DIMS[dim] || dim}</span><span class="hbar"><i style="width:${hp}%"></i></span>` : ''}</button>`;
}

function setupCanvas(c) {
  const r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
  return [x, r.width, r.height];
}
function spark(c, vals, lo, hi, col) {
  const [x, w, h] = setupCanvas(c);
  const v = vals.filter(n => n != null);
  if (v.length < 2) return;
  const pts = v.slice(-60);
  const px = i => i / (pts.length - 1) * w, py = n => h - 3 - (clamp(n, lo, hi) - lo) / (hi - lo || 1) * (h - 6);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
  x.beginPath(); pts.forEach((n, i) => i ? x.lineTo(px(i), py(n)) : x.moveTo(px(i), py(n)));
  x.strokeStyle = col; x.lineWidth = 1.6; x.lineJoin = 'round'; x.stroke();
  x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fillStyle = g; x.fill();
}
function perfChart() {
  const c = $('#perfChart'); const [x, w, h] = setupCanvas(c);
  const pad = { l: 34, r: 40, t: 12, b: 22 };
  const H = S.hist; const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  x.font = '16px "NEO Pixel"'; x.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + ih * i / 4;
    x.strokeStyle = '#ffffff12'; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke();
    x.fillStyle = '#a8c7fa99'; x.textAlign = 'right'; x.fillText(String(20 - i * 5), pad.l - 6, y);
    x.fillStyle = '#c7b5ff99'; x.textAlign = 'left'; x.fillText(String(100 - i * 25), w - pad.r + 6, y);
  }
  x.fillStyle = '#9aa0a6'; x.textAlign = 'left'; x.fillText(H.length > 1 ? `last ${Math.round((H.at(-1).t - H[0].t) / 60000) || '<1'} min` : 'collecting…', pad.l, h - 8);
  if (H.length < 2) return;
  const t0 = H[0].t, t1 = H.at(-1).t;
  const X = t => pad.l + (t - t0) / (t1 - t0 || 1) * iw;
  const line = (key, max, col, fill) => {
    x.beginPath(); let started = false;
    H.forEach(p => { if (p[key] == null) return; const y = pad.t + ih - clamp(p[key], 0, max) / max * ih; started ? x.lineTo(X(p.t), y) : x.moveTo(X(p.t), y); started = true; });
    x.strokeStyle = col; x.lineWidth = 2; x.lineJoin = 'round'; x.stroke();
    if (fill) { x.lineTo(X(t1), pad.t + ih); x.lineTo(X(t0), pad.t + ih); x.closePath(); const g = x.createLinearGradient(0, pad.t, 0, pad.t + ih); g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fill(); }
  };
  line('mspt', 100, '#c7b5ff', false);
  line('tps', 20, '#a8c7fa', true);
}
let mapDim = 'overworld';
$$('#mapDim button').forEach(b => b.onclick = () => { mapDim = b.dataset.d; $$('#mapDim button').forEach(x => x.classList.toggle('on', x === b)); drawMap(); });
function drawMap() {
  const c = $('#mapCanvas'); const [x, w, h] = setupCanvas(c);
  const ps = S.players.map(n => [n, S.pdata[n]]).filter(([, d]) => d && dimOf(d) === mapDim);
  x.font = '16px "NEO Pixel"'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (!ps.length) { x.fillStyle = '#9aa0a6'; x.fillText(`Nobody is in the ${DIMS[mapDim]}`, w / 2, h / 2); return; }
  const xs = ps.map(([, d]) => d.Pos[0]), zs = ps.map(([, d]) => d.Pos[2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const span = Math.max(64, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1.35;
  const sc = Math.min(w, h) / span;
  const step = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192].find(s => s * sc > 46) || 16384;
  x.strokeStyle = '#ffffff0d'; x.lineWidth = 1;
  for (let gx = Math.floor((cx - w / 2 / sc) / step) * step; gx < cx + w / 2 / sc; gx += step) { const X = w / 2 + (gx - cx) * sc; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }
  for (let gz = Math.floor((cz - h / 2 / sc) / step) * step; gz < cz + h / 2 / sc; gz += step) { const Y = h / 2 + (gz - cz) * sc; x.beginPath(); x.moveTo(0, Y); x.lineTo(w, Y); x.stroke(); }
  x.fillStyle = '#9aa0a6'; x.textAlign = 'left'; x.fillText(`grid ${step} blocks · north is up`, 12, h - 14); x.textAlign = 'center';
  ps.forEach(([n, d]) => {
    const X = w / 2 + (d.Pos[0] - cx) * sc, Y = h / 2 + (d.Pos[2] - cz) * sc;
    const yaw = (d.Rotation?.[0] || 0) * Math.PI / 180;
    x.save(); x.translate(X, Y); x.rotate(yaw);
    x.fillStyle = '#a8c7fa'; x.beginPath(); x.moveTo(0, 11); x.lineTo(7, -7); x.lineTo(0, -3); x.lineTo(-7, -7); x.closePath(); x.fill();
    x.restore();
    x.fillStyle = '#000a'; const tw = x.measureText(n).width + 12; x.fillRect(X - tw / 2, Y - 34, tw, 20);
    x.fillStyle = '#fff'; x.fillText(n, X, Y - 24);
    x.fillStyle = '#9aa0a6'; x.fillText(`${Math.round(d.Pos[0])}, ${Math.round(d.Pos[2])}`, X, Y + 24);
  });
}

/* ---------------- players ---------------- */
let invTab = 'inv';
function renderPlayers() {
  $('#plist').innerHTML = S.players.length ? S.players.map(n => playerRow(n, n === S.sel)).join('') : '<div class="empty">Nobody online</div>';
  $$('#plist .mp').forEach(b => b.onclick = () => { S.sel = b.dataset.p; renderPlayers(); });
  const el = $('#pdetail');
  const n = S.sel, d = n && S.pdata[n];
  if (!n) { el.innerHTML = '<div class="empty card">Nobody is online right now. Players show up here as soon as they join.</div>'; el.dataset.p = ''; return; }
  if (!d) { el.innerHTML = '<div class="empty card">Loading player…</div>'; el.dataset.p = ''; return; }
  // Rebuild only when switching player; otherwise update the live parts in place.
  if (el.dataset.p !== n) { el.dataset.p = n; el.innerHTML = playerShell(n); bindPlayer(n); }
  updatePlayer(n, d);
}

function playerShell(n) {
  const N = esc(n);
  return `
  <div class="card p-head">
    <img class="head-img" src="${headUrl(n, 128)}" alt="" data-fallback>
    <div class="who"><h2 class="mc">${N}</h2><small id="pSub"></small></div>
    <div class="seg" id="gmSeg">${GM.map((g, i) => `<button data-g="${g.toLowerCase()}" data-i="${i}">${g}</button>`).join('')}</div>
  </div>
  <div class="p-actions" style="margin:-4px 0 16px">
    <button class="chip" data-a="heal">❤ Heal</button><button class="chip" data-a="feed">🍗 Feed</button>
    <button class="chip" data-a="give">＋ Give item</button><button class="chip" data-a="tpme">Bring all here</button>
    <button class="chip" data-a="op">Make op</button><button class="chip" data-a="deop">Remove op</button>
    <button class="chip red" data-a="clear">Clear inventory</button><button class="chip red" data-a="kill">Kill</button>
    <button class="chip red" data-a="kick">Kick</button><button class="chip red" data-a="ban">Ban</button>
  </div>
  <div class="vitals">
    <div class="card vital">
      <div class="vital-top"><h2>Health</h2><b class="mc" id="hpNum"></b></div>
      <div class="icons-row" id="hearts"></div>
      <div class="slider-row"><input type="range" id="hpSlider" min="0" max="20" step="1" style="--fill:#ff5d55"><button class="btn small" id="hpSet">Set</button></div>
    </div>
    <div class="card vital">
      <div class="vital-top"><h2>Hunger</h2><b class="mc" id="foodNum"></b></div>
      <div class="icons-row" id="foods"></div>
      <div class="slider-row"><input type="range" id="foodSlider" min="0" max="20" step="1" style="--fill:#d79a4e"><button class="btn small" id="foodSet">Set</button></div>
    </div>
    <div class="card vital">
      <div class="vital-top"><h2>Experience</h2><b class="mc" id="xpNum"></b></div>
      <div class="xpbar"><i id="xpBar"></i></div>
      <form class="inline-form" id="xpForm" style="margin-top:12px"><input class="input" type="number" id="xpIn" min="0" max="10000" placeholder="Level"><button class="btn small">Set level</button></form>
    </div>
    <div class="card vital">
      <div class="vital-top"><h2>Position</h2><span class="dim-badge" id="pDim"></span></div>
      <div class="pos-now mc" id="posNow"></div>
      <div id="tpForm" class="pos-grid" style="margin-top:10px">
        <label>X<input class="input" id="tpX" inputmode="decimal"></label><label>Y<input class="input" id="tpY" inputmode="decimal"></label><label>Z<input class="input" id="tpZ" inputmode="decimal"></label>
      </div>
      <div class="inline-form" style="margin-top:10px"><select class="input" id="tpD"><option value="overworld">Overworld</option><option value="the_nether">Nether</option><option value="the_end">End</option></select><button class="btn small fill" id="tpGo">Teleport</button></div>
      <div class="inline-form" style="margin-top:10px"><select class="input" id="tpTo"></select><button class="btn small" id="tpToGo">Go to player</button></div>
    </div>
  </div>
  <div class="card pad">
    <div class="card-h flat"><h2>Inventory</h2><div class="seg small" id="invSeg"><button data-t="inv">Inventory</button><button data-t="ender">Ender chest</button></div></div>
    <div id="invBox"></div>
    <p class="dim" style="margin:10px 0 0;font-size:13px">Tap a slot to edit, change the amount, enchant, repair or remove it. Tap an empty slot to put an item there.</p>
  </div>
  <div class="card pad">
    <div class="card-h flat"><h2>Effects</h2></div>
    <div class="effects" id="effects"></div>
    <form class="inline-form" id="effForm" style="margin-top:12px;flex-wrap:wrap">
      <select class="input" id="effSel" style="flex:2;min-width:160px">${Object.entries(DATA.effects).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <input class="input" id="effSec" type="number" min="1" max="100000" value="60" style="flex:1;min-width:80px" title="Seconds">
      <select class="input" id="effLvl" style="flex:1;min-width:80px">${[1, 2, 3, 4, 5, 10, 50, 100, 255].map(l => `<option value="${l - 1}">Level ${l}</option>`).join('')}</select>
      <button class="btn small fill">Give effect</button>
    </form>
  </div>`;
}

function bindPlayer(n) {
  const el = $('#pdetail');
  el.querySelectorAll('#gmSeg button').forEach(b => b.onclick = () => run(`gamemode ${b.dataset.g} ${n}`, { quiet: true, ok: `${n} is now in ${b.textContent}` }));
  el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => action(n, b.dataset.a, b));
  const hp = $('#hpSlider'), fd = $('#foodSlider');
  const fill = i => i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%');
  hp.oninput = () => { fill(hp); hp.dataset.dirty = 1; $('#hpNum').textContent = `${hp.value / 2} ❤`; drawIcons('#hearts', +hp.value, +hp.max, 'heart'); };
  fd.oninput = () => { fill(fd); fd.dataset.dirty = 1; $('#foodNum').textContent = `${fd.value} / 20`; drawIcons('#foods', +fd.value, 20, 'food', true); };
  $('#hpSet').onclick = () => { delete hp.dataset.dirty; setHealth(n, +hp.value, $('#hpSet')); };
  $('#foodSet').onclick = () => { delete fd.dataset.dirty; setFood(n, +fd.value, $('#foodSet')); };
  $('#xpForm').onsubmit = e => { e.preventDefault(); const v = clamp(Math.round(+$('#xpIn').value || 0), 0, 21863); run([`experience set ${n} ${v} levels`, `experience set ${n} 0 points`], { ok: `${n} is now level ${v}` }); $('#xpIn').value = ''; };
  $('#tpGo').onclick = () => {
    const v = ['#tpX', '#tpY', '#tpZ'].map(s => $(s).value.trim());
    if (v.some(s => !/^~?-?\d*\.?\d*$/.test(s) || s === '' || s === '-')) { toast('Enter numbers for X, Y and Z', true); return; }
    run(`execute in minecraft:${$('#tpD').value} run tp ${n} ${v.join(' ')}`, { ok: `Teleported ${n}` });
    ['#tpX', '#tpY', '#tpZ'].forEach(s => { $(s).dataset.dirty = ''; });
  };
  ['#tpX', '#tpY', '#tpZ'].forEach(s => $(s).addEventListener('input', () => { $(s).dataset.dirty = 1; }));
  $('#tpToGo').onclick = () => { const t = $('#tpTo').value; if (t) run(`tp ${n} ${t}`, { ok: `Teleported ${n} to ${t}` }); };
  el.querySelectorAll('#invSeg button').forEach(b => b.onclick = () => { invTab = b.dataset.t; updatePlayer(n, S.pdata[n], true); });
  $('#effForm').onsubmit = e => { e.preventDefault(); const s = clamp(Math.round(+$('#effSec').value || 60), 1, 1000000); run(`effect give ${n} minecraft:${$('#effSel').value} ${s} ${$('#effLvl').value}`); };
}

function drawIcons(sel, val, max, kind, rtl = false) {
  const count = Math.ceil(max / 2); let h = '';
  for (let i = 0; i < count; i++) {
    const v = val - i * 2;
    const f = v >= 2 ? kind : v === 1 ? kind + '-half' : kind + '-empty';
    h += `<img src="/server/img/${f}.png" alt="">`;
  }
  const el = $(sel); el.innerHTML = h; el.style.flexDirection = rtl ? 'row-reverse' : 'row'; el.style.justifyContent = rtl ? 'flex-end' : 'flex-start';
}

function updatePlayer(n, d, forceInv = false) {
  const mh = maxHealth(d);
  const hp = $('#hpSlider'), fd = $('#foodSlider');
  hp.max = Math.round(mh);
  if (!hp.dataset.dirty) { hp.value = Math.round(d.Health); hp.style.setProperty('--p', d.Health / mh * 100 + '%'); $('#hpNum').textContent = `${Math.round(d.Health) / 2} ❤`; drawIcons('#hearts', Math.ceil(d.Health), mh, 'heart'); }
  if (!fd.dataset.dirty) { fd.value = d.foodLevel; fd.style.setProperty('--p', d.foodLevel / 20 * 100 + '%'); $('#foodNum').textContent = `${d.foodLevel} / 20`; drawIcons('#foods', d.foodLevel, 20, 'food', true); }
  $('#xpNum').textContent = `Level ${d.XpLevel}`;
  $('#xpBar').style.width = clamp(d.XpP * 100, 0, 100) + '%';
  const dim = dimOf(d);
  $('#pDim').textContent = DIMS[dim] || dim; $('#pDim').className = 'dim-badge ' + dim;
  $('#posNow').textContent = `XYZ ${d.Pos.map(v => v.toFixed(1)).join(' / ')}`;
  $('#pSub').textContent = `${GM[d.playerGameType] || ''} · ${DIMS[dim] || dim} · saturation ${(+d.foodSaturationLevel || 0).toFixed(1)}`;
  if (!$('#tpX').dataset.dirty && document.activeElement?.closest('#tpForm') == null) {
    ['#tpX', '#tpY', '#tpZ'].forEach((s, i) => { $(s).value = Math.floor(d.Pos[i] * 10) / 10; });
    $('#tpD').value = dim;
  }
  $$('#gmSeg button').forEach(b => b.classList.toggle('on', +b.dataset.i === d.playerGameType));
  const others = S.players.filter(p => p !== n);
  const cur = $('#tpTo').value;
  $('#tpTo').innerHTML = others.length ? others.map(p => `<option${p === cur ? ' selected' : ''}>${esc(p)}</option>`).join('') : '<option value="">No other players</option>';
  $$('#invSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === invTab));
  renderInv(n, d);
  const effs = d.active_effects || [];
  $('#effects').innerHTML = effs.length ? effs.map(e => {
    const k = strip(e.id); const i = DATA.effectIcons[k] ?? -1; const c = DATA.effectCols;
    const secs = e.duration < 0 ? '∞' : `${Math.floor(e.duration / 20 / 60)}:${String(Math.floor(e.duration / 20) % 60).padStart(2, '0')}`;
    return `<span class="eff"><i style="--c:${c};background-position:${-(i % c) * 20}px ${-Math.floor(i / c) * 20}px;${i < 0 ? 'background:none' : ''}"></i>${esc(DATA.effects[k] || k)} ${(e.amplifier || 0) + 1 > 1 ? (e.amplifier + 1) : ''}<small>${secs}</small><button data-k="${k}" title="Remove">✕</button></span>`;
  }).join('') : '<span class="dim">No active effects</span>';
  $$('#effects button').forEach(b => b.onclick = () => run(`effect clear ${n} minecraft:${b.dataset.k}`, { quiet: true }));
}

/* inventory panel uses the real Minecraft inventory art */
const INV_SLOTS = (() => {
  const s = [];
  ['head', 'chest', 'legs', 'feet'].forEach((p, i) => s.push({ key: 'armor.' + p, x: 8, y: 8 + i * 18, ghost: ['helmet', 'chestplate', 'leggings', 'boots'][i], eq: p }));
  s.push({ key: 'weapon.offhand', x: 77, y: 62, ghost: 'shield', eq: 'offhand' });
  for (let i = 9; i < 36; i++) s.push({ key: 'container.' + i, x: 8 + (i % 9) * 18, y: 84 + (Math.floor(i / 9) - 1) * 18, slot: i });
  for (let i = 0; i < 9; i++) s.push({ key: 'container.' + i, x: 8 + i * 18, y: 142, slot: i });
  return s;
})();
const ENDER_SLOTS = Array.from({ length: 27 }, (_, i) => ({ key: 'enderchest.' + i, x: 8 + (i % 9) * 18, y: 18 + Math.floor(i / 9) * 18, slot: i }));

function renderInv(n, d) {
  const box = $('#invBox');
  const W = box.clientWidth || 528;
  const k = clamp(Math.floor(W / 176), 2, 4);
  const ender = invTab === 'ender';
  const slots = ender ? ENDER_SLOTS : INV_SLOTS;
  const items = {};
  if (ender) (d.EnderItems || []).forEach(it => { items['enderchest.' + it.Slot] = it; });
  else {
    (d.Inventory || []).forEach(it => { if (it.Slot >= 0 && it.Slot < 36) items['container.' + it.Slot] = it; });
    const eq = d.equipment || {};
    INV_SLOTS.filter(s => s.eq).forEach(s => { if (eq[s.eq]) items[s.key] = eq[s.eq]; });
  }
  const sig = JSON.stringify([k, ender, items, d.SelectedItemSlot]);
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  const bg = ender ? '/server/img/chest.png' : '/server/img/inventory.png';
  const h = ender ? 78 : 166;
  let html = `<div class="mcinv" style="--k:${k};width:${176 * k}px;height:${h * k}px;background-image:url(${bg})">`;
  if (ender) html += `<span class="mclabel" style="left:${8 * k}px;top:${6 * k}px">Ender Chest</span>`;
  else {
    html += `<img class="mcbody" src="${bodyUrl(n)}" alt="" data-hide style="left:${26 * k}px;top:${8 * k}px;width:${49 * k}px;height:${70 * k}px">`;
    html += `<span class="mclabel" style="left:${97 * k}px;top:${6 * k}px">Crafting</span>`;
  }
  for (const s of slots) {
    const it = items[s.key];
    const sel = !ender && s.slot === d.SelectedItemSlot;
    let inner = '';
    if (it) {
      const inf = itemInfo(it);
      inner = icon(inf.id, 16 * k);
      if (inf.count > 1) inner += `<span class="mccount">${inf.count}</span>`;
      if (inf.max && inf.dmg > 0) {
        const f = clamp(1 - inf.dmg / inf.max, 0, 1);
        inner += `<span class="mcdur"><i style="width:${f * 100}%;background:hsl(${f * 120} 100% 50%)"></i></span>`;
      }
      if (Object.keys(inf.ench).length) inner = `<span class="glint">${inner}</span>`;
    } else if (s.ghost) inner = `<img class="ghost" src="/server/img/slot-${s.ghost}.png" alt="">`;
    const tip = it ? `${itemInfo(it).name}${it.count > 1 ? ' ×' + it.count : ''}` : 'Empty slot';
    html += `<button class="mcslot${sel ? ' sel' : ''}" data-k="${s.key}" title="${esc(tip)}" style="left:${(s.x - 1) * k}px;top:${(s.y - 1) * k}px;width:${18 * k}px;height:${18 * k}px">${inner}</button>`;
  }
  html += '</div>';
  box.innerHTML = html;
  box.querySelectorAll('.mcslot').forEach(b => b.onclick = () => slotDialog(n, b.dataset.k, items[b.dataset.k]));
}

/* ---------------- player actions ---------------- */
async function action(n, a, btn) {
  const p = n;
  if (a === 'heal') return run([`effect give ${p} minecraft:instant_health 1 10 true`, `effect give ${p} minecraft:saturation 1 10 true`], { btn, quiet: true, ok: `Healed ${p}` });
  if (a === 'feed') return run(`effect give ${p} minecraft:saturation 1 10 true`, { btn, quiet: true, ok: `Fed ${p}` });
  if (a === 'give') return pickItem({ title: `Give ${p} an item`, onPick: (id, count) => run(`give ${p} minecraft:${id} ${count}`) });
  if (a === 'tpme') { if (await confirmBox(`Teleport everyone to ${p}?`)) run(`tp @a ${p}`, { btn }); return; }
  if (a === 'op') return run(`op ${p}`, { btn });
  if (a === 'deop') return run(`deop ${p}`, { btn });
  if (a === 'clear') { if (await confirmBox(`Clear ${p}'s whole inventory? This can't be undone.`, 'Clear')) run(`clear ${p}`, { btn }); return; }
  if (a === 'kill') { if (await confirmBox(`Kill ${p}? They drop their items unless Keep inventory is on.`, 'Kill')) run(`kill ${p}`, { btn }); return; }
  if (a === 'kick') { const r = await promptBox(`Kick ${p}`, 'Reason (optional)', 'Kick'); if (r !== null) run(`kick ${p} ${clean(r)}`.trim(), { btn }); return; }
  if (a === 'ban') { const r = await promptBox(`Ban ${p}`, 'Reason (optional)', 'Ban'); if (r !== null) run(`ban ${p} ${clean(r)}`.trim(), { btn }); return; }
}
const clean = s => String(s).replace(/[\r\n]+/g, ' ').slice(0, 200);

// Health can't be set directly by command: heal fully, then take exactly the difference.
function setHealth(n, hp, btn) {
  const d = S.pdata[n]; const max = d ? maxHealth(d) : 20;
  if (hp <= 0) return confirmBox(`Set ${n}'s health to 0? That kills them.`, 'Kill').then(y => y && run(`kill ${n}`, { btn }));
  const cmds = [`effect give ${n} minecraft:instant_health 1 10 true`];
  if (max - hp > 0) cmds.push(`damage ${n} ${max - hp} minecraft:generic_kill`);
  run(cmds, { btn, quiet: true, ok: `${n}'s health set to ${hp / 2} hearts` });
}
// Hunger can't be set directly either: fill it up with Saturation, then drain
// exactly the right amount with a timed Hunger effect (4 exhaustion = 1 point).
function setFood(n, target, btn) {
  const d = S.pdata[n]; if (!d) return;
  const cmds = [];
  let food = d.foodLevel, sat = +d.foodSaturationLevel || 0, exh = +d.foodExhaustionLevel || 0;
  if (target > food) { cmds.push(`effect give ${n} minecraft:saturation 1 0 true`, { wait: 1200 }); food = 20; sat = 20; exh = 0; }
  if (target < food) {
    const points = Math.ceil(sat) + (food - target);
    const E = Math.max(0.1, points * 4 - exh + 0.3);
    const secs = Math.max(1, Math.ceil(E / 25.6));
    const amp = clamp(Math.ceil(E / (0.1 * secs)) - 1, 0, 255);
    cmds.push(`effect give ${n} minecraft:hunger ${secs} ${amp} true`);
    for (let ms = secs * 1000 + 150; ms > 0; ms -= 5000) cmds.push({ wait: Math.min(ms, 5000) });
    cmds.push(`effect clear ${n} minecraft:hunger`);
  }
  if (!cmds.length) return;
  toast(`Setting ${n}'s hunger to ${target}…`);
  run(cmds, { btn, ok: `${n}'s hunger set to ${target} / 20` });
}

/* ---------------- dialogs ---------------- */
const dlg = $('#dlg');
function openDlg(html, bind) {
  $('#dlgForm').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  bind?.($('#dlgForm'));
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
function confirmBox(msg, yes = 'OK') {
  return new Promise(res => {
    openDlg(`<div class="dlg-h"><h2>${esc(msg)}</h2></div><div class="dlg-f"><button class="btn" value="no">Cancel</button><button class="btn fill danger-fill" value="yes">${esc(yes)}</button></div>`);
    dlg.addEventListener('close', () => res(dlg.returnValue === 'yes'), { once: true });
  });
}
function promptBox(title, ph, yes) {
  return new Promise(res => {
    openDlg(`<div class="dlg-h"><h2>${esc(title)}</h2></div><div class="dlg-b"><input class="input" id="pIn" placeholder="${esc(ph)}" maxlength="200"></div><div class="dlg-f"><button class="btn" value="no">Cancel</button><button class="btn fill" value="yes">${esc(yes)}</button></div>`, f => setTimeout(() => f.querySelector('#pIn').focus(), 50));
    dlg.addEventListener('close', () => res(dlg.returnValue === 'yes' ? $('#pIn').value : null), { once: true });
  });
}

function pickItem({ title, onPick, count = 1 }) {
  const all = Object.entries(DATA.items).filter(([, v]) => v[0] >= 0);
  let chosen = null;
  openDlg(`<div class="dlg-h"><h2>${esc(title)}</h2></div>
    <div class="dlg-b"><input class="input" id="q" placeholder="Search items, e.g. diamond" autocomplete="off">
    <div class="picker" id="pk"></div>
    <div class="chosen" id="ch" hidden></div>
    <div class="field-row"><label class="field">Amount<input class="input" id="cnt" type="number" min="1" max="6400" value="${count}"></label><div class="field"><span>Quick</span><div class="row-btns" style="margin:0"><button type="button" class="chip" data-c="1">1</button><button type="button" class="chip" data-c="16">16</button><button type="button" class="chip" data-c="64">64</button></div></div></div></div>
    <div class="dlg-f"><button class="btn" value="no">Cancel</button><button class="btn fill" id="ok" value="yes" disabled>Give</button></div>`, f => {
    const pk = f.querySelector('#pk');
    const draw = () => {
      const q = f.querySelector('#q').value.trim().toLowerCase();
      const list = all.filter(([id, v]) => !q || id.includes(q.replace(/ /g, '_')) || v[1].toLowerCase().includes(q)).slice(0, 240);
      pk.innerHTML = list.map(([id, v]) => `<button type="button" data-id="${id}" title="${esc(v[1])}"${chosen === id ? ' class="on"' : ''}>${icon(id, 32)}</button>`).join('') || '<span class="dim">No items match</span>';
    };
    draw();
    f.querySelector('#q').oninput = draw;
    pk.onclick = e => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      chosen = b.dataset.id; pk.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      const ch = f.querySelector('#ch'); ch.hidden = false; ch.innerHTML = `${icon(chosen, 36)}<div><b class="mc">${esc(itemName(chosen))}</b><small>minecraft:${chosen}</small></div>`;
      f.querySelector('#ok').disabled = false;
    };
    f.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { f.querySelector('#cnt').value = b.dataset.c; });
    setTimeout(() => f.querySelector('#q').focus(), 60);
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'yes' && chosen) onPick(chosen, clamp(Math.round(+$('#cnt').value || 1), 1, 6400));
  }, { once: true });
}

function slotDialog(n, key, it) {
  const T = `entity ${n} ${key}`;
  if (!it) return pickItem({ title: 'Put an item in this slot', onPick: (id, c) => run(`item replace ${T} with minecraft:${id} ${Math.min(c, 99)}`) });
  const inf = itemInfo(it);
  const enchList = Object.entries(inf.ench);
  openDlg(`<div class="dlg-h">${icon(inf.id, 40)}<h2 class="mc">${esc(inf.name)}</h2></div>
    <div class="dlg-b">
      <div class="dim" style="font-size:13px">minecraft:${esc(inf.id)}${inf.max ? ` · durability ${inf.max - inf.dmg} / ${inf.max}` : ''}</div>
      ${enchList.length ? `<div class="tags">${enchList.map(([k, l]) => `<span class="tag">${esc(enchName(k, l))}</span>`).join('')}</div>` : ''}
      <div class="field-row"><label class="field">Amount<input class="input" id="cnt" type="number" min="1" max="99" value="${inf.count}"></label>
      <div class="field"><span>&nbsp;</span><button type="button" class="btn small" id="setCnt">Set amount</button></div></div>
      <div class="field-row"><label class="field">Enchantment<select class="input" id="en">${Object.entries(DATA.enchantments).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label class="field">Level<select class="input" id="enl">${[1, 2, 3, 4, 5, 10, 255].map(l => `<option>${l}</option>`).join('')}</select></label></div>
      <div class="row-btns"><button type="button" class="btn small" id="addEn">Add enchantment</button>${enchList.length ? '<button type="button" class="btn small" id="rmEn">Remove enchantments</button>' : ''}${inf.max ? '<button type="button" class="btn small" id="fix">Repair</button>' : ''}<button type="button" class="btn small" id="rename">Rename</button><button type="button" class="btn small" id="swap">Replace item</button></div>
    </div>
    <div class="dlg-f"><button type="button" class="btn danger left" id="del">Remove item</button><button class="btn" value="no">Close</button></div>`, f => {
    const mod = (fn, ok) => { dlg.close(); run(`item modify ${T} ${fn}`, { quiet: true, ok }); };
    f.querySelector('#setCnt').onclick = () => mod(`{type:"minecraft:set_count",count:${clamp(Math.round(+f.querySelector('#cnt').value || 1), 1, 99)}}`, 'Amount changed');
    f.querySelector('#addEn').onclick = () => mod(`{type:"minecraft:set_enchantments",enchantments:{"minecraft:${f.querySelector('#en').value}":${+f.querySelector('#enl').value}},add:false}`, 'Enchantment added');
    f.querySelector('#rmEn')?.addEventListener('click', () => { dlg.close(); run([`item modify ${T} {type:"minecraft:set_components",components:{"!minecraft:enchantments":{}}}`], { ok: 'Enchantments removed' }); });
    f.querySelector('#fix')?.addEventListener('click', () => mod('{type:"minecraft:set_damage",damage:1.0}', 'Repaired'));
    f.querySelector('#rename').onclick = async () => { dlg.close(); const r = await promptBox('Rename item', 'New name', 'Rename'); if (r) run(`item modify ${T} {type:"minecraft:set_name",name:${JSON.stringify(clean(r))},target:"custom_name"}`, { ok: 'Renamed' }); };
    f.querySelector('#swap').onclick = () => { dlg.close(); setTimeout(() => pickItem({ title: 'Replace with', count: inf.count, onPick: (id, c) => run(`item replace ${T} with minecraft:${id} ${Math.min(c, 99)}`) }), 50); };
    f.querySelector('#del').onclick = () => { dlg.close(); run(`item replace ${T} with minecraft:air`, { quiet: true, ok: 'Removed' }); };
  });
}

/* ---------------- world ---------------- */
function buildRules() {
  $('#rules').innerHTML = RULES.map(([k, label, sub, type, max = 1000]) => `<div class="rule"><span>${esc(label)}<small>${esc(sub)}</small></span>${type === 'int'
    ? `<input class="input" type="number" data-r="${k}" min="0" max="${max}">`
    : `<button class="switch" data-r="${k}" role="switch" aria-label="${esc(label)}"></button>`}</div>`).join('');
  $$('#rules .switch').forEach(b => b.onclick = () => { const v = !b.classList.contains('on'); b.classList.toggle('on', v); S.rules[b.dataset.r] = String(v); run(`gamerule ${b.dataset.r} ${v}`, { quiet: true, ok: `${b.closest('.rule').querySelector('span').firstChild.textContent}: ${v ? 'on' : 'off'}` }); });
  $$('#rules input').forEach(i => i.onchange = () => { const v = clamp(Math.round(+i.value || 0), 0, +i.max); i.value = v; S.rules[i.dataset.r] = String(v); run(`gamerule ${i.dataset.r} ${v}`, { ok: 'Game rule changed' }); });
}
function renderWorld() {
  $$('#rules .switch').forEach(b => b.classList.toggle('on', S.rules[b.dataset.r] === 'true'));
  $$('#rules input').forEach(i => { if (document.activeElement !== i && S.rules[i.dataset.r] != null) i.value = S.rules[i.dataset.r]; });
  $$('#wxSeg button').forEach(b => b.classList.toggle('on', b.dataset.w === (S.thunder ? 'thunder' : S.rain ? 'rain' : 'clear')));
  $$('#diffSeg button').forEach(b => b.classList.toggle('on', b.dataset.d === S.difficulty));
  const sl = $('#timeSlider');
  if (!sl.dataset.dirty && S.time != null) { sl.value = ((S.time % 24000) + 24000) % 24000; $('#timeOut').textContent = fmtTime(+sl.value); }
  sl.style.setProperty('--p', sl.value / 23999 * 100 + '%');
  $('#timePause').textContent = S.rules.advance_time === 'false' ? 'Unfreeze time' : 'Freeze time';
  const wl = /no whitelisted/i.test(S.info.whitelist || '') ? 'none' : ((S.info.whitelist || '').split(':')[1] || '–').trim();
  const bans = /no bans/i.test(S.info.bans || '') ? 'none' : ((S.info.bans || '').match(/was banned by/g) || []).length + ' players';
  $('#worldInfo').innerHTML = [['Version', S.info.version], ['Seed', S.info.seed], ['World border', S.info.border ? Number(S.info.border).toLocaleString() + ' blocks' : ''], ['Whitelisted', wl], ['Banned', bans], ['Players', `${S.players.length} / ${S.max}`]]
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '–')}</dd>`).join('');
}
$$('#timeBtns button').forEach(b => b.onclick = () => run(`time set ${b.dataset.t}`, { quiet: true, ok: `Time set to ${b.textContent.toLowerCase()}` }));
$('#timeSlider').oninput = e => { const s = e.target; s.dataset.dirty = 1; s.style.setProperty('--p', s.value / 23999 * 100 + '%'); $('#timeOut').textContent = fmtTime(+s.value); };
$('#timeSet').onclick = () => { const s = $('#timeSlider'); delete s.dataset.dirty; run(`time set ${s.value}`, { ok: `Time set to ${fmtTime(+s.value)}` }); };
$('#timePause').onclick = () => { const frozen = S.rules.advance_time === 'false'; S.rules.advance_time = String(frozen); run(`gamerule advance_time ${frozen}`, { ok: frozen ? 'Time is moving again' : 'Time is frozen' }); renderWorld(); };
$$('#wxSeg button').forEach(b => b.onclick = () => run(`weather ${b.dataset.w}`, { ok: `Weather set to ${b.dataset.w}` }));
$$('#diffSeg button').forEach(b => b.onclick = () => run(`difficulty ${b.dataset.d}`, { ok: `Difficulty set to ${b.textContent}` }));
$('#sayForm').onsubmit = e => { e.preventDefault(); const t = clean($('#sayText').value.trim()); if (!t) return; run(`say ${t}`, { ok: 'Sent to chat' }); $('#sayText').value = ''; };
$('#titleForm').onsubmit = e => { e.preventDefault(); const t = clean($('#titleText').value.trim()); if (!t) return; run(`title @a title ${JSON.stringify(t)}`, { ok: 'Title shown' }); $('#titleText').value = ''; };
const save = b => run('save-all', { btn: b, quiet: true, ok: 'World saved' });
$('#saveBtn').onclick = e => save(e.currentTarget);
$('#save2').onclick = e => save(e.currentTarget);
$('#stopBtn').onclick = e => powerDo('stop', e.currentTarget);

/* ---------------- restore ---------------- */
let savesTimer = 0, savesSig = '';

async function savesApi(body) {
  const r = await fetch('/api/mc/saves', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'neo-dashboard' },
    body: JSON.stringify({ password, ...body }),
  });
  let d = {};
  try { d = await r.json(); } catch {}
  if (!r.ok || !d.ok) { const e = new Error(d.error || 'failed'); e.info = d; throw e; }
  return d.out;
}

function restoreNote(text) {
  const n = $('#restoreNote');
  n.textContent = text; n.hidden = !text;
}

const dayName = d => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
};
const clock = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function ago(d) {
  const m = Math.max(0, Math.round((Date.now() - d) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} days ago`;
}
const REASONS = [[/every \d+ min, (\d+)/, m => `While ${m[1]} ${m[1] === '1' ? 'player was' : 'players were'} on`], [/server start/, () => 'Server started'], [/server stop/, () => 'Server stopped'],
  [/from the PC/, () => 'Played on the PC'], [/moved to the PC/, () => 'Moved to the PC'], [/before the PC/, () => 'Before the PC took over'], [/before a restore/, () => 'Before a restore']];
function reasonText(r) {
  for (const [re, f] of REASONS) { const m = re.exec(r); if (m) return f(m); }
  return r.charAt(0).toUpperCase() + r.slice(1);
}

function renderSaves(saves, busy) {
  const sig = JSON.stringify([saves.map(s => s.id), busy, new Date().getHours()]);
  if (sig === savesSig) return;
  savesSig = sig;
  let day = '', html = '';
  for (const s of saves) {
    const d = new Date(s.time * 1000);
    if (dayName(d) !== day) {
      if (day) html += '</div>';
      day = dayName(d);
      html += `<div class="card saves"><h2>${esc(day)}</h2>`;
    }
    html += `<div class="save"><div><b>${clock(d)}</b><small>${esc(reasonText(s.reason))} · ${ago(d)}</small></div><button class="btn small" data-save="${esc(s.id)}" data-when="${esc(`${clock(d)} ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : 'on ' + day}`)}"${busy ? ' disabled' : ''}>Restore</button></div>`;
  }
  $('#saveList').innerHTML = html ? html + '</div>' : '<div class="empty card">No saves yet. One is kept every 10 minutes while people play.</div>';
}

// Loads the list, and keeps looking while the tab is open (quickly while a restore runs).
async function loadSaves(body = { action: 'list' }) {
  clearTimeout(savesTimer);
  if (!password || $('#v-restore').hidden) return;
  let wait = 30000;
  try {
    const out = await savesApi(body);
    renderSaves(out.saves, out.busy);
    restoreNote(out.message);
    if (out.busy) wait = 3000;
  } catch (e) {
    if (e.message === 'auth' || e.message === 'locked') { handleErr(e); return; }
    savesSig = ''; $('#saveList').innerHTML = '';
    restoreNote(e.message === 'pi' ? 'Restoring works while the Raspberry Pi is hosting. If your PC is hosting, press Stop on the Overview page, wait a minute, then come back here.'
      : e.info?.message || 'Could not reach the server.');
    wait = 8000;
  }
  savesTimer = setTimeout(loadSaves, wait);
}

$('#saveList').onclick = async e => {
  const b = e.target.closest('button[data-save]'); if (!b) return;
  if (await confirmBox(`Restore the world to ${b.dataset.when}? Everything after that is undone, and anyone playing is disconnected. The world as it is now is saved first.`, 'Restore')) loadSaves({ action: 'restore', id: b.dataset.save });
};
$('#savesRefresh').onclick = () => { savesSig = ''; loadSaves(); };

/* ---------------- console ---------------- */
const hist = []; let hi = -1;
function logLine(cmds, outs) {
  const log = $('#log');
  cmds.forEach((c, i) => {
    log.insertAdjacentHTML('beforeend', `<div class="in">/${esc(c)}</div><div class="out${/Unknown|Incorrect|<--\[HERE\]/.test(outs[i] || '') ? ' err' : ''}">${esc(outs[i] || '(no output)')}</div>`);
  });
  while (log.children.length > 400) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}
$('#cmdForm').onsubmit = async e => {
  e.preventDefault();
  const c = $('#cmd').value.trim().replace(/^\//, ''); if (!c) return;
  hist.unshift(c); hi = -1; $('#cmd').value = '';
  try { const out = await rcon([c]); logLine([c], out); setTimeout(poll, 250); } catch (err) { handleErr(err); logLine([c], ['Error: ' + err.message]); }
};
$('#cmd').addEventListener('keydown', e => {
  if (e.key === 'ArrowUp' && hist.length) { hi = Math.min(hist.length - 1, hi + 1); $('#cmd').value = hist[hi]; e.preventDefault(); }
  if (e.key === 'ArrowDown') { hi = Math.max(-1, hi - 1); $('#cmd').value = hi < 0 ? '' : hist[hi]; e.preventDefault(); }
});
$('#log').innerHTML = '<div class="out dim">Commands you run here, and from the buttons, show up in this log.</div>';

addEventListener('resize', () => { if (password) { $('#invBox') && ($('#invBox').dataset.sig = ''); render(); } });

// Player heads come from mc-heads.net; offline-mode names without a skin get Steve.
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.hasAttribute('data-hide')) t.hidden = true;
  else if (t.tagName === 'IMG' && t.hasAttribute('data-fallback') && !t.src.endsWith('/steve.png')) t.src = '/server/img/steve.png'; }, true);

/* ---------------- chat ---------------- */
const chat = startChat({ rcon, handleErr, toast, headUrl, open: () => go('chat'), online: () => S.online });

/* ---------------- start ---------------- */
checkPublic().then(() => { if (password) { rcon(['list']).then(() => enter()).catch(e => { if (e.message === 'offline') enter(); else lock(); }); } });
itemsReady.then(() => {
  if (!pub?.icon) { const g = DATA.items.grass_block; if (g) $('#srvIcon').insertAdjacentHTML('afterbegin', icon('grass_block', 48)); }
});
