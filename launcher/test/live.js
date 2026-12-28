// Really installs and starts Minecraft, using the live download servers.
// node test/live.js 26.4.1 1.20.1:forge 1.21.1:fabric:sodium
// With exact versions (fabric@0.19.5, sodium@1.2.3) the game has to refuse them first, and start after NEO fixes the pack.
// With 26.3>26.4.1:fabric:sodium the pack is made for 26.3 and then changed to 26.4.1.
// NEO_TEST_MESA can point at a software OpenGL for computers without a graphics card.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { engine } = require('../src/main/engine');
const mr = require('../src/main/core/modrinth');
const { CONFLICT } = require('../src/main/core/fix');
const { offlineAccount } = require('../src/main/core/auth');

const root = process.env.NEO_HOME || path.join(os.tmpdir(), 'neo-live');
const shots = process.env.NEO_SHOTS || path.join(root, 'shots');
const wait = ms => new Promise(r => setTimeout(r, ms));
// GitHub's Intel Macs have no graphics card, and old versions refuse to start without one unless told.
const SOFTWARE = process.platform === 'darwin' ? '-Dorg.lwjgl.opengl.Display.allowSoftwareOpenGL=true' : '';
const READY = /Sound engine started|OpenAL initialized|Starting up SoundSystem|Created: \d+x\d+.*atlas/;

function screenshot(file) {
  if (process.platform === 'darwin') { try { execFileSync('screencapture', ['-x', file]); const jpg = file.replace(/png$/, 'jpg'); execFileSync('sips', ['-Z', '1000', '-s', 'format', 'jpeg', file, '--out', jpg]); console.log(`JPG ${path.basename(jpg)} ${fs.readFileSync(jpg).toString('base64')}`); } catch (e) { console.log('no screenshot:', e.message); } return; }
  if (process.platform !== 'win32') return;
  const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${file}')`;
  try { execFileSync('powershell', ['-NoProfile', '-Command', ps], { timeout: 60000 }); } catch (e) { console.log('no screenshot:', e.message.split('\n')[0]); }
}

async function one(neo, spec) {
  const [mcs, loaderSpec = 'vanilla', ...mods] = spec.split(':'), [first, mc = first] = mcs.split('>'), [loader, loaderVersion] = loaderSpec.split('@');
  const pack = await neo.pk.create({ name: spec, mc: first, loader, loaderVersion });
  for (const m of mods) {
    const [slug, number] = m.split('@'), version = number && (await mr.versionsFor(slug, pack)).find(v => v.version_number === number)?.id;
    if (number && !version) throw new Error(`${m} doesn't exist`);
    const r = await neo.pk.add(pack.id, slug, 'mod', { version }); console.log('  added', r.added.join(', '));
  }
  if (spec.includes('@')) {
    const broken = await neo.pk.get(pack.id);
    let refused = false, closed = false;
    const child = await neo.play({ mc, loader, loaderVersion: broken.loaderVersion, pack: broken, gameDir: neo.pk.gameDir(pack.id), account: offlineAccount('NeoTest'), settings: { memory: 2048 }, quietErrors: true,
      onLog: l => { for (const x of l) if (CONFLICT.test(x.text)) refused = true; }, onExit: () => { closed = true; } });
    for (let i = 0; !closed && i < 240; i++) await wait(500);
    if (!closed) child.kill();
    if (!refused || !closed) throw new Error('the broken pack was not refused and closed');
    console.log('  refused, fixing:', JSON.stringify((await neo.pk.fix(pack.id)).changes));
  }
  if (mc !== first) console.log('  changed version:', JSON.stringify((await neo.pk.changeVersion(pack.id, mc)).changes));
  const p = await neo.pk.get(pack.id), log = [];
  let step = '', exited = null, ready = 0, t0 = Date.now();
  if (process.env.NEO_TEST_MESA) {
    const java = await neo.mj.java(await neo.mj.versionJson(mc));
    for (const f of ['opengl32.dll', 'libgallium_wgl.dll']) fs.copyFileSync(path.join(process.env.NEO_TEST_MESA, f), path.join(path.dirname(java), f));
  }
  const child = await neo.play({
    mc, loader, loaderVersion: p.loaderVersion, pack: p, gameDir: neo.pk.gameDir(p.id), account: offlineAccount('NeoTest'), settings: { memory: 2048, javaArgs: SOFTWARE },
    onStep: s => { if (s !== step) { step = s; console.log(`  ${s} (${Math.round((Date.now() - t0) / 1000)} s)`); } },
    onLog: l => { log.push(...l.map(x => x.text)); if (!ready && l.some(x => READY.test(x.text))) ready = Date.now(); }, onExit: c => { exited = c; },
  });
  t0 = Date.now();
  // Versions before 1.6 print almost nothing, so for them staying open counts.
  const quiet = /^(rd|c0|inf|in-|a1|b1|1\.[0-5](\.|$))/.test(mc);
  while (exited === null && Date.now() - t0 < (quiet ? 45000 : 240000) && !(ready && Date.now() - ready > 15000)) await wait(500);
  if (process.platform === 'darwin') {
    console.log(log.filter(l => /OpenGL|Vulkan|Metal|backend|renderer|GPU|LWJGL|GLFW|SDL/i.test(l)).slice(0, 12).join('\n'));
    try { execFileSync('osascript', ['-e', `tell application "System Events" to set frontmost of (first process whose unix id is ${child.pid}) to true`], { timeout: 10000 }); } catch (e) { console.log('not in front:', e.message.split('\n')[1]); }
    await wait(15000);
  }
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
