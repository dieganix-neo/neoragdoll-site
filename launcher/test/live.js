// Really installs and starts Minecraft, using the live download servers.
// node test/live.js 26.4.1 1.20.1:forge 1.21.1:fabric:sodium
// NEO_TEST_MESA can point at a software OpenGL for computers without a graphics card.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { engine } = require('../src/main/engine');
const { offlineAccount } = require('../src/main/core/auth');

const root = process.env.NEO_HOME || path.join(os.tmpdir(), 'neo-live');
const shots = process.env.NEO_SHOTS || path.join(root, 'shots');
const wait = ms => new Promise(r => setTimeout(r, ms));
const READY = /Sound engine started|OpenAL initialized|Starting up SoundSystem|Created: \d+x\d+.*atlas/;

function screenshot(file) {
  if (process.platform !== 'win32') return;
  const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${file}')`;
  try { execFileSync('powershell', ['-NoProfile', '-Command', ps], { timeout: 60000 }); } catch (e) { console.log('no screenshot:', e.message.split('\n')[0]); }
}

async function one(neo, spec) {
  const [mc, loader = 'vanilla', ...mods] = spec.split(':');
  const pack = await neo.pk.create({ name: spec, mc, loader });
  for (const m of mods) { const r = await neo.pk.add(pack.id, m); console.log('  added', r.added.join(', ')); }
  const p = await neo.pk.get(pack.id), log = [];
  let step = '', exited = null, ready = 0, t0 = Date.now();
  if (process.env.NEO_TEST_MESA) {
    const java = await neo.mj.java(await neo.mj.versionJson(mc));
    for (const f of ['opengl32.dll', 'libgallium_wgl.dll']) fs.copyFileSync(path.join(process.env.NEO_TEST_MESA, f), path.join(path.dirname(java), f));
  }
  const child = await neo.play({
    mc, loader, loaderVersion: p.loaderVersion, pack: p, gameDir: neo.pk.gameDir(p.id), account: offlineAccount('NeoTest'), settings: { memory: 2048 },
    onStep: s => { if (s !== step) { step = s; console.log(`  ${s} (${Math.round((Date.now() - t0) / 1000)} s)`); } },
    onLog: l => { log.push(...l.map(x => x.text)); if (!ready && l.some(x => READY.test(x.text))) ready = Date.now(); }, onExit: c => { exited = c; },
  });
  t0 = Date.now();
  // Versions before 1.6 print almost nothing, so for them staying open counts.
  const quiet = /^(rd|c0|inf|in-|a1|b1|1\.[0-5](\.|$))/.test(mc);
  while (exited === null && Date.now() - t0 < (quiet ? 45000 : 240000) && !(ready && Date.now() - ready > 15000)) await wait(500);
  screenshot(path.join(shots, `${spec.replace(/[^\w.-]/g, '_')}.png`));
  const ok = exited === null && (quiet || ready > 0);
  child.kill(); for (let i = 0; exited === null && i < 40; i++) await wait(250);
  fs.writeFileSync(path.join(shots, `${spec.replace(/[^\w.-]/g, '_')}.log`), log.join('\n'));
  if (!ok) console.log(log.slice(-40).join('\n'));
  return ok ? `started in ${Math.round(((ready || Date.now()) - t0) / 1000)} s` : Promise.reject(new Error(exited === null ? 'never got to the menu' : `closed with code ${exited}`));
}

(async () => {
  const neo = engine(root), results = [];
  fs.mkdirSync(shots, { recursive: true });
  for (const spec of process.argv.slice(2)) {
    console.log(`== ${spec}`);
    try { results.push(['ok', spec, await one(neo, spec)]); } catch (e) { results.push(['FAIL', spec, e.message]); console.log(e.detail || e.stack); }
  }
  console.log('\nRESULTS'); for (const r of results) console.log(r.join('  '));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, results.map(r => `- ${r.join(' · ')}`).join('\n') + '\n');
  process.exit(results.some(r => r[0] !== 'ok') ? 1 : 0);
})();
